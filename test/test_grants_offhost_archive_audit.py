"""No plaintext extraction: validate filename and legacy tar audit."""
from __future__ import annotations

import importlib.util
import io
import tarfile
import tempfile
import unittest
from pathlib import Path

P = Path(__file__).resolve().parents[1] / "scripts/ops/audit-grants-runtime-archive.py"
spec = importlib.util.spec_from_file_location("grants_audit", P)
assert spec and spec.loader
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)
NAME = "grants-runtime-20261023T043204Z.tar.gz"


def archive(root: Path, members: list[tuple[str, bytes | None]]) -> Path:
    path = root / NAME
    with tarfile.open(path, "w:gz") as out:
        for name, data in members:
            info = tarfile.TarInfo(name)
            if data is None:
                info.type = tarfile.DIRTYPE
            else:
                info.size = len(data)
            out.addfile(info, None if data is None else io.BytesIO(data))
    return path


class Listing(unittest.TestCase):
    def test_two_null_separated_names(self):
        names = [NAME, "grants-runtime-20261022T043204Z.tar.gz"]
        self.assertEqual(audit.parse_archive_listing(b"\0".join(x.encode() for x in names) + b"\0"), names)

    def test_concatenation_rejected(self):
        with self.assertRaises(ValueError):
            audit.parse_archive_listing(
                b"grants-runtime-20261021T150828Z.tar.gzgrants-runtime-20261022T043204Z.tar.gz\0"
            )

    def test_missing_terminator_rejected(self):
        with self.assertRaises(ValueError):
            audit.parse_archive_listing(NAME.encode())

    def test_duplicate_entries_rejected(self):
        with self.assertRaises(ValueError):
            audit.parse_archive_listing(NAME.encode() + b"\0" + NAME.encode() + b"\0")

    def test_path_traversal_rejected(self):
        with self.assertRaises(ValueError):
            audit.parse_archive_listing(b"../runtime.tar.gz\0")


class TarAudit(unittest.TestCase):
    def test_directory_only_is_not_proof(self):
        with tempfile.TemporaryDirectory() as base:
            p = archive(Path(base), [("runtime/", None)])
            self.assertEqual(audit.audit_archive(p), "EMPTY_OR_NONSTATE_ARCHIVE_NOT_RESTORABLE_AS_POPULATED_STATE")
            self.assertEqual(audit.main([str(p)]), 1)

    def test_valid_state_is_not_authenticated_restore(self):
        with tempfile.TemporaryDirectory() as base:
            p = archive(Path(base), [("runtime/", None), ("runtime/state.json", b'{"valid":true}')])
            self.assertEqual(audit.audit_archive(p), "STATE_FILE_PRESENT_CONTENT_UNVERIFIED")
            self.assertEqual(audit.main([str(p)]), 1)

    def test_symlink_member_fails_closed(self):
        with tempfile.TemporaryDirectory() as base:
            p = archive(Path(base), [("runtime/", None)])
            with tarfile.open(p, "w:gz") as out:
                info = tarfile.TarInfo("runtime/state.json")
                info.type = tarfile.SYMTYPE
                info.linkname = "/etc/passwd"
                out.addfile(info)
            with self.assertRaises(ValueError):
                audit.audit_archive(p)

    def test_outside_runtime_member_fails(self):
        with tempfile.TemporaryDirectory() as base:
            p = archive(Path(base), [("../outside", b"x")])
            with self.assertRaises(ValueError):
                audit.audit_archive(p)

    def test_duplicate_member_fails(self):
        with tempfile.TemporaryDirectory() as base:
            p = archive(Path(base), [("runtime/state.json", b"a"), ("runtime/state.json", b"b")])
            with self.assertRaises(ValueError):
                audit.audit_archive(p)


if __name__ == "__main__":
    unittest.main()
