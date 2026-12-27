-- ScribeConnect 2/3: who can read and change what
-- Users read tables directly (filtered by the policies below), but almost every
-- write goes through the functions in 003_functions.sql.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- Verified scribe, same city, subject and language, exam still ahead, not
-- involved in this request before, and free at that time.
create function private.scribe_fits(p_scribe uuid, p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.exam_requests r
    join public.profiles p on p.id = p_scribe and p.role = 'scribe'
    join public.scribe_profiles s on s.user_id = p.id
    where r.id = p_request
      and s.verification_status = 'verified'
      and lower(trim(p.city)) = lower(trim(r.city))
      and r.subject = any (s.subjects)
      and r.language = any (s.languages)
      and r.starts_at > now()
      and not exists (
        select 1 from public.assignments a
        where a.request_id = r.id and a.scribe_id = p_scribe
      )
      and not exists (
        select 1
        from public.assignments a
        join public.exam_requests other on other.id = a.request_id
        where a.scribe_id = p_scribe and a.status = 'active'
          and other.starts_at < r.ends_at and other.ends_at > r.starts_at
      )
  );
$$;

create function private.has_free_slot(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.exam_requests r
    where r.id = p_request and (
      r.status = 'open'
      or (r.status = 'assigned' and not exists (
        select 1 from public.assignments a
        where a.request_id = r.id and a.kind = 'backup' and a.status = 'active'
      ))
    )
  );
$$;

-- The student who owns the request, or a scribe who joined and did not withdraw.
create function private.is_party(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.exam_requests
    where id = p_request and student_id = (select auth.uid())
  ) or exists (
    select 1 from public.assignments
    where request_id = p_request and scribe_id = (select auth.uid()) and status <> 'withdrawn'
  );
$$;

-- Contact details are shared only while a student and scribe work together.
create function private.shares_active_exam(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.assignments a
    join public.exam_requests r on r.id = a.request_id
    where a.status = 'active' and (
      (r.student_id = (select auth.uid()) and a.scribe_id = p_user)
      or (a.scribe_id = (select auth.uid()) and r.student_id = p_user)
    )
  );
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated, service_role;

alter table public.profiles enable row level security;
alter table public.scribe_profiles enable row level security;
alter table public.exam_requests enable row level security;
alter table public.assignments enable row level security;
alter table public.notifications enable row level security;
alter table public.request_events enable row level security;

revoke all on public.profiles, public.scribe_profiles, public.exam_requests,
  public.assignments, public.notifications, public.request_events from anon, authenticated;
grant select on public.profiles, public.scribe_profiles, public.exam_requests,
  public.assignments, public.notifications, public.request_events to authenticated;
grant all on public.profiles, public.scribe_profiles, public.exam_requests,
  public.assignments, public.notifications, public.request_events to service_role;

-- Column-level grants: nobody can change their own role.
grant update (full_name, phone, city) on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "Read own, shared or all as admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()) or private.shares_active_exam(id));
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Read own, shared or all as admin" on public.scribe_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin())
    or private.shares_active_exam(user_id));

create policy "Parties, admins and matching scribes" on public.exam_requests for select to authenticated
  using (
    student_id = (select auth.uid())
    or (select private.is_admin())
    or private.is_party(id)
    or (private.has_free_slot(id) and private.scribe_fits((select auth.uid()), id))
  );

create policy "Own assignments, own requests, or admin" on public.assignments for select to authenticated
  using (
    scribe_id = (select auth.uid())
    or (select private.is_admin())
    or exists (
      select 1 from public.exam_requests r
      where r.id = request_id and r.student_id = (select auth.uid())
    )
  );

create policy "Read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Mark own notifications read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Timeline for parties and admins" on public.request_events for select to authenticated
  using ((select private.is_admin()) or private.is_party(request_id));

-- Live notification bell (this publication exists on every Supabase project).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
