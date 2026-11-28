# Change log

Releases follow change control: each change goes through a pull request with CI passing, a peer review using the AI checklist, and a note here.

## 1.0.0 — 2026-11-28
- Multi-tenant AP invoices: draft → submit → approve/reject → export, per company
- Approval limits per user and segregation of duties (no self-approval)
- Duplicate supplier-invoice detection (API check + unique constraint)
- Append-only audit trail, written in the same transaction as each change
- AI-assisted invoice entry from pasted text, with redaction, validation and fallback
- Finance CSV export with formula-injection protection
- SQL Server migrations; in-memory mode for demos and unit tests
