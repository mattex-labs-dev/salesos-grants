#!/usr/bin/env python3
"""Fail-closed local guard for the permanent node-role decision.

Usage: python3 scripts/check_node_roles.py [repo-dir ...]
With no arguments checks the current repository. For a fleet check, pass
paths to checked-out repositories. Never reads credentials or calls networks.
"""
from __future__ import annotations
import argparse
from pathlib import Path
import sys

POLICY = Path("docs/governance/INFRA-ROLES-20261102-001.md")
ENTRY = Path("AGENTS.md")
REQUIRED = (
    "MATTEX", "DEVELOPMENT", "ZBOOK", "VERIFICATION",
    "HEL1", "LIVE", "MATTEX → ZBOOK → HEL1",
)
def check(root: Path) -> list[str]:
    errors: list[str] = []
    policy = root / POLICY
    agents = root / ENTRY
    if not policy.is_file():
        errors.append(f"{root}: missing {POLICY}")
    else:
        data = policy.read_text(encoding="utf-8")
        errors.extend(f"{root}: policy missing {term!r}" for term in REQUIRED if term not in data)
    if not agents.is_file():
        errors.append(f"{root}: missing {ENTRY}")
    elif POLICY.name not in agents.read_text(encoding="utf-8"):
        errors.append(f"{root}: {ENTRY} does not reference {POLICY.name}")
    return errors

def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("repositories", nargs="*", type=Path, default=[Path(".")])
    args = parser.parse_args()
    errors = [error for repo in args.repositories for error in check(repo.resolve())]
    for error in errors:
        print("FAIL:", error, file=sys.stderr)
    if errors:
        return 1
    print(f"PASS: node-role policy + AGENTS.md verified in {len(args.repositories)} repositories")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
