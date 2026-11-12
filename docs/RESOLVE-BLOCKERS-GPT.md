# Instruktion: stäng de fyra kvarvarande blockers

> **Detta dokument är genererat.** Kör `npm run handoff` för att skriva om det.
> `npm run handoff -- --check` failar om det har glidit ifrån koden (check-namn,
> evidensfiler eller ceremonisteg). Redigera det inte för hand — ändra källan.

## Vad du får

En instruktion att ge till en agent (GPT, Claude, en människa) som har det den här
miljön saknar: **en GitHub-token med Administration-behörighet** och **SSH-åtkomst till
`deploy@hel1-01`**. Allt som går att göra utan dem är redan gjort och testat.

Läs hela avsnittet **Regler** innan du kör något.

## Regler — det som aldrig får göras

1. **Klistra aldrig in nycklar, tokens eller lösenord i en chatt.** Agenten ska ha dem i
   sin miljö (miljövariabel, ssh-agent, nyckelfil), inte i prompten.
2. **Kör aldrig `--enable` på timers innan en manuell körning har lyckats.** En aktiverad
   timer utan nyckel producerar bara nattliga fel — det är *utseendet* av en backup, och
   det är precis vad som dolde incidenten 2026-10-23.
3. **Radera aldrig snapshot-nyckeln** för att "testa larmning". Den inducerade felkörningen
   använder en avsiktligt obefintlig sökväg; den riktiga nyckeln rörs inte.
4. **Sätt aldrig `runtimeWrites`/`SALESOS_GRANTS_RUNTIME_WRITES_ENABLED` till 1** innan
   samtliga fyra blockers är `SOLVED`.
5. **Force-pusha inte och skriv inte om historik.** Branchen `main` är skyddad av en lokal
   grind; använd `npm run gate -- --pr N --merge`.

## Blocker 1 — `BL-003`: required checks på `main`

**Varför den är öppen:** den klassiska protection-API:n svarar
`403 Resource not accessible by integration` — token saknar Administration. Det är *inte*
en prenumerationsfråga (endast `/rulesets` är planbegränsad). En repo-admin kan alltså
lösa den idag.

Kör med en token som har **Administration: write** på `mattex-labs-dev/salesos-grants`:

```bash
gh api -X PUT repos/mattex-labs-dev/salesos-grants/branches/main/protection \
    -F required_status_checks.strict=true \
    -F 'required_status_checks.contexts[]=build-test (20, UTC)' \
    -F 'required_status_checks.contexts[]=build-test (20, Europe/Stockholm)' \
    -F 'required_status_checks.contexts[]=build-test (20, Pacific/Auckland)' \
    -F 'required_status_checks.contexts[]=build-test (22, UTC)' \
    -F 'required_status_checks.contexts[]=build-test (22, Europe/Stockholm)' \
    -F 'required_status_checks.contexts[]=build-test (22, Pacific/Auckland)' \
    -F enforce_admins=true \
    -F required_pull_request_reviews.required_approving_review_count=0 \
    -F restrictions=
```

