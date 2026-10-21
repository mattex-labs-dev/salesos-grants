# Svarssedel — vad som behöver ett Human-svar (2026-09-18)

> **Status:** HISTORICAL — HD-014 resolved 2026-10-10; CI runner confirmed 2026-10-11 · **För:** Human (historical decision round)
> **Kanoniska register:** [`../../HUMAN-DECISIONS.md`](../../HUMAN-DECISIONS.md) (`HD-NNN`) and
> [`decisions-required.md`](decisions-required.md) (`D-NN`). This 2026-09-18 questionnaire is kept
> for audit history; do not treat its unanswered rows as current instructions.

Allt kodarbete som **inte** kräver ett svar var gjort när denna historiska sammanställning skrevs.

## Human outcomes (2026-10-10 and 2026-10-11)

- **HD-014 (decision 2026-10-10):** resolved as the restricted standalone sidecar: local persistent JSON volume; shared
  secret for trusted operators; no CRM writes, per-user identity/tenant layer or live dispatch.
  See the canonical outcome in `HUMAN-DECISIONS.md` and `docs/HD-014-status-v1.md`.
- **Hosted CI:** Human approved an existing isolated/ephemeral runner with labels
  `self-hosted, linux, x64`; `.github/workflows/ci.yml` now targets those labels. This session's
  GitHub integration returns HTTP 403 for the runner-list endpoint, so actual availability still
  needs a hosted workflow run; BL-014/BL-003 remain open until it passes.

The unanswered rows below describe the 2026-09-18 state and are retained for traceability only.

---

## Så svarar du

Kopiera mallen, fyll i och skicka tillbaka. Allt har ett rekommenderat svar — skriver du "enligt
rekommendation" på en rad är den avgjord.

```
HD-014 status:            OPEN (keep_waiting) | DECIDED (B)
Q1 integrationens hemvist: sidecar | inbäddad i SalesOS | extern CRM
Q2 persistens:             fil-runtime | DB-tabell | API-adapter | CRM-objekt
Q3 uppgifter/hemligheter:  <vem äger, hur injiceras>
Q4 datagräns:              <vilka fält får lagras/skickas>
Q5 live dispatch:          nej | ja, endast interna allowlistade värdar
Konsolens auth:            delad driftsnyckel (nu) | per-användare (senare, egen uppgift)
IP-policy på värden:       ja | nej   (interna värdar att allowlista: ...)
Bind-strategi:             loopback + proxy | exponera port
Infra (DNS/TLS/proxy):     agent-infra gör det | annan: ...
BL-018 (två grenar):       radera | frys
GitHub Actions (BL-014):   jag fixar | annan person: ... | lämna tills vidare
PR #17:                    merga nu | vänta på ...
Font i konsolen (T-054):   behåll Outfit | återställ system-ui
Ny källbladscykel:         ja, för: ... | nej
property-ai / PR #322:     annan lane tar det | ge åtkomst | lämna
```

**Snabbspår — om du bara svarar på tre saker i dag:**
1. **HD-014 status** (motsägelsen nedan måste lösas först — allt annat i HD-014 hänger på den).
2. **IP-policyn + interna värdar** (då är den publika driften säker att slå på).
3. **PR #17: merga nu eller vänta** (fem slices ligger och väntar på granskning).

---

## A. Beslut som låser kod

### A1. HD-014 — motsägelsen i registret (måste lösas först)

`HUMAN-DECISIONS.md` säger **OPEN** med loggen *keep_waiting* (2026-09-11). Samtidigt säger
`docs/HD-014-status-v1.md` och `docs/HD-014-reservations-v1.md` (från en annan session,
2026-09-16) **DECIDED (B)** med reservationer. `decisions-required.md` D-01 följer den senare.

- **Frågan:** Är HD-014 **OPEN** (som huvudregistret säger) eller **DECIDED (B)** (som docs-filerna säger)?
- **Rekommenderat:** DECIDED (B) — men jag rör inte huvudregistret förrän du bekräftar, eftersom
  motsägelsen är din att avgöra.
- **Om du inte svarar:** fortsatt ingen live-koppling; inga fler moduländringar är blockerade av det.

### A2. HD-014 Q1–Q5 (integrationens form)

Svarar du DECIDED (B) ovan behöver dessa fem fortfarande sina svar innan något kopplas live.

