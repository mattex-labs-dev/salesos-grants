# MASTER ROADMAP — one page

**Baseline:** `salesos-grants` @ `5fa6d1f`, 348/348 tests, CI 6/6 green, **NO-GO** on recovery/deployment.
**Path to GO:** 9–13.5 ED, 3 parallel tracks, zero new features.

```mermaid
gantt
    title salesos-grants → production GO (effort-based, not calendar)
    dateFormat X
    axisFormat %s
    section Critical (Track A)
    G-T04 backup enumeration repair      :crit, a1, 0, 1.5
    G-T05 encrypted snapshot format      :crit, a2, after a1, 1
    G-T06 populated restore drill        :crit, a3, after a2, 1.5
    G-T10 key escrow                     :crit, a4, after a3, 1
    section Delivery (Track B)
    G-T08 container build + smoke        :b1, 0, 2.5
    G-T09 HEL1 DNS/TLS/proxy/cutover     :b2, after b1, 2
    section Governance (Track C)
    G-T03 required checks + isolation    :c1, 0, 0.7
    G-T01/G-T02 register refresh         :c2, 0, 0.4
    section Release
    M4 release candidate                 :r1, after a4, 2.5
    M5 rollout (writes OFF)              :r2, after r1, 0.6
```

## Milestones

| M | Name | Gate to exit | Effort |
|---|---|---|---|
| **M0** | Verified baseline | every claim traceable; registers refreshed | 0.5 ED (0.7 done) |
| **M1** | Critical blockers cleared | B1–B6 each evidenced | 5.5–8.5 ED |
| **M2** | Product completion | PR #12 facts verified; release process exists | 6–9 ED (parallel, not gating) |
| **M3** | Integration verification | SalesOS proxy E2E green | 1.5–2.5 ED (blocked) |
| **M4** | Release candidate | reproducible digest, staging validated, rollback rehearsed | 2–2.5 ED |
| **M5** | Production rollout | smoke + 24 h monitoring + scoped writes approval | 0.6 ED + observation |
| **M6** | Post-release | alerts tuned, load tested, debt reduced | 4.5 ED |

## The only ordering rules that matter

1. `G-T04` → `G-T05` → `G-T06` → `G-T10` **strictly serial** — this is the critical path.
2. **Never enable `runtimeWrites` before M1 exits.** Today's empty HEL1 runtime is the last cheap moment to fix recovery.
3. Alerting (`G-T07`) **before** retiring the broken timer.
4. Image (`G-T08`) **before** any HEL1 deploy (`G-T09`).
5. Required checks (`G-T03`) **before** the next non-trivial merge.
6. Human approvals needed: `main` merge, HEL1 window, admin identity, two-custodian escrow, writes enablement.

## What is NOT on the roadmap and why

| Excluded | Reason |
|---|---|
| Multi-tenancy / RBAC | HD-014 decided against it; `DEC-002` |
| PostgreSQL / Redis / Keycloak for Grants | No need; would add coupling HD-014 avoided |
| Kubernetes | One container, one host is the decided shape |
| Importer merge (PR #12) | Off the GO path; fact verification is the long pole |
| Branch/audit-tree cleanup | Hygiene, no release impact |
| Any work on the 12 inaccessible repositories | Blocked on `X-07`, not on effort |
