-- Read-only structural verification; does not send notifications.
select
  to_regclass('public.push_subscriptions') is not null as push_devices_table,
  to_regclass('public.push_delivery_log') is not null as push_delivery_table,
  to_regprocedure('public.claim_push_delivery(uuid,uuid)') is not null as delivery_claim_rpc,
  (select relrowsecurity from pg_class where oid='public.push_subscriptions'::regclass) as devices_rls,
  (select relrowsecurity from pg_class where oid='public.push_delivery_log'::regclass) as delivery_rls,
  not has_function_privilege('authenticated','public.claim_push_delivery(uuid,uuid)','EXECUTE') as claim_private,
  not has_table_privilege('anon','public.push_subscriptions','SELECT') as anonymous_no_access;
-- Check Cron separately after activation: select jobname, active from cron.job where jobname='chai-khapa-push-dispatch';
