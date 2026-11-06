"""Isolated populated age restore drill; no HEL1, credentials, or customer data.

Uses an ephemeral SSH Ed25519 identity accepted by age. The mocked transport
reads real age ciphertext, while decryption and record validation run offline.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import importlib.util
import json
import shutil
import subprocess
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/ops/pull-grants-age-offhost.py"
spec = importlib.util.spec_from_file_location("grants_age_offhost_integration", SCRIPT)
assert spec is not None and spec.loader is not None
transport = importlib.util.module_from_spec(spec)
spec.loader.exec_module(transport)

STAMP = "20261106T043114Z"
NAME = f"grants-runtime-{STAMP}.tar.gz.age"
NOW = dt.datetime(2026, 11, 6, 12, 0, tzinfo=dt.timezone.utc)
SOURCE = f"{transport.REMOTE_DIR}/{NAME}"

SYNTHETIC_STATE = {
    "version": 1,
    "companies": [{"id": "fixture-company", "name": "Fixture AB", "country": "SE"}],
    "applications": [{
        "id": "fixture-app", "companyId": "fixture-company", "grantId": "fixture-grant",
        "status": "drafting", "lang": "sv",
        "createdAt": "2026-11-06T00:00:00.000Z",
        "updatedAt": "2026-11-06T00:00:00.000Z",
    }],
    "webhooks": [{
        "id": "fixture-hook", "url": "https://example.invalid/hook",
        "createdAt": "2026-11-06T00:00:00.000Z", "thresholdDays": 3,
    }],
    "dispatchLog": [{
        "key": "fixture-hook/fixture-grant", "hookId": "fixture-hook",
        "sentAt": "2026-11-06T00:00:00.000Z",
    }],
}


def run(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args, check=False, capture_output=True, text=True, timeout=30
    )


def make_age_fixture(root: Path) -> tuple[Path, Path, bytes]:
    identity = root / "ephemeral-identity"
    created = run(
        "ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(identity)
    )
    if created.returncode:
        raise AssertionError("could not create isolated synthetic age identity")
    runtime = root / "runtime"
    runtime.mkdir(mode=0o700)
    state_bytes = json.dumps(SYNTHETIC_STATE, separators=(",", ":")).encode()
    (runtime / "state.json").write_bytes(state_bytes)
    (runtime / "state.json").chmod(0o600)
    tar_path = root / "synthetic.tar.gz"
    with tarfile.open(tar_path, "w:gz") as archive:
        archive.add(runtime, arcname="runtime")
    encrypted = root / NAME
    result = run(
        "age", "-R", str(identity) + ".pub", "-o", str(encrypted), str(tar_path)
    )
    if result.returncode:
        raise AssertionError("could not encrypt synthetic Grants state with age")
    return identity, encrypted, state_bytes


def remote_fixture(payload: bytes):
    expected = hashlib.sha256(payload).hexdigest()

    def remote(*args: str, timeout=40, output=None, max_bytes=None):
        if args == ("ls", "-1", transport.REMOTE_DIR):
            return (NAME + "\n" + NAME + ".sha256\n").encode()
        if args == ("cat", SOURCE + ".sha256"):
            return f"{expected}  {SOURCE}\n".encode()
        if args == ("sha256sum", SOURCE):
            return f"{expected}  {SOURCE}\n".encode()
        if args == ("stat", "-c", "%s", SOURCE):
            return str(len(payload)).encode()
        if args == ("cat", SOURCE) and output is not None:
            if max_bytes != len(payload):
                raise AssertionError("transport must bound source bytes")
            output.write(payload)
            return b""
        raise AssertionError("unexpected remote operation")

    return remote


@unittest.skipUnless(
    shutil.which("age") and shutil.which("ssh-keygen"),
    "requires local age and ssh-keygen; never downloads dependencies",
)
class PopulatedAgeRecoveryDrill(unittest.TestCase):
    def test_encrypted_transport_and_populated_restore(self):
        with tempfile.TemporaryDirectory(prefix="grants-age-drill-") as directory:
            root = Path(directory)
            root.chmod(0o700)
            identity, ciphertext, source_state = make_age_fixture(root)
            payload = ciphertext.read_bytes()
            self.assertTrue(payload.startswith(transport.AGE_HEADER))
            self.assertNotIn(b"Fixture AB", payload)
            with patch.object(transport, "remote", remote_fixture(payload)):
                destination = root / "offhost"
                message = transport.pull(destination=destination, now=NOW)
                self.assertIn("TRANSFER_VERIFIED", message)
                self.assertIn("restore=unproven", message)
                copied = destination / NAME
                self.assertEqual(copied.read_bytes(), payload)
                self.assertEqual(copied.stat().st_mode & 0o777, 0o600)
                self.assertEqual(destination.stat().st_mode & 0o777, 0o700)
            recovered = root / "recovered.tar.gz"
            decrypted = run(
                "age", "-d", "-i", str(identity), "-o", str(recovered),
                str(copied),
            )
            self.assertEqual(decrypted.returncode, 0, "age decryption failed")
            with tarfile.open(recovered, "r:gz") as archive:
                members = archive.getmembers()
                self.assertTrue(all(
                    m.name == "runtime" or
                    (m.name.startswith("runtime/") and ".." not in Path(m.name).parts)
                    for m in members
                ))
                entry = archive.extractfile("runtime/state.json")
                self.assertIsNotNone(entry)
                state = entry.read()
            self.assertEqual(state, source_state)
            parsed = json.loads(state)
            self.assertEqual(
                tuple(len(parsed[key]) for key in (
                    "companies", "applications", "webhooks", "dispatchLog"
                )),
                (1, 1, 1, 1),
            )

    def test_wrong_identity_and_tampering_rejected(self):
        with tempfile.TemporaryDirectory(prefix="grants-age-negative-") as directory:
            root = Path(directory)
            root.chmod(0o700)
            identity, ciphertext, _state = make_age_fixture(root)
            wrong = root / "wrong-identity"
            self.assertEqual(
                run(
                    "ssh-keygen", "-q", "-t", "ed25519", "-N", "",
                    "-f", str(wrong),
                ).returncode,
                0,
            )
            self.assertNotEqual(
                run(
                    "age", "-d", "-i", str(wrong), "-o",
                    str(root / "wrong-output.tar.gz"), str(ciphertext),
                ).returncode,
                0,
            )
            raw = bytearray(ciphertext.read_bytes())
            raw[-1] ^= 1
            tampered = root / "tampered.age"
            tampered.write_bytes(raw)
            self.assertNotEqual(
                run(
                    "age", "-d", "-i", str(identity), "-o",
                    str(root / "tampered-output.tar.gz"), str(tampered),
                ).returncode,
                0,
            )


if __name__ == "__main__":
    unittest.main()
