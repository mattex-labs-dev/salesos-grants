# DEPENDENCY GRAPH

## 1. Task dependency graph — `salesos-grants` (Mermaid)

```mermaid
graph TD
  subgraph M0["M0 — verified baseline"]
    GT01["G-T01 refresh stale registers"]
    GT02["G-T02 record incident facts"]
  end

  subgraph Recovery["M1-A Recovery (P0, serial)"]
    GT04["G-T04 repair backup enumeration<br/>fail-closed source SHA"]
    GT05["G-T05 adopt encrypted snapshot format<br/>reject empty/dir-only archives"]
    GT06["G-T06 populated synthetic restore drill"]
    GT10["G-T10 key escrow + rotation runbook"]
  end

  subgraph Delivery["M1-B Delivery (P1)"]
    GT08["G-T08 docker build + image smoke in CI<br/>compose config + digest + rollback doc"]
    GT09["G-T09 HEL1 DNS/TLS/proxy/cutover smoke"]
  end

  subgraph Govern["M1-C Governance"]
    GT03["G-T03 required checks + runner isolation<br/>(needs admin identity)"]
  end

  subgraph M2["M2 — product completion"]
    GT11["G-T11 PR #12 importer fact-verification"]
    GT12["G-T12 changelog + semver tag + digest record"]
    GT13["G-T13 harvest PRODUCTION-TODO, retire branches"]
    GT14["G-T14 Nordic batch 2"]
    GT15["G-T15 freshness automation"]
  end

  subgraph M4["M4 — release candidate"]
    RC["RC: reproducible build + staging + rollback rehearsal"]
  end

  subgraph M5["M5 — rollout"]
    ENABLE["Enable runtimeWrites<br/>(scoped approval)"]
  end

  GT04 --> GT05
  GT05 --> GT06
  GT06 --> GT10
  GT08 --> GT09
  GT08 --> RC
  GT10 --> RC
  GT09 --> RC
  GT06 --> RC
  GT03 --> RC
  RC --> ENABLE
  GT12 --> RC
  GT11 -.optional before RC.-> RC
  GT13 -.hygiene, no gate.-> RC
  GT01 -.trust, no gate.-> RC

  X01["X-01 salesos PR #72/#126/#87/#94/#97/#103 audit<br/>BLOCKED — 403"]
  X02["X-02 SSO/identity decision"]
  X01 -.-> ENABLE
  X02 -.only if multi-user required.-> RC
```

## 2. Hard serial chain (the only thing that gates GO)

```
G-T04 → G-T05 → G-T06 → G-T10 → M4 RC → M5 rollout → enable writes
```

Everything else is either parallel or optional-for-GO.

## 3. Repository / integration dependency graph (evidence-limited)

```mermaid
graph LR
  G["salesos-grants<br/>VERIFIED, NO-GO"] -->|"host adapter, default OFF<br/>contract digest"| S["salesos (Core)<br/>BLOCKED 403"]
  S -->|"SalesOS-owned proxy<br/>(unverified)"| G
  N["nova-prospecting<br/>BLOCKED 403"] -.->|"independently deployable"| S
  M["marketing-ai<br/>BLOCKED 403"] -.->|"independently deployable"| S
  AI["agent-infra / agent-console / mattex-dev-broker<br/>BLOCKED 403"] -.->|"platform services"| S
  SK["synkrisis-core / synkrisis-web<br/>BLOCKED 403"] -.->|"separate lineage"| AI
  G --> ZB["grants-zbook-isolated-02<br/>VERIFIED runner"]
  G --> H["HEL1 sidecar<br/>REPORTED"]
  H --> BK["off-host backup timer<br/>FAILED"]
```

Solid arrows = evidenced. Dotted arrows = asserted by the master prompt / HD-014, **not verifiable in this session**.

## 4. Dependency rules that must not be violated

| Rule | Why |
|---|---|
| Recovery (G-T04–06, G-T10) **before** enabling `runtimeWrites` on any deployment with real data | Enabling writes converts an unproven backup into a live data-loss exposure. This is the single most important ordering constraint in the roadmap. |
| Alerting (G-T07) **before** retiring the broken timer (C2) | Otherwise the system moves from "false-green backup" to "no backup and no signal". |
| Image build (G-T08) **before** any HEL1 deploy/cutover (G-T09) | Deploying an unbuilt image is not a deployment, it is an experiment on production. |
| Required checks (G-T03) **before** the next non-trivial merge | Demonstrated: PR #11 merged 91 s after a CI failure. |
| Fact verification **before** merging PR #12 | Wrong eligibility advice is a product-integrity failure, not a bug. |
| Human approval **before** HEL1 change or `runtimeWrites` | AGENTS.md §1; HD-014 reservations. |
| One writing agent per branch | Master prompt rule; prevents the BL-017-class incident. |

## 5. External blockers (cannot be resolved by engineering work in this repo)

| ID | Blocker | Unblocks |
|---|---|---|
| `X-01` | `salesos` and 11 other repositories return 403 | The entire ecosystem audit (13 repos), PR #72/related gates, cross-product integration verification |
| `X-03` | Runner inventory API 403 | Isolation verification (G-T03 part 1) |
| `X-04` | Branch protection API 403 | Required checks (G-T03 part 2) |
| `X-05` | No route to MATTEX/ZBOOK/HEL1 | Infrastructure mapping, deployment (G-T09), cleanup plan execution |
| `X-06` | No Docker in this environment | Image build evidence (G-T08) — solvable in CI instead |
