# AI-assisted development: how this project uses AI tools

This project was built with **Claude Code** as a pair programmer. These are the rules I follow when using AI tools, and the checklist every AI-assisted change goes through before it is merged. They are written so a team could adopt them.

## Principles

1. **The developer is accountable.** AI output is a draft. Nothing is merged that the author cannot explain line by line.
2. **Tests before trust.** Every AI-written change needs tests that would fail if the logic were wrong, written or reviewed by a person.
3. **Small, reviewable changes.** Ask for one change at a time; review the diff, not the description of the diff.
4. **No secrets or personal data in prompts.** Use synthetic data. Never paste customer, supplier bank or employee details into a tool.

## Risks and how they are handled here

| Risk | What can go wrong | How it is controlled in this repo |
|---|---|---|
| Security | SQL injection, missing authorisation checks, unsafe defaults | All SQL is parameterised (`mssqlStore.ts`); every query is filtered by `tenant_id`; workflow rules (role, approval limit, segregation of duties) live in one tested module (`workflow.ts`); CSV export neutralises formula injection |
| Data protection | Sending personal or bank data to an external model | `redact()` strips IBANs and card numbers before extraction; without `ANTHROPIC_API_KEY` nothing leaves the server (rule-based parser); prompts treat invoice text as data, not instructions |
| Accuracy | Plausible but wrong values (hallucinated totals, wrong supplier) | Model output is schema-validated (zod); net + VAT = total is cross-checked; suppliers are only matched to existing records, never invented; suggestions are highlighted and **never saved automatically** |
| Licensing | Generated code copied from incompatible licences | Only well-known permissive dependencies (MIT/Apache); no large verbatim blocks accepted without checking origin; `npm ls` reviewed before release |
| Reliability | AI service down or returning junk | Timeout, then fallback to the rule-based parser with a visible warning (tested in `extractor.test.ts`) |
| Over-trust in review | Reviewer skims because "the AI wrote it" | PR template requires the author to tick the AI checklist and name what was verified by hand |

## Prompting guidelines

- Give the context the tool cannot see: the schema, the business rule, the existing pattern to follow.
- State constraints explicitly: "parameterised queries only", "every query must filter by tenant_id", "no new dependencies".
- Ask for tests alongside code, then review the tests first: do they test the rule, or just the implementation?
- When the output touches money, permissions or personal data, ask the tool to list the edge cases, then check them yourself.

## Review checklist for AI-assisted changes

Copied into every pull request (see `.github/pull_request_template.md`):

- [ ] I can explain every line of this change
- [ ] Every database query is parameterised and filtered by `tenant_id`
- [ ] Authorisation is checked on the server, not just hidden in the UI
- [ ] No secrets, personal data or real supplier/bank details in code, tests, prompts or logs
- [ ] New behaviour is covered by tests that fail without the change
- [ ] Money is validated (net + VAT = gross, non-negative, two decimals)
- [ ] Any AI feature validates model output and keeps a person in the loop
- [ ] New dependencies are necessary, maintained and permissively licensed
- [ ] Audit log entries are written for every business change
