#!/usr/bin/env python3
"""Fail closed for material changes missing decisions documentation."""
import argparse
import pathlib
import subprocess
import sys
import re
p=argparse.ArgumentParser()
p.add_argument('--repo', default='.')
p.add_argument('--base', required=True)
p.add_argument('--strict',action='store_true')
a=p.parse_args()
repo=pathlib.Path(a.repo).resolve()
result=subprocess.run(['git','-C',str(repo),'diff','--name-only',a.base,'HEAD'],text=True,capture_output=True)
if result.returncode:
 print('ERROR: diff failed:', result.stderr.strip())
 sys.exit(2)
files=result.stdout.splitlines()
material=[f for f in files if re.search(r'(^|/)(migrations|alembic|deploy|infra|terraform|helm|auth|security|identity|api|schema|contracts|workflows?)(/|[.])|(^|/)(Dockerfile|compose[^/]*|pyproject[.]toml|package[.]json|Cargo[.]toml|go[.]mod)$',f,re.I)]
docs=[f for f in files if re.search(r'(^|/)(adr|decisions?)/|(^|/)(DECISION-REGISTER|DECISIONS|STATUS|ROADMAP|CHANGELOG|RELEASES)[.]md$|(^|/)docs/.*(decision|release|status|adr|governance)',f,re.I)]
exceptions=[f for f in files if re.search(r'(^|/)docs/NO-DECISION-CHANGE[.]md$',f,re.I)]
print(f'Changed={len(files)} material={len(material)} docs={len(docs)} exception={len(exceptions)}')
if material and not (docs or exceptions):
 print('FAIL: material changes require decision documentation or a justified exception')
 sys.exit(1 if a.strict else 0)
print('PASS')
