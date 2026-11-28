# AP Invoice Hub

A multi-tenant accounts payable module: companies in a group enter supplier invoices, route them for approval and export approved invoices to finance. It is the kind of module an in-house ERP needs when replacing an Access or PowerApps front end with a modern web app.

![CI](https://github.com/VirtualBeetle/ap-invoice-hub/actions/workflows/ci.yml/badge.svg)

| Layer | Tech |
|---|---|
| Web | React 19, TypeScript, Vite; responsive for phones |
| API | Node.js 22, TypeScript, Express, Zod validation |
| Database | Microsoft SQL Server 2022 (`mssql`), SQL migrations |
| AI | Claude API for invoice field extraction, with redaction, schema validation and a rule-based fallback |
| Quality | Vitest + Supertest, React Testing Library, integration tests on real SQL Server in GitHub Actions |

![AI-assisted entry](docs/screenshots/ai-assisted-entry.png)

## What it does

| Feature | Detail |
|---|---|
| Multi-tenant | Each company sees only its own suppliers, invoices and audit trail. Every query filters by `tenant_id`; tests prove one tenant cannot read or use another's data |
| Approval workflow | Draft → Submitted → Approved / Rejected → Exported. Reject needs a reason; rejected invoices can be reopened |
| Controls | Per-user approval limits; **segregation of duties** (you cannot approve an invoice you entered); edits locked after submission |
| Duplicate detection | Same supplier + invoice number is blocked by the API and by a unique constraint |
| Audit trail | Every change writes an audit entry **in the same transaction**, so there is never a change without a record |
| Concurrency | Version check on every update; a stale edit gets `409 Conflict` instead of overwriting someone else's work |
| AI-assisted entry | Paste invoice text → fields are suggested and highlighted for review. Never saved automatically |
| Finance export | Approved invoices exported to CSV and marked Exported, with spreadsheet formula-injection protection |

![Approval and audit trail](docs/screenshots/approval-audit-trail.png)

## Try it

**Quickest (no database):** in-memory API with demo data.

```bash
cd api && npm ci && npm run dev:memory      # http://localhost:3000
cd web && npm ci && npm run dev             # http://localhost:5173
```

**With SQL Server (Docker):**

```bash
docker compose up --build                   # web on http://localhost:8080
# optional: ANTHROPIC_API_KEY=... docker compose up --build  to use Claude for extraction
```

**Demo walkthrough:** sign in as *Aoife (AP clerk)* → **New invoice** → paste the sample text below → **Suggest fields** → check → **Save as draft** → **Submit**. Switch to *Brian (Finance manager)* → open it → **Approve** (try one above €10,000 to see the limit). Switch to *Group Security UK* to see that company's data is separate.

```
Midlands Extinguisher Supplies Ltd
VAT No: IE1234567T
Invoice No: MES-2077
Invoice Date: 20/11/2026
Due Date: 20/12/2026
Sub-total: €3,200.00
VAT @ 23%: €736.00
Total due: €3,936.00
IBAN IE29 AIBK 9311 5212 3456 78
```

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/directory` | Companies and demo users |
| GET/POST | `/api/suppliers` | Suppliers for the current company |
| GET | `/api/invoices?status=SUBMITTED` | Invoices, with the actions the current user may take |
| POST | `/api/invoices` | Create a draft |
| PUT | `/api/invoices/:id` | Edit a draft (`{ version, data }`) |
| POST | `/api/invoices/:id/actions` | `{ action: SUBMIT \| APPROVE \| REJECT \| REOPEN, version, reason? }` |
| GET | `/api/invoices/:id/audit` | Audit trail |
| POST | `/api/exports` | Export approved invoices as CSV |
| POST | `/api/ai/extract` | Suggest fields from invoice text |

Identity is sent as `X-Tenant-Id` / `X-User-Id` headers **for the demo only**; production would take it from the identity provider's token (for example Entra ID).

## Design notes

```
web (React)  ──REST/JSON──►  api (Express)
                               ├─ middleware/actor.ts   who is calling, which company
                               ├─ domain/workflow.ts    status rules, limits, segregation of duties
                               ├─ domain/invoiceService.ts  change + audit in one transaction
                               ├─ ai/extractor.ts       redact → Claude or rules → validate
                               └─ repo/ (Store interface)
                                    ├─ mssqlStore.ts    SQL Server, parameterised, tenant-scoped
                                    └─ memoryStore.ts   tests and demo mode
```

- Business rules are in plain functions (`workflow.ts`), so they are easy to test and to review.
- The `Store` interface lets unit tests run in milliseconds while CI also runs the same flows against real SQL Server.
- Schema: `api/src/db/migrations/001_init.sql` (check constraints for status and amounts, unique invoice per supplier, indexes for tenant + status).

## AI-assisted development

Built with Claude Code. How AI tools are used safely here (prompting rules, the risk table and the review checklist used in every pull request) is in [docs/AI-ASSISTED-DEVELOPMENT.md](docs/AI-ASSISTED-DEVELOPMENT.md). Changes are tracked in [docs/CHANGELOG.md](docs/CHANGELOG.md).

## Tests

```bash
cd api && npm test                    # workflow rules, API, tenant isolation, extraction, CSV
cd api && npm run test:integration    # needs SQL Server (docker compose up db)
cd web && npm test                    # form + AI suggestion behaviour
```
