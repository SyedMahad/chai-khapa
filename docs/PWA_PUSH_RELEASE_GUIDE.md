# Chai Khapa — Web Push, updates & icon audit (2 November 2026)

This is a **patch** for the uploaded `chai-khapa.zip`, not a replacement application. There are **no modifications to expense/settlement calculations**.

## What is actually shipped?

- ✅ Production build version (`/version.json`, compiled `__CK_APP_VERSION__`), version shown in Profile, manual Check for Updates.
- ✅ Noninterrupting new-release banner and **Update Now / Later**. An active profile/session/group form or an edited settlement selection is marked dirty and cannot be auto-reloaded by Update Now. No automatic service-worker takeover. Check on app open, return to foreground, reconnection, and every 10 minutes while visible.
- ✅ New service worker handles display of Web Push notifications, click-to-open Inbox, network-first navigation; financial data is **never** cached.
- ✅ Opt-in push device management in Profile; explicit permission, enable/disable, logout subscription cleanup.
- ✅ Server-side Supabase Web Push dispatcher, delivery tracking and retries, and a separate pg_cron activation script. Inbox remains the source of truth.
- ✅ Correct WhatsApp icon on invitation sharing; more appropriate payment/expense/group icons in notification feed.
- ✅ Privacy disclosure draft updated for push subscriptions. **Review legal wording and replace any SUPPORT_EMAIL_HERE placeholder before publishing.**
- ✅ Previously approved **Chai Ledger #03 PWA icon is ALREADY present** in your uploaded `public/icons/` (byte-for-byte match). Don't overwrite it.

## Apply safely

1. Commit the current repo; back up the database and verify that you can restore it.
2. Extract the patch ZIP **into your repo root**. Merge changed paths only; retain your own `.env.local`, SQL history, and legal content edits. Review the revised Privacy Policy before publishing.
3. Run `npm run build` and `node tests/pwa-update-checks.mjs`.
4. For service-worker testing use `npm run preview` or the deployed HTTPS site. `npm run dev` intentionally does **not** register a service worker, to avoid disrupting HMR.
5. The app version and update banner work after deployment. To test, keep an old deployed tab open, deploy a new commit, switch back to the tab, and choose Update Now. Try again with unsaved Record Session edits; it should refuse to reload.

**No npm dependencies are added to the frontend.** The server uses `npm:web-push` on Supabase Edge/Deno only.

## Backend activation: push notifications (required for real delivery)

Push is **not live** merely by publishing the frontend. The following require your explicit configuration and actual end-to-end test.

1. Take a database backup and apply `20261102190000_web_push_subscriptions.sql` via `npx supabase db push --linked --dry-run`, then `npx supabase db push --linked`. Verify with `supabase/verification/verify_push_setup.sql`. **Do not attempt to insert devices before this migration.**
2. Generate one VAPID key pair, e.g. `npx --yes web-push generate-vapid-keys` on your own machine. **Keep private key private.** The public key is safe in the frontend.
3. Put `VITE_WEB_PUSH_PUBLIC_KEY=<public VAPID key>` in local `.env.local` and in **Cloudflare Pages build-time environment variables** (Production and Preview as appropriate). Rebuild and redeploy; Vite variables are embedded at build time.
4. Create a local `private-push.env` file **outside source control** with `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:YOUR_REAL_SUPPORT_EMAIL`, and `PUSH_DISPATCH_TOKEN` (a fresh random 64-character hex token; `openssl rand -hex 32`). This file is gitignored by the patch. Do not use a personal secret or put it under `VITE_*`.
5. Set Supabase Edge Function secrets with `npx supabase secrets set --env-file private-push.env`. The hosted function also needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (normally auto-provisioned by Supabase). Never expose a service-role key in the browser.
6. Deploy with `npx supabase functions deploy push-dispatch --no-verify-jwt`. **Security:** JWT verification is disabled solely because the function verifies the long `PUSH_DISPATCH_TOKEN` itself. Do not remove that check.
7. Enable Supabase **Database → Extensions → pg_net**, and confirm `pg_cron` (already enabled for month-end in your project). In Supabase SQL Editor, create two **Vault** secrets: `ck_push_function_url` = `https://YOUR_REF.supabase.co/functions/v1/push-dispatch` and `ck_push_dispatch_token` = the same token in the Edge Function. Do not commit these values. Running `vault.create_secret` once per unique name is sufficient; check for existing secrets first to avoid ambiguous duplicate names.
8. Review and run `supabase/ops/ENABLE_PUSH_CRON.template.sql` in Supabase SQL Editor. It invokes the Edge Function **every minute** via pg_net. Check `cron.job` for `chai-khapa-push-dispatch` and `cron.job_run_details`/Edge Function logs for failures. You can disable it with `supabase/ops/DISABLE_PUSH_CRON.sql`.
9. **Optional low-latency delivery:** create a Supabase Database Webhook for `public.notifications` → `INSERT` → Edge Function `push-dispatch`, POST, with header `Authorization: Bearer <PUSH_DISPATCH_TOKEN>` and `Content-Type: application/json`. This triggers prompt dispatch while minute cron provides retries. The function ignores arbitrary record data; it rereads the notification inbox using server credentials and claims each delivery atomically.

