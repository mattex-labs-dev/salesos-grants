"""Synthetic, offline tests for the staged encrypted Grants off-host transfer."""

import datetime as dt
import hashlib
import io
import importlib.util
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


if __name__ == "__main__":
    unittest.main()
