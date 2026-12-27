-- ScribeConnect 1/3: tables, constraints and indexes

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'student' check (role in ('student', 'scribe', 'admin')),
  full_name text not null check (char_length(trim(full_name)) between 2 and 100),
  phone text not null default '' check (char_length(phone) <= 30),
  city text not null default '' check (char_length(city) <= 80),
  created_at timestamptz not null default now()
);

create table public.scribe_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  subjects text[] not null check (cardinality(subjects) between 1 and 30),
  languages text[] not null check (cardinality(languages) between 1 and 20),
  education_level text not null check (char_length(education_level) between 2 and 80),
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'rejected')),
  updated_at timestamptz not null default now()
);

create table public.exam_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  exam_name text not null check (char_length(trim(exam_name)) between 3 and 120),
  subject text not null check (char_length(trim(subject)) between 2 and 80),
  language text not null check (char_length(trim(language)) between 2 and 40),
  city text not null check (char_length(trim(city)) between 2 and 80),
  venue text not null check (char_length(trim(venue)) between 3 and 200),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  support_needed text not null check (char_length(trim(support_needed)) between 5 and 1000),
  scribe_rules text not null default '' check (char_length(scribe_rules) <= 1000),
  status text not null default 'pending_review'
    check (status in ('pending_review', 'open', 'assigned', 'completed', 'rejected', 'cancelled')),
  rejection_reason text,
  student_confirmed_at timestamptz,
  scribe_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '12 hours')
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.exam_requests (id) on delete cascade,
  scribe_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('primary', 'backup')),
  -- released: the exam was cancelled, or a backup was not needed in the end
  status text not null default 'active'
    check (status in ('active', 'withdrawn', 'completed', 'released')),
  created_at timestamptz not null default now(),
  unique (request_id, scribe_id)
);

-- The database itself guarantees at most one active primary and one active backup.
create unique index one_active_scribe_per_slot
  on public.assignments (request_id, kind) where status = 'active';

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  request_id uuid references public.exam_requests (id) on delete cascade,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.request_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.exam_requests (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  event text not null,
  created_at timestamptz not null default now()
);

create index exam_requests_student_idx on public.exam_requests (student_id);
create index exam_requests_status_idx on public.exam_requests (status, starts_at);
create index assignments_scribe_idx on public.assignments (scribe_id, status);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index request_events_request_idx on public.request_events (request_id, id);
