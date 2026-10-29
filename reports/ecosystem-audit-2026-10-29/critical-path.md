# CRITICAL PATH

## 1. The chain

```
G-T04  repair backup enumeration           1.0–1.5 ED
  ↓
G-T05  adopt encrypted snapshot format     0.5–1.0 ED
  ↓
G-T06  populated synthetic restore drill   1.0–1.5 ED
  ↓
G-T10  key escrow + restore-from-escrow    1.0     ED
  ↓
       ── NO-GO gate B1/B2/B6 cleared ──
  ↓
M4     release candidate                   2.0–2.5 ED
  ↓
M5     controlled rollout                  ~0.4 ED active + 1 ED observation
```

**Critical path length: ≈ 6.0–8.0 ED** (of which 3.5–5.0 ED is the recovery chain).

## 2. Why this is the critical path and not the container work

G-T08/G-T09 (container + HEL1 deploy) look more urgent because they read like "deployment", but they are **1.5–2.5 ED in parallel** and can proceed simultaneously. The recovery chain is critical for three reasons:

1. **Irreversibility.** Everything else is recoverable by redeploying a digest. A lost runtime with no restore path is not recoverable at all.
2. **No fallback exists today.** The off-host timer fails, the archives are directory-only, and no populated restore has ever been demonstrated. There is no partially-working recovery to lean on.
3. **It is a hard gate on the only value-creating step**: enabling writes.

## 3. Slack and float

| Task | Float | Note |
|---|---|---|
| G-T08 (container) | High | 2.5 ED of work against 6 ED of critical path — absorbs slippage |
| G-T09 (HEL1) | Medium | depends on G-T08; needs human window |
| G-T03 (required checks) | High | 0.5 ED, needs only a privileged identity |
| G-T11 (importer facts) | High | **not** on the GO path at all |
| G-T01/G-T02/G-T13 (register/branch hygiene) | High | trust improvements, zero gating |
| G-T04 | **ZERO** | entry point to the chain |
| G-T06 | **ZERO** | the single most evidence-critical step |
| G-T10 | **LOW** | key escrow can start in parallel with G-T06 but must finish before RC |

## 4. Fastest credible path to production GO

| Day-equivalent | Track A (critical) | Track B (parallel) | Track C (parallel, privileged) |
|---|---|---|---|
| 1 | G-T04 start | G-T08 image build in CI | G-T03 runner isolation review |
| 2 | G-T04 finish, G-T05 | G-T08 smoke + compose + digest | G-T03 required checks live |
| 3 | G-T06 drill | G-T09 DNS/cert prep | G-T01 register refresh |
| 4 | G-T06 finish, G-T10 escrow | G-T09 proxy + cutover smoke | G-T13 branch retirement |
| 5 | M4 RC: reproducible build, staging validation | rollback rehearsal | — |
| 6 | M5 rollout (writes stay OFF) | monitoring confirmation | — |
| 7 | Enable `runtimeWrites` **only if** all gates evidenced | | |

≈ **6–7 working days with three parallel tracks**; ≈ **9–11 days single-threaded**. Both figures assume a human is available for the HEL1 window, the admin identity and the scoped writes approval. Human availability is the dominant uncertainty — not engineering capacity.

## 5. What would extend the critical path

| Risk | Effect |
|---|---|
| HEL1 access not granted | +unbounded — G-T09 and the recovery drill cannot be validated in the real environment |
| No admin identity for repo settings | B4 stays open → no GO, regardless of everything else |
| Populated restore reveals a snapshot-format defect | +1–3 ED (back to G-T05) |
| Snapshot key escrow requires a second custodian not available | +1–5 ED (calendar-bound, two-person control) |
| Human fact-verification for PR #12 delayed | No effect on GO; blocks only M2 |

## 6. Deliberate non-optimisation

Do **not** compress the critical path by:
- Skipping G-T06 and "accepting the risk" — that is precisely the failure mode the master prompt forbids (no production safety inferred from isolated tests).
- Enabling writes early "to get real data for the drill" — that creates real customer data on an unproven recovery path.
- Merging PR #12 to reach a feature milestone — it is not on the path.
