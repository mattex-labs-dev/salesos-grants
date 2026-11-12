"""Synthetic, offline tests for the staged encrypted Grants off-host transfer."""

import contextlib
import datetime as dt
import hashlib
import io
import importlib.util
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

P = Path(__file__).resolve().parents[1] / "scripts/ops/pull-grants-age-offhost.py"
spec = importlib.util.spec_from_file_location("grants_age_offhost", P)
assert spec and spec.loader
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

NAME = "grants-runtime-20261106T043114Z.tar.gz.age"
NOW = dt.datetime(2026, 11, 6, 8, 50, tzinfo=dt.timezone.utc)
PAYLOAD = mod.AGE_HEADER + b"synthetic-ciphertext-not-valid-age" * 40
HASH = hashlib.sha256(PAYLOAD).hexdigest()
REMOTE = mod.REMOTE_DIR + "/" + NAME


def remote_stub(*args, timeout=40, output=None, max_bytes=None, payload=PAYLOAD, name=NAME, sha=HASH):
    if args == ("ls", "-1", mod.REMOTE_DIR):
        return ("grants-20261028.tar.gz.age\n" + name + "\n" + name + ".sha256\n").encode()
    if args == ("cat", REMOTE + ".sha256"):
        return f"{sha}  {REMOTE}\n".encode()
    if args == ("sha256sum", REMOTE):
        return f"{hashlib.sha256(payload).hexdigest()}  {REMOTE}\n".encode()
    if args == ("stat", "-c", "%s", REMOTE):
        return str(len(payload)).encode()
    if args == ("cat", REMOTE) and output is not None:
        output.write(payload)
        return b""
    raise AssertionError("unexpected remote request " + str(args))


class Names(unittest.TestCase):
    def test_valid_fresh_archive_selected(self):
        self.assertEqual(mod.latest_name((NAME + "\n").encode(), now=NOW), NAME)

    def test_concatenated_remote_name_rejected(self):
        with self.assertRaisesRegex(mod.BackupFailure, "invalid_archive_name"):
            mod.latest_name((NAME + NAME + "\n").encode(), now=NOW)

    def test_missing_or_duplicate_archive_rejected(self):
        for listing in (b"", (NAME + "\n" + NAME + "\n").encode()):
            with self.subTest(listing=listing), self.assertRaises(mod.BackupFailure):
                mod.latest_name(listing, now=NOW)

    def test_old_archive_refused(self):
        with self.assertRaisesRegex(mod.BackupFailure, "encrypted_archive_stale_or_future"):
            mod.latest_name((NAME + "\n").encode(), now=NOW + dt.timedelta(days=4))

    def test_future_archive_refused(self):
        with self.assertRaisesRegex(mod.BackupFailure, "encrypted_archive_stale_or_future"):
            mod.latest_name((NAME + "\n").encode(), now=NOW - dt.timedelta(days=1))


