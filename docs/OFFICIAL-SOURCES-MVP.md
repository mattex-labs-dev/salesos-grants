# Official funding sources — integration contract

Status: design only; no live source adapter is enabled.

## Source priorities

1. EU Funding & Tenders Portal: verify current official search API endpoint, parameters, terms and rate limits before coding.
2. Vinnova: verify current calls API and GDP access requirements; distinguish open calls from awarded projects.
3. Swedish GDP providers: Vinnova, Formas, Forte, Swedish Energy Agency and Swedish Research Council. GDP credentials may be required.

## Safety requirements

- Never treat imported source data as verified eligibility rules without explicit mapping and source evidence.
- Preserve source identifier, URL, retrievedAt, original payload and source status.
- Import into staging first. Validate via existing loadGrants(), including duplicate IDs.
- Do not overwrite hand-curated catalog files or production data.
- Reject stale, missing-deadline or ambiguous calls from the 'open now' view until verified.
- Make sync idempotent and atomic with rollback; source errors must not empty the active catalog.
- No production changes until automated tests and human GO approval.

## Acceptance criteria

- Official endpoint documented and test fixture captured for each provider.
- Adapter has unit tests for pagination, errors, malformed payloads, duplicate IDs and date handling.
- Normalized output passes existing catalog validation.
- UI distinguishes imported/live-verified, historical and manually curated grants.
- Demonstration uses explicitly labeled synthetic company data.