**Do not** schedule a public anonymous endpoint, include your token in the frontend, or use a service-role key as a `VITE_` environment variable. Treat push endpoints and encryption keys as private user-device data.

### PWA push test (2 separate users/devices)

- Sign into Chai Khapa on **Device B**, open Profile, choose **Enable push**. Check the device appears in `push_subscriptions` for **only that authenticated user** (no other user's devices visible).
- With **Device A** create a session including B. Within a minute of push Cron, B should see a generic native notification even with Chai Khapa closed (subject to OS/browser delivery). Tapping it opens the in-app Inbox.
- On B choose **Turn off**; confirm no new native notifications, but the in-app Inbox still records subsequent events.
- Sign out on B and verify the device is unsubscribed. Verify notification privacy, unread count, and no duplicate push deliveries after concurrent cron/webhook calls.
- On iPhone/iPad, install as a Home Screen app before enabling push (iOS/iPadOS 16.4+); browser support varies. A notification permission prompt must come from the user's button click. Some browsers or system settings may block delivery.
- The delivery window is intentionally limited to **new events from the last 72 hours** and does not push old notifications to devices that subscribed afterward.

### Limitations / operational notes

- This adds **delivery infrastructure**, not a guarantee that every device receives every push. Delivery depends on browser/OS and external push services; persistent in-app notifications are the fallback.
- The dispatcher scans up to 250 recent notifications per run, suitable for a small office group, **not a scalable enterprise queue**. Monitor function duration/quota, retry errors, and dead subscriptions. Large-scale rollout would use a dedicated enqueue/outbox system.
- Supabase Free can pause; pg_cron and Edge Functions may be delayed when paused. Set up monitoring. The SQL/Edge Function **has not been executed against your production database** here.
- Existing install icons match approved option #03. OS launchers may hold the old icon; app data and financial history must never be removed merely to refresh an icon.
- Do not rely on text-only unit checks as proof of mobile/PWA behavior. Test Chromium Android, installed iOS Home Screen, desktop Chrome, Firefox browser tabs, and mobile PWA with an actual update.

## UI icon audit

| UI area | Before | Patch |
|---|---|---|
| WhatsApp invitation | Generic arrow | WhatsApp-specific phone/chat glyph; brand green, accessible label |
| Notification inbox | Non-expense events all looked like group events | Expense = cup; payment/settlement = receipt; group = people |
| Version notification | No icon or banner | Download/refresh glyph and clear update action |
| Push preferences | No controls | Notification bell and enabled status |
| Profile / Install | Generic icons | Existing logout and install icons retained |
| Sidebar, group cards, expenses, currency, legal | Already use context-specific icons or text | No gratuitous new decoration |

## Release safety checklist

- `npm run build` succeeds and `node tests/pwa-update-checks.mjs` passes.
- Generated `dist/version.json` and `dist/sw.js` version match.
- `dist/_headers` prevents stale SW/version files on Cloudflare.
- Legal pages remain accessible without sign-in and their changes are approved.
- The financial RPC migration history is unchanged.
- RLS prevents users seeing another user's push devices.
- Edge function rejects unauthenticated calls and doesn't trust incoming webhook record data.
- Public `VITE_WEB_PUSH_PUBLIC_KEY` matches private VAPID key. Both push/cron and version-update flows are tested on a second device.
