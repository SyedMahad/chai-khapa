# Chai Khapa — Source-Level UI/Icon Audit, 2 Nov 2026

Based on the user's uploaded `chai-khapa.zip`. This is a **code and layout-class review**, not a substitute for mobile screenshots or assistive-technology testing.

| Area | Observation | Action |
|---|---|---|
| Landing | Branded Chai Ledger cup, text CTA | Keep restrained branding; no additional decorative icons |
| App navigation | Overview/grid, Groups/people, Activity/clock, Settlements/receipt, Notifications/bell, Preferences/settings | Retain semantic icon map; renamed Preferences link to Settings & profile |
| Groups | Group cards/people, create/plus, invite/link, copy/duplicate | Preserve affordances; **replace WhatsApp's generic arrow** with WhatsApp glyph |
| Record Session | Bill/contributor/attendee fields and Save/check | Already recognizable; do not introduce unnecessary icons into each form field |
| Activity | Session/cup, expanded details | Preserve consistent icons |
| Settlements | Time-period headings, action buttons, summary | Financial clarity matters more than adding extra symbols; leave net ledger untouched |
| Notification center | Before: every non-expense event showed group/people | Map payments and settlements to receipt, expense to cup, membership to people |
| Profile/Settings | Existing install icon, logout | Introduce push bell, update/download/refresh, installed version; consistent labels |
| PWA home-screen icon | Uploaded icon PNGs | Verified **byte-for-byte equal** to the approved Chai Ledger #03 icon asset pack; no change needed |
| Public Privacy page | Push delivery not disclosed | Draft disclosure updated; **operator must review** before publishing |

Additional checks: `index.html` retains app title and manifest, semantic buttons have visible labels or `aria-label`, WhatsApp opens via an opt-in link, and fallback inbox remains usable without Web Push.

### Follow-up observations (not silently modified)
- Single large React entry chunk (~538 kB minified) should eventually be code-split; Vite emits a non-blocking performance warning.
- `SUPPORT_EMAIL_HERE` is present in the uploaded public legal pages. **Replace before deploying any revised policy**.
- Supabase financial RPCs and existing ledger business logic remain unchanged in this patch.
- Device/browser push and mobile layouts need live Chrome Android, iOS Home Screen, desktop Firefox browser, and a multi-user production test.
