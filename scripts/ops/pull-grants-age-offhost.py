#!/usr/bin/env python3
"""Stage-only encrypted Grants off-host transfer. Never decrypts or alters HEL1.

Not installed in systemd by this PR. Operator must separately approve timer
migration, encrypted key escrow, populated restore, and runbook.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import io
import json
import os
import re
import selectors
import shlex
import subprocess
import sys
import time
import tempfile
from pathlib import Path

REMOTE_DIR = "/opt/salesos/backups/grants-encrypted"
LOCAL_DIR = Path("/home/guyverx/backups/hel1/grants-encrypted")
SSH = ("ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", "-o", "StrictHostKeyChecking=yes", "salesos-hel1")
NAME = re.compile(r"^grants-runtime-(\d{8}T\d{6}Z)\.tar\.gz\.age$")
SHA256 = re.compile(r"^[a-f0-9]{64}$")
AGE_HEADER = b"age-encryption.org/v1\n"
MAX_AGE = dt.timedelta(hours=48)
MAX_SIZE = 16 * 1024**3
MAX_CONTROL_BYTES = 1024 * 1024
MIN_RETENTION_KEEP = 7


class BackupFailure(Exception):
    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


def remote(*args: str, timeout: int = 40, output=None, max_bytes: int | None = None) -> bytes:
    command = [*SSH, "sudo", "-n", "--", *args]
    streaming = output is not None
    if streaming:
        # Streaming ciphertext directly to an unbounded stdout file can exhaust
        # local disk if HEL1 replaces the archive after metadata() is checked.
        # Read at most expected_size + 1 bytes, and kill the SSH process on excess.
        if not isinstance(max_bytes, int) or not 0 < max_bytes <= MAX_SIZE:
            raise BackupFailure("invalid_stream_byte_limit")
        sink = output
        limit = max_bytes
        overflow_code = "remote_archive_exceeds_expected_size"
    else:
        # Control commands (ls, sidecar cat, sha256sum, stat) are also bounded so
        # an unexpected remote output cannot exhaust memory via subprocess.PIPE.
        sink = io.BytesIO()
        limit = max_bytes if isinstance(max_bytes, int) and 0 < max_bytes <= MAX_CONTROL_BYTES else MAX_CONTROL_BYTES
        overflow_code = "remote_control_exceeds_limit"

    process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    received = 0
    deadline = time.monotonic() + timeout
    try:
        if process.stdout is None:
            raise BackupFailure("missing_remote_stdout")
        with selectors.DefaultSelector() as selector:
            selector.register(process.stdout, selectors.EVENT_READ)
            while True:
                remaining = deadline - time.monotonic()
                if remaining <= 0 or not selector.select(remaining):
                    raise BackupFailure("remote_stream_timeout")
                chunk = os.read(process.stdout.fileno(), min(65536, limit - received + 1))
                if not chunk:
                    break
                if received + len(chunk) > limit:
                    raise BackupFailure(overflow_code)
                sink.write(chunk)
                received += len(chunk)
        if process.wait(timeout=max(0.01, deadline - time.monotonic())) != 0:
            raise BackupFailure("remote_read_failed")
        if streaming and received != limit:
            raise BackupFailure("remote_archive_size_mismatch")
        return b"" if streaming else sink.getvalue()
    except BaseException:
        if process.poll() is None:
            process.kill()
        process.wait()
        raise
    finally:
        if process.stdout is not None:
            process.stdout.close()


def latest_name(listing: bytes, *, now: dt.datetime) -> str:
    try:
        names = listing.decode("utf-8", "strict").splitlines()
    except UnicodeError as exc:
        raise BackupFailure("invalid_archive_listing") from exc
    candidates = []
    for name in names:
        if name.startswith("grants-runtime-") and name.endswith(".age"):
            match = NAME.fullmatch(name)
            if not match:
                raise BackupFailure("invalid_archive_name")
            candidates.append((match.group(1), name))
    if not candidates or len(set(name for _, name in candidates)) != len(candidates):
        raise BackupFailure("missing_or_duplicate_encrypted_archives")
    timestamp, chosen = max(candidates)
    try:
        when = dt.datetime.strptime(timestamp, "%Y%m%dT%H%M%SZ").replace(tzinfo=dt.timezone.utc)
    except ValueError as exc:
        raise BackupFailure("invalid_archive_time") from exc
    age = now - when
    if age < -dt.timedelta(minutes=5) or age > MAX_AGE:
        raise BackupFailure("encrypted_archive_stale_or_future")
    return chosen


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_encrypted_file(path: Path, *, expected: str, size: int) -> None:
    if path.is_symlink() or not path.is_file():
        raise BackupFailure("invalid_local_archive_type")
    if path.stat().st_mode & 0o077:
        raise BackupFailure("encrypted_archive_permissions_too_broad")
    if path.stat().st_size != size:
        raise BackupFailure("encrypted_archive_size_mismatch")
    with path.open("rb") as handle:
        if handle.read(len(AGE_HEADER)) != AGE_HEADER:
            raise BackupFailure("not_age_encrypted_archive")
    if sha256_file(path) != expected:
        raise BackupFailure("encrypted_archive_sha256_mismatch")


def metadata(name: str) -> tuple[str, int]:
    source = f"{REMOTE_DIR}/{name}"
    checksum = remote("cat", source + ".sha256", timeout=20).decode("ascii", "strict").strip()
    # Sidecar is produced on HEL1 using sha256sum with the absolute filename.
    match = re.fullmatch(r"([a-f0-9]{64})  (.+)", checksum)
    if not match or match.group(2) != source:
        raise BackupFailure("invalid_remote_sha256_sidecar")
    expected = match.group(1)
    if not SHA256.fullmatch(expected):
        raise BackupFailure("invalid_remote_sha256")
    actual = remote("sha256sum", source, timeout=30).decode("ascii", "strict").strip()
    if actual != f"{expected}  {source}":
        raise BackupFailure("remote_sha256_mismatch")
    raw_size = remote("stat", "-c", "%s", source, timeout=20).decode("ascii", "strict").strip()
    if not re.fullmatch(r"[0-9]+", raw_size):
        raise BackupFailure("invalid_remote_size")
    size = int(raw_size)
    if not len(AGE_HEADER) < size <= MAX_SIZE:
        raise BackupFailure("invalid_encrypted_archive_size")
    return expected, size


def pull(*, destination: Path = LOCAL_DIR, now: dt.datetime | None = None) -> str:
    instant = now or dt.datetime.now(dt.timezone.utc)
    if instant.tzinfo is None:
        raise BackupFailure("clock_must_be_timezone_aware")
    name = latest_name(remote("ls", "-1", REMOTE_DIR, timeout=20), now=instant)
    expected, size = metadata(name)
    for candidate in (destination, *destination.parents):
        if candidate.is_symlink():
            raise BackupFailure("unsafe_destination_symlink")
    destination.mkdir(parents=True, mode=0o700, exist_ok=True)
    if destination.is_symlink():
        raise BackupFailure("unsafe_destination_symlink")
    open_flags = os.O_RDONLY | os.O_DIRECTORY | getattr(os, "O_NOFOLLOW", 0)
    try:
        dir_fd = os.open(destination, open_flags)
    except OSError as exc:
        raise BackupFailure("unsafe_destination_symlink") from exc
    try:
        if os.fstat(dir_fd).st_mode & 0o077:
            raise BackupFailure("destination_permissions_too_broad")
        final = destination / name
        if final.exists() or final.is_symlink():
            validate_encrypted_file(final, expected=expected, size=size)
            return f"GRANTS_ENCRYPTED_OFFHOST_VERIFIED bytes={size} encrypted=yes restore=unproven"
        fd, temp = tempfile.mkstemp(prefix=".grants-age-", suffix=".partial", dir=destination)
        partial = Path(temp)
        try:
            os.fchmod(fd, 0o600)
            with os.fdopen(fd, "wb") as out:
                remote("cat", f"{REMOTE_DIR}/{name}", timeout=120, output=out, max_bytes=size)
                out.flush()
                os.fsync(out.fileno())
            validate_encrypted_file(partial, expected=expected, size=size)
            # Exclusive publish: never replace a previously verified backup.
            os.link(partial, final, follow_symlinks=False)
            os.fsync(dir_fd)
            return f"GRANTS_ENCRYPTED_OFFHOST_TRANSFER_VERIFIED bytes={size} encrypted=yes restore=unproven"
        finally:
            partial.unlink(missing_ok=True)
    finally:
        os.close(dir_fd)


def _open_safe_destination(destination: Path) -> int:
    for candidate in (destination, *destination.parents):
        if candidate.is_symlink():
            raise BackupFailure("unsafe_destination_symlink")
    if not destination.exists():
        raise BackupFailure("destination_missing")
    open_flags = os.O_RDONLY | os.O_DIRECTORY | getattr(os, "O_NOFOLLOW", 0)
    try:
        dir_fd = os.open(destination, open_flags)
    except OSError as exc:
        raise BackupFailure("unsafe_destination_symlink") from exc
    if os.fstat(dir_fd).st_mode & 0o077:
        os.close(dir_fd)
        raise BackupFailure("destination_permissions_too_broad")
    return dir_fd


def _verified_local_age_files(destination: Path) -> list[tuple[dt.datetime, str, Path, int]]:
    items: list[tuple[dt.datetime, str, Path, int]] = []
    for entry in destination.iterdir():
        if entry.name.startswith(".grants-age-") and entry.name.endswith(".partial"):
            continue
        match = NAME.fullmatch(entry.name)
        if not match:
            raise BackupFailure("invalid_local_archive_name")
        if entry.is_symlink() or not entry.is_file():
            raise BackupFailure("invalid_local_archive_type")
        st = entry.stat()
        if st.st_mode & 0o077:
            raise BackupFailure("encrypted_archive_permissions_too_broad")
        if not len(AGE_HEADER) < st.st_size <= MAX_SIZE:
            raise BackupFailure("invalid_encrypted_archive_size")
        with entry.open("rb") as handle:
            if handle.read(len(AGE_HEADER)) != AGE_HEADER:
                raise BackupFailure("not_age_encrypted_archive")
        try:
            when = dt.datetime.strptime(match.group(1), "%Y%m%dT%H%M%SZ").replace(tzinfo=dt.timezone.utc)
        except ValueError as exc:
            raise BackupFailure("invalid_archive_time") from exc
        items.append((when, entry.name, entry, st.st_size))
    items.sort(key=lambda row: (row[0], row[1]))
    return items


def check_local_freshness(
    *,
    destination: Path = LOCAL_DIR,
    max_age: dt.timedelta = MAX_AGE,
    now: dt.datetime | None = None,
) -> str:
    instant = now or dt.datetime.now(dt.timezone.utc)
    if instant.tzinfo is None:
        raise BackupFailure("clock_must_be_timezone_aware")
    dir_fd = _open_safe_destination(destination)
    try:
        items = _verified_local_age_files(destination)
        if not items:
            raise BackupFailure("missing_encrypted_archives")
        when, name, _, size = items[-1]
        age = instant - when
        if age < -dt.timedelta(minutes=5) or age > max_age:
            raise BackupFailure("encrypted_archive_stale_or_future")
        return f"GRANTS_ENCRYPTED_OFFHOST_FRESHNESS_PASS archive={name} bytes={size} encrypted=yes restore=unproven"
    finally:
        os.close(dir_fd)


def prune_local_archives(*, destination: Path = LOCAL_DIR, keep: int = 30, apply: bool = False) -> str:
    if not isinstance(keep, int) or keep < MIN_RETENTION_KEEP:
        raise BackupFailure("retention_keep_below_minimum")
    dir_fd = _open_safe_destination(destination)
    try:
        items = _verified_local_age_files(destination)
        if len(items) <= keep:
            mode = "PASS" if apply else "DRYRUN"
            key = "deleted" if apply else "candidates"
            return f"GRANTS_ENCRYPTED_OFFHOST_RETENTION_{mode} keep={keep} kept={len(items)} {key}=0"
        candidates = items[:-keep]
        if not apply:
            return f"GRANTS_ENCRYPTED_OFFHOST_RETENTION_DRYRUN keep={keep} kept={keep} candidates={len(candidates)}"
        for _, _, target, _ in candidates:
            target.unlink()
        os.fsync(dir_fd)
        return f"GRANTS_ENCRYPTED_OFFHOST_RETENTION_PASS keep={keep} kept={keep} deleted={len(candidates)}"
    finally:
        os.close(dir_fd)


def emit_alert(
    event: str,
    *,
    reason: str,
    alert_command: str | None = None,
    now: dt.datetime | None = None,
) -> None:
    instant = (now or dt.datetime.now(dt.timezone.utc)).isoformat()
    payload = {
        "event": event,
        "severity": "critical",
        "service": "salesos-grants",
        "reason": reason,
        "at": instant,
    }
    line = json.dumps(payload, separators=(",", ":"))
    print(f"ALERT {line}", file=sys.stderr, flush=True)
    cmd = (alert_command if alert_command is not None else os.environ.get("GRANTS_OFFHOST_ALERT_COMMAND", "")).strip()
    if not cmd:
        print("ALERT_DELIVERY_FAIL: no --alert-command configured (logged to stderr only)", file=sys.stderr, flush=True)
        return
    try:
        argv = shlex.split(cmd)
        if not argv:
            raise ValueError("empty_alert_command")
        proc = subprocess.run(
            argv,
            input=(line + "\n").encode("utf-8"),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=20,
            check=False,
        )
        if proc.returncode == 0:
            receipt = json.dumps(
                {"event": event, "severity": "critical", "delivered": True, "at": instant},
                separators=(",", ":"),
            )
            print(f"ALERT_DELIVERED {receipt}", file=sys.stderr, flush=True)
        else:
            print(f"ALERT_DELIVERY_FAIL: exit={proc.returncode}", file=sys.stderr, flush=True)
    except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
        print(f"ALERT_DELIVERY_FAIL: {type(exc).__name__}", file=sys.stderr, flush=True)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--destination", type=Path, default=None)
    parser.add_argument("--alert-command", default=None)
    parser.add_argument("--check-local-freshness", action="store_true")
    parser.add_argument("--max-age-hours", type=float, default=48.0)
    parser.add_argument("--retain-keep", type=int, default=None)
    parser.add_argument("--apply-retention", action="store_true")
    args = parser.parse_args(argv)
    destination = args.destination if args.destination is not None else LOCAL_DIR

    alert_event = "offhost_backup_stale" if args.check_local_freshness else "offhost_backup_failed"
    try:
        if args.check_local_freshness and args.retain_keep is not None:
            raise BackupFailure("mutually_exclusive_modes")
        if args.max_age_hours <= 0:
            raise BackupFailure("invalid_max_age_hours")
        if args.check_local_freshness:
            print(
                check_local_freshness(
                    destination=destination,
                    max_age=dt.timedelta(hours=args.max_age_hours),
                ),
                flush=True,
            )
        elif args.retain_keep is not None:
            print(
                prune_local_archives(
                    destination=destination,
                    keep=args.retain_keep,
                    apply=args.apply_retention,
                ),
                flush=True,
            )
        else:
            print(pull(destination=destination), flush=True)
        return 0
    except (BackupFailure, OSError, UnicodeError, subprocess.TimeoutExpired) as exc:
        code = exc.code if isinstance(exc, BackupFailure) else type(exc).__name__
        emit_alert(alert_event, reason=code, alert_command=args.alert_command)
        # Never log token, key, payload, shell command, or untrusted stdout.
        print(f"GRANTS_ENCRYPTED_OFFHOST_FAIL reason={code}", flush=True)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
