-- Chai Khapa — opt-in Web Push device registry and idempotent delivery claims.
-- Never expose the service role or VAPID private key to a browser.
begin;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_endpoint_length check (length(endpoint) between 20 and 2048),
  constraint push_key_lengths check (length(p256dh) between 20 and 256 and length(auth) between 8 and 128),
  constraint push_ua_length check (user_agent is null or length(user_agent) <= 500)
);
create index push_subscriptions_user on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
create policy push_select_my_devices on public.push_subscriptions for select to authenticated using (user_id=(select auth.uid()));
create policy push_insert_my_device on public.push_subscriptions for insert to authenticated with check (user_id=(select auth.uid()));
create policy push_update_my_device on public.push_subscriptions for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy push_delete_my_device on public.push_subscriptions for delete to authenticated using (user_id=(select auth.uid()));

create table public.push_delivery_log (
  notification_id uuid not null references public.notifications(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  state text not null default 'sending' check (state in ('sending','delivered','failed','dead')),
  attempts integer not null default 1 check (attempts between 1 and 5),
  updated_at timestamptz not null default now(),
  next_attempt_at timestamptz not null default now(),
  last_error text,
  primary key (notification_id,subscription_id)
);
create index push_delivery_retry on public.push_delivery_log(state,next_attempt_at) where state in ('failed','sending');
alter table public.push_delivery_log enable row level security;
grant select, insert, update, delete on public.push_subscriptions to service_role;
grant select, insert, update, delete on public.push_delivery_log to service_role;
grant select on public.notifications to service_role;
revoke all on public.push_delivery_log from public, anon, authenticated;

-- Atomic lease. Only server-side service_role can request a send/retry.
-- Allows retry of failures with backoff and an expired 3-minute sending lease.
create or replace function public.claim_push_delivery(p_notification_id uuid,p_subscription_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_claimed boolean;
begin
  insert into public.push_delivery_log(notification_id,subscription_id,state,attempts,updated_at,next_attempt_at)
  values (p_notification_id,p_subscription_id,'sending',1,now(),now())
  on conflict(notification_id,subscription_id) do update
    set state='sending',attempts=public.push_delivery_log.attempts+1, updated_at=now()
    where public.push_delivery_log.attempts<5 and (
      (public.push_delivery_log.state='failed' and public.push_delivery_log.next_attempt_at<=now())
      or (public.push_delivery_log.state='sending' and public.push_delivery_log.updated_at<now()-interval '3 minutes')
    )
  returning true into v_claimed;
  return coalesce(v_claimed,false);
end;
$$;
revoke all on function public.claim_push_delivery(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_push_delivery(uuid,uuid) to service_role;

commit;
