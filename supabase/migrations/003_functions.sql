-- ScribeConnect 3/3: the workflow
-- Each function checks the caller, locks the rows it needs, changes the status,
-- and writes the timeline and notifications in one transaction.
-- Lock order is always scribe first, then request, to avoid deadlocks.

-- New sign-ups get a profile. Only student or scribe can be chosen.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 100);
begin
  insert into public.profiles (id, role, full_name)
  values (
    new.id,
    case when new.raw_user_meta_data ->> 'role' = 'scribe' then 'scribe' else 'student' end,
    case when char_length(v_name) >= 2 then v_name else 'New user' end
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Internal helpers -----------------------------------------------------------

create function private.require_role(p_role text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (
    select 1 from public.profiles where id = v_uid and role = p_role
  ) then
    raise exception 'You do not have permission to do this.';
  end if;
  return v_uid;
end $$;

create function private.notify(p_user uuid, p_request uuid, p_message text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, request_id, message)
  values (p_user, p_request, p_message);
$$;

create function private.notify_admins(p_request uuid, p_message text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, request_id, message)
  select id, p_request, p_message from public.profiles where role = 'admin';
$$;

create function private.notify_matches(p_request uuid, p_message text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, request_id, message)
  select s.user_id, p_request, p_message
  from public.scribe_profiles s
  where s.verification_status = 'verified' and private.scribe_fits(s.user_id, p_request);
$$;

create function private.log_event(p_request uuid, p_event text) returns void
language sql security definer set search_path = '' as $$
  insert into public.request_events (request_id, actor_id, event)
  values (p_request, auth.uid(), p_event);
$$;

-- Takes a scribe off an exam, promoting the backup or reopening the request.
-- The caller must already hold the lock on the request.
create function private.release_scribe(p_request uuid, p_scribe uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.exam_requests;
  v_kind text;
  v_backup uuid;
begin
  select * into v_request from public.exam_requests where id = p_request;
  update public.assignments set status = 'withdrawn'
    where request_id = p_request and scribe_id = p_scribe and status = 'active'
    returning kind into v_kind;
  if v_kind is null then
    raise exception 'There is no active assignment to withdraw from.';
  end if;

  if v_kind = 'backup' then
    perform private.log_event(p_request, 'Backup scribe withdrew');
    perform private.notify(v_request.student_id, p_request,
      'Your backup scribe for ' || v_request.exam_name || ' withdrew. Your main scribe is still confirmed.');
    perform private.notify_matches(p_request, 'A backup scribe is needed for ' || v_request.exam_name || '.');
    return;
  end if;

  update public.assignments set kind = 'primary'
    where request_id = p_request and kind = 'backup' and status = 'active'
    returning scribe_id into v_backup;

  if v_backup is not null then
    update public.exam_requests set updated_at = now() where id = p_request;
    perform private.log_event(p_request, 'Main scribe withdrew and the backup stepped in');
    perform private.notify(v_backup, p_request,
      'You are now the main scribe for ' || v_request.exam_name || '.');
    perform private.notify(v_request.student_id, p_request,
      'Your scribe for ' || v_request.exam_name || ' withdrew. Your backup scribe has taken over.');
    perform private.notify_matches(p_request, 'A backup scribe is needed for ' || v_request.exam_name || '.');
  else
    update public.exam_requests set status = 'open', updated_at = now() where id = p_request;
    perform private.log_event(p_request, 'Scribe withdrew and the request reopened');
    perform private.notify(v_request.student_id, p_request,
      'Your scribe for ' || v_request.exam_name || ' withdrew. We have alerted other matching scribes.');
    perform private.notify_matches(p_request, 'A scribe is urgently needed for ' || v_request.exam_name || '.');
    perform private.notify_admins(p_request, v_request.exam_name || ' has lost its scribe and is open again.');
  end if;
end $$;

-- Student actions --------------------------------------------------------------

-- Creates a request, or edits one that is waiting for review or was rejected.
create function public.save_request(
  p_id uuid, p_exam_name text, p_subject text, p_language text, p_city text, p_venue text,
  p_starts_at timestamptz, p_ends_at timestamptz, p_support_needed text, p_scribe_rules text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('student');
  v_request public.exam_requests;
  v_id uuid;
begin
  if p_starts_at is null or p_starts_at <= now() then
    raise exception 'The exam must start in the future.';
  end if;
  if p_ends_at is null or p_ends_at <= p_starts_at or p_ends_at > p_starts_at + interval '12 hours' then
    raise exception 'The exam must end after it starts and last 12 hours or less.';
  end if;

  if p_id is null then
    insert into public.exam_requests
      (student_id, exam_name, subject, language, city, venue, starts_at, ends_at, support_needed, scribe_rules)
    values (v_uid, trim(p_exam_name), p_subject, p_language, trim(p_city), trim(p_venue),
      p_starts_at, p_ends_at, trim(p_support_needed), trim(coalesce(p_scribe_rules, '')))
    returning id into v_id;
    perform private.log_event(v_id, 'Request submitted');
  else
    select * into v_request from public.exam_requests
      where id = p_id and student_id = v_uid for update;
    if not found then raise exception 'Request not found.'; end if;
    if v_request.status not in ('pending_review', 'rejected') then
      raise exception 'This request can no longer be edited.';
    end if;
    update public.exam_requests set
      exam_name = trim(p_exam_name), subject = p_subject, language = p_language,
      city = trim(p_city), venue = trim(p_venue), starts_at = p_starts_at, ends_at = p_ends_at,
      support_needed = trim(p_support_needed), scribe_rules = trim(coalesce(p_scribe_rules, '')),
      status = 'pending_review', rejection_reason = null, updated_at = clock_timestamp()
    where id = p_id;
    v_id := p_id;
    perform private.log_event(v_id,
      case when v_request.status = 'rejected' then 'Request corrected and resubmitted' else 'Request edited' end);
  end if;
  perform private.notify_admins(v_id, trim(p_exam_name) || ' is waiting for review.');
  return v_id;
end $$;

create function public.cancel_request(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('student');
  v_request public.exam_requests;
begin
  select * into v_request from public.exam_requests
    where id = p_request and student_id = v_uid for update;
  if not found then raise exception 'Request not found.'; end if;
  if v_request.status in ('completed', 'cancelled') then
    raise exception 'This request is already closed.';
  end if;
  update public.exam_requests set status = 'cancelled', updated_at = now() where id = p_request;
  insert into public.notifications (user_id, request_id, message)
    select scribe_id, p_request, v_request.exam_name || ' was cancelled by the student. You are no longer needed.'
    from public.assignments where request_id = p_request and status = 'active';
  update public.assignments set status = 'released' where request_id = p_request and status = 'active';
  perform private.log_event(p_request, 'Request cancelled by the student');
end $$;

-- Admin actions ----------------------------------------------------------------

-- p_seen_updated_at stops an admin approving details that changed after the page loaded.
create function public.review_request(
  p_request uuid, p_approve boolean, p_reason text, p_seen_updated_at timestamptz
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_request public.exam_requests;
begin
  perform private.require_role('admin');
  select * into v_request from public.exam_requests where id = p_request for update;
  if not found then raise exception 'Request not found.'; end if;
  if v_request.status <> 'pending_review' then
    raise exception 'This request has already been reviewed or closed.';
  end if;
  if v_request.updated_at is distinct from p_seen_updated_at then
    raise exception 'The student just changed this request. Refresh and check it again.';
  end if;

  if p_approve then
    if v_request.starts_at <= now() then
      raise exception 'This exam has already started, so it cannot be approved.';
    end if;
    update public.exam_requests set status = 'open', updated_at = now() where id = p_request;
    perform private.log_event(p_request, 'Approved and open to scribes');
    perform private.notify(v_request.student_id, p_request,
      v_request.exam_name || ' was approved. We are now looking for a scribe.');
    perform private.notify_matches(p_request, 'New exam that matches you: ' || v_request.exam_name || '.');
  else
    if char_length(trim(coalesce(p_reason, ''))) < 5 then
      raise exception 'Give the student a reason of at least 5 characters.';
    end if;
    update public.exam_requests
      set status = 'rejected', rejection_reason = left(trim(p_reason), 500), updated_at = now()
      where id = p_request;
    perform private.log_event(p_request, 'Changes requested by the admin');
    perform private.notify(v_request.student_id, p_request,
      v_request.exam_name || ' needs changes: ' || left(trim(p_reason), 500));
  end if;
end $$;

create function public.verify_scribe(p_scribe uuid, p_verify boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_new text := case when p_verify then 'verified' else 'rejected' end;
  v_request uuid;
begin
  perform private.require_role('admin');
  select verification_status into v_status from public.scribe_profiles
    where user_id = p_scribe for update;
  if not found then raise exception 'Scribe not found.'; end if;
  if v_status = v_new then raise exception 'This scribe is already %.', v_new; end if;

  update public.scribe_profiles set verification_status = v_new, updated_at = now()
    where user_id = p_scribe;
  if p_verify then
    perform private.notify(p_scribe, null, 'You are verified. Matching exams now appear on your dashboard.');
  else
    -- Take the scribe off future exams so students are not left relying on them.
    for v_request in
      select r.id from public.assignments a
      join public.exam_requests r on r.id = a.request_id
      where a.scribe_id = p_scribe and a.status = 'active' and r.starts_at > now()
      order by r.id
      for update of r
    loop
      perform private.release_scribe(v_request, p_scribe);
    end loop;
    perform private.notify(p_scribe, null,
      'Your scribe profile was not verified. Update your details to ask for another review.');
  end if;
end $$;

-- Scribe actions -----------------------------------------------------------------

create function public.save_scribe_profile(
  p_full_name text, p_phone text, p_city text,
  p_subjects text[], p_languages text[], p_education_level text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('scribe');
  v_old public.scribe_profiles;
  v_needs_review boolean;
begin
  if char_length(trim(coalesce(p_city, ''))) < 2 then raise exception 'Enter your city.'; end if;
  if char_length(trim(coalesce(p_phone, ''))) < 7 then raise exception 'Enter a phone number students can call.'; end if;
  select * into v_old from public.scribe_profiles where user_id = v_uid for update;
  -- New, previously rejected, or changed qualifications: an admin checks again.
  v_needs_review := v_old.user_id is null
    or v_old.verification_status = 'rejected'
    or v_old.education_level <> p_education_level;

  update public.profiles
    set full_name = trim(p_full_name), phone = trim(p_phone), city = trim(p_city)
    where id = v_uid;
  insert into public.scribe_profiles (user_id, subjects, languages, education_level)
    values (v_uid, p_subjects, p_languages, p_education_level)
  on conflict (user_id) do update set
    subjects = excluded.subjects, languages = excluded.languages,
    education_level = excluded.education_level, updated_at = now(),
    verification_status = case when v_needs_review then 'pending'
      else public.scribe_profiles.verification_status end;
  if v_needs_review then
    perform private.notify_admins(null, trim(p_full_name) || ' is waiting for scribe verification.');
  end if;
end $$;

create function public.accept_request(p_request uuid, p_kind text, p_meets_rules boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('scribe');
  v_status text;
  v_request public.exam_requests;
begin
  select verification_status into v_status from public.scribe_profiles
    where user_id = v_uid for update;
  if v_status is distinct from 'verified' then
    raise exception 'An admin must verify you before you can accept exams.';
  end if;
  if p_meets_rules is not true then
    raise exception 'Confirm that you meet the exam rules first.';
  end if;
  if p_kind is null or p_kind not in ('primary', 'backup') then
    raise exception 'Choose main or backup scribe.';
  end if;

  select * into v_request from public.exam_requests where id = p_request for update;
  if not found or v_request.status not in ('open', 'assigned') then
    raise exception 'This exam is no longer open.';
  end if;
  if not private.scribe_fits(v_uid, p_request) then
    raise exception 'This exam does not match your profile, or it clashes with another exam you accepted.';
  end if;

  if p_kind = 'primary' then
    if v_request.status <> 'open' then
      raise exception 'Another scribe just took this exam. Refresh to see if you can join as backup.';
    end if;
    insert into public.assignments (request_id, scribe_id, kind) values (p_request, v_uid, 'primary');
    update public.exam_requests set status = 'assigned', updated_at = now() where id = p_request;
    perform private.log_event(p_request, 'Scribe confirmed');
    perform private.notify(v_request.student_id, p_request,
      'Good news: a scribe accepted ' || v_request.exam_name || '. You can now see their contact details.');
  else
    if v_request.status <> 'assigned' then
      raise exception 'This exam still needs a main scribe. Refresh and accept it as the main scribe.';
    end if;
    if not private.has_free_slot(p_request) then
      raise exception 'This exam already has a backup scribe.';
    end if;
    insert into public.assignments (request_id, scribe_id, kind) values (p_request, v_uid, 'backup');
    perform private.log_event(p_request, 'Backup scribe joined');
    perform private.notify(v_request.student_id, p_request,
      'A backup scribe joined ' || v_request.exam_name || '.');
  end if;
end $$;

create function public.withdraw_assignment(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_role('scribe');
  v_request public.exam_requests;
begin
  select * into v_request from public.exam_requests where id = p_request for update;
  if not found or v_request.status <> 'assigned' then
    raise exception 'There is no active assignment to withdraw from.';
  end if;
  if v_request.starts_at <= now() then
    raise exception 'The exam has started, so you can no longer withdraw.';
  end if;
  perform private.release_scribe(p_request, v_uid);
end $$;

-- Shared ---------------------------------------------------------------------------

create function public.confirm_completion(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_request public.exam_requests;
  v_scribe uuid;
begin
  select * into v_request from public.exam_requests where id = p_request for update;
  select scribe_id into v_scribe from public.assignments
    where request_id = p_request and kind = 'primary' and status = 'active';
  if v_uid is null or v_request.id is null
     or (v_uid is distinct from v_request.student_id and v_uid is distinct from v_scribe) then
    raise exception 'You do not have permission to do this.';
  end if;
  if v_request.status <> 'assigned' then raise exception 'This exam is not in progress.'; end if;
  if v_request.ends_at > now() then
    raise exception 'You can confirm once the exam has ended.';
  end if;

  if v_uid = v_request.student_id then
    if v_request.student_confirmed_at is not null then raise exception 'You already confirmed this exam.'; end if;
    update public.exam_requests set student_confirmed_at = now(), updated_at = now()
      where id = p_request returning * into v_request;
    perform private.log_event(p_request, 'Student confirmed the exam took place');
  else
    if v_request.scribe_confirmed_at is not null then raise exception 'You already confirmed this exam.'; end if;
    update public.exam_requests set scribe_confirmed_at = now(), updated_at = now()
      where id = p_request returning * into v_request;
    perform private.log_event(p_request, 'Scribe confirmed the exam took place');
  end if;

  if v_request.student_confirmed_at is not null and v_request.scribe_confirmed_at is not null then
    update public.exam_requests set status = 'completed' where id = p_request;
    update public.assignments
      set status = case when kind = 'primary' then 'completed' else 'released' end
      where request_id = p_request and status = 'active';
    perform private.log_event(p_request, 'Exam completed');
    perform private.notify(v_request.student_id, p_request, v_request.exam_name || ' is complete.');
    perform private.notify(v_scribe, p_request, v_request.exam_name || ' is complete. Thank you for helping.');
  else
    perform private.notify(
      case when v_uid = v_scribe then v_request.student_id else v_scribe end, p_request,
      'Please confirm that ' || v_request.exam_name || ' took place.');
  end if;
end $$;

-- Only signed-in users can call the public functions; helpers are internal.
revoke all on function private.handle_new_user(), private.require_role(text),
  private.notify(uuid, uuid, text), private.notify_admins(uuid, text),
  private.notify_matches(uuid, text), private.log_event(uuid, text),
  private.release_scribe(uuid, uuid) from public;

revoke all on function
  public.save_request(uuid, text, text, text, text, text, timestamptz, timestamptz, text, text),
  public.cancel_request(uuid), public.review_request(uuid, boolean, text, timestamptz),
  public.verify_scribe(uuid, boolean),
  public.save_scribe_profile(text, text, text, text[], text[], text),
  public.accept_request(uuid, text, boolean), public.withdraw_assignment(uuid),
  public.confirm_completion(uuid) from public, anon;
grant execute on function
  public.save_request(uuid, text, text, text, text, text, timestamptz, timestamptz, text, text),
  public.cancel_request(uuid), public.review_request(uuid, boolean, text, timestamptz),
  public.verify_scribe(uuid, boolean),
  public.save_scribe_profile(text, text, text, text[], text[], text),
  public.accept_request(uuid, text, boolean), public.withdraw_assignment(uuid),
  public.confirm_completion(uuid) to authenticated;
