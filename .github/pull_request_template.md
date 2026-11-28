## What and why

<!-- One or two sentences. Link the requirement or ticket. -->

## How it was tested

<!-- Tests added/changed, and anything checked by hand. -->

## AI-assisted change checklist

- [ ] I can explain every line of this change
- [ ] Every database query is parameterised and filtered by `tenant_id`
- [ ] Authorisation is checked on the server, not just hidden in the UI
- [ ] No secrets, personal data or real supplier/bank details in code, tests, prompts or logs
- [ ] New behaviour is covered by tests that fail without the change
- [ ] Money is validated (net + VAT = gross, non-negative, two decimals)
- [ ] Any AI feature validates model output and keeps a person in the loop
- [ ] New dependencies are necessary, maintained and permissively licensed
- [ ] Audit log entries are written for every business change

**Parts written with AI assistance and what I verified by hand:**
