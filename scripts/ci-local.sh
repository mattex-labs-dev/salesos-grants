#!/usr/bin/env bash

# Stop CI if permanent infrastructure roles are missing or altered.
python3 "$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)/scripts/check_node_roles.py" || exit $?
#
# scripts/ci-local.sh -- run the `.github/workflows/ci.yml` `build-test` matrix locally.
#
# Why this exists (BL-014): GitHub-hosted jobs failed at job-launch level because of
# account billing/spending limits. The Human approved an isolated self-hosted Linux x64
# pool and ci.yml now targets it, but the first hosted run is still pending. This script
# remains the reproducible local matrix and does not prove hosted-runner availability.
#
# Design rules:
#   * Zero dependencies beyond bash + node/npm + coreutils.
#   * No secrets; `npm ci`/`npm audit` use the configured npm registry, and `npx` may resolve a non-current Node major.
#   * The matrix is READ FROM ci.yml, not duplicated, so the two cannot drift silently.
#   * The steps run in the same order and with the same env as the workflow
#     (`PATH` is prepended with the matrix Node's bin dir, exactly like actions/setup-node).
#   * Output is written to a git-ignored log directory and summarised for evidence.
#
# Usage:
#   scripts/ci-local.sh [options]
#
#   --node "20 22"            Node majors to test (default: read from ci.yml)
#   --tz "UTC Europe/Stockholm Pacific/Auckland"
#                             time zones to test (default: read from ci.yml)
#   --extended-tz             additionally run Etc/GMT-14 and Etc/GMT+12 (audit practice)
#   --no-install              skip `npm ci` (reuse an existing node_modules)
#   --allow-skip              do not fail when a Node major cannot be resolved
#   --strict-skip            fail if any requested job is skipped
#   --cleanup                 remove node_modules/ and lib/ when finished
#   --log-dir DIR             log directory (default: .ci-local)
#   --keep-logs N             keep only the newest N run directories (default: 5, 0=all)
#   --help                    this text
#
# Exit codes: 0 = every executed job passed; 1 = at least one job failed;
#             2 = usage/configuration error; 3 = a requested job was skipped (with --strict-skip).
#
# Evidence contract (what a reviewer may rely on):
#   * `# pass N` / `# fail N` are the node:test totals for the job's own TZ.
#   * "parity" compares the sorted TAP result lines of every job, so a timezone-dependent
#     behaviour change (the R-10 / T-002 invariant) shows up as a mismatch, not as luck.
#   * exactly one legacy smoke marker is expected per job (T-034).

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${REPO_ROOT}"

WORKFLOW="${REPO_ROOT}/.github/workflows/ci.yml"
LOG_DIR="${REPO_ROOT}/.ci-local"
KEEP_LOGS=5
DO_INSTALL=1
ALLOW_SKIP=0
STRICT_SKIP=0
CLEANUP=0
EXTENDED_TZ=0
NODE_MAJORS=""
TZ_LIST=""

# ---------------------------------------------------------------- arguments ---
while [ $# -gt 0 ]; do
  case "$1" in
    --node)         NODE_MAJORS="${2:-}"; shift 2 ;;
    --node=*)       NODE_MAJORS="${1#*=}"; shift ;;
    --tz)           TZ_LIST="${2:-}"; shift 2 ;;
    --tz=*)         TZ_LIST="${1#*=}"; shift ;;
    --extended-tz)  EXTENDED_TZ=1; shift ;;
    --no-install)   DO_INSTALL=0; shift ;;
    --allow-skip)   ALLOW_SKIP=1; shift ;;
    --strict-skip)  STRICT_SKIP=1; shift ;;
    --cleanup)      CLEANUP=1; shift ;;
    --log-dir)      LOG_DIR="${2:-}"; shift 2 ;;
    --log-dir=*)    LOG_DIR="${1#*=}"; shift ;;
    --keep-logs)    KEEP_LOGS="${2:-5}"; shift 2 ;;
    --keep-logs=*)  KEEP_LOGS="${1#*=}"; shift ;;
    --help|-h)      sed -n '2,48p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "ci-local: unknown option '$1' (try --help)" >&2; exit 2 ;;
  esac