`enforce_admins=true` är inte kosmetika: utan den är skyddet rådgivande för admins, och
incidenten som blockern finns för (PR #11 mergad 91 s efter röd CI) var just en
admin-åtgärd.

**Verifiera:**

```bash
npm run blockers -- --only BL-003     # förväntat: SOLVED
npm run release:readiness             # förväntat: R3 blir VERIFIED
```

Ingen kodändring behövs — båda verktygen läser den live-inställningen.

## Blocker 2–4 — `BL-014`, `BL-019`, `BL-020`: nodseparation (`MATTEX → ZBOOK → HEL1`) och host-ceremonin

Enligt `docs/governance/INFRA-ROLES-20261102-001.md` är nodrollerna permanent separerade:
**MATTEX** (kontrollplan + off-host krypterad backup), **ZBOOK** (isolerad CI-runner
`grants-zbook-isolated-02`) och **HEL1** (produktions-/staging-runtime och backuptimers).
Ceremonin producerar evidensen för `BL-014` och `BL-020`, i den ordning som är säker.
`BL-019` stängs **inte** av den: den kräver att runner-användaren når docker-daemonen
och att `image.yml` därefter går grönt (se avsnittet nedan).

När CI-runnern körs i Docker på **ZBOOK** (inte på HEL1) utelämnas `--runner-user` mot
`deploy@hel1-01` och `host-runner-isolation.txt` samlas i stället in direkt från
`grants-zbook-isolated-02` på ZBOOK (se nedan). Om runnern är samlokaliserad anges
`--runner-user <runner-user>`. Kör från MATTEX med repo-checkout på `/opt/salesos-grants`:

```bash
cd /opt/salesos-grants
npm ci && npm run build

npm run blockers:close -- \
  --host deploy@hel1-01 \
  --runner-user <runner-user> \
  --forbid-port 5432 --forbid-port 6379 \
  --staging-url http://127.0.0.1:8080 \
  --api-key-env SALESOS_GRANTS_API_KEY \
  --custodian alice=/secure/escrow/alice.txt \
  --custodian bob=/secure/escrow/bob.txt \
  --install --execute
```

Kör först **utan** `--execute` för att se planen; ingenting skrivs då.

Stegen, i ordning (genererat från verktyget):

| # | Steg | Beskrivning | Körs på |
|---|---|---|---|
| 1 | `preflight` | host preflight (read-only) | värden |
| 2 | `install` | install units (dry run first, then --apply) | värden |
| 3 | `backup` | one backup run through the real unit | värden |
| 4 | `archive-verify` | authenticate the newest REAL archive (not a fixture) | värden |
| 5 | `runner-isolation` | runner isolation (identity, keys, listeners) | värden |
| 6 | `drill` | restore drill on this host | värden |
| 7 | `induced-failure` | induced failure reaches the alert sink | värden |
| 8 | `staging-smoke` | staging HTTP smoke (run locally, against the staging URL) | MATTEX (lokalt, mot staging-URL) |

Det sista steget körs alltså på MATTEX, inte på värden, men det arkiveras som
`docs/evidence/host-staging-smoke.txt` och krävs för `BL-020` precis som de andra.

Verktyget stannar vid första fel och skriver evidens **endast** från output det faktiskt
fångat. Ett misslyckat steg skriver ingenting.

### ZBOOK (`BL-014` / Issue #8 och `BL-019`): containerhärdning och `image.yml`

På **ZBOOK** körs CI-runnern i containern `grants-zbook-isolated-02`. Återskapa den från
`deploy/zbook-ci-runner.compose.example.yml` (`mem_limit: 5g`, `pids_limit: 512`,
`cap_drop: [ALL]`, `no-new-privileges:true`, ingen monterad värd-`docker.sock`) och
verifiera inifrån containern:

```bash
docker exec grants-zbook-isolated-02 \
  node /home/runner/_work/salesos-grants/salesos-grants/scripts/ops/runner-isolation-check.cjs \
  --expect-user runner --forbid-port 5432 --forbid-port 6379 \
  --require-memory-limit --require-pids-limit --require-no-new-privs --require-dropped-caps \
  > docs/evidence/host-runner-isolation.txt
```

För `BL-019`: `image.yml` kan inte bygga förrän runner-användaren når en container-builder
(föredraget: rootless podman / rootless docker utan värdens `/var/run/docker.sock`):

```bash
# Föredraget på ZBOOK: rootless podman/docker för runnern (undvik host /var/run/docker.sock).
# Om en systemtjänst-runner används med explicit riskacceptans:
sudo usermod -aG docker <runner-user>
sudo systemctl restart 'actions.runner.*.service'
```

Dispatcha sedan `Image` från Actions-UI:t och **återaktivera de kommenterade
trigger-raderna** längst ned i `.github/workflows/image.yml`.

### HEL1 rollback-övning (`R9`) och MATTEX off-host `age`-timer (Issue #6)

För att även release-grind `R9` ska slå om till `VERIFIED` i `npm run release:readiness`,
kör rollback-övningen på HEL1 och spara utdata i `docs/evidence/host-rollback.txt`:

```bash
bash scripts/ops/rehearse-hel1-rollback.sh <prev-tag> <curr-tag> | tee docs/evidence/host-rollback.txt
```

På **MATTEX** ligger stageade systemd `--user`-enheter i `deploy/mattex-offhost-age-pull/`
för övergång från den fallerande legacy-timern till `scripts/ops/pull-grants-age-offhost.py`
(`/home/guyverx/backups/hel1/grants-encrypted`). Aktivera först när `age`-escrow och
isolerad återställning av ett populat HEL1-`age`-arkiv är verifierade enligt
`deploy/mattex-offhost-age-pull/README.md`.

### Om escrow inte är gjord än

Två custodians måste var för sig köra:

```bash
node scripts/ops/escrow-verify.cjs \
  --custodian <namn> \
  --key-file /mnt/escrow-<namn>/snapshot.key \
  --archive  "$GRANTS_SNAPSHOT_DIR"/$(ls -1t "$GRANTS_SNAPSHOT_DIR"/*.enc.json | head -1 | xargs basename) \
  --out-dir  "$GRANTS_SNAPSHOT_DIR"
```

Spara respektive utdata som `docs/evidence/escrow-<namn>.txt`. Filnamnet måste
stämma med namnet inuti filen, så `escrow-alice.txt` måste innehålla
`custodian=alice` — samma transkript kopierat till ett andra filnamn räknas en gång,
inte två. Ett `ESCROW_VERIFY_PASS`
betyder att just den personens nyckelkopia **faktiskt öppnar** ett riktigt arkiv —
existens är inte escrow.

## Evidensfilerna som stänger `BL-020`, `BL-014` och `R9`

Dessa filer läses av `npm run blockers` och `npm run release:readiness`. En fil som saknas,
är tom eller saknar sin markör håller blockern/grinden öppen.

| Fil | Måste innehålla | Produceras av |
|---|---|---|
| `host-restore-drill.txt` | `/^RESTORE_DRILL_PASS/m` | node scripts/ops/restore-drill.cjs  (on the host, with the real key) |
| `host-alert-proof.txt` | `/"event":"backup_failed".*"delivered"|"delivered":true/` | remove the key, run grants-backup.service, then paste the journal line and the sink receipt |
| `host-staging-smoke.txt` | `/STAGING_SMOKE_PASS/` | the HEL1 smoke run against synthetic data |
| `host-runner-isolation.txt` | `RUNNER_ISOLATION_PASS` + JSON-fakta | `node scripts/ops/runner-isolation-check.cjs --expect-user <runner>` (inkl. `--require-*` på ZBOOK) |
| `escrow-<namn>.txt` (två stycken) | `ESCROW_VERIFY_PASS custodian=<namn>`, där `<namn>` är filnamnet | `node scripts/ops/escrow-verify.cjs` |
| `host-rollback.txt` | `ROLLBACK_REHEARSAL_PASS` | `sudo scripts/ops/rehearse-hel1-rollback.sh <base-dir> <candidate-dir>` på HEL1 (stänger `R9`) |

Filerna får innehålla sökvägar, antal poster, tidsstämplar, digesten, exit-koder och
larmhändelser. **Aldrig** nyckelmaterial, API-nycklar eller innehållet i en återställd
snapshot utöver antal poster. `npm run lint` skannar alla spårade filer och failar på
nyckelformat.

## Sista steget — få in evidensen i repot

`npm run blockers` läser `docs/evidence/` **i den checkout den körs från**. Evidensen
räknas alltså inte förrän den ligger på `main`. Kör därför detta efter ceremonin:

```bash
cd /opt/salesos-grants
git switch -c arena/evidence-$(date +%Y%m%d)
git add docs/evidence
npm run lint            # failar på nyckelformat i evidensen — det är meningen
git commit -m "chore(evidence): host closure artifacts"
git push origin HEAD
gh pr create --base main --fill
npm run gate -- --pr <nummer> --merge
```

Använd **inte** `git push origin main`: pre-push-hooken vägrar, och det är korrekt —
`main` nås via grindad merge. Om hooken inte är installerad i den checkouten:

```bash
npm run hooks:install
```

## Om ett steg failar

Klistra in **det ordagranna felet** — inte en sammanfattning. En 403:a vars orsak
missförstods höll `BL-003` felaktigt som "planbegränsning" i veckor. Verktyget stannar vid
första fel och skriver ingen evidens för det steget; det är avsiktligt, så en delvis
körning inte kan se ut som en lyckad.

Vanliga fel och vad de betyder:

| Fel | Betyder |
|---|---|
| `HOST_PREFLIGHT_FAIL … P-05` | nyckeln har fel mode, fel längd eller är en platshållare |
| `HOST_PREFLIGHT_FAIL … P-10` | `$GRANTS_ALERT_COMMAND` finns inte eller är inte körbar |
| `HOST_PREFLIGHT_FAIL … P-15` | snapshot-katalogen är inte skrivbar i sandlådan (drop-in saknas) |
| `RUNNER_ISOLATION_FAIL` | fel användare, root, operator-nycklar i hemmet, eller en förbjuden port lyssnar |
| `BACKUP_FAIL` | körningen producerade inget arkiv — raden efter namnger orsaken |

## Acceptance — kör detta och klistra in resultatet

```bash
npm run blockers
```

Förväntat:

```text
SOLVED   BL-003 required checks on main
SOLVED   BL-014 runner isolation
SOLVED   BL-019 docker daemon unreachable on the runner
SOLVED   BL-020 operated recovery proof (timers, alert delivery, escrow, staging)
BLOCKERS_SOLVED — 4/4 solved
```

Exit-koden är `0` endast när alla fyra är lösta. Därefter:

```bash
npm run release:readiness -- --with-verify   # R1–R8 och R10 ska nu vara VERIFIED (R9 kräver docs/evidence/host-rollback.txt med ROLLBACK_REHEARSAL_PASS)
```

## Vad du ska rapportera tillbaka

1. Utdata från `npm run blockers` (hela texten).
2. Utdata från `npm run release:readiness`.
3. För varje blocker som **inte** blev löst: det exakta felet, ordagrant. Inte en
   sammanfattning — texten, eftersom en 403:a med fel orsak redan har kostat den här
   projektet veckor.

Rapportera aldrig en blocker som löst utan att `npm run blockers` säger `SOLVED`. Att
"det borde fungera" är exakt det tillstånd den här listan finns för att ersätta.
