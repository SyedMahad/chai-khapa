-- One-time production activation. FIRST create these Supabase Vault secrets
-- in the Supabase SQL Editor, never in Git or frontend environment variables:
--   select vault.create_secret('https://YOUR_REF.supabase.co/functions/v1/push-dispatch', 'ck_push_function_url');
--   select vault.create_secret('RANDOM_64_HEX_CHARACTER_PUSH_DISPATCH_TOKEN', 'ck_push_dispatch_token');
-- PUSH_DISPATCH_TOKEN must also be set on the Edge Function using `supabase secrets set`.
-- Then enable pg_net in Database -> Extensions and run the statement below.
-- The job uses the exact same bearer secret as the Edge Function.
select cron.schedule(
  'chai-khapa-push-dispatch', '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='ck_push_function_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='ck_push_dispatch_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 8000
  );
  $$
);