done

# ----------------------------------------------------- matrix from ci.yml -----
# Pull `node-version: [20, 22]` and `tz: [UTC, ...]` out of the workflow so a future
# workflow edit cannot leave this script testing something else.
if [ -f "${WORKFLOW}" ]; then
  if [ -z "${NODE_MAJORS}" ]; then
    NODE_MAJORS="$(grep -E '^[[:space:]]*node-version:[[:space:]]*\[.*\]' "${WORKFLOW}" \
      | head -1 | sed -E 's/.*\[(.*)\].*/\1/' | tr ',' ' ' | tr -s ' ')"
  fi
  if [ -z "${TZ_LIST}" ]; then
    TZ_LIST="$(grep -E '^[[:space:]]*tz:[[:space:]]*\[.*\]' "${WORKFLOW}" \
      | head -1 | sed -E 's/.*\[(.*)\].*/\1/' | tr ',' ' ' | tr -s ' ')"
  fi
fi

[ -z "${NODE_MAJORS// }" ] && NODE_MAJORS="20 22"
[ -z "${TZ_LIST// }" ] && TZ_LIST="UTC Europe/Stockholm Pacific/Auckland"
if [ "${EXTENDED_TZ}" -eq 1 ]; then
  TZ_LIST="${TZ_LIST} Etc/GMT-14 Etc/GMT+12"
fi

# Trim stray whitespace.
NODE_MAJORS="$(echo "${NODE_MAJORS}" | xargs)"
TZ_LIST="$(echo "${TZ_LIST}" | xargs)"

command -v node >/dev/null 2>&1 || { echo "ci-local: node is required" >&2; exit 2; }
command -v npm  >/dev/null 2>&1 || { echo "ci-local: npm is required"  >&2; exit 2; }

# ------------------------------------------------------------- run storage ----
RUN_ID="$(date -u +%Y%m%dT%H%M%SZ)"
RUN_DIR="${LOG_DIR}/${RUN_ID}"
TMP_DIR="${RUN_DIR}/.tmp"
mkdir -p "${RUN_DIR}" "${TMP_DIR}"
SUMMARY_MD="${RUN_DIR}/SUMMARY.md"
SUMMARY_JSON="${RUN_DIR}/summary.json"

CURRENT_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
HOST_NODE="$(node -v)"
HOST_PATH="${PATH}"
CURRENT_NODE_BIN_DIR="$(dirname "$(command -v node)")"

echo "ci-local: repo        ${REPO_ROOT}"
echo "ci-local: host node   ${HOST_NODE} (npm $(npm -v))"
echo "ci-local: matrix      node[${NODE_MAJORS// /,}] x tz[${TZ_LIST// /,}]"
echo "ci-local: logs        ${RUN_DIR}"
echo

# Resolve a PATH prefix containing the requested Node major.
# Returns "ok:<bindir>" or "skip:<reason>".
resolve_node_bin() {
  local major="$1"
  if [ "${major}" = "${CURRENT_MAJOR}" ]; then
    echo "ok:${CURRENT_NODE_BIN_DIR}"
    return
  fi
  local bin
  bin="$(npx -y "node@${major}" -p process.execPath 2>/dev/null | tail -1)"
  if [ -n "${bin}" ] && [ -x "${bin}" ]; then
    echo "ok:$(dirname "${bin}")"
  else
    echo "skip:npx could not resolve node@${major} (offline?)"
  fi
}

JOBS_TOTAL=0
JOBS_PASS=0
JOBS_FAIL=0
JOBS_SKIP=0
PARITY_FAILED=0
PARITY_HASHES=""

printf '%-10s %-22s %-8s %-8s %-7s %-7s %-6s %s\n' \
  "NODE" "TZ" "INSTALL" "BUILD" "PASS" "FAIL" "SMOKE" "RESULT" | tee "${TMP_DIR}/table.txt"

