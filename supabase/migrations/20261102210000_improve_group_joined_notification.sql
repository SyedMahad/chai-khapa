-- The "New group member" notification always used a generic, non-actionable
-- title even when the joining member's name was already known, and never
-- named which group someone joined (ambiguous once a person is in more than
-- one group). Every other notification type already follows a "name +
-- specific action" convention; this brings group.joined in line with that.
create or replace function app_private.join_group(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_invite public.group_invites%rowtype;
  v_group_id uuid;
  v_joined_id uuid;
  v_member_name text;
  v_group_name text;
  v_owner_id uuid;
begin
  if v_actor is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'Invitation link is invalid' using errcode = '22023';
  end if;

  select * into v_invite
  from public.group_invites
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  for update;

  if not found or v_invite.revoked_at is not null or v_invite.expires_at <= now()
     or v_invite.uses >= v_invite.max_uses then
    raise exception 'Invitation is expired, unavailable, or invalid' using errcode = '22023';
  end if;

  select g.id, g.owner_user_id, g.name into v_group_id, v_owner_id, v_group_name
  from public.groups g
  where g.id = v_invite.group_id and g.archived_at is null;
  if v_group_id is null then
    raise exception 'Group is no longer available' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.group_members
    where group_id = v_group_id and user_id = v_actor and left_at is null
  ) then
    return v_group_id;
  end if;

  insert into public.group_members(group_id, user_id, role)
  values (v_group_id, v_actor, 'member')
  on conflict (group_id, user_id) do update
    set role = 'member', joined_at = now(), left_at = null
    where public.group_members.left_at is not null
  returning user_id into v_joined_id;

  -- Concurrent use of a *different* invitation can make this a no-op.
  if v_joined_id is null then return v_group_id; end if;

  update public.group_invites
  set uses = uses + 1
  where id = v_invite.id;

  select coalesce(nullif(btrim(p.first_name || ' ' || p.last_name), ''), 'A colleague')
  into v_member_name
  from public.profiles p where p.user_id = v_actor;

  if v_owner_id <> v_actor then
    insert into public.notifications(
      recipient_user_id, group_id, event_key, type, title, body, target_type, target_id
    ) values (
      v_owner_id, v_group_id,
      'group:' || v_group_id::text || ':joined:' || v_actor::text,
      'group_member_joined',
      coalesce(v_member_name, 'A colleague') || ' joined your group',
      coalesce(v_member_name, 'A colleague') || ' joined ' || coalesce(v_group_name, 'your group') || '.',
      'group', v_group_id
    ) on conflict (recipient_user_id, event_key) do nothing;
  end if;

  return v_group_id;
end;
$$;