class Transfers(unittest.TestCase):
    def test_real_subprocess_stream_aborts_at_expected_byte_limit(self):
        # Exercise the actual streaming implementation, not the mocked remote().
        with patch.object(
            mod, "SSH",
            ("python3", "-c", "import sys; sys.stdout.buffer.write(b'X' * 1220000)"),
        ):
            out = io.BytesIO()
            with self.assertRaisesRegex(mod.BackupFailure, "remote_archive_exceeds_expected_size"):
                mod.remote("cat", "synthetic", timeout=10, output=out, max_bytes=122)
            self.assertLessEqual(len(out.getvalue()), 122)

    def test_real_subprocess_stream_accepts_exact_expected_length(self):
        with patch.object(
            mod, "SSH",
            ("python3", "-c", "import sys; sys.stdout.buffer.write(b'Y' * 122)"),
        ):
            out = io.BytesIO()
            mod.remote("cat", "synthetic", timeout=10, output=out, max_bytes=122)
            self.assertEqual(out.getvalue(), b'Y' * 122)

    def test_real_subprocess_control_stream_aborts_at_control_limit(self):
        with patch.object(
            mod, "SSH",
            ("python3", "-c", "import sys; sys.stdout.buffer.write(b'A' * 5000)"),
        ):
            with self.assertRaisesRegex(mod.BackupFailure, "remote_control_exceeds_limit"):
                mod.remote("ls", "-1", mod.REMOTE_DIR, timeout=10, max_bytes=256)

    def test_ancestor_destination_symlink_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            real = base / "real"
            real.mkdir(mode=0o700)
            link = base / "linked-parent"
            link.symlink_to(real)
            nested = link / "grants-encrypted"
            with patch.object(mod, "remote", remote_stub):
                with self.assertRaisesRegex(mod.BackupFailure, "unsafe_destination_symlink"):
                    mod.pull(destination=nested, now=NOW)

    def test_synthetic_ciphertext_published_with_verified_hash(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(mod, "remote", remote_stub):
            root = Path(tmp) / "out"
            result = mod.pull(destination=root, now=NOW)
            self.assertIn("TRANSFER_VERIFIED", result)
            self.assertIn("restore=unproven", result)
            out = root / NAME
            self.assertEqual(out.read_bytes(), PAYLOAD)
            self.assertEqual(out.stat().st_mode & 0o777, 0o600)
            self.assertEqual(root.stat().st_mode & 0o777, 0o700)
            self.assertEqual(len(list(root.iterdir())), 1)
            self.assertIn("OFFHOST_VERIFIED", mod.pull(destination=root, now=NOW))

    def test_remote_sidecar_mismatch_fails_before_transfer(self):
        def wrong(*a, **kw):
            return remote_stub(*a, **kw, sha="f" * 64)
        with tempfile.TemporaryDirectory() as tmp, patch.object(mod, "remote", wrong):
            root = Path(tmp) / "out"
            with self.assertRaisesRegex(mod.BackupFailure, "remote_sha256_mismatch"):
                mod.pull(destination=root, now=NOW)
            self.assertFalse(root.exists())

    def test_corrupt_existing_copy_never_overwritten(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(mod, "remote", remote_stub):
            root = Path(tmp) / "out"
            root.mkdir(mode=0o700)
            out = root / NAME
            out.write_bytes(b"bad-archive")
            with self.assertRaises(mod.BackupFailure):
                mod.pull(destination=root, now=NOW)
            self.assertEqual(out.read_bytes(), b"bad-archive")

    def test_matching_existing_archive_with_permissive_mode_refused(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(mod, "remote", remote_stub):
            root = Path(tmp) / "out"
            root.mkdir(mode=0o700)
            out = root / NAME
            out.write_bytes(PAYLOAD)
            out.chmod(0o644)
            with self.assertRaisesRegex(mod.BackupFailure, "encrypted_archive_permissions_too_broad"):
                mod.pull(destination=root, now=NOW)
            self.assertEqual(out.read_bytes(), PAYLOAD)
            self.assertEqual(out.stat().st_mode & 0o777, 0o644)

    def test_non_age_payload_rejected(self):
        fake = b"not-an-encrypted-payload" + b"x" * 1000
        with tempfile.TemporaryDirectory() as tmp:
            with patch.object(mod, "remote", lambda *a, **kw: remote_stub(*a, **kw, payload=fake, sha=hashlib.sha256(fake).hexdigest())):
                with self.assertRaisesRegex(mod.BackupFailure, "not_age_encrypted_archive"):
                    mod.pull(destination=Path(tmp) / "out", now=NOW)

    def test_destination_symlink_refused(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(mod, "remote", remote_stub):
            root = Path(tmp)
            (root / "target").mkdir()
            (root / "redirect").symlink_to(root / "target")
            with self.assertRaisesRegex(mod.BackupFailure, "unsafe_destination_symlink"):
                mod.pull(destination=root / "redirect", now=NOW)


class FreshnessRetentionAndAlerts(unittest.TestCase):
    def _seed_archives(self, root: Path, count: int) -> list[str]:
        root.mkdir(mode=0o700, exist_ok=True)
        names: list[str] = []
        base = dt.datetime(2026, 11, 1, 4, 0, tzinfo=dt.timezone.utc)
        for idx in range(count):
            stamp = (base + dt.timedelta(days=idx)).strftime("%Y%m%dT%H%M%SZ")
            fname = f"grants-runtime-{stamp}.tar.gz.age"
            target = root / fname
            target.write_bytes(PAYLOAD)
            target.chmod(0o600)
            names.append(fname)
        return names

    def test_check_local_freshness_passes_for_recent_archive_and_fails_when_stale(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "out"
            names = self._seed_archives(root, 2)
            latest_dt = dt.datetime(2026, 11, 2, 12, 0, tzinfo=dt.timezone.utc)
            res = mod.check_local_freshness(destination=root, max_age=dt.timedelta(hours=30), now=latest_dt)
            self.assertIn(f"GRANTS_ENCRYPTED_OFFHOST_FRESHNESS_PASS archive={names[-1]}", res)
            self.assertIn("restore=unproven", res)
            with self.assertRaisesRegex(mod.BackupFailure, "encrypted_archive_stale_or_future"):
                mod.check_local_freshness(
                    destination=root,
                    max_age=dt.timedelta(hours=30),
                    now=latest_dt + dt.timedelta(days=3),
                )

    def test_check_local_freshness_rejects_broad_directory_permissions(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "out"
            self._seed_archives(root, 1)
            root.chmod(0o755)
            with self.assertRaisesRegex(mod.BackupFailure, "destination_permissions_too_broad"):
                mod.check_local_freshness(
                    destination=root,
                    now=dt.datetime(2026, 11, 1, 6, 0, tzinfo=dt.timezone.utc),
                )

    def test_prune_local_archives_enforces_minimum_keep_and_dry_run_default(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "out"
            names = self._seed_archives(root, 9)
            with self.assertRaisesRegex(mod.BackupFailure, "retention_keep_below_minimum"):
                mod.prune_local_archives(destination=root, keep=6, apply=True)
            dry = mod.prune_local_archives(destination=root, keep=7, apply=False)
            self.assertEqual(dry, "GRANTS_ENCRYPTED_OFFHOST_RETENTION_DRYRUN keep=7 kept=7 candidates=2")
            self.assertEqual(len(list(root.iterdir())), 9)
            applied = mod.prune_local_archives(destination=root, keep=7, apply=True)
            self.assertEqual(applied, "GRANTS_ENCRYPTED_OFFHOST_RETENTION_PASS keep=7 kept=7 deleted=2")
            remaining = sorted(p.name for p in root.iterdir())
            self.assertEqual(remaining, names[2:])

    def test_main_delivers_redacted_alert_to_alert_sink_on_failure(self):
        alert_sink = Path(__file__).resolve().parents[1] / "scripts/ops/alert-sink.cjs"
        with tempfile.TemporaryDirectory() as tmp:
            jsonl = Path(tmp) / "alerts.jsonl"
            missing_dest = Path(tmp) / "missing"
            out = io.StringIO()
            err = io.StringIO()
            cmd = f"node {alert_sink} --jsonl {jsonl}"
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                rc = mod.main([
                    "--destination",
                    str(missing_dest),
                    "--check-local-freshness",
                    "--alert-command",
                    cmd,
                ])
            self.assertEqual(rc, 1)
            self.assertIn("GRANTS_ENCRYPTED_OFFHOST_FAIL reason=destination_missing", out.getvalue())
            self.assertIn("ALERT_DELIVERED", err.getvalue())
            lines = [json.loads(line) for line in jsonl.read_text(encoding="utf-8").splitlines() if line.strip()]
            self.assertEqual(len(lines), 1)
            self.assertEqual(lines[0]["event"], "offhost_backup_stale")
            self.assertEqual(lines[0]["known"], True)
            self.assertEqual(lines[0]["reason"], "destination_missing")

    def test_main_backward_compatible_zero_arg_pull(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(mod, "remote", remote_stub):
            dest = Path(tmp) / "out"
            orig_pull = mod.pull
            out = io.StringIO()
            with contextlib.redirect_stdout(out), patch.object(mod, "LOCAL_DIR", dest), patch.object(
                mod, "pull", side_effect=lambda destination=dest: orig_pull(destination=destination, now=NOW)
            ):
                rc = mod.main([])
            self.assertEqual(rc, 0)
            self.assertIn("GRANTS_ENCRYPTED_OFFHOST_TRANSFER_VERIFIED", out.getvalue())
            self.assertTrue((dest / NAME).is_file())


if __name__ == "__main__":
    unittest.main()