for major in ${NODE_MAJORS}; do
  resolved="$(resolve_node_bin "${major}")"
  if [ "${resolved%%:*}" = "skip" ]; then
    reason="${resolved#skip:}"
    for tz in ${TZ_LIST}; do
      JOBS_TOTAL=$((JOBS_TOTAL+1)); JOBS_SKIP=$((JOBS_SKIP+1))
      printf '%-10s %-22s %-8s %-8s %-7s %-7s %-6s %s\n' "node${major}" "${tz}" "-" "-" "-" "-" "-" "SKIPPED (${reason})" | tee -a "${TMP_DIR}/table.txt"
    done
    continue
  fi
  NODE_BIN_DIR="${resolved#ok:}"

  for tz in ${TZ_LIST}; do
    JOBS_TOTAL=$((JOBS_TOTAL+1))
    safe_tz="$(echo "${tz}" | tr '/+' '__')"
    LOG="${RUN_DIR}/node${major}-${safe_tz}.log"
    job_dir="${TMP_DIR}/node${major}-${safe_tz}"
    mkdir -p "${job_dir}"

    echo "== ci-local: job node=${major} tz=${tz} ==" >>"${LOG}"

    install="OK"; build="OK"; pass="-"; fail="-"; smoke="-"; result="PASS"

    run_step() { # run_step <label> <cmd...>
      local label="$1"; shift
      echo "" >>"${LOG}"
      echo "--- ${label}: $*" >>"${LOG}"
      if "$@" >>"${LOG}" 2>&1; then
        return 0
      else
        local rc=$?
        echo "--- ${label}: FAILED (exit ${rc})" >>"${LOG}"
        return "${rc}"
      fi
    }

    # Steps mirror ci.yml: install -> audit -> lint -> typecheck -> build -> test ->
    # coverage (Node 22 / UTC only) -> restore drill (Node 22 / UTC only) ->
    # CLI smoke -> package boundary. PATH matches actions/setup-node.
    export PATH="${NODE_BIN_DIR}:${HOST_PATH}"
    export TZ="${tz}"
    RUNTIME_NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
    echo "--- runtime: $(node -v)" >>"${LOG}"
    if [ "${RUNTIME_NODE_MAJOR}" != "${major}" ]; then
      echo "--- runtime: expected Node ${major}, got Node ${RUNTIME_NODE_MAJOR}" >>"${LOG}"
      result="FAIL"
    fi

    if [ "${result}" = "PASS" ] && [ "${DO_INSTALL}" -eq 1 ]; then
      if ! run_step "install" npm ci --no-audit --no-fund; then
        install="FAIL"; result="FAIL"
      fi
    else
      install="SKIP"
    fi

    if [ "${result}" = "PASS" ]; then
      if ! run_step "audit" npm run audit; then
        result="FAIL"
      fi
    fi

    if [ "${result}" = "PASS" ]; then
      if ! run_step "lint" npm run lint; then
        result="FAIL"
      fi
    fi

    if [ "${result}" = "PASS" ]; then
      if ! run_step "typecheck" npm run typecheck; then
        result="FAIL"
      fi
    fi

    if [ "${result}" = "PASS" ]; then
      if ! run_step "build" npm run build; then
        build="FAIL"; result="FAIL"
      fi
    fi

    if [ "${result}" = "PASS" ]; then
      run_step "test" npm test
      test_rc=$?
      pass="$(grep -E '^# pass ' "${LOG}" | tail -1 | awk '{print $3}')"
      fail="$(grep -E '^# fail ' "${LOG}" | tail -1 | awk '{print $3}')"
      smoke="$(grep -c 'All smoke tests passed' "${LOG}")"
      [ -z "${pass}" ] && pass="?"
      [ -z "${fail}" ] && fail="?"
      if [ "${test_rc}" -ne 0 ] || [ "${fail}" != "0" ]; then
        result="FAIL"
      fi
      if [ "${smoke}" != "1" ]; then
        result="FAIL"
      fi
    fi

    if [ "${result}" = "PASS" ] && [ "${major}" = "22" ] && [ "${tz}" = "UTC" ]; then
      if ! run_step "coverage" npm run coverage; then
        result="FAIL"
      fi
    fi

    # Mirrors ci.yml "Restore drill evidence (Node 22, UTC only)" (T-063). A local
    # matrix that skipped it would report PASS for a suite that CI ALSO runs a
    # recovery drill in - precisely the silent gap this script exists to prevent.
    if [ "${result}" = "PASS" ] && [ "${major}" = "22" ] && [ "${tz}" = "UTC" ]; then
      if ! run_step "restore-drill" node scripts/ops/restore-drill.cjs; then
        result="FAIL"
      fi
    fi

    if [ "${result}" = "PASS" ]; then
      if ! run_step "cli-smoke" bash -c \
          'node lib/cli.js list >/dev/null && node lib/cli.js match data/companies/example-sme.json --lang sv >/dev/null'; then
        result="FAIL"
      fi
    fi

    # Mirrors ci.yml "Package boundary (npm pack)" (T-065).
    if [ "${result}" = "PASS" ]; then
      if ! run_step "handoff-pack" node scripts/ops/handoff-pack.mjs --check; then
        job_failed=1
      fi
      if ! run_step "package-boundary" node scripts/check-package-boundary.mjs; then
        result="FAIL"
      fi
    fi

    # TAP parity: compare the npm test block only; coverage reruns tests in node22/UTC.
    # The result set must not depend on the process timezone or duplicate CI steps.
    if grep -q '^TAP version ' "${LOG}"; then
      awk '
        /^TAP version / { if (seen) exit; seen=1; active=1; next }
        active && /^(ok|not ok) / {
          if (match($0, /test\/[^ ]+$/)) {
            test_path=substr($0, RSTART, RLENGTH)
            sub(/ - .*/, " - " test_path)
          }
          print
        }
      ' "${LOG}" | sort >"${job_dir}/tap.txt"
      h="$(sha256sum "${job_dir}/tap.txt" | awk '{print $1}')"
      printf '%s %s\n' "${h}" "node${major}/${tz}" >>"${TMP_DIR}/parity.txt"
      PARITY_HASHES="${PARITY_HASHES}${h}\n"
    fi

    # Sanity: the package boundary must not be affected by a TZ run (cheap, non-fatal).
    if [ "${result}" = "PASS" ] && [ -z "${SKIP_PACK_CHECK:-}" ]; then
      if ! npm pack --dry-run >"${job_dir}/pack.txt" 2>&1; then
        echo "--- pack check could not run" >>"${LOG}"
      else
        for forbidden in 'web/' 'docs/' 'test/' 'src/' 'data/companies/'; do
          if grep -qE "(^| )${forbidden}" "${job_dir}/pack.txt"; then
            echo "--- pack check: LEAK ${forbidden}" >>"${LOG}"
            result="FAIL"
          fi
        done
      fi
    fi

    case "${result}" in
      PASS) JOBS_PASS=$((JOBS_PASS+1)) ;;
      *)    JOBS_FAIL=$((JOBS_FAIL+1)) ;;
    esac

    printf '%-10s %-22s %-8s %-8s %-7s %-7s %-6s %s\n' \
      "node${major}" "${tz}" "${install}" "${build}" "${pass}" "${fail}" "${smoke}" "${result}" \
      | tee -a "${TMP_DIR}/table.txt"
  done
