# BRANCH AND MERGE PLAN — `salesos-grants`

**Evidence:** `git ls-remote --heads origin`, `git rev-list --count origin/main..origin/<b>`, `git diff --name-status origin/main origin/<b> --diff-filter=A`, `git log -1 origin/<b>`.
Retrieved 2026-10-29. `main` @ `5fa6d1f5f33c94a592608388ec24aeff417a9052`.

## 1. Method note — why "unmerged" is misleading here

`git merge-base --is-ancestor origin/<branch> origin/main` returns **false for every non-main branch**, including branches whose PRs are verifiably MERGED. Cause: this repository merges by **squash**, which rewrites commit identity, so merged work never becomes a literal ancestor.

Therefore the only reliable test for "does this branch still hold work we need?" is a **content diff**:

```
git diff --name-status origin/main origin/<branch> --diff-filter=A   # files that exist only on the branch
```

An earlier register entry (BL-017) records a real near-miss in this repo: a stale pre-reset branch that reported `CONFLICTING` and would have deleted 14 files / ~2 078 lines from `main` if merged. **That is why ancestry and "mergeable" status must never be used alone here.**

## 2. Full branch inventory (16 refs incl. `main`)

| Branch | Ahead | Unique files vs `main` | Last commit | Disposition |
|---|---|---|---|---|
| `main` | — | — | 2026-10-28 MatteX | **Protected target.** No direct pushes. |
| `feat/official-grants-sources` | 3 | **6** (importer scripts, 2 docs, 1 test) | 2026-10-29 MatteX | **ACTIVE — owned by PR #12.** Nobody else may touch it. |
| `arena/01a0f67b-salesos-grants` | 198 | **1** (`docs/PRODUCTION-TODO.md`) | 2026-10-02 GuyverX2 | **HARVEST then delete.** |
| `arena/01a0c162-salesos-grants` | 150 | 0 | 2026-09-21 GuyverX2 | Archive + delete |
| `arena/01a0d02d-salesos-grants` | 170 | 0 | 2026-09-24 GuyverX2 | Archive + delete |
| `arena/01a0da4a-salesos-grants` | 173 | 0 | 2026-09-26 GuyverX2 | Archive + delete |
| `arena/01a0e261-salesos-grants` | 190 | 0 | 2026-09-28 arena | Archive + delete |
| `arena/01a0e8cf-salesos-grants` | 193 | 0 | 2026-09-28 GuyverX2 | Archive + delete |
| `arena/1b208969-salesos-grants` | 195 | 0 | 2026-10-11 Mattex-lab | Archive + delete (PR #1 merged) |
| `arena/grants-completion` | 1 | 0 | 2026-09-23 Arena Agent | Archive + delete — **pre-reset snapshot, never merge** |
| `codex/G3-GRANTS-PRODUCT-AI-ADAPTER` | 196 | 0 | 2026-10-05 Mattias Liljenmalm | Archive + delete (content on `main`) |
| `docs/ip-rights-owner-20261025` | 211 | 0 | 2026-10-25 Mattex-lab | Archive + delete (PR #10 merged) |
| `fix/grants-atomic-snapshot-20261022` | 204 | 0 | 2026-10-22 | Archive + delete (PR #5 merged) |
| `fix/grants-offhost-archive-audit-20261023` | 206 | 0 | 2026-10-23 | Archive + delete (PR #7 merged) |
| `fix/grants-runtime-restore-gate-20261022` | 202 | 0 | 2026-10-22 | Archive + delete (PR #4 merged) |
| `fix/grants-standalone-optional-salesos-20261021` | 198 | 0 | 2026-10-21 | Archive + delete (PR #2 merged) |

**Result: 14 of 15 non-main branches hold zero unique files. Exactly one branch (`feat/official-grants-sources`) holds live work.**

## 2b. EXECUTED — 2026-10-29 (`G-T13`)

The retirement below was carried out after the audit, on `main` @ `68d666d`.
Every branch was re-verified against the **current** `main` immediately before
deletion (not against the audit snapshot), then archive-tagged, then the tag was
confirmed present on the remote, and only then was the branch deleted.

**Result: 16 refs → 3.**

| Remaining ref | Why it stays |
|---|---|
| `main` | The protected target |
| `feat/official-grants-sources` | **Open PR #12, author-owned.** Untouched. |
| `arena/5d56a70e-salesos-grants` | The session branch that did this work |

| Retired | Archive tag |
|---|---|
| 15 branches, all squash-merged or superseded | `archive/<branch with slashes → underscores>-20261029` |

The one branch with unique content, `arena/01a0f67b-salesos-grants`
(`docs/PRODUCTION-TODO.md`, 2026-10-02), was **harvested byte-identically**
(verified by SHA-256, `1f3bfeeb…`) to
`reports/ecosystem-audit-2026-10-29/harvested/PRODUCTION-TODO-from-arena-01a0f67b.md`
with a provenance header mapping each of its sections to its current authority,
and only then retired.

Recovery is therefore always available:

```bash
git fetch origin 'refs/tags/archive/*:refs/tags/archive/*'
git show archive/arena_01a0f67b-salesos-grants-20261029:docs/PRODUCTION-TODO.md
```

No force-push, no history rewrite, no rebase, and no work was lost: 14 of the 15
branches held zero files that were not already in `main`.

## 3. Active-agent ownership map (do not violate)

| Owner | Branch | Rule |
|---|---|---|
| Arena (PR #12 author, MatteX) | `feat/official-grants-sources` | **Off-limits** to every other agent until PR #12 closes. |
| Human | `main` merge gate, secrets, production deploy | No agent merges to `main` without human approval (AGENTS.md §1). |
| This audit session | `arena/445c46b3-salesos-grants` (reports only) | Writes only under `reports/`. No product code, no branch deletion, no force-push. |

## 4. Safe deletion procedure (execute only with human approval)

```bash
# 1. Re-confirm zero unique content (never trust this document alone)
git fetch origin '+refs/heads/*:refs/remotes/origin/*'
git diff --name-status origin/main origin/<branch> --diff-filter=A   # must be empty

# 2. Capture an archive ref so nothing is unrecoverable
git tag archive/<branch>-20261029 origin/<branch>
git push origin archive/<branch>-20261029

# 3. Delete only the remote branch (no force ops anywhere)
git push origin --delete <branch>

# 4. Only after step 3 is confirmed, optionally drop the archive tag
```

**Prohibited:** `git reset --hard`, `git push --force`, `git rebase` onto/from `main`, deleting `main`, deleting `.git`, deleting `feat/official-grants-sources`, merging any archived branch.

**Impact of deletion:** none on build, test or deployment — the content is already in `main`. Benefit: removes 14 decoys that make "which branch is real?" ambiguous for every future agent, and removes the temptation that produced incident BL-017.

## 5. Merge integrity rules going forward

1. A branch is mergeable **only** if `git diff --name-status origin/main <branch> --diff-filter=D` is empty (it deletes nothing from `main`).
2. Record the CI run id on the PR before merge — PR #11 shows a merge 91 s after a CI failure is possible when checks are not required.
3. Prefer squash-merge for single-purpose branches (keeps the diff reviewable) but **always** record the merge SHA in `BLOCKERS.md`/`docs/STATUS.md` so the "unmerged by ancestry" artifact does not re-trigger a false blocker.
4. Never create a branch from a pre-reset reference.
