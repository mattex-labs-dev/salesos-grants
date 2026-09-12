# Local Repository Inventory

Audit: Development Source, Reuse & Competitive Intelligence
Checked at: 2026-09-09 (UTC, sandbox)
Auditor: Arena.ai Agent Mode
Scope: Read-only inventory of every Git repository reachable from this workspace and from the configured GitHub account. No tracked file was modified by this audit.

## 1. Workspace

- Workspace root: `/home/user`
- Git repositories found: exactly **1** — `/home/user/salesos-grants`
- No other Git worktrees, repositories, archives, zip exports, patch files, checkpoint files or diff files were found inside the workspace.
- No `.env*` files are present.

## 2. Primary repository

```yaml
repo:
  local_path: /home/user/salesos-grants
  remote: https://github.com/GuyverX2/salesos-grants.git
  current_branch: arena/01a08877-salesos-grants
  head_sha: 6d77c8e813875f6fc5dbe063d85cc1f5182893c9
  upstream: none (local session branch, not tracked to a remote branch)
  dirty: false
  untracked: none
  ignored_content_present:
    - node_modules/  (created by this audit's `npm ci`; git-ignored)
    - lib/          (created by this audit's `npm run build`; git-ignored)
  worktrees: 1 (the main checkout)
  submodules: none
  shallow: false (was shallow; unshallowed during this audit with `git fetch --unshallow`)
  partial_clone: false
  sparse_checkout: false
  tags: none
  git_lfs: not installed / no tracked LFS files
  package_manager: npm
  language: TypeScript (strict, CommonJS/ES2022)
  runtime: Node >= 20.11 (nvmrc 22)
```

## 3. Local branch state

| Branch | HEAD | Upstream | vs origin/main | Local-only commits | Notes |
|---|---|---|---|---|---|
| `arena/01a08877-salesos-grants` (active) | `6d77c8e` | none | equals `origin/main` | 0 bytes of unique work | Fixed Arena session branch; not pushed; no risk because it is byte-identical to `origin/main`. |
| `main` | `6d77c8e` | `origin/main` | equal | none | Local mirror of remote default branch. |

## 4. Git history / clone type

- Initially a **shallow** clone (1 commit). Unshallowed with `git fetch --unshallow origin`; now full history: **113 commits**.
- Fetch refspec was originally limited to `+refs/heads/main:refs/remotes/origin/main`; all remote heads were subsequently fetched with `git fetch origin '+refs/heads/*:refs/remotes/origin/*' --prune` so the remote branch inventory below is complete.
- No Git tags and no GitHub releases exist.

## 5. Remote repository state

- Remote: `https://github.com/GuyverX2/salesos-grants.git`
- Default branch: `main` at `6d77c8e`
- `gh` authenticated as `arena-ai-coding-agent[bot]`, integration scope cannot read branch protection (`GET /repos/.../branches/main/protection` → HTTP 403 / integration).

### Remote branches (all confirmed via `git ls-remote --heads`)

| Remote branch | HEAD | Merge-base vs `main` | Ahead/Behind | Contains-unique-work? | Classification |
|---|---|---|---|---|---|
| `origin/main` | `6d77c8e` | — | 0/0 | baseline | LIVE default branch |
| `origin/arena/01a06ff0-salesos-grants` | `10d973d` | ancestor of `main` | 0/103 | no — fully contained | STALE merged history (PR #2) |
| `origin/arena/01a071b9-salesos-grants` | `0f83571` | `56a7476` | 4/71 | 4 governance/CI commits, no product files | STALE superseded branch (PR #3) |
| `origin/arena/01a073a4-salesos-grants` | `42715b2` | ancestor of `main` | 0/59 | no | STALE merged history (PR #6) |
| `origin/arena/01a0744e-salesos-grants` | `f5a1af6` | ancestor of `main` | 0/23 | no | STALE merged history (PR #4) |
| `origin/arena/01a078e3-salesos-grants` | `9e586db` | ancestor of `main` | 0/52 | no | STALE merged history (PR #7) |
| `origin/arena/01a07be0-salesos-grants` | `dd2599c` | `2dc7f37` | 2/9 | **yes** — `docs/design/t024-nordic-first-batch-fact-pack.md` not on `main`; also stale docs/status deltas | STALE / orphaned doc candidate |
| `origin/arena/01a07be7-salesos-grants` | `40f9c06` | `a84cd6e` | 1/22 | **yes** — old `test/nordic-model.test.mjs` + competing flat-`*Local` profile model; PR #10 closed without merging | DO NOT MERGE / DO_NOT_REUSE |
| `origin/arena/01a07d4b-salesos-grants` | `e6babb3` | ancestor of `main` | 0/5 | no | STALE merged history (PR #9) |
| `origin/arena/01a0817e-salesos-grants` | `ced9561` | ancestor of `main` | 0/1 | no | STALE merged history (PR #11) |

## 6. Git-hosting metadata (GitHub)

- Repos in the account/org: **1** (`GuyverX2/salesos-grants`, private).
- Open PRs: **0**. Merged/closed PRs: #1–#11 (all workflow history is intact on `main`).
- Open issues: **0**.
- Releases/tags: **none**.
- CI runs: all recent `GitHub Actions` runs fail at job-launch with `steps: []`; this matches documented blocker **BL-014**, not a code failure. Local evidence: `npm test` → **141 pass / 0 fail / 0 todo** plus 1 smoke marker (22 grants) under UTC, Europe/Stockholm and Pacific/Auckland.
- Branch protection / required checks: cannot be verified from this integration (403). Only Human/admin can finalise HD-004 / BL-003 / BL-014.

## 7. Flags affecting development or history analysis

| Flag | State | Impact |
|---|---|---|
| `SHALLOW_CLONE` | was true at audit start | No longer: full history fetched. |
| `MISSING_SUBMODULE` | none | n/a |
| `MISSING_LFS` | none | n/a |
| `PARTIAL_CLONE` | false | n/a |
| `SPARSE_CONTENT` | false | n/a |
| `MISSING_REMOTE_REF` | none | all known remote heads fetched. |
| `REMOTE_ONLY_DOC` | `docs/design/t024-nordic-first-batch-fact-pack.md` exists only on `origin/arena/01a07be0-salesos-grants` | P2 candidate to archive onto `main` or into source metadata before any branch cleanup. |
```