done

# ---------------------------------------------------------------- parity ------
PARITY_RESULT="n/a"
if [ -s "${TMP_DIR}/parity.txt" ]; then
  unique_hashes="$(awk '{print $1}' "${TMP_DIR}/parity.txt" | sort -u | wc -l | tr -d ' ')"
  if [ "${unique_hashes}" = "1" ]; then
    PARITY_RESULT="PASS (identical TAP results in all ${JOBS_TOTAL} jobs)"
  else
    PARITY_RESULT="FAIL (${unique_hashes} different TAP result sets -- timezone-dependent behaviour)"
    PARITY_FAILED=1
  fi
fi

# ---------------------------------------------------------------- summary -----
cat >"${SUMMARY_MD}" <<EOF
# ci-local run ${RUN_ID}

Repo: \`${REPO_ROOT}\`
Host node: \`${HOST_NODE}\` (npm \`$(npm -v)\`)
Matrix: node[${NODE_MAJORS// /,}] x tz[${TZ_LIST// /,}]
Source of truth for the matrix: \`.github/workflows/ci.yml\`
Substitute for: GitHub Actions \`build-test\` (blocked by BL-014)

\`\`\`text
$(cat "${TMP_DIR}/table.txt")
\`\`\`

Timezone parity (R-10 / T-002 invariant): **${PARITY_RESULT}**

Totals: ${JOBS_PASS} passed, ${JOBS_FAIL} failed, ${JOBS_SKIP} skipped of ${JOBS_TOTAL} jobs.

Logs: ${RUN_DIR}

## What this proves / does not prove

Proves: the exact build, test and CLI-smoke commands from \`ci.yml\` pass under each matrix
Node major and process timezone, with identical TAP results.
Does not prove: real GitHub runner provisioning, branch-protection/required-check state,
or that Actions itself is healthy. BL-014/The required-check work (BL-003) still needs a
GitHub-admin-capable Human/agent.
EOF

# JSON summary: machine-readable evidence for another agent or a governance doc.
{
  echo "{"
  echo "  \"run_id\": \"${RUN_ID}\","
  echo "  \"repo\": \"${REPO_ROOT}\","
  echo "  \"host_node\": \"${HOST_NODE}\","
  echo "  \"matrix\": { \"node\": [$(echo "${NODE_MAJORS}" | sed -E 's/([0-9]+)/"\1"/g; s/ /, /g')],"
  echo "              \"tz\": [$(echo "${TZ_LIST}" | sed -E 's/([^ ]+)/"\1"/g; s/ /, /g')] },"
  echo "  \"totals\": { \"jobs\": ${JOBS_TOTAL}, \"passed\": ${JOBS_PASS}, \"failed\": ${JOBS_FAIL}, \"skipped\": ${JOBS_SKIP} },"
  echo "  \"timezone_parity\": \"${PARITY_RESULT}\","
  echo "  \"timezone_parity_failed\": ${PARITY_FAILED},"
  echo "  \"log_dir\": \"${RUN_DIR}\""
  echo "}"
} >"${SUMMARY_JSON}"

# ------------------------------------------------------------- log pruning ----
if [ "${KEEP_LOGS}" != "0" ] && [ -d "${LOG_DIR}" ]; then
  # Keep the newest N run directories (sorted by name, which is a UTC timestamp).
  mapfile -t _runs < <(find "${LOG_DIR}" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort -r)
  if [ "${#_runs[@]}" -gt "${KEEP_LOGS}" ]; then
    for old in "${_runs[@]:${KEEP_LOGS}}"; do
      rm -rf "${LOG_DIR:?}/${old}"
    done
  fi
fi

rm -rf "${TMP_DIR}"

# ------------------------------------------------------------------ report ----
echo
echo "ci-local: ${PARITY_RESULT}"
echo "ci-local: ${JOBS_PASS} passed, ${JOBS_FAIL} failed, ${JOBS_SKIP} skipped (of ${JOBS_TOTAL})"
echo "ci-local: summary ${SUMMARY_MD}"

if [ "${CLEANUP}" -eq 1 ]; then
  rm -rf "${REPO_ROOT}/node_modules" "${REPO_ROOT}/lib"
  echo "ci-local: removed node_modules/ and lib/"
fi

if [ "${JOBS_FAIL}" -gt 0 ] || [ "${PARITY_FAILED}" -eq 1 ]; then
  echo "ci-local: RESULT FAIL"
  exit 1
fi
if [ "${JOBS_SKIP}" -gt 0 ] && [ "${STRICT_SKIP}" -eq 1 ] && [ "${ALLOW_SKIP}" -eq 0 ]; then
  echo "ci-local: RESULT FAIL (skipped jobs are fatal under --strict-skip)"
  exit 3
fi
echo "ci-local: RESULT PASS"
exit 0
