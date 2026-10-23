#!/usr/bin/env python3
"""Read-only fail-closed audit for legacy Grants runtime tar archives.

No extraction, customer content, credentials or live runtime mutations. This
is NOT a substitute for authenticated encrypted Grants runtime-snapshot.cjs.
"""
from __future__ import annotations

import argparse
import re
import sys
import tarfile
from pathlib import Path

ARCHIVE_NAME = re.compile(rb"grants-runtime-[0-9]{8}T[0-9]{6}Z\.tar\.gz\Z")
MAX_ARCHIVE_SIZE = 4 * 1024**3
MAX_ENTRIES = 10000
MAX_MEMBER_BYTES = 1024**3
APP_STATE = {"runtime/state.json", "runtime/state.json.bak"}


def parse_archive_listing(raw: bytes) -> list[str]:
    """Require exact NUL-terminated record boundaries from remote find -print0."""
    if not raw or not raw.endswith(b"\0"):
        raise ValueError("archive_listing_not_nul_terminated")
    names = raw[:-1].split(b"\0")
    if len(names) != len(set(names)):
        raise ValueError("duplicate_archive_filename")
    if len(names) > 10000:
        raise ValueError("too_many_archive_records")
    if any(not ARCHIVE_NAME.fullmatch(name) for name in names):
        raise ValueError("invalid_archive_filename")
    return [name.decode("ascii") for name in names]


def audit_archive(path: Path) -> str:
    """Check archive structure only; never read or restore private state bytes."""
    if not path.is_file() or path.is_symlink():
        raise ValueError("archive_must_be_regular_file")
    if path.stat().st_size < 40 or path.stat().st_size > MAX_ARCHIVE_SIZE:
        raise ValueError("archive_size_unreasonable")
    if not ARCHIVE_NAME.fullmatch(path.name.encode("ascii")):
        raise ValueError("invalid_archive_filename")
    state_files: set[str] = set()
    seen: set[str] = set()
    try:
        with tarfile.open(path, "r:gz") as src:
            for n, item in enumerate(src, start=1):
                if n > MAX_ENTRIES:
                    raise ValueError("archive_too_many_members")
                name = item.name.rstrip("/") if item.isdir() else item.name
                if (not name.startswith("runtime/") and name != "runtime") or ".." in name.split("/"):
                    raise ValueError("unsafe_archive_member")
                if name in seen:
                    raise ValueError("duplicate_archive_member")
                seen.add(name)
                if not item.isdir() and not item.isfile():
                    raise ValueError("nonregular_archive_member")
                if item.isfile():
                    if item.size > MAX_MEMBER_BYTES:
                        raise ValueError("archive_member_exceeds_limit")
                    if name in APP_STATE:
                        state_files.add(name)
    except (tarfile.TarError, OSError, UnicodeError) as err:
        raise ValueError("archive_unreadable") from err

    if not state_files:
        return "EMPTY_OR_NONSTATE_ARCHIVE_NOT_RESTORABLE_AS_POPULATED_STATE"
    return "STATE_FILE_PRESENT_CONTENT_UNVERIFIED"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args(argv)
    try:
        status = audit_archive(args.archive)
    except (OSError, ValueError, UnicodeError):
        print("GRANTS_ARCHIVE_AUDIT=BLOCKED", file=sys.stderr)
        return 2
    print("GRANTS_ARCHIVE_AUDIT=" + status)
    # This audit never proves authenticated restore, so no GO exit code for
    # state-bearing archives. Keep the source backup gate independently red.
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