| # | Frågan | Rekommenderat svar | Om du inte svarar |
|---|---|---|---|
| Q1 | Var bor integrationen: sidecar (dagens), inbäddad i SalesOS, eller externt CRM? | **Sidecar kvar** på `grants.salesos.se`; värden anropar kontraktet (`GET /v1/contract`, adaptern bakom flaggor) | Inget live-kopplas; T-014 står still |
| Q2 | Persistens: fil-runtime, DB-tabell, API-adapter eller CRM-objekt? | **API-adapter först** (T-051-kontraktet finns), fil-runtime tills vidare | Dagens lokala demolagring fortsätter |
| Q3 | Vem äger uppgifterna och hur injiceras de utan hemligheter i repon? | **Värden äger** dem och injicerar via miljövariabler från sin secret store; `salesos-grants` lagrar aldrig hemligheter | Inga riktiga uppgifter används |
| Q4 | Datagräns: vilka företags-/ansökningsfält får lagras eller skickas? | **Dagens `CompanyProfile`-fält** (namn, id, land, ekonomi, region/marknader/taggar, begärt belopp) — inget mer utan nytt beslut | Ingen kunddata lämnar modulen |
| Q5 | Live dispatch: tillåts skarpa webhooks, och med vilket retry-/idempotenskontrakt? | **Ja, men bara mot interna värdar i allowlistan** med IP-policyn på; retry+idempotens är redan byggt (T-044) | Endast `dryRun: true` (dagens läge) |

### A3. Konsolens autentisering

I dag: **en delad driftsnyckel** (`SALESOS_GRANTS_API_KEY`, HD-007) som konsolen nu kan hantera
(T-053). Konsekvensen står i `docs/status/technical-debt.md`: ingen per-person-revision och ingen
återkallelse annat än att rotera nyckeln för alla.

- **Frågan:** Räcker den delade nyckeln, eller ska per-användarautentisering (inloggning, revision,
  återkallelse) bli en egen uppgift?
- **Rekommenderat:** delad nyckel **nu**; per-användarautentisering som separat uppgift när fler än
  en handfull personer använder konsolen.
- **Låser:** om ja på per-användare → ny slice (plattformsbeslut om identitet, inte något jag hittar på).

---

## B. Driftbeslut (operatören/Human)

### B1. Webhook-IP-policyn på den publika värden (D-03, andra halvan)

Koden finns och är avstängd som standard (T-032b). Den publika värden gör "intern destination" till
ett verkligt hot: en prenumeration skulle annars kunna få servern att anropa t.ex. `127.0.0.1` eller
molnmetadata.

- **Frågan:** Slå på `SALESOS_GRANTS_WEBHOOK_IP_POLICY=block-private` för `grants.salesos.se`, och
  vilka interna värdar ska i så fall listas i `SALESOS_GRANTS_WEBHOOK_HOSTS`?
- **Rekommenderat:** **ja**, slå på; allowlista endast den interna mottagare ni faktiskt använder
  (om ingen finns: tom lista).
- **Låser:** T-032:s driftshalva och den publika härdningen.

### B2. Bind-strategi

- **Frågan:** Loopback + reverse proxy på samma värd (dagens standard), eller exponera porten?
- **Rekommenderat:** **loopback + proxy**, brandvägga porten. (`docs/deployment/public-host-grants-salesos-se.v1.md` §3.)
- **Låser:** inget kodarbete — bara hur infra sätter upp det.

### B3. Infra-lanen: DNS, certifikat, proxy, brandvägg

`INFRA-TARGET-HOST-VERIFY-001` är **delvis** besvarad (värdnamnet är känt, HD-017). Kvar: A/AAAA-post,
TLS-certifikat, proxy-vhost, brandvägg, och körning av checklistan i runbooken §5.

- **Frågan:** Är det agent-infra som gör detta, och vem där i så fall?
- **Rekommenderat:** agent-infra enligt runbooken; jag kan inte nå `salesos.se` härifrån och påstår
  därför inget om att det fungerar skarpt.

---

## C. Granskning och städning

### C1. PR #17 — fem slices väntar

Bas `main` ← `arena/01a0acb2-salesos-grants` (linjär ättling till `main` @ `18864cf`, som är orörd).
Innehåll: T-051, T-032b, T-052, T-053, T-054. Alla tester gröna (281 × fyra tidszoner, ci-local 6/6).

- **Besvarad 2026-09-18:** du sa *"Please merge the pull request"* och PR #17 är **mergad** som
  merge-commit `8378017` (2026-09-18T03:42:51Z). Merge-commit valdes framför squash just för att inte
  skapa ännu en organgren (BL-018); `git merge-base --is-ancestor` bekräftar att branchen fortfarande
  har en anfader i `main` (och att `d4cb10a` finns i `main`).
- **Obs:** merga **endast** grenar som är ättlingar till `main` (se C2).

