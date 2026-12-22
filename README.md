# GLEIF LEI & Corporate Ownership Compliance Monitor

Automated, structured Legal Entity Identifier (LEI) compliance feed powered by the official **GLEIF API v1** (Global Legal Entity Identifier Foundation, updated daily from the GLEIF Golden Copy).

## Who Uses This Actor
- **KYB / AML & Onboarding Teams (FinTechs, Banks, PSPs):** Monitor counterparty LEI registration status (`ISSUED` vs `LAPSED`), upcoming renewal expirations, and official commercial register IDs.
- **MiFID II / EMIR / SFTR Compliance Teams:** Catch lapsed counterparty LEIs before regulatory trade reporting fails.
- **Corporate Treasury, Risk & M&A Analysts:** Resolve GLEIF Level 2 **direct parent** and **ultimate parent** corporate ownership hierarchies alongside BIC codes and legal forms.

## Features
- **Issued & Lapsed Feeds:** Query recently updated `ISSUED` LEIs and `LAPSED` compliance alerts in one run.
- **Multi-Country or Watchlist Mode:** Filter by ISO-2 country codes (e.g., `DE`, `FR`, `GB`, `CH`, `NL`) or pass explicit 20-character `leiCodes`.
- **Level 2 Parent Resolution:** Optionally resolves direct & ultimate parent LEI and legal entity names.
- **Clean JSON / CSV Output:** Strict draft-07 dataset schema ready for n8n, Make, Zapier, or data warehouses.

## Pricing (Pay-Per-Event)
- `run-start`: **$0.01** per Actor run
- `lei-record`: **$0.005** per emitted LEI record

Built and maintained by **OrbitGuard Labs**.
