#!/usr/bin/env bash
# Publicerar salesos-grants (och valfritt salesos-skalet) till GitHub.
#
# Usage:
#   GITHUB_TOKEN=github_pat_xxx ./scripts/publish-github.sh            # skapar + pushar salesos-grants
#   GITHUB_TOKEN=github_pat_xxx ./scripts/publish-github.sh --also-salesos  # skapar + pushar även salesos
#
# Krav på tokenen (fine-grained):
#   Repository access: All repositories
#   Permissions: Administration RW + Contents RW
#   (classic-token: scope "repo" räcker)
set -euo pipefail

OWNER="GuyverX2"
TOKEN="${GITHUB_TOKEN:?Set GITHUB_TOKEN=<github_pat_...>}"
ALSO_SALESOS="${1:-}"

api() { curl -s -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" "$@"; }

echo "== 1/4 Verifierar token =="
LOGIN=$(api https://api.github.com/user | python3 -c "import json,sys;print(json.load(sys.stdin).get('login',''))")
[ "$LOGIN" = "$OWNER" ] || { echo "Token tillhör '$LOGIN', förväntade '$OWNER'. Avbryter."; exit 1; }
echo "   OK: inloggad som $LOGIN"

create_repo() {
  local name="$1" desc="$2"
  echo "== Skapar $OWNER/$name =="
  local code
  code=$(api -o /dev/null -w "%{http_code}" -X POST https://api.github.com/user/repos -d "{\"name\":\"$name\",\"private\":true,\"description\":\"$desc\"}")
  if [ "$code" = "201" ]; then
    echo "   Skapat: https://github.com/$OWNER/$name (privat)"
  elif [ "$code" = "422" ]; then
    echo "   Finns redan – hoppar över"
  else
    echo "   FEL: HTTP $code vid skapande av $name (tokenen saknar troligen Administration RW)"; exit 1
  fi
}

push_repo() {
  local dir="$1" name="$2"
  echo "== Pushar $name (branch: main) =="
  git -C "$dir" remote remove origin >/dev/null 2>&1 || true
  git -C "$dir" remote add origin "https://github.com/$OWNER/$name.git"
  git -C "$dir" branch -M main
  git -C "$dir" push -u "https://x-access-token:${TOKEN}@github.com/$OWNER/$name.git" main 2>&1 | sed 's/x-access-token:[^@]*@/x-access-token:***@/'
  echo "   Pushad: https://github.com/$OWNER/$name"
}

create_repo "salesos-grants" "SalesOS Grants module - grant catalog, eligibility matching and application drafts for companies (SV/EN)"
push_repo "/home/user/salesos-grants" "salesos-grants"

if [ "$ALSO_SALESOS" = "--also-salesos" ]; then
  create_repo "salesos" "SalesOS - modular sales operating system. Moduler: @salesos/grants"
  push_repo "/home/user/salesos" "salesos"
fi

echo ""
echo "✅ Klart. Nästa steg:"
echo "   1. Verifiera: https://github.com/$OWNER/salesos-grants"
echo "   2. Återkalla tokenen: https://github.com/settings/tokens"