### C2. ~~BL-018 — två squash-orphan-grenar~~ **LÖST 2026-09-21**

`origin/arena/01a0a9fb-salesos-grants` (`845c94b`) och `origin/task/T-050-opencode-go-client`
(`8521eb6`) hade **ingen gemensam anfader** med `main` (squash-merges) och skulle ha återställt
redan mergat arbete. `git ls-remote --heads origin` visar nu att båda refs är borta; innehållet finns
redan i `main` via PR #15/#16. Ingen Human-åtgärd återstår för C2. Den fortsatta regeln är att endast
merga grenar som är ättlingar till `main`.

### C3. BL-003 / BL-014 — GitHub Actions ger ingen signal

Varje `build-test`-jobb dör efter 2–5 sekunder med **noll steg körda**, på `main` och på PR-grenar
med identisk YAML. Kräver någon med GitHub-admin (Actions-inställningar, fakturering, runners).
Lokalt är allt grönt (`scripts/ci-local.sh` 6/6).

- **Frågan:** Har du (eller någon annan) admin-åtkomst att titta på detta, eller ska det ligga kvar?
- **Rekommenderat:** någon med admin tittar; tills dess kan required checks (HD-004) inte sättas.

---

## D. Små ja/nej

### D1. T-054: typsnittet i konsolen

När inline-stilblocket togs bort började brödtexten använda **designfonten (Outfit)** i stället för
`system-ui` — inline-blocket hade hela tiden överkört den font sidan länkar.

- **Rekommenderat:** **behåll Outfit** (det var uppenbarligen avsikten med länken). Säger du nej
  återställer jag `system-ui` och dokumenterar det.

### D2. Ny källbladscykel för höstens omgångar?

HD-016 är helt avgjort (alla fyra delfrågor). Kvar är **åtgärden**: Eurostars/Interreg ÖKS uppdateras
först när nästa omgång är publicerad och källdaterad, och varje rad kräver din primärkälla-kontroll
(AGENTS.md §3.4). Samma gäller eventuell regional FI-utbyggnad (T-040, HD-015 godkände engelska
kanoniska region-tokens).

- **Frågan:** Vill du att jag förbereder ett källblad (T-021/T-023-mönstret) för någon/några av
  dessa, så du har något konkret att källgranska?
- **Rekommenderat:** ja, men bara för rader som faktiskt har en ny publicerad omgång — inte för
  spekulativa datum.

### D3. Ekosystemet utanför den här integrationen

`GuyverX2/property-ai`, `GuyverX2/salesos` och PR #322 svarar fortfarande "Could not resolve to a
Repository" för den token som denna integration har (omkontrollerat 2026-09-17).

- **Frågan:** Ska en annan lane ta PropertyX/Wave 2, ska åtkomsten fixas, eller ska de ligga kvar
  som dokumenterade uppföljningar?
- **Rekommenderat:** en annan lane (eller fixad åtkomst) — härifrån är de inte körbara, och jag
  gissar inte om deras innehåll.

---

## E. Vad du **inte** behöver svara på

Redan avgjort eller levererat — ingen åtgärd från dig:

| Sak | Läge |
|---|---|
| Publik värd | **HD-017 DECIDED** (`grants.salesos.se`, 2026-09-18) |
| Utgångna katalograder | **HD-016 DECIDED** (2026-09-11, alla fyra delfrågor, "enligt rekommendation") |
| Webhook-IP-policy, koden | **T-032b** levererad, avstängd som standard (endast på/av-valet i B1 återstår) |
| Nyckelhantering i konsolen | **T-053** levererad (flik-lagring som standard, disk bara efter samtycke, minnesfallback) |
| Stilpolicyn | **T-054** levererad (ingen `unsafe-inline`) |
| Kraschen på ogiltigt `Host` | **T-052** åtgärdad och regressionstestad |
| Grenar som inte får mergas | **BL-018** dokumenterad (åtgärden i C2) |

---

## F. Vad som händer när du svarar

1. Jag skriver in svaren i `HUMAN-DECISIONS.md` (nya `HD-`-poster där det behövs) och speglar dem i
   `decisions-required.md`, `TASKS.md`, `BLOCKERS.md` och `docs/STATUS.md`.
2. Svar som öppnar kod (t.ex. Q2 persistens) blir egna slices bakom de befintliga default-OFF-flaggorna
   — ingen live-koppling utan granskad merge.
3. Svar som är åtgärder (C2, C3, B3) bokförs som blockers/hänvisningar tills de är utförda, och jag
   påstår inte att de är gjorda förrän de är verifierade.
