# Grants isolerad återställningsövning – 2026-11-01

**Resultat: PASS.** En verklig baslinje → kandidat → återgång kördes på HEL1 i tre tillfälliga systemd-instansstarter utan påverkan på en ordinarie Grants-tjänst.

Varje steg verifierade HTTP readiness, att API-nyckel krävs (obehörig 401, felaktig nyckel 401, korrekt nyckel 200), att runtime-skrivning och live-dispatch är inaktiverade samt att serverad `/app.js` har exakt SHA-256 för respektive version.

- Baslinje-webbasset SHA-256: `9ce8a5ed7bf461e651158d196e807089849b15226fe26eae6e1ac6bdbd6646be`.
- Kandidat-webbasset SHA-256: `79d2579a8f59390937a901f8bbdf1e42c48a5a0c039b94d7ce1878442f67b18d`.
- Återgången serverade åter baslinjens exakta assethash.
- Slutsignal: `ROLLBACK_REHEARSAL_PASS`, exit 0. Lokal logg på ZBOOK: `/home/mattex/frontend-import-ci-logs/grants-rollback-drill-20261101-v3.log`.

Det ursprungliga scriptet misslyckades med systemd-status `226/NAMESPACE` eftersom `PrivateTmp=yes` dolde en runtimekatalog under `/tmp`. Korrigerad version använder temporär katalog under `/run`, rensar även failed-unit-state och avbryter tydligt om readiness saknas. Testet innehåller skydd mot att baslinje och kandidat har samma webbasset.

**Avgränsning:** Baslinjens och kandidatens kompilerade `lib/cli.js` var identiska. Testet bevisar byte av distinkta webbassets, tjänstens omstart, autentiserings- och säkerhetsregler samt en korrekt återgång. Det bevisar inte ändrad backendkod eller rollback av ett helt SalesOS-ekosystem.

Tillfällig systemd-tjänst och runtimekatalog har tagits bort, port 13201 är stängd och fem kontrollerade HEL1-tjänster var fortsatt aktiva.
