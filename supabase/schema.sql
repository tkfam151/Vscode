-- ClassCode database setup for Supabase.
-- Paste this whole file into the Supabase SQL Editor and press Run. Safe to run more than once.
--
-- After your own account exists (sign up on the site like a student, or use
-- "Continue with Google"), make it an OWNER (runs the whole site, every school
-- and CCA) by running this once, with your email. It only works once the email
-- address has been confirmed:
--
--   update public.profiles set role = 'owner'
--   where id = (select id from auth.users where email = 'you@example.org' and email_confirmed_at is not null);

-- ---------------------------------------------------------------- tables --

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  role text not null check (role in ('admin', 'teacher', 'student')),
  created_at timestamptz not null default now()
);
-- Projects set up with an earlier version of this file only allowed teacher/student.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('owner', 'admin', 'teacher', 'student'));
-- owner: runs the whole ClassCode site (every school and CCA). admin: runs one
-- school or CCA. Owners are made by running SQL (see README), never by the website.

-- Schools and CCAs. Staff (and their classes) belong to one; an admin manages
-- only their own. Staff and classes without one are managed by admins without one.
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  kind text not null default 'school' check (kind in ('school', 'cca')),
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists org_id uuid references public.organizations (id) on delete set null;
-- features the school or CCA has switched off, e.g. {"documents": false}; missing = on
-- The school colour (set under School settings), used by class_roster below.
alter table public.organizations add column if not exists color text check (color is null or color ~ '^#[0-9a-f]{6}$');
-- Letterhead for printed documents: { address, phone, principalTitle, beDates }.
alter table public.organizations add column if not exists print jsonb not null default '{}'
  check (jsonb_typeof(print) = 'object' and octet_length(print::text) <= 2000);
alter table public.organizations add column if not exists features jsonb not null default '{}' check (jsonb_typeof(features) = 'object');
-- the school's own logo (a small picture), shown next to ClassCode on certificates and the school's page
alter table public.organizations add column if not exists logo text
  check (logo is null or (logo ~ '^data:image/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$' and octet_length(logo) <= 400000));
-- the school's own link: classcode.net/<slug> (or <slug>.classcode.net on a host with wildcard subdomains)
alter table public.organizations add column if not exists slug text unique
  check (slug is null or (slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'));

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  join_code text not null unique,
  created_at timestamptz not null default now()
);

alter table public.classes add column if not exists org_id uuid references public.organizations (id) on delete set null;
-- end of term: archived classes are read-only (see the archive section below)
alter table public.classes add column if not exists archived_at timestamptz;

-- Co-teachers: other teachers who share a class with its main teacher.
create table if not exists public.class_teachers (
  class_id uuid not null references public.classes (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  primary key (class_id, teacher_id)
);

-- One enrollment = one student workspace. The enrollment id is the workspace id.
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (class_id, student_id)
);

create table if not exists public.files (
  workspace_id uuid not null references public.enrollments (id) on delete cascade,
  path text not null check (char_length(path) between 1 and 200),
  content text not null default '' check (octet_length(content) <= 3500000),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, path)
);

-- A class's starter files (the teacher's model workspace). Each student gets
-- a copy when they join the class.
create table if not exists public.class_files (
  class_id uuid not null references public.classes (id) on delete cascade,
  path text not null check (char_length(path) between 1 and 200),
  content text not null default '' check (octet_length(content) <= 3500000),
  updated_at timestamptz not null default now(),
  primary key (class_id, path)
);

-- Pictures are stored as text (data URLs), so files may be up to about 3.5 MB.
-- Projects set up with an earlier version of this file had a 256 KB limit.
alter table public.files drop constraint if exists files_content_check;
alter table public.files add constraint files_content_check check (octet_length(content) <= 3500000);
alter table public.class_files drop constraint if exists class_files_content_check;
alter table public.class_files add constraint class_files_content_check check (octet_length(content) <= 3500000);

-- Messages a teacher broadcasts to everyone in a class.
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null default auth.uid(),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists announcements_by_class on public.announcements (class_id, created_at desc);
-- the class stream: pinned and scheduled posts, question posts, and posts by students
alter table public.announcements add column if not exists pinned boolean not null default false;
alter table public.announcements add column if not exists publish_at timestamptz;
alter table public.announcements add column if not exists kind text not null default 'note';
alter table public.announcements add column if not exists question jsonb;
alter table public.announcements add column if not exists by_student boolean not null default false;
alter table public.announcements drop constraint if exists announcements_kind_check;
alter table public.announcements add constraint announcements_kind_check check (kind in ('note', 'question') and (question is null or octet_length(question::text) <= 4000));
alter table public.classes add column if not exists stream_mode text not null default 'comment';
alter table public.classes drop constraint if exists classes_stream_mode_check;
alter table public.classes add constraint classes_stream_mode_check check (stream_mode in ('post', 'comment', 'none'));
alter table public.enrollments add column if not exists stream_muted boolean not null default false;

-- A teacher's own workspace in a class is an enrollment of kind 'teacher'.
alter table public.enrollments add column if not exists kind text not null default 'student';
alter table public.enrollments drop constraint if exists enrollments_kind_check;
alter table public.enrollments add constraint enrollments_kind_check check (kind in ('student', 'teacher'));

-- Extra time for a student on timed quizzes (special educational needs), in
-- percent: 25 means a 20-minute quiz gives them 25 minutes. Set by teachers.
alter table public.enrollments add column if not exists extra_time smallint not null default 0;
alter table public.enrollments drop constraint if exists enrollments_extra_time_check;
alter table public.enrollments add constraint enrollments_extra_time_check check (extra_time between 0 and 200);

-- A student's own time limit for a quiz, in minutes (null: no limit).
create or replace function public.cc_time_limit(p_settings jsonb, p_class uuid, p_student uuid) returns int
language sql stable security definer set search_path = '' as $$
  select case when (p_settings ->> 'timeLimit') is null then null
    else ceil((p_settings ->> 'timeLimit')::int * (100 + coalesce((select e.extra_time from public.enrollments e where e.class_id = p_class and e.student_id = p_student and e.kind = 'student' limit 1), 0)) / 100.0)::int end;
$$;

-- Learning materials a teacher adds to a class: a note (Markdown), a link, or
-- a file (kept as a data URL, up to about 3 MB).
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null default auth.uid(),
  kind text not null check (kind in ('note', 'link', 'file')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (octet_length(body) <= 4200000),
  file_name text check (file_name is null or char_length(file_name) between 1 and 200),
  position double precision not null default extract(epoch from now()),
  created_at timestamptz not null default now(),
  check (kind <> 'link' or body ~* '^https?://')
);
create index if not exists materials_by_class on public.materials (class_id, position);
-- v35: 🙈 hidden materials: the teacher sees them; students don't until the teacher shows them
alter table public.materials add column if not exists hidden boolean not null default false;

alter table public.profiles enable row level security;
alter table public.materials enable row level security;
alter table public.announcements enable row level security;
alter table public.class_files enable row level security;
alter table public.classes enable row level security;
alter table public.enrollments enable row level security;
alter table public.files enable row level security;

-- --------------------------------------------------------------- helpers --
-- "security definer" functions run with the table owner's rights, so they can
-- look things up without tripping over the row rules below. Each one checks
-- auth.uid() (the signed-in user) itself.

-- Create the profile row when an account is created. Every new account starts
-- as a student: people who sign up on the website can only be students.
-- Teacher and admin accounts are created by an admin through the admin-users
-- Edge Function (supabase/functions/admin-users), which upgrades the role
-- right after sending the invite email.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name',
                                         new.raw_user_meta_data ->> 'name', '')), 60);
begin
  if v_name = '' then v_name := left(split_part(coalesce(new.email, 'user'), '@', 1), 60); end if;
  insert into public.profiles (id, display_name, role) values (new.id, v_name, 'student')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists classcode_on_auth_user_created on auth.users;
create trigger classcode_on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Teachers and admins can run classes.
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('teacher', 'admin', 'owner'));
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'owner');
$$;

-- An owner, or an admin of that school/CCA (admins without one manage what has none).
create or replace function public.can_admin_org(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid())
                 and (p.role = 'owner' or (p.role = 'admin' and p.org_id is not distinct from p_org)));
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'owner'));
$$;

-- The class's teacher, a co-teacher, or an admin over its school/CCA (owners: every class).
create or replace function public.is_class_teacher(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes c where c.id = p_class
                 and (c.teacher_id = (select auth.uid())
                      or exists (select 1 from public.class_teachers t where t.class_id = c.id and t.teacher_id = (select auth.uid()))
                      or public.can_admin_org(c.org_id)));
$$;

-- Deleting a class or changing its co-teachers: its main teacher or an admin over it.
create or replace function public.can_manage_class(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes c where c.id = p_class
                 and (c.teacher_id = (select auth.uid()) or public.can_admin_org(c.org_id)));
$$;

-- 'student' if the workspace is the caller's own, 'teacher' if it is in one of
-- their classes (or the caller is an admin), else null.
-- Pair programming: two students in a class the teacher has paired can open
-- and edit each other's workspace (see workspace_role).
create table if not exists public.pairs (
  class_id uuid not null references public.classes (id) on delete cascade,
  a uuid not null references public.profiles (id) on delete cascade,
  b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (class_id, a, b),
  check (a < b)
);
alter table public.pairs enable row level security;

create or replace function public.workspace_role(p_ws uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
           when e.student_id = (select auth.uid()) then 'student'
           when public.is_class_teacher(c.id) then 'teacher'
           when e.kind = 'student'
                and exists (select 1 from public.pairs p where p.class_id = c.id
                            and ((p.a = e.student_id and p.b = (select auth.uid())) or (p.b = e.student_id and p.a = (select auth.uid()))))
                and exists (select 1 from public.enrollments m where m.class_id = c.id and m.student_id = (select auth.uid()) and m.kind = 'student')
             then 'partner'
         end
  from public.enrollments e join public.classes c on c.id = e.class_id
  where e.id = p_ws;
$$;

-- Who may use a live channel. 'ws:<workspace id>' carries a student's terminal
-- and edits; 'class:<class id>' carries who-is-online.
create or replace function public.can_use_topic(p_topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if (select auth.uid()) is null then return false; end if;
  if p_topic like 'ws:%' then
    return public.workspace_role(substring(p_topic from 4)::uuid) is not null;
  elsif p_topic like 'class:%' then
    v_id := substring(p_topic from 7)::uuid;
    return public.is_class_teacher(v_id)
        or exists (select 1 from public.enrollments e where e.class_id = v_id and e.student_id = (select auth.uid()));
  end if;
  return false;
exception when others then
  return false;
end $$;

-- ------------------------------------------------------------- row rules --

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "teacher reads own classes" on public.classes;
create policy "teacher reads own classes" on public.classes for select to authenticated
  using (public.is_class_teacher(id));

drop policy if exists "teacher deletes own classes" on public.classes;
create policy "teacher deletes own classes" on public.classes for delete to authenticated
  using (public.can_manage_class(id));

drop policy if exists "read own or class enrollments" on public.enrollments;
create policy "read own or class enrollments" on public.enrollments for select to authenticated
  using (student_id = (select auth.uid()) or public.is_class_teacher(class_id));

drop policy if exists "teacher removes students" on public.enrollments;
create policy "teacher removes students" on public.enrollments for delete to authenticated
  using (public.is_class_teacher(class_id));

-- Files: the student, the class teacher and admins can read and change them.
drop policy if exists "read workspace files" on public.files;
create policy "read workspace files" on public.files for select to authenticated
  using (public.workspace_role(workspace_id) is not null);

drop policy if exists "student adds files" on public.files;
create policy "student adds files" on public.files for insert to authenticated
  with check (public.workspace_role(workspace_id) is not null);

drop policy if exists "student edits files" on public.files;
create policy "student edits files" on public.files for update to authenticated
  using (public.workspace_role(workspace_id) is not null)
  with check (public.workspace_role(workspace_id) is not null);

drop policy if exists "student deletes files" on public.files;
create policy "student deletes files" on public.files for delete to authenticated
  using (public.workspace_role(workspace_id) is not null);

-- Starter files: only the class's teacher (and admins).
drop policy if exists "teacher manages starter files" on public.class_files;
create policy "teacher manages starter files" on public.class_files for all to authenticated
  using (public.is_class_teacher(class_id))
  with check (public.is_class_teacher(class_id));

create or replace function public.limit_class_files() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.class_files f where f.class_id = new.class_id) >= 100 then
    raise exception 'A class can have at most 100 starter files';
  end if;
  return new;
end $$;

drop trigger if exists classcode_limit_class_files on public.class_files;
create trigger classcode_limit_class_files before insert on public.class_files
  for each row execute function public.limit_class_files();

-- Announcements: the class's teacher (and admins) write them; the class reads them.
create or replace function public.is_class_member(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_class_teacher(p_class)
      or exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = (select auth.uid()) and e.kind = 'student');
$$;

drop policy if exists "class reads announcements" on public.announcements;
create policy "class reads announcements" on public.announcements for select to authenticated
  using (public.is_class_member(class_id));

drop policy if exists "teacher posts announcements" on public.announcements;
create policy "teacher posts announcements" on public.announcements for insert to authenticated
  with check (public.is_class_teacher(class_id) and author_id = (select auth.uid()));

drop policy if exists "teacher deletes announcements" on public.announcements;
create policy "teacher deletes announcements" on public.announcements for delete to authenticated
  using (public.is_class_teacher(class_id));

-- Materials: the class reads them; its teacher (and admins) add, change and remove them.
drop policy if exists "class reads materials" on public.materials;
create policy "class reads materials" on public.materials for select to authenticated
  using (public.is_class_teacher(class_id) or (public.is_class_member(class_id) and not hidden));

drop policy if exists "teacher adds materials" on public.materials;
create policy "teacher adds materials" on public.materials for insert to authenticated
  with check (public.is_class_teacher(class_id));

drop policy if exists "teacher edits materials" on public.materials;
create policy "teacher edits materials" on public.materials for update to authenticated
  using (public.is_class_teacher(class_id))
  with check (public.is_class_teacher(class_id));

drop policy if exists "teacher removes materials" on public.materials;
create policy "teacher removes materials" on public.materials for delete to authenticated
  using (public.is_class_teacher(class_id));

create or replace function public.limit_materials() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.materials m where m.class_id = new.class_id) >= 150 then
    raise exception 'A class can have at most 150 learning materials';
  end if;
  return new;
end $$;

drop trigger if exists classcode_limit_materials on public.materials;
create trigger classcode_limit_materials before insert on public.materials
  for each row execute function public.limit_materials();

-- Keep one workspace from filling the database.
create or replace function public.limit_workspace_files() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.files f where f.workspace_id = new.workspace_id) >= 200 then
    raise exception 'This workspace has reached its limit of 200 files';
  end if;
  return new;
end $$;

drop trigger if exists classcode_limit_files on public.files;
create trigger classcode_limit_files before insert on public.files
  for each row execute function public.limit_workspace_files();

-- Live channels (Supabase Realtime, private channels).
drop policy if exists "classcode live read" on realtime.messages;
create policy "classcode live read" on realtime.messages for select to authenticated
  using (public.can_use_topic((select realtime.topic())));

-- On a class channel only the teacher (or an admin) may broadcast (messages,
-- lowering hands); students may only share their presence (online, ✋).
-- On a workspace channel the student and the teacher both send.
drop policy if exists "classcode live write" on realtime.messages;
create policy "classcode live write" on realtime.messages for insert to authenticated
  with check (
    public.can_use_topic((select realtime.topic()))
    and (
      realtime.messages.extension = 'presence'
      or (select realtime.topic()) not like 'class:%'
      or public.is_class_teacher(substring((select realtime.topic()) from 7)::uuid)
    )
  );

-- ---------------------------------------------------- functions the site calls --

-- Teachers create classes for themselves; admins may create one for any teacher.
drop function if exists public.create_class(text);
create or replace function public.create_class(p_name text, p_teacher uuid default null) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
  v_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_teacher uuid := coalesce(p_teacher, (select auth.uid()));
begin
  if not public.is_staff() then
    raise exception 'Only teachers can create classes';
  end if;
  if v_teacher <> (select auth.uid()) then
    if not public.is_admin() then
      raise exception 'Only admins can create classes for other teachers';
    end if;
    if not exists (select 1 from public.profiles p where p.id = v_teacher and p.role in ('teacher', 'admin', 'owner') and public.can_admin_org(p.org_id)) then
      raise exception 'That person is not a teacher';
    end if;
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'Class name must be 1 to 80 characters';
  end if;
  if (select count(*) from public.classes c where c.teacher_id = v_teacher) >= 100 then
    raise exception 'Class limit reached';
  end if;
  loop
    select string_agg(substr(v_alphabet, 1 + (get_byte(b, i) % 31), 1), '')
      into v_code
      from (select extensions.gen_random_bytes(8) as b) r, generate_series(0, 7) i;
    begin
      insert into public.classes (teacher_id, name, join_code, org_id)
      values (v_teacher, v_name, v_code, (select p.org_id from public.profiles p where p.id = v_teacher))
      returning id into v_id;
      exit;
    exception when unique_violation then
      -- extremely unlikely: try another code
    end;
  end loop;
  return json_build_object('id', v_id);
end $$;

-- p_org: on a school's own link (classcode.net/<school>), only that school's classes can be joined.
drop function if exists public.join_class(text);
-- The order of a class's topics, and whether its join code works.
alter table public.classes add column if not exists topics jsonb not null default '[]';
alter table public.classes drop constraint if exists classes_topics_check;
alter table public.classes add constraint classes_topics_check check (jsonb_typeof(topics) = 'array' and jsonb_array_length(topics) <= 40 and octet_length(topics::text) <= 4000);
alter table public.classes add column if not exists join_open boolean not null default true;
-- How the class is graded: { mode: 'total'|'weighted', categories: [{ id, name, weight }],
-- periods: [{ id, name, start, end }], showOverall }
alter table public.classes add column if not exists grading jsonb not null default '{}';
-- A video call link for the class (Google Meet, Zoom, Teams...)
-- the picture behind the class's name (docs/js/backdrops.js); none: ClassCode picks one
alter table public.classes add column if not exists backdrop text;
alter table public.classes drop constraint if exists classes_backdrop_check;
alter table public.classes add constraint classes_backdrop_check check (backdrop is null or backdrop ~ '^[a-z]{2,20}$');
alter table public.classes add column if not exists meet_link text;
alter table public.classes drop constraint if exists classes_meet_link_check;
alter table public.classes add constraint classes_meet_link_check check (meet_link is null or meet_link ~ '^https://[^\s<>"]{4,400}$');
alter table public.classes drop constraint if exists classes_grading_check;
alter table public.classes add constraint classes_grading_check check (jsonb_typeof(grading) = 'object' and octet_length(grading::text) <= 8000);

create or replace function public.join_class(p_code text, p_org uuid default null) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_class public.classes;
  v_ws uuid;
begin
  -- students, and teachers who join a class (e.g. a CCA) as a learner
  if not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('student', 'teacher')) then
    raise exception 'Only students and teachers can join classes';
  end if;
  select * into v_class from public.classes c
   where c.join_code = regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g')
     and (p_org is null or c.org_id = p_org);
  if not found then
    raise exception 'No class found with that code';
  end if;
  if public.is_class_teacher(v_class.id) then
    raise exception 'You teach this class, so you cannot join it as a student';
  end if;
  if not coalesce(v_class.join_open, true) and not exists (select 1 from public.enrollments e where e.class_id = v_class.id and e.student_id = (select auth.uid())) then
    raise exception 'Joining this class is turned off. Ask your teacher.';
  end if;
  insert into public.enrollments (class_id, student_id) values (v_class.id, (select auth.uid()))
  on conflict (class_id, student_id) do nothing
  returning id into v_ws;
  -- New to this class: start with a copy of the teacher's starter files.
  if v_ws is not null then
    insert into public.files (workspace_id, path, content)
    select v_ws, cf.path, cf.content from public.class_files cf where cf.class_id = v_class.id;
  end if;
  return json_build_object('id', v_class.id, 'name', v_class.name);
end $$;

-- my_classes() is further down, with the school admin tools.

create or replace function public.class_roster(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'class', json_build_object('id', c.id, 'name', c.name, 'joinCode', c.join_code, 'joinOpen', c.join_open, 'topics', c.topics, 'meetLink', c.meet_link, 'backdrop', c.backdrop, 'teacherId', c.teacher_id, 'archivedAt', c.archived_at,
                               'teacherName', (select t.display_name from public.profiles t where t.id = c.teacher_id),
                               'orgId', c.org_id, 'orgName', (select o.name from public.organizations o where o.id = c.org_id),
                               'orgLogo', (select o.logo from public.organizations o where o.id = c.org_id),
                               'orgColor', (select o.color from public.organizations o where o.id = c.org_id),
                               'orgPrint', (select o.print from public.organizations o where o.id = c.org_id),
                               'features', coalesce((select o.features from public.organizations o where o.id = c.org_id), '{}'::jsonb),
                               'coTeachers', (select coalesce(json_agg(json_build_object('id', p.id, 'displayName', p.display_name) order by lower(p.display_name)), '[]'::json)
                                              from public.class_teachers x join public.profiles p on p.id = x.teacher_id where x.class_id = c.id)),
    'students', (
      select coalesce(json_agg(json_build_object(
               'workspaceId', e.id, 'studentId', s.id, 'displayName', s.display_name, 'email', u.email, 'extraTime', e.extra_time)
             order by lower(s.display_name)), '[]'::json)
      from public.enrollments e join public.profiles s on s.id = e.student_id join auth.users u on u.id = s.id
      where e.class_id = c.id and e.kind = 'student'))
  from public.classes c
  where c.id = p_class and public.is_class_teacher(c.id);
$$;

-- workspace_info(p_ws) is further down, with the safety settings.

-- The calling teacher's (or admin's) own workspace in a class, made on first
-- use with a copy of the starter files. Returns its id.
create or replace function public.teacher_workspace(p_class uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
begin
  if not public.is_class_teacher(p_class) then
    raise exception 'Class not found';
  end if;
  select e.id into v_ws from public.enrollments e where e.class_id = p_class and e.student_id = (select auth.uid());
  if v_ws is null then
    insert into public.enrollments (class_id, student_id, kind) values (p_class, (select auth.uid()), 'teacher')
    returning id into v_ws;
    insert into public.files (workspace_id, path, content)
    select v_ws, cf.path, cf.content from public.class_files cf where cf.class_id = p_class;
  end if;
  return v_ws;
end $$;

-- Admins: give a class any join code they like (letters and numbers, 4 to 20).
create or replace function public.admin_set_join_code(p_class uuid, p_code text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
begin
  if not exists (select 1 from public.classes c where c.id = p_class and public.can_admin_org(c.org_id)) then
    raise exception 'Only admins can change join codes';
  end if;
  if char_length(v_code) not between 4 and 20 then
    raise exception 'A join code must have 4 to 20 letters or numbers';
  end if;
  if exists (select 1 from public.classes c where c.join_code = v_code and c.id <> p_class) then
    raise exception 'Another class already uses the code %', v_code;
  end if;
  update public.classes c set join_code = v_code where c.id = p_class;
  if not found then
    raise exception 'Class not found';
  end if;
  return json_build_object('id', p_class, 'joinCode', v_code);
end $$;

-- Admins: give a class to another teacher (students, files and messages stay).
create or replace function public.admin_set_class_teacher(p_class uuid, p_teacher uuid) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.classes c where c.id = p_class and public.can_admin_org(c.org_id)) then
    raise exception 'Only admins can change a class''s teacher';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_teacher and p.role in ('teacher', 'admin', 'owner') and public.can_admin_org(p.org_id)) then
    raise exception 'That person is not a teacher';
  end if;
  delete from public.class_teachers where class_id = p_class and teacher_id = p_teacher;
  update public.classes set teacher_id = p_teacher where id = p_class;
  if not found then
    raise exception 'Class not found';
  end if;
  return json_build_object('id', p_class, 'teacherId', p_teacher);
end $$;

-- Give the starter files to students who are already in the class. Only adds
-- files a student doesn't have; never overwrites a student's own work.
create or replace function public.copy_starter_files(p_class uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_files int;
  v_students int;
begin
  if not public.is_class_teacher(p_class) then
    raise exception 'Class not found';
  end if;
  with added as (
    insert into public.files (workspace_id, path, content)
    select e.id, cf.path, cf.content
    from public.enrollments e join public.class_files cf on cf.class_id = e.class_id
    where e.class_id = p_class and e.kind = 'student'
    on conflict (workspace_id, path) do nothing
    returning workspace_id
  )
  select count(*), count(distinct workspace_id) into v_files, v_students from added;
  return json_build_object('files', v_files, 'students', v_students);
end $$;

-- A class's announcements, newest first, with the author's name.
create or replace function public.class_announcements(p_class uuid, p_limit int default 50) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object(
           'id', a.id, 'classId', a.class_id, 'body', a.body, 'createdAt', a.created_at,
           'authorName', coalesce(p.display_name, 'Teacher'))
         order by a.created_at desc), '[]'::json)
  from (select * from public.announcements
        where class_id = p_class and public.is_class_member(p_class)
          and coalesce(kind, 'note') = 'note' and not coalesce(by_student, false)
          and (publish_at is null or publish_at <= now() or public.is_class_teacher(p_class))
        order by created_at desc limit least(greatest(p_limit, 1), 200)) a
  left join public.profiles p on p.id = a.author_id;
$$;

-- A class's materials in order, without file contents (those load when opened).
create or replace function public.class_materials(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object(
           'id', m.id, 'classId', m.class_id, 'kind', m.kind, 'title', m.title,
           'body', case when m.kind = 'file' then null else m.body end,
           'fileName', m.file_name, 'size', case when m.kind = 'file' then octet_length(m.body) end,
           'position', m.position, 'createdAt', m.created_at, 'hidden', m.hidden)
         order by m.position, m.created_at), '[]'::json)
  from public.materials m
  where m.class_id = p_class and public.is_class_member(p_class)
    and (not m.hidden or public.is_class_teacher(p_class));
$$;

-- Teacher and admin accounts, for the admin's "Manage teachers" page.
-- status is 'invited' until the person has set their password from the email.
create or replace function public.admin_list_staff() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can see this';
  end if;
  return (
    select coalesce(json_agg(json_build_object(
             'id', p.id, 'displayName', p.display_name, 'role', p.role, 'email', u.email,
             'status', case when coalesce(u.encrypted_password, '') = '' then 'invited' else 'active' end,
             'classCount', (select count(*) from public.classes c where c.teacher_id = p.id),
             'orgId', p.org_id, 'orgName', (select o.name from public.organizations o where o.id = p.org_id))
           order by case p.role when 'owner' then 0 when 'admin' then 1 else 2 end, lower(p.display_name)), '[]'::json)
    from public.profiles p join auth.users u on u.id = p.id
    where p.role in ('teacher', 'admin', 'owner') and (to_jsonb(p) ->> 'guest_until') is null
      and (public.is_owner() or (p.role <> 'owner' and public.can_admin_org(p.org_id))));
end $$;

-- ------------------------------------------------- assignments and grades --

-- Work a teacher sets: code (files handed in from the workspace) or a quiz.
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  instructions text not null default '' check (octet_length(instructions) <= 200000),
  kind text not null default 'code' check (kind in ('code', 'quiz')),
  due_at timestamptz,
  points numeric(7, 2) not null default 100 check (points >= 0 and points <= 10000),
  -- code: the workspace folder the work goes in, its starter files, and checks students can run
  folder text check (folder is null or folder ~ '^[A-Za-z0-9][A-Za-z0-9 ._-]{0,59}$'),
  starter jsonb not null default '[]' check (jsonb_typeof(starter) = 'array' and octet_length(starter::text) <= 3500000),
  tests jsonb not null default '[]' check (jsonb_typeof(tests) = 'array' and octet_length(tests::text) <= 200000),
  test_file text check (test_file is null or char_length(test_file) <= 200),
  -- quiz: the questions (the answers are kept apart in assignment_keys)
  quiz jsonb not null default '[]' check (jsonb_typeof(quiz) = 'array' and octet_length(quiz::text) <= 500000),
  rubric jsonb not null default '[]' check (jsonb_typeof(rubric) = 'array' and octet_length(rubric::text) <= 50000),
  published boolean not null default true,
  position double precision not null default extract(epoch from now()),
  created_at timestamptz not null default now()
);
create index if not exists assignments_by_class on public.assignments (class_id, position);

-- Quiz answers: only the teacher can read them. { "<question id>": answer }
create table if not exists public.assignment_keys (
  assignment_id uuid primary key references public.assignments (id) on delete cascade,
  answers jsonb not null default '{}' check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 200000)
);

-- One per student per assignment. Students write it only through turn_in /
-- unsubmit below; teachers (and admins) mark it directly.
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'working' check (status in ('working', 'turned_in', 'returned')),
  files jsonb not null default '[]' check (jsonb_typeof(files) = 'array' and octet_length(files::text) <= 4000000),
  answers jsonb not null default '{}' check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 200000),
  turned_in_at timestamptz,
  auto_score numeric(7, 2),
  check_results jsonb,
  score numeric(7, 2) check (score is null or (score >= 0 and score <= 10000)),
  feedback text not null default '' check (octet_length(feedback) <= 20000),
  rubric_scores jsonb not null default '{}' check (jsonb_typeof(rubric_scores) = 'object'),
  comments jsonb not null default '[]' check (jsonb_typeof(comments) = 'array' and octet_length(comments::text) <= 200000),
  graded_at timestamptz,
  returned_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);
create index if not exists submissions_by_class on public.submissions (class_id);

-- Quiz settings (shuffle the order, a time limit in minutes), hints students
-- can reveal one at a time (kept with the answers until revealed), and when a
-- student started a timed quiz / how many hints they used.
alter table public.assignments add column if not exists settings jsonb not null default '{}';
alter table public.assignments drop constraint if exists assignments_settings_check;
alter table public.assignments add constraint assignments_settings_check check (jsonb_typeof(settings) = 'object' and octet_length(settings::text) <= 8000
  and ((settings ->> 'publishAt') is null or (settings ->> 'publishAt') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}'));
alter table public.assignment_keys add column if not exists hints jsonb not null default '[]';
alter table public.assignment_keys drop constraint if exists assignment_keys_hints_check;
alter table public.assignment_keys add constraint assignment_keys_hints_check check (jsonb_typeof(hints) = 'array' and jsonb_array_length(hints) <= 5 and octet_length(hints::text) <= 20000);
alter table public.submissions add column if not exists started_at timestamptz;
alter table public.submissions add column if not exists hints_used int not null default 0;

-- Kinds of work: coding, quiz, written answer, PDF worksheet, drawing, voice/video answer, video lesson.
alter table public.assignments drop constraint if exists assignments_kind_check;
alter table public.assignments add constraint assignments_kind_check check (kind in ('code', 'quiz'));

-- Classwork: the topic an assignment sits under, the students it is for (null = the whole
-- class) and attachments (links, YouTube videos, small files).
alter table public.assignments add column if not exists topic text;
alter table public.assignments drop constraint if exists assignments_topic_check;
alter table public.assignments add constraint assignments_topic_check check (topic is null or char_length(topic) between 1 and 60);
alter table public.assignments add column if not exists assignees uuid[];
alter table public.assignments drop constraint if exists assignments_assignees_check;
alter table public.assignments add constraint assignments_assignees_check check (assignees is null or cardinality(assignees) between 1 and 500);
alter table public.assignments add column if not exists attachments jsonb not null default '[]';
alter table public.assignments drop constraint if exists assignments_attachments_check;
alter table public.assignments add constraint assignments_attachments_check check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 10 and octet_length(attachments::text) <= 2000000);

-- Is an assignment for this student? (null = for everyone in the class)
create or replace function public.cc_for(p_assignees uuid[], p_user uuid) returns boolean
language sql immutable set search_path = '' as $$
  select p_assignees is null or p_user = any (p_assignees);
$$;

-- An assignment students can see: published, and its scheduled time (settings.publishAt) has come.
create or replace function public.cc_open(p_published boolean, p_settings jsonb) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(p_published, false) and coalesce((p_settings ->> 'publishAt')::timestamptz <= now(), true);
$$;

alter table public.assignments enable row level security;
alter table public.assignment_keys enable row level security;
alter table public.submissions enable row level security;

drop policy if exists "class reads assignments" on public.assignments;
create policy "class reads assignments" on public.assignments for select to authenticated
  using (public.is_class_teacher(class_id) or (public.cc_open(published, settings) and public.cc_for(assignees, (select auth.uid())) and public.is_class_member(class_id)));
drop policy if exists "teacher manages assignments" on public.assignments;
create policy "teacher manages assignments" on public.assignments for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));

drop policy if exists "teacher manages keys" on public.assignment_keys;
create policy "teacher manages keys" on public.assignment_keys for all to authenticated
  using (public.is_class_teacher((select a.class_id from public.assignments a where a.id = assignment_id)))
  with check (public.is_class_teacher((select a.class_id from public.assignments a where a.id = assignment_id)));

drop policy if exists "teacher marks submissions" on public.submissions;
create policy "teacher marks submissions" on public.submissions for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));

-- A submission always belongs to its assignment's class.
create or replace function public.submission_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.class_id := (select a.class_id from public.assignments a where a.id = new.assignment_id);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists classcode_submission_defaults on public.submissions;
create trigger classcode_submission_defaults before insert or update on public.submissions
  for each row execute function public.submission_defaults();

create or replace function public.limit_assignments() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.assignments a where a.class_id = new.class_id) >= 300 then
    raise exception 'A class can have at most 300 assignments';
  end if;
  return new;
end $$;
drop trigger if exists classcode_limit_assignments on public.assignments;
create trigger classcode_limit_assignments before insert on public.assignments
  for each row execute function public.limit_assignments();

-- Marks a quiz from its key. Choice: the same option; several: the same set;
-- short answer: any accepted answer, ignoring case and spaces at the ends.
-- Quiz helpers: compare answers ignoring case and extra spaces; read a number or a fraction (3/4).
create or replace function public.cc_norm(p text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g'));
$$;
create or replace function public.cc_number(p text) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  t text := replace(btrim(coalesce(p, '')), ',', '');
begin
  if t ~ '^-?\d+(\.\d+)?$' then return t::numeric; end if;
  if t ~ '^-?\d+\s*/\s*\d+$' then return split_part(t, '/', 1)::numeric / nullif(split_part(t, '/', 2)::numeric, 0); end if;
  return null;
exception when others then return null;
end $$;

-- 🎲 question variants: each student's own numbers (the same as variantValues() in quizscore.js)
create or replace function public.cc_fnv(p text) returns bigint
language plpgsql immutable set search_path = '' as $$
declare x bigint := 2166136261; i int;
begin
  for i in 1 .. coalesce(char_length(p), 0) loop
    x := ((x # ascii(substr(p, i, 1))) * 16777619) % 4294967296;
  end loop;
  return x;
end $$;

-- a formula like "{a} + {b} * 2" worked out with one student's numbers; null if it can't be
create or replace function public.cc_calc(p_formula text, q jsonb, p_who uuid) returns numeric
language plpgsql stable set search_path = '' as $$
declare e text := coalesce(p_formula, ''); k text; lo bigint; hi bigint; v numeric;
begin
  for k in select jsonb_object_keys(coalesce(q -> 'vars', '{}')) loop
    if k !~ '^[a-z]$' then return null; end if;
    lo := (q -> 'vars' -> k ->> 0)::bigint;
    hi := (q -> 'vars' -> k ->> 1)::bigint;
    if hi < lo then return null; end if;
    e := replace(e, '{' || k || '}', (lo + public.cc_fnv(p_who::text || ':' || (q ->> 'id') || ':' || k) % (hi - lo + 1))::text);
  end loop;
  e := btrim(regexp_replace(e, '\s+', ' ', 'g'));
  if e = '' or e !~ '^[0-9+*/(). %-]+$' or position('//' in e) > 0 or e ~ '(^|[^0-9.])0[0-9]' then return null; end if;
  execute 'select (' || regexp_replace(e, '([0-9]+(\.[0-9]+)?)', '\1::numeric', 'g') || ')::numeric' into v;
  return v;
exception when others then
  return null;
end $$;

create or replace function public.quiz_score(p_assignment uuid, p_answers jsonb) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  q jsonb;
  v_key jsonb := coalesce((select k.answers from public.assignment_keys k where k.assignment_id = p_assignment), '{}');
  v_total numeric := 0;
  v_ans jsonb;
  v_right jsonb;
  v_n int;
  v_len int;
  v_num numeric;
begin
  for q in select * from jsonb_array_elements((select a.quiz from public.assignments a where a.id = p_assignment)) loop
    v_ans := p_answers -> (q ->> 'id');
    v_right := v_key -> (q ->> 'id');
    if v_ans is null or v_right is null then continue; end if;
    if (q ->> 'type') = 'short' then
      if exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(v_right) = 'array' then v_right else jsonb_build_array(v_right) end) r
                 where lower(btrim(r)) = lower(btrim(v_ans #>> '{}'))) then
        v_total := v_total + coalesce((q ->> 'points')::numeric, 1);
      end if;
    elsif (q ->> 'type') = 'multi' then
      if jsonb_typeof(v_ans) = 'array' and jsonb_typeof(v_right) = 'array'
         and (select coalesce(array_agg(x order by x), '{}') from jsonb_array_elements_text(v_ans) x)
           = (select coalesce(array_agg(x order by x), '{}') from jsonb_array_elements_text(v_right) x) then
        v_total := v_total + coalesce((q ->> 'points')::numeric, 1);
      end if;
    elsif (q ->> 'type') in ('blanks', 'label', 'match') then
      -- part marks: one share of the points for each blank, label or pair that is right
      if jsonb_typeof(v_ans) = 'array' and jsonb_typeof(v_right) = 'array' and jsonb_array_length(v_right) > 0 then
        v_len := jsonb_array_length(v_right);
        select count(*) into v_n from jsonb_array_elements(v_right) with ordinality r(val, i)
         where exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(r.val) = 'array' then r.val else jsonb_build_array(r.val) end) alt
                       where public.cc_norm(alt) = public.cc_norm(v_ans ->> (r.i::int - 1)));
        v_total := v_total + round(coalesce((q ->> 'points')::numeric, 1) * v_n / v_len, 2);
      end if;
    elsif (q ->> 'type') = 'order' then
      if jsonb_typeof(v_ans) = 'array' and jsonb_typeof(v_right) = 'array' and jsonb_array_length(v_ans) = jsonb_array_length(v_right)
         and not exists (select 1 from jsonb_array_elements_text(v_right) with ordinality r(val, i) where public.cc_norm(r.val) is distinct from public.cc_norm(v_ans ->> (r.i::int - 1))) then
        v_total := v_total + coalesce((q ->> 'points')::numeric, 1);
      end if;
    elsif (q ->> 'type') = 'number' then
      v_num := public.cc_number(v_ans #>> '{}');
      if v_num is not null and jsonb_typeof(v_right) = 'object'
         and abs(v_num - (v_right ->> 'value')::numeric) <= coalesce((v_right ->> 'tol')::numeric, 0) + 0.000000001 then
        v_total := v_total + coalesce((q ->> 'points')::numeric, 1);
      end if;
    elsif (q ->> 'type') = 'calc' then
      -- 🎲 a number with variants: the student's own numbers (the caller is the student)
      v_num := public.cc_number(v_ans #>> '{}');
      if v_num is not null and jsonb_typeof(v_right) = 'object'
         and abs(v_num - public.cc_calc(v_right ->> 'formula', q, (select auth.uid()))) <= greatest(coalesce((v_right ->> 'tol')::numeric, 0), 0.005) + 0.000000001 then
        v_total := v_total + coalesce((q ->> 'points')::numeric, 1);
      end if;
    elsif (q ->> 'type') = 'trace' then
      -- 🧮 trace table: a share of the points for each filled-in cell of the answer
      if jsonb_typeof(v_ans) = 'array' and jsonb_typeof(v_right) = 'array' then
        select count(*) filter (where public.cc_norm(r.val) = coalesce(public.cc_norm(v_ans ->> (r.i::int - 1)), '')), count(*)
          into v_n, v_len
          from jsonb_array_elements_text(v_right) with ordinality r(val, i) where public.cc_norm(r.val) <> '';
        if v_len > 0 then v_total := v_total + round(coalesce((q ->> 'points')::numeric, 1) * v_n / v_len, 2); end if;
      end if;
    elsif (q ->> 'type') = 'faded' then
      -- 🪜 faded examples: a share of the points for each gap (spaces don't matter, || separates other right answers)
      if jsonb_typeof(v_ans) = 'array' and jsonb_typeof(v_right) = 'array' and jsonb_array_length(v_right) > 0 then
        select count(*) filter (where exists (select 1 from unnest(string_to_array(r.val, '||')) alt
                                              where btrim(alt) <> '' and regexp_replace(alt, '\s+', '', 'g') = regexp_replace(coalesce(v_ans ->> (r.i::int - 1), ''), '\s+', '', 'g'))),
               count(*)
          into v_n, v_len
          from jsonb_array_elements_text(v_right) with ordinality r(val, i);
        v_total := v_total + round(coalesce((q ->> 'points')::numeric, 1) * v_n / v_len, 2);
      end if;
    elsif (q ->> 'type') = 'predict' then
      -- predict the output: compared as program output is (cc_out_norm)
      if jsonb_typeof(v_ans) = 'string' and public.cc_out_norm(v_ans #>> '{}') = public.cc_out_norm(v_right #>> '{}') then
        v_total := v_total + coalesce((q ->> 'points')::numeric, 1);
      end if;
    elsif v_ans = v_right then
      -- one answer, and code puzzles (the whole program, indents and all)
      v_total := v_total + coalesce((q ->> 'points')::numeric, 1);
    end if;
  end loop;
  return v_total;
end $$;

-- Students hand in work (again, if they like; a new hand-in waits for the teacher to mark it).
create or replace function public.turn_in(p_assignment uuid, p_files jsonb default '[]', p_answers jsonb default '{}', p_checks jsonb default null) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.assignments;
  v_auto numeric;
  v_hidden_n integer;
  v_hidden_ok integer;
  v_vis_n integer;
  v_vis_ok integer;
  v_row public.submissions;
  v_due timestamptz;
begin
  select * into v_a from public.assignments a where a.id = p_assignment and public.cc_open(a.published, a.settings) and public.cc_for(a.assignees, (select auth.uid()));
  if not found or not exists (select 1 from public.enrollments e where e.class_id = v_a.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Assignment not found';
  end if;
  -- 🧗 learning path: locked until the assignment before it is handed in
  if (v_a.settings ->> 'after') is not null and exists (select 1 from public.assignments p where p.id::text = v_a.settings ->> 'after' and p.class_id = v_a.class_id)
     and not exists (select 1 from public.submissions s where s.assignment_id::text = v_a.settings ->> 'after' and s.student_id = (select auth.uid()) and s.status in ('turned_in', 'returned')) then
    raise exception 'Hand in % first: this one unlocks after it.', (select p.title from public.assignments p where p.id::text = v_a.settings ->> 'after');
  end if;
  -- ⏳ an approved request for more time moves this student's due date
  v_due := coalesce((select s.extended_to from public.submissions s where s.assignment_id = p_assignment and s.student_id = (select auth.uid())), v_a.due_at);
  if v_due is not null and now() > v_due and coalesce((v_a.settings #>> '{late,closed}')::boolean, false) then
    raise exception 'This assignment closed at the due date. Ask your teacher if you need more time.';
  end if;
  if v_a.kind = 'quiz' then v_auto := public.quiz_score(p_assignment, coalesce(p_answers, '{}')); end if;
  -- ✅ marked from the checks: visible ones (run on the student's computer) plus hidden ones (checked on the server)
  if v_a.kind = 'code' and coalesce((v_a.settings ->> 'autoMark')::boolean, false) then
    select coalesce(jsonb_array_length(k.answers -> '__hidden'), 0) into v_hidden_n from public.assignment_keys k where k.assignment_id = p_assignment;
    v_hidden_n := coalesce(v_hidden_n, 0);
    select least(v_hidden_n, r.passed) into v_hidden_ok from public.challenge_results r where r.assignment_id = p_assignment and r.student_id = (select auth.uid());
    v_vis_n := jsonb_array_length(coalesce(v_a.tests, '[]'));
    v_vis_ok := least(v_vis_n, (select count(*) from jsonb_array_elements(case when jsonb_typeof(p_checks) = 'array' then p_checks else '[]' end) x where x ->> 'pass' = 'true'));
    if v_vis_n + v_hidden_n > 0 then
      v_auto := round(v_a.points * (v_vis_ok + coalesce(v_hidden_ok, 0)) / (v_vis_n + v_hidden_n), 1);
    end if;
  end if;
  insert into public.submissions as s (assignment_id, class_id, student_id, status, files, answers, turned_in_at, auto_score, check_results)
  values (p_assignment, v_a.class_id, (select auth.uid()), 'turned_in', coalesce(p_files, '[]'), coalesce(p_answers, '{}'), now(), v_auto, p_checks)
  on conflict (assignment_id, student_id) do update
    set status = 'turned_in', files = excluded.files, answers = excluded.answers, turned_in_at = now(),
        auto_score = excluded.auto_score, check_results = excluded.check_results,
        -- a quiz nobody has marked by hand yet is marked from the key
        score = case when (v_a.kind = 'quiz' or excluded.auto_score is not null) and s.graded_at is null then excluded.auto_score else s.score end
  returning * into v_row;
  if (v_a.kind = 'quiz' or v_auto is not null) and v_row.graded_at is null then
    update public.submissions set score = v_auto where id = v_row.id;
  end if;
  return json_build_object('status', 'turned_in', 'turnedInAt', v_row.turned_in_at, 'late', v_due is not null and v_row.turned_in_at > v_due);
end $$;

-- Hint ladder: a student reveals the next hint (p_more) or just reads the ones
-- already revealed. The teacher sees how many were used.
create or replace function public.reveal_hint(p_assignment uuid, p_more boolean default false) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.assignments;
  v_hints jsonb;
  v_used int;
begin
  select * into v_a from public.assignments a where a.id = p_assignment and public.cc_open(a.published, a.settings) and public.cc_for(a.assignees, (select auth.uid()));
  if not found or not exists (select 1 from public.enrollments e where e.class_id = v_a.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Assignment not found';
  end if;
  v_hints := coalesce((select k.hints from public.assignment_keys k where k.assignment_id = p_assignment), '[]');
  v_used := coalesce((select s.hints_used from public.submissions s where s.assignment_id = p_assignment and s.student_id = (select auth.uid())), 0);
  if p_more and v_used < jsonb_array_length(v_hints) then
    v_used := v_used + 1;
    insert into public.submissions as s (assignment_id, class_id, student_id, hints_used)
    values (p_assignment, v_a.class_id, (select auth.uid()), v_used)
    on conflict (assignment_id, student_id) do update set hints_used = greatest(s.hints_used, excluded.hints_used);
  end if;
  return json_build_object('total', jsonb_array_length(v_hints), 'used', v_used,
    'hints', (select coalesce(json_agg(x.h order by x.n), '[]'::json) from jsonb_array_elements_text(v_hints) with ordinality x(h, n) where x.n <= v_used));
end $$;

-- A timed quiz: the clock starts the first time the student opens it, and
-- doesn't restart. Returns when it started.
create or replace function public.start_quiz(p_assignment uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.assignments;
  v_at timestamptz;
begin
  select * into v_a from public.assignments a where a.id = p_assignment and public.cc_open(a.published, a.settings) and public.cc_for(a.assignees, (select auth.uid())) and a.kind = 'quiz';
  if not found or not exists (select 1 from public.enrollments e where e.class_id = v_a.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Assignment not found';
  end if;
  insert into public.submissions as s (assignment_id, class_id, student_id, started_at)
  values (p_assignment, v_a.class_id, (select auth.uid()), now())
  on conflict (assignment_id, student_id) do update set started_at = coalesce(s.started_at, now())
  returning started_at into v_at;
  return v_at;
end $$;

create or replace function public.unsubmit(p_assignment uuid) returns void
language sql security definer set search_path = '' as $$
  update public.submissions set status = 'working'
  where assignment_id = p_assignment and student_id = (select auth.uid()) and status = 'turned_in';
$$;

-- v35: ⏳ a new due date for one student (an approved request for more time)
alter table public.submissions add column if not exists extended_to timestamptz;

-- A student's view of one submission: the mark, feedback and comments only once it is returned.
create or replace function public.submission_json(s public.submissions, p_full boolean) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'id', s.id, 'assignmentId', s.assignment_id, 'studentId', s.student_id, 'status', s.status,
    'turnedInAt', s.turned_in_at, 'returnedAt', s.returned_at, 'gradedAt', s.graded_at,
    'files', s.files, 'answers', s.answers, 'checkResults', s.check_results,
    'startedAt', s.started_at, 'hintsUsed', s.hints_used, 'extendedTo', s.extended_to,
    'overtime', (select s.started_at is not null and s.turned_in_at is not null and (a.settings ->> 'timeLimit') is not null
                   and s.turned_in_at > s.started_at + make_interval(mins => public.cc_time_limit(a.settings, a.class_id, s.student_id)) + interval '1 minute'
                 from public.assignments a where a.id = s.assignment_id),
    'score', case when p_full or s.status = 'returned' then s.score end,
    'autoScore', case when p_full or s.status = 'returned' then s.auto_score end,
    'feedback', case when p_full or s.status = 'returned' then s.feedback end,
    'rubricScores', case when p_full or s.status = 'returned' then s.rubric_scores end,
    'comments', case when p_full or s.status = 'returned' then s.comments end);
$$;

-- Assignments in a class with, for a student, their own progress.
-- peer review rounds (see "peer review" below)
create table if not exists public.peer_review_rounds (
  assignment_id uuid primary key references public.assignments (id) on delete cascade,
  open boolean not null default true,
  per_student int not null default 2 check (per_student between 1 and 5),
  started_at timestamptz not null default now()
);

create or replace function public.class_assignments(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object(
           'id', a.id, 'classId', a.class_id, 'title', a.title, 'kind', a.kind, 'dueAt', a.due_at, 'points', a.points,
           'folder', a.folder, 'published', a.published, 'position', a.position, 'createdAt', a.created_at,
           'topic', a.topic, 'assignees', case when public.is_class_teacher(p_class) then a.assignees end,
           'questions', jsonb_array_length(a.quiz),
           'settings', jsonb_strip_nulls(jsonb_build_object('publishAt', a.settings -> 'publishAt', 'category', a.settings -> 'category')),
           'toMark', case when public.is_class_teacher(p_class) then (select count(*) from public.submissions s where s.assignment_id = a.id and s.status = 'turned_in' and s.score is null) end,
           'toReturn', case when public.is_class_teacher(p_class) then (select count(*) from public.submissions s where s.assignment_id = a.id and s.status <> 'returned' and s.score is not null) end,
           'peerReview', (select r.open from public.peer_review_rounds r where r.assignment_id = a.id),
           'turnedIn', case when public.is_class_teacher(p_class) then (select count(*) from public.submissions s where s.assignment_id = a.id and s.status <> 'working') end,
           'mine', (select public.submission_json(s, false)::jsonb - 'files' - 'answers' from public.submissions s where s.assignment_id = a.id and s.student_id = (select auth.uid())))
         order by a.position, a.created_at), '[]'::json)
  from public.assignments a
  where a.class_id = p_class and (public.is_class_teacher(p_class) or (public.cc_open(a.published, a.settings) and public.cc_for(a.assignees, (select auth.uid())) and public.is_class_member(p_class)));
$$;

-- One assignment in full (with the quiz key for its teacher) and the caller's own submission.
create or replace function public.get_assignment(p_id uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'id', a.id, 'classId', a.class_id, 'className', c.name, 'title', a.title, 'instructions', a.instructions, 'kind', a.kind,
    'dueAt', a.due_at, 'points', a.points, 'folder', a.folder, 'starter', a.starter, 'tests', a.tests, 'testFile', a.test_file,
    'quiz', a.quiz, 'rubric', a.rubric, 'published', a.published, 'position', a.position, 'createdAt', a.created_at,
    'topic', a.topic, 'attachments', a.attachments, 'assignees', case when public.is_class_teacher(a.class_id) then a.assignees end,
    'settings', case when public.is_class_teacher(a.class_id) or (a.settings ->> 'timeLimit') is null then a.settings
                     else a.settings || jsonb_build_object('timeLimit', public.cc_time_limit(a.settings, a.class_id, (select auth.uid())),
                                                           'extraTime', (select e.extra_time from public.enrollments e where e.class_id = a.class_id and e.student_id = (select auth.uid()) and e.kind = 'student' limit 1)) end,
    'key', case when public.is_class_teacher(a.class_id) then (select k.answers from public.assignment_keys k where k.assignment_id = a.id) end,
    'hints', case when public.is_class_teacher(a.class_id) then (select k.hints from public.assignment_keys k where k.assignment_id = a.id) end,
    'hintCount', coalesce((select jsonb_array_length(k.hints) from public.assignment_keys k where k.assignment_id = a.id), 0),
    'mine', (select public.submission_json(s, false) from public.submissions s where s.assignment_id = a.id and s.student_id = (select auth.uid())))
  from public.assignments a join public.classes c on c.id = a.class_id
  where a.id = p_id and (public.is_class_teacher(a.class_id) or (public.cc_open(a.published, a.settings) and public.cc_for(a.assignees, (select auth.uid())) and public.is_class_member(a.class_id)));
$$;

-- Everything for the gradebook (teacher/admin): students with emails, assignments, and every submission without its files.
create or replace function public.class_gradebook(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'students', (select coalesce(json_agg(json_build_object('studentId', p.id, 'workspaceId', e.id, 'displayName', p.display_name, 'email', u.email)
                 order by lower(p.display_name)), '[]'::json)
                 from public.enrollments e join public.profiles p on p.id = e.student_id join auth.users u on u.id = p.id
                 where e.class_id = p_class and e.kind = 'student'),
    'assignments', (select coalesce(json_agg(json_build_object('id', a.id, 'title', a.title, 'kind', a.kind, 'dueAt', a.due_at,
                     'points', a.points, 'published', a.published, 'folder', a.folder, 'rubric', a.rubric, 'settings', a.settings, 'topic', a.topic, 'assignees', a.assignees, 'createdAt', a.created_at,
                     'hintCount', coalesce((select jsonb_array_length(k.hints) from public.assignment_keys k where k.assignment_id = a.id), 0)) order by a.position, a.created_at), '[]'::json)
                    from public.assignments a where a.class_id = p_class),
    'submissions', (select coalesce(json_agg(public.submission_json(s, true)::jsonb - 'files' - 'answers'), '[]'::json)
                    from public.submissions s where s.class_id = p_class))
  where public.is_class_teacher(p_class);
$$;

-- ------------------------------------------------------- class controls --

-- Lock screens, test mode and a countdown the teacher shows on every student's screen.
alter table public.classes add column if not exists locked boolean not null default false;
alter table public.classes add column if not exists lock_message text not null default '';
alter table public.classes add column if not exists test_mode boolean not null default false;
alter table public.classes add column if not exists timer_end timestamptz;
alter table public.classes add column if not exists timer_label text not null default '';
alter table public.classes add column if not exists objective text not null default '' check (char_length(objective) <= 300);
-- the class leaderboard (points from badges & points) is shown to students only if the teacher turns it on
alter table public.classes add column if not exists show_leaderboard boolean not null default false;
-- v35: 🪜 step checkpoints shown on students' screens: [{ id, name, input, expected, match }], at most 8
alter table public.classes add column if not exists steps jsonb not null default '[]';
alter table public.classes drop constraint if exists classes_steps_check;
alter table public.classes add constraint classes_steps_check check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 8 and octet_length(steps::text) <= 30000);
-- v35: 📚 the class's own contest/battle problems: [{ id, title, level, text, starter, tests: [{ input, output }] }], at most 20
alter table public.classes add column if not exists problems jsonb not null default '[]';
alter table public.classes drop constraint if exists classes_problems_check;
alter table public.classes add constraint classes_problems_check check (jsonb_typeof(problems) = 'array' and jsonb_array_length(problems) <= 20 and octet_length(problems::text) <= 60000);

-- v35: ⏰ timetable: { on, tz, early, lessons: [{ day 1-7, from 'HH:MM', to 'HH:MM' }] }; students' workspaces lock outside lessons
alter table public.classes add column if not exists timetable jsonb not null default '{}';
alter table public.classes drop constraint if exists classes_timetable_check;
alter table public.classes add constraint classes_timetable_check check (jsonb_typeof(timetable) = 'object' and octet_length(timetable::text) <= 8000);

create or replace function public.class_state(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('locked', c.locked, 'lockMessage', c.lock_message, 'testMode', c.test_mode,
                           'timerEnd', c.timer_end, 'timerLabel', c.timer_label, 'showLeaderboard', c.show_leaderboard, 'objective', c.objective,
                           'steps', c.steps, 'problems', c.problems, 'timetable', c.timetable)
  from public.classes c where c.id = p_class and public.is_class_member(p_class);
$$;

create or replace function public.set_class_state(p_class uuid, p_state jsonb) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  update public.classes c set
    locked = coalesce((p_state ->> 'locked')::boolean, c.locked),
    lock_message = left(coalesce(p_state ->> 'lockMessage', c.lock_message), 300),
    test_mode = coalesce((p_state ->> 'testMode')::boolean, c.test_mode),
    timer_end = case when p_state ? 'timerEnd' then (p_state ->> 'timerEnd')::timestamptz else c.timer_end end,
    timer_label = left(coalesce(p_state ->> 'timerLabel', c.timer_label), 80),
    show_leaderboard = coalesce((p_state ->> 'showLeaderboard')::boolean, c.show_leaderboard),
    objective = left(coalesce(p_state ->> 'objective', c.objective), 300),
    steps = case when jsonb_typeof(p_state -> 'steps') = 'array' then p_state -> 'steps' else c.steps end,
    problems = case when jsonb_typeof(p_state -> 'problems') = 'array' then p_state -> 'problems' else c.problems end,
    timetable = case when jsonb_typeof(p_state -> 'timetable') = 'object' then
      jsonb_build_object('on', coalesce((p_state -> 'timetable' ->> 'on')::boolean, false),
                         'tz', left(coalesce(p_state -> 'timetable' ->> 'tz', 'Asia/Bangkok'), 60),
                         'early', greatest(0, least(30, coalesce((p_state -> 'timetable' ->> 'early')::int, 0))),
                         'lessons', case when jsonb_typeof(p_state -> 'timetable' -> 'lessons') = 'array' and jsonb_array_length(p_state -> 'timetable' -> 'lessons') <= 40
                                         then p_state -> 'timetable' -> 'lessons' else '[]'::jsonb end)
      else c.timetable end
  where c.id = p_class;
  return public.class_state(p_class);
end $$;

-- Attendance: which days each student had their workspace open, and for about how long.
create table if not exists public.attendance (
  workspace_id uuid not null references public.enrollments (id) on delete cascade,
  day date not null,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  minutes int not null default 0,
  primary key (workspace_id, day)
);
alter table public.attendance enable row level security;
drop policy if exists "teacher reads attendance" on public.attendance;
create policy "teacher reads attendance" on public.attendance for select to authenticated
  using (public.workspace_role(workspace_id) = 'teacher');

-- Called by the student's workspace when it opens and every few minutes while in use.
create or replace function public.mark_present(p_ws uuid, p_day date) returns void
language sql security definer set search_path = '' as $$
  insert into public.attendance as a (workspace_id, day)
  select e.id, p_day from public.enrollments e
  where e.id = p_ws and e.student_id = (select auth.uid()) and e.kind = 'student'
    and p_day between current_date - 1 and current_date + 1
  on conflict (workspace_id, day) do update
    set last_seen = now(),
        minutes = a.minutes + least(greatest(floor(extract(epoch from now() - a.last_seen) / 60), 0), 6)::int;
$$;

create or replace function public.class_attendance(p_class uuid, p_days int default 14) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('workspaceId', a.workspace_id, 'day', a.day, 'firstSeen', a.first_seen,
                                             'lastSeen', a.last_seen, 'minutes', a.minutes) order by a.day), '[]'::json)
  from public.attendance a join public.enrollments e on e.id = a.workspace_id
  where e.class_id = p_class and public.is_class_teacher(p_class) and a.day >= current_date - least(greatest(p_days, 1), 366);
$$;

-- Students added by email: they join the class automatically the first time they sign in.
create table if not exists public.class_invites (
  class_id uuid not null references public.classes (id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text not null default '' check (char_length(name) <= 60),
  created_at timestamptz not null default now(),
  primary key (class_id, email)
);
alter table public.class_invites enable row level security;
drop policy if exists "teacher manages invites" on public.class_invites;
create policy "teacher manages invites" on public.class_invites for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));

create or replace function public.claim_invites() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower((select u.email from auth.users u where u.id = (select auth.uid())));
  v_inv record;
  v_ws uuid;
  v_n int := 0;
begin
  if v_email is null or not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('student', 'teacher')) then
    return 0;
  end if;
  for v_inv in select * from public.class_invites i where i.email = v_email loop
    -- a teacher is never a student in a class they teach
    continue when public.is_class_teacher(v_inv.class_id);
    insert into public.enrollments (class_id, student_id) values (v_inv.class_id, (select auth.uid()))
    on conflict (class_id, student_id) do nothing
    returning id into v_ws;
    if v_ws is not null then
      insert into public.files (workspace_id, path, content)
      select v_ws, cf.path, cf.content from public.class_files cf where cf.class_id = v_inv.class_id;
      v_n := v_n + 1;
    end if;
    delete from public.class_invites i where i.class_id = v_inv.class_id and i.email = v_email;
  end loop;
  return v_n;
end $$;

-- Code history: earlier versions of each file, kept as students (and teachers) edit.
create table if not exists public.file_versions (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.enrollments (id) on delete cascade,
  path text not null,
  content text not null,
  saved_at timestamptz not null default now(),
  deleted boolean not null default false
);
create index if not exists file_versions_by_file on public.file_versions (workspace_id, path, saved_at desc);
alter table public.file_versions enable row level security;

-- Before a change, keep the old text if the last kept version is more than a
-- minute old. Pictures and very large files are not kept. 60 versions per file.
create or replace function public.keep_file_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.content like 'data:%' or octet_length(old.content) > 300000 or old.path like '%/' then return null; end if;
  if tg_op = 'UPDATE' and new.content = old.content then return null; end if;
  -- the whole workspace is being deleted (student removed, class or account deleted): nothing to keep
  if not exists (select 1 from public.enrollments e where e.id = old.workspace_id) then return null; end if;
  if tg_op = 'DELETE' or not exists (select 1 from public.file_versions v where v.workspace_id = old.workspace_id and v.path = old.path and v.saved_at > now() - interval '1 minute') then
    insert into public.file_versions (workspace_id, path, content, deleted) values (old.workspace_id, old.path, old.content, tg_op = 'DELETE');
    delete from public.file_versions v where v.id in (
      select v2.id from public.file_versions v2 where v2.workspace_id = old.workspace_id and v2.path = old.path
      order by v2.saved_at desc offset 60);
  end if;
  return null;
end $$;
drop trigger if exists classcode_keep_file_version on public.files;
create trigger classcode_keep_file_version after update or delete on public.files
  for each row execute function public.keep_file_version();

create or replace function public.file_history(p_ws uuid, p_path text) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', v.id, 'savedAt', v.saved_at, 'content', v.content, 'deleted', v.deleted) order by v.saved_at desc), '[]'::json)
  from public.file_versions v
  where v.workspace_id = p_ws and v.path = p_path and public.workspace_role(p_ws) is not null;
$$;

-- --------------------------------------------------- help requests --

-- An earlier version had a Gemini AI helper; it was replaced by help requests.
drop function if exists public.class_ai_status(uuid);
drop function if exists public.class_ai_log(uuid, int);
drop table if exists public.ai_messages;
drop table if exists public.class_ai_settings;

-- A student asks their class's teachers for help; teachers (and admins) reply.
create table if not exists public.help_requests (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  workspace_id uuid not null references public.enrollments (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  file_path text check (file_path is null or char_length(file_path) <= 200),
  line int check (line is null or line > 0),
  status text not null default 'open' check (status in ('open', 'answered', 'solved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists help_requests_by_class on public.help_requests (class_id, status, updated_at desc);

create table if not exists public.help_replies (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.help_requests (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists help_replies_by_request on public.help_replies (request_id, id);

-- Everything goes through the functions below; nobody writes the tables directly.
alter table public.help_requests enable row level security;
alter table public.help_replies enable row level security;
drop policy if exists "read help requests" on public.help_requests;
create policy "read help requests" on public.help_requests for select to authenticated
  using (student_id = (select auth.uid()) or public.is_class_teacher(class_id));
drop policy if exists "read help replies" on public.help_replies;
create policy "read help replies" on public.help_replies for select to authenticated
  using (exists (select 1 from public.help_requests r where r.id = request_id
                 and (r.student_id = (select auth.uid()) or public.is_class_teacher(r.class_id))));

-- A student asks for help from their own workspace.
create or replace function public.create_help_request(p_ws uuid, p_message text, p_file text default null, p_line int default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ws public.enrollments;
  v_id uuid;
begin
  select * into v_ws from public.enrollments e where e.id = p_ws and e.student_id = (select auth.uid()) and e.kind = 'student';
  if not found then raise exception 'You can only ask for help from your own workspace'; end if;
  if char_length(btrim(coalesce(p_message, ''))) = 0 then raise exception 'Write what you need help with'; end if;
  if (select count(*) from public.help_requests r where r.student_id = v_ws.student_id and r.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'You have sent a lot of requests. Wait for your teacher to answer.';
  end if;
  insert into public.help_requests (class_id, workspace_id, student_id, message, file_path, line)
  values (v_ws.class_id, v_ws.id, v_ws.student_id, left(btrim(p_message), 2000), nullif(left(p_file, 200), ''), p_line)
  returning id into v_id;
  return v_id;
end $$;

-- A reply from a teacher (marks it answered) or from the student (opens it again).
create or replace function public.reply_help_request(p_request uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.help_requests;
  v_teacher boolean;
begin
  select * into v_r from public.help_requests r where r.id = p_request;
  if not found then raise exception 'Request not found'; end if;
  v_teacher := public.is_class_teacher(v_r.class_id);
  if not v_teacher and v_r.student_id <> (select auth.uid()) then raise exception 'Request not found'; end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 then raise exception 'Write a reply first'; end if;
  insert into public.help_replies (request_id, author_id, body) values (p_request, (select auth.uid()), left(btrim(p_body), 4000));
  update public.help_requests set status = case when v_teacher then 'answered' else 'open' end, updated_at = now() where id = p_request;
end $$;

-- Mark solved (either side), or open again.
create or replace function public.set_help_status(p_request uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.help_requests;
begin
  select * into v_r from public.help_requests r where r.id = p_request;
  if not found or not (public.is_class_teacher(v_r.class_id) or v_r.student_id = (select auth.uid())) then raise exception 'Request not found'; end if;
  if p_status not in ('open', 'solved') then raise exception 'Unknown status'; end if;
  update public.help_requests set status = p_status, updated_at = now() where id = p_request;
end $$;

-- Requests with their replies: a student's own in a class, or (teachers) everyone's.
create or replace function public.help_requests_for(p_class uuid, p_include_solved boolean default true) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object(
           'id', r.id, 'classId', r.class_id, 'workspaceId', r.workspace_id, 'studentId', r.student_id,
           'studentName', s.display_name, 'message', r.message, 'filePath', r.file_path, 'line', r.line,
           'status', r.status, 'createdAt', r.created_at, 'updatedAt', r.updated_at,
           'replies', (select coalesce(json_agg(json_build_object('id', x.id, 'authorId', x.author_id, 'authorName', a.display_name,
                                                                  'fromStudent', x.author_id = r.student_id, 'body', x.body, 'createdAt', x.created_at) order by x.id), '[]'::json)
                       from public.help_replies x left join public.profiles a on a.id = x.author_id where x.request_id = r.id))
         order by (r.status = 'solved'), r.updated_at desc), '[]'::json)
  from public.help_requests r join public.profiles s on s.id = r.student_id
  where r.class_id = p_class
    and (r.student_id = (select auth.uid()) or public.is_class_teacher(p_class))
    and (p_include_solved or r.status <> 'solved')
    and r.created_at > now() - interval '60 days';
$$;

-- ------------------------------------------------- documents to sign --

-- A document a teacher asks the class to sign (for example an AI Usage
-- Agreement). Students sign with their finger or a mouse on any device.
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 150),
  body text not null default '' check (octet_length(body) <= 100000),
  require_guardian boolean not null default false,
  due_at timestamptz,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists documents_by_class on public.documents (class_id, created_at desc);

-- One signature per student per document. The text they signed is kept with
-- it, so later edits to the document don't change what was agreed.
create table if not exists public.signatures (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  signer_name text not null check (char_length(signer_name) between 1 and 100),
  signature text not null check (signature like 'data:image/png;base64,%' and octet_length(signature) <= 400000),
  guardian_name text check (guardian_name is null or char_length(guardian_name) between 1 and 100),
  guardian_signature text check (guardian_signature is null or (guardian_signature like 'data:image/png;base64,%' and octet_length(guardian_signature) <= 400000)),
  signed_title text not null,
  signed_body text not null,
  signed_at timestamptz not null default now(),
  unique (document_id, student_id)
);

alter table public.documents enable row level security;
alter table public.signatures enable row level security;
drop policy if exists "class reads documents" on public.documents;
create policy "class reads documents" on public.documents for select to authenticated
  using (public.is_class_teacher(class_id) or (published and public.is_class_member(class_id)));
drop policy if exists "teacher manages documents" on public.documents;
create policy "teacher manages documents" on public.documents for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
-- students read their own signatures; teachers read and reset (delete) the class's
drop policy if exists "read signatures" on public.signatures;
create policy "read signatures" on public.signatures for select to authenticated
  using (student_id = (select auth.uid()) or public.is_class_teacher(class_id));
drop policy if exists "teacher resets signatures" on public.signatures;
create policy "teacher resets signatures" on public.signatures for delete to authenticated
  using (public.is_class_teacher(class_id));

-- A student signs (once; a teacher can reset it so they sign again).
create or replace function public.sign_document(p_document uuid, p_name text, p_signature text,
                                                p_guardian_name text default null, p_guardian_signature text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_d public.documents;
  v_at timestamptz;
begin
  select * into v_d from public.documents d where d.id = p_document and d.published;
  if not found or not exists (select 1 from public.enrollments e where e.class_id = v_d.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Document not found';
  end if;
  if exists (select 1 from public.signatures s where s.document_id = p_document and s.student_id = (select auth.uid())) then
    raise exception 'You have already signed this';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) = 0 then raise exception 'Type your full name'; end if;
  if v_d.require_guardian and (char_length(btrim(coalesce(p_guardian_name, ''))) = 0 or p_guardian_signature is null) then
    raise exception 'A parent or guardian needs to type their name and sign too';
  end if;
  insert into public.signatures (document_id, class_id, student_id, signer_name, signature, guardian_name, guardian_signature, signed_title, signed_body)
  values (p_document, v_d.class_id, (select auth.uid()), left(btrim(p_name), 100), p_signature,
          case when v_d.require_guardian then left(btrim(p_guardian_name), 100) end,
          case when v_d.require_guardian then p_guardian_signature end, v_d.title, v_d.body)
  returning signed_at into v_at;
  return json_build_object('signedAt', v_at);
end $$;

-- Documents in a class; for a student, when they signed each; for a teacher, how many have signed.
create or replace function public.class_documents(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object(
           'id', d.id, 'classId', d.class_id, 'title', d.title, 'requireGuardian', d.require_guardian,
           'dueAt', d.due_at, 'published', d.published, 'createdAt', d.created_at,
           'signedAt', (select s.signed_at from public.signatures s where s.document_id = d.id and s.student_id = (select auth.uid())),
           'signedCount', case when public.is_class_teacher(p_class) then (select count(*) from public.signatures s where s.document_id = d.id) end,
           'studentCount', case when public.is_class_teacher(p_class) then (select count(*) from public.enrollments e where e.class_id = p_class and e.kind = 'student') end)
         order by d.created_at desc), '[]'::json)
  from public.documents d
  where d.class_id = p_class and (public.is_class_teacher(p_class) or (d.published and public.is_class_member(p_class)));
$$;

-- --------------------------------------------- schools, CCAs, co-teachers --

alter table public.organizations enable row level security;
alter table public.class_teachers enable row level security;
-- staff see their own school/CCA; owners see all (changes go through the functions below)
drop policy if exists "read organizations" on public.organizations;
create policy "read organizations" on public.organizations for select to authenticated
  using (public.is_owner() or id = (select p.org_id from public.profiles p where p.id = (select auth.uid())));
drop policy if exists "read class teachers" on public.class_teachers;
create policy "read class teachers" on public.class_teachers for select to authenticated
  using (public.is_class_teacher(class_id));

create or replace function public.list_orgs() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only owners can see this'; end if;
  return (select coalesce(json_agg(json_build_object(
            'id', o.id, 'name', o.name, 'kind', o.kind, 'slug', o.slug, 'createdAt', o.created_at,
            'admins', (select coalesce(json_agg(json_build_object('id', p.id, 'displayName', p.display_name, 'email', u.email,
                                       'status', case when coalesce(u.encrypted_password, '') = '' then 'invited' else 'active' end) order by lower(p.display_name)), '[]'::json)
                       from public.profiles p join auth.users u on u.id = p.id where p.org_id = o.id and p.role = 'admin'),
            'teacherCount', (select count(*) from public.profiles p where p.org_id = o.id and p.role = 'teacher'),
            'classCount', (select count(*) from public.classes c where c.org_id = o.id))
          order by lower(o.name)), '[]'::json) from public.organizations o);
end $$;

drop function if exists public.save_org(uuid, text, text);
create or replace function public.save_org(p_id uuid, p_name text, p_kind text, p_slug text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_slug text := nullif(lower(btrim(coalesce(p_slug, ''))), '');
begin
  if not public.is_owner() then raise exception 'Only owners can do this'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 120 then raise exception 'A name must be 1 to 120 characters'; end if;
  if v_slug is not null and (v_slug !~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'
      or v_slug in ('www', 'app', 'api', 'admin', 'docs', 'js', 'vendor', 'screenshots', 'demo', 'mail', 'classcode')) then
    raise exception 'The link name can use lowercase letters, numbers and dashes (2 to 40), and can''t be a reserved word';
  end if;
  if v_slug is not null and exists (select 1 from public.organizations o where o.slug = v_slug and o.id is distinct from p_id) then
    raise exception 'Another school or CCA already uses classcode.net/%', v_slug;
  end if;
  if p_id is null then
    insert into public.organizations (name, kind, slug) values (btrim(p_name), case when p_kind = 'cca' then 'cca' else 'school' end, v_slug) returning id into v_id;
  else
    update public.organizations set name = btrim(p_name), kind = case when p_kind = 'cca' then 'cca' else 'school' end, slug = v_slug where id = p_id returning id into v_id;
    if v_id is null then raise exception 'School or CCA not found'; end if;
  end if;
  return v_id;
end $$;

-- A school's public name for its own link (anyone, even before signing in).
-- org_by_slug(p_slug) is further down, with the school admin tools.

create or replace function public.delete_org(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only owners can do this'; end if;
  if exists (select 1 from public.classes c where c.org_id = p_id) or exists (select 1 from public.profiles p where p.org_id = p_id) then
    raise exception 'Move or remove its teachers and classes first';
  end if;
  delete from public.organizations where id = p_id;
end $$;

-- Owners: move a teacher or admin (and the classes they teach) to another school/CCA.
create or replace function public.set_user_org(p_user uuid, p_org uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only owners can do this'; end if;
  if p_org is not null and not exists (select 1 from public.organizations o where o.id = p_org) then raise exception 'School or CCA not found'; end if;
  update public.profiles set org_id = p_org where id = p_user and role in ('teacher', 'admin');
  if not found then raise exception 'Teacher account not found'; end if;
  update public.classes set org_id = p_org where teacher_id = p_user;
end $$;

create or replace function public.add_co_teacher(p_class uuid, p_teacher uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_c public.classes;
begin
  select * into v_c from public.classes c where c.id = p_class;
  if not found or not public.can_manage_class(p_class) then raise exception 'Class not found'; end if;
  if p_teacher = v_c.teacher_id then raise exception 'They already teach this class'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_teacher and p.role in ('teacher', 'admin', 'owner')
                 and (public.is_owner() or p.org_id is not distinct from v_c.org_id)) then
    raise exception 'That person is not a teacher at this school or CCA';
  end if;
  insert into public.class_teachers (class_id, teacher_id) values (p_class, p_teacher) on conflict do nothing;
end $$;

create or replace function public.remove_co_teacher(p_class uuid, p_teacher uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_manage_class(p_class) then raise exception 'Class not found'; end if;
  delete from public.class_teachers where class_id = p_class and teacher_id = p_teacher;
end $$;

-- Teachers who could be added to a class as co-teachers (the class's school/CCA).
create or replace function public.class_teacher_choices(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', p.id, 'displayName', p.display_name) order by lower(p.display_name)), '[]'::json)
  from public.profiles p, public.classes c
  where c.id = p_class and public.can_manage_class(p_class)
    and p.role in ('teacher', 'admin', 'owner') and p.id <> c.teacher_id
    and (public.is_owner() or p.org_id is not distinct from c.org_id);
$$;

-- Badges & points: worked out from hand-ins, marks and attendance.
-- Points: 10 per hand-in, +5 if on time, up to +10 per returned mark, +2 per day present.
-- Teachers get everyone's numbers; a student gets their own, plus everyone's
-- name and points only when the class leaderboard is on.
-- ------------------------------------------------------- daily challenge --
-- One short "what does this print?" puzzle a day (the puzzles are in the
-- site's code). Only whether it was right is kept, for streaks and a badge.
create table if not exists public.daily_answers (
  student_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  item int not null check (item between 0 and 10000),
  correct boolean not null,
  created_at timestamptz not null default now(),
  primary key (student_id, day)
);
alter table public.daily_answers enable row level security;
drop policy if exists "own daily answers" on public.daily_answers;
create policy "own daily answers" on public.daily_answers for select to authenticated using (student_id = (select auth.uid()));

-- ----------------------------------------------------------------- kudos --
-- Students thank a classmate for a reason from a fixed list (no free text).
-- The person thanked sees the reason, not who sent it; teachers see both.
create table if not exists public.kudos (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('helped', 'idea', 'kind', 'teamwork', 'effort')),
  created_at timestamptz not null default now(),
  check (from_id <> to_id)
);
create index if not exists kudos_by_class on public.kudos (class_id, created_at desc);
alter table public.kudos enable row level security;
drop policy if exists "teacher reads kudos" on public.kudos;
create policy "teacher reads kudos" on public.kudos for select to authenticated using (public.is_class_teacher(class_id));

-- Days in a row with a right answer. Weekends don't break a streak.
create or replace function public.cc_streak(p_student uuid, p_today date) returns int
language plpgsql stable security definer set search_path = '' as $$
declare
  d date := p_today;
  n int := 0;
begin
  if not exists (select 1 from public.daily_answers x where x.student_id = p_student and x.day = d and x.correct) then d := d - 1; end if;
  loop
    while extract(isodow from d) in (6, 7) and not exists (select 1 from public.daily_answers x where x.student_id = p_student and x.day = d and x.correct) loop
      d := d - 1;
    end loop;
    exit when not exists (select 1 from public.daily_answers x where x.student_id = p_student and x.day = d and x.correct);
    n := n + 1;
    d := d - 1;
    exit when n > 2000;
  end loop;
  return n;
end $$;

create or replace function public.answer_daily(p_day date, p_item int, p_correct boolean) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first'; end if;
  if p_day is null or p_day < current_date - 1 or p_day > current_date + 1 then raise exception 'That puzzle is not today''s'; end if;
  insert into public.daily_answers (student_id, day, item, correct) values ((select auth.uid()), p_day, p_item, coalesce(p_correct, false))
  on conflict (student_id, day) do nothing;
  return public.my_daily(p_day);
end $$;

create or replace function public.my_daily(p_today date) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'today', (select json_build_object('item', x.item, 'correct', x.correct) from public.daily_answers x where x.student_id = (select auth.uid()) and x.day = p_today),
    'streak', public.cc_streak((select auth.uid()), p_today),
    'solved', (select count(*) from public.daily_answers x where x.student_id = (select auth.uid()) and x.correct),
    'tried', (select count(*) from public.daily_answers x where x.student_id = (select auth.uid())));
$$;

create or replace function public.class_progress(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  with st as (
    select e.id as ws, e.student_id, p.display_name
    from public.enrollments e join public.profiles p on p.id = e.student_id
    where e.class_id = p_class and e.kind = 'student'),
  sub as (
    select s.student_id,
           count(*) filter (where s.status <> 'working') as hand_ins,
           count(*) filter (where s.status <> 'working' and (a.due_at is null or s.turned_in_at <= a.due_at)) as on_time,
           count(*) filter (where s.status = 'returned' and a.points > 0 and s.score >= a.points) as perfect,
           count(*) filter (where s.status <> 'working' and a.kind = 'quiz') as quizzes,
           coalesce(sum(least(round(10 * s.score / nullif(a.points, 0)), 10)) filter (where s.status = 'returned' and s.score is not null), 0) as mark_points
    from public.submissions s join public.assignments a on a.id = s.assignment_id
    where s.class_id = p_class group by s.student_id),
  att as (
    select a.workspace_id, count(*) as days from public.attendance a join st on st.ws = a.workspace_id group by a.workspace_id),
  dly as (
    select d.student_id, count(*) filter (where d.correct) as solved from public.daily_answers d join st on st.student_id = d.student_id group by d.student_id),
  kd as (
    select k.to_id, count(*) as kudos, count(*) filter (where k.reason = 'helped') as helped from public.kudos k where k.class_id = p_class group by k.to_id),
  rows as (
    select st.student_id, st.display_name,
           coalesce(sub.hand_ins, 0) as hand_ins, coalesce(sub.on_time, 0) as on_time, coalesce(sub.perfect, 0) as perfect,
           coalesce(sub.quizzes, 0) as quizzes, coalesce(att.days, 0) as days, coalesce(dly.solved, 0) as daily,
           public.cc_streak(st.student_id, current_date) as streak, coalesce(kd.kudos, 0) as kudos, coalesce(kd.helped, 0) as helped,
           (10 * coalesce(sub.hand_ins, 0) + 5 * coalesce(sub.on_time, 0) + coalesce(sub.mark_points, 0) + 2 * coalesce(att.days, 0) + coalesce(dly.solved, 0) + 2 * coalesce(kd.kudos, 0))::int as points
    from st left join sub on sub.student_id = st.student_id left join att on att.workspace_id = st.ws left join dly on dly.student_id = st.student_id left join kd on kd.to_id = st.student_id)
  select json_build_object(
    'showLeaderboard', (select c.show_leaderboard from public.classes c where c.id = p_class),
    'students', coalesce((select json_agg(case
        when public.is_class_teacher(p_class) or r.student_id = (select auth.uid())
          then json_build_object('studentId', r.student_id, 'displayName', r.display_name, 'points', r.points, 'handIns', r.hand_ins,
                                 'onTime', r.on_time, 'perfect', r.perfect, 'quizzes', r.quizzes, 'days', r.days, 'daily', r.daily, 'streak', r.streak, 'kudos', r.kudos, 'helped', r.helped, 'me', r.student_id = (select auth.uid()))
          else json_build_object('displayName', r.display_name, 'points', r.points)
        end order by r.points desc, lower(r.display_name))
      from rows r
      where public.is_class_teacher(p_class) or r.student_id = (select auth.uid())
         or (select c.show_leaderboard from public.classes c where c.id = p_class)), '[]'::json))
  where public.is_class_member(p_class);
$$;

-- School admins (and owners) switch features off for their school or CCA.
create or replace function public.set_org_features(p_org uuid, p_features jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only this school''s admins can change its settings'; end if;
  if jsonb_typeof(p_features) <> 'object' or octet_length(p_features::text) > 4000 then raise exception 'Bad settings'; end if;
  update public.organizations set features = p_features where id = p_org;
  if not found then raise exception 'School or CCA not found'; end if;
end $$;

create or replace function public.set_org_logo(p_org uuid, p_logo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only this school''s admins can change its settings'; end if;
  update public.organizations set logo = nullif(p_logo, '') where id = p_org;
  if not found then raise exception 'School or CCA not found'; end if;
exception when check_violation then
  raise exception 'Use a PNG, JPG, WebP or SVG picture of about 300 KB or less';
end $$;

-- The version of this file, so the site's setup checklist can tell when it needs running again.
create or replace function public.classcode_schema_version() returns int
language sql immutable as $$ select 36 $$;

-- ---------------------------------------------------- published websites --

-- A student's web page, published to classcode.net/show/<slug>. A snapshot:
-- later edits only go live when they publish again. Anyone with the link can
-- view it; the class gallery is for class members; the author or the class's
-- teachers can take it down.
create table if not exists public.published_sites (
  slug text primary key check (slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$'),
  workspace_id uuid not null references public.enrollments (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  entry text not null,
  pages jsonb not null check (jsonb_typeof(pages) = 'object' and octet_length(pages::text) <= 4000000),
  show_in_gallery boolean not null default true,
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists published_sites_by_class on public.published_sites (class_id, updated_at desc);
alter table public.published_sites enable row level security;
drop policy if exists "author or teacher reads sites" on public.published_sites;
create policy "author or teacher reads sites" on public.published_sites for select to authenticated
  using (author_id = (select auth.uid()) or public.is_class_teacher(class_id));
drop policy if exists "author or teacher removes sites" on public.published_sites;
create policy "author or teacher removes sites" on public.published_sites for delete to authenticated
  using (author_id = (select auth.uid()) or public.is_class_teacher(class_id));

create or replace function public.publish_site(p_ws uuid, p_slug text, p_title text, p_entry text, p_pages jsonb, p_gallery boolean default true) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_ws public.enrollments;
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_old public.published_sites;
begin
  select * into v_ws from public.enrollments e where e.id = p_ws and e.student_id = (select auth.uid());
  if not found then raise exception 'You can only publish from your own workspace'; end if;
  if v_slug !~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$' then
    raise exception 'The link name can use lowercase letters, numbers and dashes (3 to 40)';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80 then raise exception 'Give your page a title (up to 80 characters)'; end if;
  if jsonb_typeof(p_pages) <> 'object' or not (p_pages ? p_entry) then raise exception 'Pick the page to publish'; end if;
  select * into v_old from public.published_sites s where s.slug = v_slug;
  if found and v_old.author_id <> (select auth.uid()) then raise exception 'classcode.net/show/% is already taken. Try another link name.', v_slug; end if;
  if not found and (select count(*) from public.published_sites s where s.author_id = (select auth.uid())) >= 20 then
    raise exception 'You can have up to 20 published pages. Take one down first.';
  end if;
  insert into public.published_sites (slug, workspace_id, class_id, author_id, title, entry, pages, show_in_gallery)
  values (v_slug, v_ws.id, v_ws.class_id, (select auth.uid()), btrim(p_title), p_entry, p_pages, coalesce(p_gallery, true))
  on conflict (slug) do update set title = excluded.title, entry = excluded.entry, pages = excluded.pages,
    show_in_gallery = excluded.show_in_gallery, workspace_id = excluded.workspace_id, class_id = excluded.class_id, updated_at = now();
  return json_build_object('slug', v_slug);
end $$;

-- A published page, for anyone with the link (no names).
create or replace function public.get_site(p_slug text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('slug', s.slug, 'title', s.title, 'entry', s.entry, 'pages', s.pages, 'updatedAt', s.updated_at)
  from public.published_sites s where s.slug = lower(btrim(coalesce(p_slug, '')));
$$;

-- The class gallery: titles and first names, for class members.
create or replace function public.class_gallery(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object(
           'slug', s.slug, 'title', s.title, 'author', split_part(p.display_name, ' ', 1), 'updatedAt', s.updated_at,
           'mine', s.author_id = (select auth.uid()), 'inGallery', s.show_in_gallery) order by s.updated_at desc), '[]'::json)
  from public.published_sites s join public.profiles p on p.id = s.author_id
  where s.class_id = p_class and public.is_class_member(p_class)
    and (s.show_in_gallery or s.author_id = (select auth.uid()) or public.is_class_teacher(p_class));
$$;

-- Owners (whole site) and school admins (their school): real usage numbers.
create or replace function public.usage_stats() returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner boolean := public.is_owner();
  v_org uuid := (select p.org_id from public.profiles p where p.id = (select auth.uid()));
begin
  if not public.is_admin() then raise exception 'Only admins can see this'; end if;
  return (
    with cls as (select c.* from public.classes c where v_owner or c.org_id is not distinct from v_org),
         enr as (select e.* from public.enrollments e join cls on cls.id = e.class_id where e.kind = 'student')
    select json_build_object(
      'scope', case when v_owner then 'all' else 'school' end,
      'schools', case when v_owner then (select count(*) from public.organizations) end,
      'classes', (select count(*) from cls),
      'teachers', (select count(*) from public.profiles p where p.role in ('teacher', 'admin') and (v_owner or p.org_id is not distinct from v_org)),
      'students', (select count(distinct student_id) from enr),
      'activeToday', (select count(distinct e.student_id) from public.attendance a join enr e on e.id = a.workspace_id where a.day >= current_date),
      'active7', (select count(distinct e.student_id) from public.attendance a join enr e on e.id = a.workspace_id where a.day >= current_date - 6),
      'active30', (select count(distinct e.student_id) from public.attendance a join enr e on e.id = a.workspace_id where a.day >= current_date - 29),
      'handIns30', (select count(*) from public.submissions s join cls on cls.id = s.class_id where s.turned_in_at >= now() - interval '30 days'),
      'sites', (select count(*) from public.published_sites s join cls on cls.id = s.class_id),
      'byDay', (select coalesce(json_agg(json_build_object('day', d.day, 'students', d.n) order by d.day), '[]'::json)
                from (select a.day, count(distinct e.student_id) as n from public.attendance a join enr e on e.id = a.workspace_id
                      where a.day >= current_date - 29 group by a.day) d),
      'bySchool', case when v_owner then (select coalesce(json_agg(x order by x."students" desc), '[]'::json) from (
          select coalesce(o.name, 'No school or CCA') as "name",
                 count(distinct c.id) as "classes",
                 count(distinct e.student_id) filter (where e.kind = 'student') as "students"
          from public.classes c left join public.organizations o on o.id = c.org_id left join public.enrollments e on e.class_id = c.id
          group by o.name) x) end));
end $$;

-- ----------------------------------------------------------- live polls --

create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  question text not null check (char_length(question) between 1 and 300),
  kind text not null default 'choice',
  options jsonb not null default '[]' check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) <= 8),
  open boolean not null default true,
  results_shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists polls_by_class on public.polls (class_id, created_at desc);
create table if not exists public.poll_answers (
  poll_id uuid not null references public.polls (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  answer text not null,
  created_at timestamptz not null default now(),
  primary key (poll_id, student_id)
);
-- exit tickets are polls of kind 'exit': the answer is {"c":1-5,"learned":"…","question":"…"}
alter table public.polls drop constraint if exists polls_kind_check;
alter table public.polls add constraint polls_kind_check check (kind in ('choice', 'text', 'exit'));
alter table public.poll_answers drop constraint if exists poll_answers_answer_check;
alter table public.poll_answers add constraint poll_answers_answer_check check (char_length(answer) between 1 and 1200);
alter table public.polls enable row level security;
alter table public.poll_answers enable row level security;
drop policy if exists "class reads polls" on public.polls;
create policy "class reads polls" on public.polls for select to authenticated using (public.is_class_member(class_id));
drop policy if exists "teacher runs polls" on public.polls;
create policy "teacher runs polls" on public.polls for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
drop policy if exists "read poll answers" on public.poll_answers;
create policy "read poll answers" on public.poll_answers for select to authenticated
  using (student_id = (select auth.uid()) or public.is_class_teacher((select p.class_id from public.polls p where p.id = poll_id)));

create or replace function public.answer_poll(p_poll uuid, p_answer text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.polls;
  v_j jsonb;
begin
  select * into v_p from public.polls p where p.id = p_poll;
  if not found or not exists (select 1 from public.enrollments e where e.class_id = v_p.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Poll not found';
  end if;
  if not v_p.open then raise exception 'This poll has closed'; end if;
  if char_length(btrim(coalesce(p_answer, ''))) = 0 then raise exception 'Pick or type an answer'; end if;
  if v_p.kind = 'choice' and not (v_p.options ? p_answer) then raise exception 'Pick one of the answers'; end if;
  if v_p.kind = 'exit' then
    begin
      v_j := p_answer::jsonb;
    exception when others then raise exception 'Bad answer'; end;
    if jsonb_typeof(v_j) <> 'object' or coalesce(v_j ->> 'c', '') not in ('1', '2', '3', '4', '5') then raise exception 'Pick how confident you feel (1 to 5)'; end if;
    p_answer := jsonb_build_object('c', (v_j ->> 'c')::int, 'learned', left(btrim(coalesce(v_j ->> 'learned', '')), 400),
                                   'question', left(btrim(coalesce(v_j ->> 'question', '')), 400))::text;
  else
    p_answer := left(btrim(p_answer), 300);
  end if;
  insert into public.poll_answers (poll_id, student_id, answer) values (p_poll, (select auth.uid()), p_answer)
  on conflict (poll_id, student_id) do update set answer = excluded.answer, created_at = now();
end $$;

-- The latest poll for a class member: the question, their own answer, and the
-- counts once the teacher shares the results.
create or replace function public.current_poll(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('id', p.id, 'question', p.question, 'kind', p.kind, 'options', p.options, 'open', p.open,
           'resultsShared', p.results_shared, 'createdAt', p.created_at,
           'myAnswer', (select a.answer from public.poll_answers a where a.poll_id = p.id and a.student_id = (select auth.uid())),
           'counts', case when p.results_shared or public.is_class_teacher(p.class_id) then
             (select coalesce(json_object_agg(x.answer, x.n), '{}'::json) from (
               select case when p.kind = 'exit' then (a.answer::jsonb ->> 'c') else a.answer end as answer, count(*) as n
               from public.poll_answers a where a.poll_id = p.id group by 1) x) end,
           'total', (select count(*) from public.poll_answers a where a.poll_id = p.id))
  from public.polls p
  where p.class_id = p_class and public.is_class_member(p_class)
  order by p.created_at desc limit 1;
$$;

-- Everyone's answers, for the teacher.
create or replace function public.poll_answers_for(p_poll uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('name', pr.display_name, 'answer', a.answer, 'at', a.created_at) order by a.created_at), '[]'::json)
  from public.poll_answers a join public.polls p on p.id = a.poll_id join public.profiles pr on pr.id = a.student_id
  where a.poll_id = p_poll and public.is_class_teacher(p.class_id);
$$;

-- ------------------------------------------------------ session calendar --

create table if not exists public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  title text not null default '' check (char_length(title) <= 120),
  location text not null default '' check (char_length(location) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists class_sessions_by_class on public.class_sessions (class_id, starts_at);
alter table public.class_sessions enable row level security;
drop policy if exists "class reads sessions" on public.class_sessions;
create policy "class reads sessions" on public.class_sessions for select to authenticated using (public.is_class_member(class_id));
drop policy if exists "teacher manages sessions" on public.class_sessions;
create policy "teacher manages sessions" on public.class_sessions for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));

-- --------------------------------------------------- school data export --
-- Everything a school or CCA's admins may download: classes, students, marks
-- and attendance. Owners export any school (or, with no school, the classes
-- that belong to none).
create or replace function public.school_export(p_org uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_admin_org(p_org) then raise exception 'Only this school''s admins can export its data'; end if;
  return (
    with cls as (select c.*, pr.display_name as teacher from public.classes c join public.profiles pr on pr.id = c.teacher_id where c.org_id is not distinct from p_org),
         enr as (select e.id, e.class_id, e.student_id, pr.display_name, u.email from public.enrollments e
                 join cls on cls.id = e.class_id join public.profiles pr on pr.id = e.student_id join auth.users u on u.id = e.student_id
                 where e.kind = 'student')
    select json_build_object(
      'school', (select o.name from public.organizations o where o.id = p_org),
      'exportedAt', now(),
      'classes', (select coalesce(json_agg(json_build_object('class', c.name, 'teacher', c.teacher, 'joinCode', c.join_code,
                    'students', (select count(*) from enr where enr.class_id = c.id), 'createdAt', c.created_at) order by c.name), '[]'::json) from cls c),
      'students', (select coalesce(json_agg(json_build_object('class', c.name, 'student', e.display_name, 'email', e.email) order by c.name, e.display_name), '[]'::json)
                   from enr e join cls c on c.id = e.class_id),
      'marks', (select coalesce(json_agg(json_build_object('class', c.name, 'assignment', a.title, 'student', e.display_name, 'email', e.email,
                  'status', coalesce(s.status, 'not started'), 'score', s.score, 'outOf', a.points, 'dueAt', a.due_at, 'turnedInAt', s.turned_in_at)
                  order by c.name, a.title, e.display_name), '[]'::json)
                from cls c join public.assignments a on a.class_id = c.id join enr e on e.class_id = c.id
                left join public.submissions s on s.assignment_id = a.id and s.student_id = e.student_id),
      'attendance', (select coalesce(json_agg(json_build_object('class', c.name, 'student', e.display_name, 'day', t.day, 'minutes', t.minutes)
                       order by t.day, c.name, e.display_name), '[]'::json)
                     from public.attendance t join enr e on e.id = t.workspace_id join cls c on c.id = e.class_id)));
end $$;

-- ---------------------------------------------------- step-by-step lessons --
-- A lesson is a list of steps: instructions, optional starter code, and an
-- optional output to check against. Students move through it in their
-- workspace; their teacher sees how far each one got.

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 60 and octet_length(steps::text) <= 600000),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lessons_by_class on public.lessons (class_id, created_at);
create table if not exists public.lesson_progress (
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  done int not null default 0 check (done >= 0),
  updated_at timestamptz not null default now(),
  primary key (lesson_id, student_id)
);
alter table public.lessons enable row level security;
alter table public.lesson_progress enable row level security;
drop policy if exists "read lessons" on public.lessons;
create policy "read lessons" on public.lessons for select to authenticated
  using (public.is_class_teacher(class_id) or (published and public.is_class_member(class_id)));
drop policy if exists "teacher writes lessons" on public.lessons;
create policy "teacher writes lessons" on public.lessons for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
drop policy if exists "read lesson progress" on public.lesson_progress;
create policy "read lesson progress" on public.lesson_progress for select to authenticated
  using (student_id = (select auth.uid()) or public.is_class_teacher((select l.class_id from public.lessons l where l.id = lesson_id)));

-- A student marks how many steps they've finished (it only goes up).
create or replace function public.set_lesson_done(p_lesson uuid, p_done int) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_l public.lessons;
  v_done int;
begin
  select * into v_l from public.lessons l where l.id = p_lesson;
  if not found or not v_l.published or not exists (select 1 from public.enrollments e where e.class_id = v_l.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Lesson not found';
  end if;
  v_done := least(greatest(coalesce(p_done, 0), 0), jsonb_array_length(v_l.steps));
  insert into public.lesson_progress (lesson_id, student_id, done) values (p_lesson, (select auth.uid()), v_done)
  on conflict (lesson_id, student_id) do update set done = greatest(public.lesson_progress.done, excluded.done), updated_at = now()
  returning done into v_done;
  return v_done;
end $$;

-- How far each student in the class has got, for the teacher.
create or replace function public.lesson_progress_for(p_lesson uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('studentId', e.student_id, 'name', pr.display_name, 'done', coalesce(lp.done, 0), 'at', lp.updated_at) order by pr.display_name), '[]'::json)
  from public.lessons l join public.enrollments e on e.class_id = l.class_id and e.kind = 'student'
  join public.profiles pr on pr.id = e.student_id
  left join public.lesson_progress lp on lp.lesson_id = l.id and lp.student_id = e.student_id
  where l.id = p_lesson and public.is_class_teacher(l.class_id);
$$;

-- ------------------------------------------------------------ peer review --
-- When the teacher opens peer review for an assignment, students who handed
-- it in are given classmates' work to review (without names): what's good,
-- and one idea to make it better. Teachers see everything and can hide a review.

create table if not exists public.peer_reviews (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  good text check (good is null or char_length(good) <= 2000),
  better text check (better is null or char_length(better) <= 2000),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  unique (assignment_id, reviewer_id, author_id),
  check (reviewer_id <> author_id)
);
create index if not exists peer_reviews_by_author on public.peer_reviews (assignment_id, author_id);
alter table public.peer_review_rounds enable row level security;
alter table public.peer_reviews enable row level security;
drop policy if exists "read peer rounds" on public.peer_review_rounds;
create policy "read peer rounds" on public.peer_review_rounds for select to authenticated
  using (public.is_class_member((select a.class_id from public.assignments a where a.id = assignment_id)));
drop policy if exists "teacher runs peer rounds" on public.peer_review_rounds;
create policy "teacher runs peer rounds" on public.peer_review_rounds for all to authenticated
  using (public.is_class_teacher((select a.class_id from public.assignments a where a.id = assignment_id)))
  with check (public.is_class_teacher((select a.class_id from public.assignments a where a.id = assignment_id)));
drop policy if exists "teacher reads peer reviews" on public.peer_reviews;
create policy "teacher reads peer reviews" on public.peer_reviews for select to authenticated
  using (public.is_class_teacher((select a.class_id from public.assignments a where a.id = assignment_id)));
drop policy if exists "teacher hides peer reviews" on public.peer_reviews;
create policy "teacher hides peer reviews" on public.peer_reviews for update to authenticated
  using (public.is_class_teacher((select a.class_id from public.assignments a where a.id = assignment_id)))
  with check (public.is_class_teacher((select a.class_id from public.assignments a where a.id = assignment_id)));
drop policy if exists "teacher deletes peer reviews" on public.peer_reviews;
create policy "teacher deletes peer reviews" on public.peer_reviews for delete to authenticated
  using (public.is_class_teacher((select a.class_id from public.assignments a where a.id = assignment_id)));

-- The student's peer review page for one assignment: the reviews they still
-- have to write (with the classmate's files, no name), and what classmates said about their work.
create or replace function public.my_peer_reviews(p_assignment uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_a public.assignments;
  v_r public.peer_review_rounds;
  v_mine public.submissions;
  v_have int;
  v_pick uuid;
begin
  select * into v_a from public.assignments a where a.id = p_assignment;
  if not found or not exists (select 1 from public.enrollments e where e.class_id = v_a.class_id and e.student_id = v_me and e.kind = 'student') then
    raise exception 'Assignment not found';
  end if;
  select * into v_r from public.peer_review_rounds r where r.assignment_id = p_assignment;
  select * into v_mine from public.submissions s where s.assignment_id = p_assignment and s.student_id = v_me;
  -- give out more work to review, up to per_student, while the round is open
  if v_r.open and v_mine.status in ('turned_in', 'returned') then
    select count(*) into v_have from public.peer_reviews p where p.assignment_id = p_assignment and p.reviewer_id = v_me;
    while v_have < v_r.per_student loop
      select s.student_id into v_pick from public.submissions s
        join public.enrollments e on e.class_id = v_a.class_id and e.student_id = s.student_id and e.kind = 'student'
        where s.assignment_id = p_assignment and s.status in ('turned_in', 'returned') and s.student_id <> v_me
          and not exists (select 1 from public.peer_reviews p where p.assignment_id = p_assignment and p.reviewer_id = v_me and p.author_id = s.student_id)
        order by (select count(*) from public.peer_reviews p where p.assignment_id = p_assignment and p.author_id = s.student_id), random()
        limit 1;
      exit when v_pick is null;
      insert into public.peer_reviews (assignment_id, reviewer_id, author_id) values (p_assignment, v_me, v_pick) on conflict do nothing;
      v_have := v_have + 1;
      v_pick := null;
    end loop;
  end if;
  return json_build_object(
    'open', coalesce(v_r.open, false),
    'started', v_r.assignment_id is not null,
    'handedIn', coalesce(v_mine.status in ('turned_in', 'returned'), false),
    'toReview', (select coalesce(json_agg(json_build_object('id', p.id, 'good', p.good, 'better', p.better, 'submittedAt', p.submitted_at,
                    'files', s.files, 'answers', case when v_a.kind = 'quiz' then s.answers end) order by p.created_at), '[]'::json)
                 from public.peer_reviews p join public.submissions s on s.assignment_id = p.assignment_id and s.student_id = p.author_id
                 where p.assignment_id = p_assignment and p.reviewer_id = v_me),
    'aboutMe', (select coalesce(json_agg(json_build_object('id', p.id, 'good', p.good, 'better', p.better, 'at', p.submitted_at) order by p.submitted_at), '[]'::json)
                from public.peer_reviews p where p.assignment_id = p_assignment and p.author_id = v_me and p.submitted_at is not null and not p.hidden));
end $$;

create or replace function public.submit_peer_review(p_review uuid, p_good text, p_better text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if char_length(btrim(coalesce(p_good, ''))) = 0 or char_length(btrim(coalesce(p_better, ''))) = 0 then
    raise exception 'Write something good about the work and one idea to make it better';
  end if;
  update public.peer_reviews p set good = left(btrim(p_good), 2000), better = left(btrim(p_better), 2000), submitted_at = now()
  where p.id = p_review and p.reviewer_id = (select auth.uid())
    and exists (select 1 from public.peer_review_rounds r where r.assignment_id = p.assignment_id and r.open);
  if not found then raise exception 'This review is closed'; end if;
end $$;

create or replace function public.peer_reviews_for(p_assignment uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', p.id, 'reviewer', r.display_name, 'author', au.display_name, 'good', p.good, 'better', p.better,
           'hidden', p.hidden, 'submittedAt', p.submitted_at) order by au.display_name, p.created_at), '[]'::json)
  from public.peer_reviews p join public.assignments a on a.id = p.assignment_id
  join public.profiles r on r.id = p.reviewer_id join public.profiles au on au.id = p.author_id
  where p.assignment_id = p_assignment and public.is_class_teacher(a.class_id);
$$;

-- -------------------------------------------------------------- hackathons --
-- A timed challenge: the teacher sets a theme and teams, each team hands in
-- its project (a title, what it does and a link), then the class votes.

create table if not exists public.hackathons (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  theme text not null default '' check (char_length(theme) <= 2000),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  stage text not null default 'building' check (stage in ('building', 'voting', 'results')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists hackathons_by_class on public.hackathons (class_id, created_at desc);
create table if not exists public.hack_teams (
  id uuid primary key default gen_random_uuid(),
  hackathon_id uuid not null references public.hackathons (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  members uuid[] not null default '{}' check (cardinality(members) <= 10)
);
create table if not exists public.hack_entries (
  team_id uuid primary key references public.hack_teams (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 3000),
  link text check (link is null or (link ~ '^https://' and char_length(link) <= 500)),
  updated_at timestamptz not null default now()
);
create table if not exists public.hack_votes (
  hackathon_id uuid not null references public.hackathons (id) on delete cascade,
  voter_id uuid not null references public.profiles (id) on delete cascade,
  team_id uuid not null references public.hack_teams (id) on delete cascade,
  primary key (hackathon_id, voter_id)
);
alter table public.hackathons enable row level security;
alter table public.hack_teams enable row level security;
alter table public.hack_entries enable row level security;
alter table public.hack_votes enable row level security;
drop policy if exists "teacher runs hackathons" on public.hackathons;
create policy "teacher runs hackathons" on public.hackathons for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
drop policy if exists "teacher runs hack teams" on public.hack_teams;
create policy "teacher runs hack teams" on public.hack_teams for all to authenticated
  using (public.is_class_teacher((select x.class_id from public.hackathons x where x.id = hackathon_id)))
  with check (public.is_class_teacher((select x.class_id from public.hackathons x where x.id = hackathon_id)));
drop policy if exists "teacher manages hack entries" on public.hack_entries;
create policy "teacher manages hack entries" on public.hack_entries for all to authenticated
  using (public.is_class_teacher((select x.class_id from public.hack_teams t join public.hackathons x on x.id = t.hackathon_id where t.id = team_id)))
  with check (public.is_class_teacher((select x.class_id from public.hack_teams t join public.hackathons x on x.id = t.hackathon_id where t.id = team_id)));
-- students read everything through class_hackathon(); votes are only counted there

-- The class's latest hackathon: teams with names, entries, the caller's team
-- and vote, and the vote counts once the teacher shows the results.
create or replace function public.class_hackathon(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('id', x.id, 'title', x.title, 'theme', x.theme, 'startsAt', x.starts_at, 'endsAt', x.ends_at, 'stage', x.stage,
    'myTeam', (select t.id from public.hack_teams t where t.hackathon_id = x.id and (select auth.uid()) = any (t.members) limit 1),
    'myVote', (select v.team_id from public.hack_votes v where v.hackathon_id = x.id and v.voter_id = (select auth.uid())),
    'votes', (select count(*) from public.hack_votes v where v.hackathon_id = x.id),
    'teams', (select coalesce(json_agg(json_build_object('id', t.id, 'name', t.name, 'members', t.members,
                'memberNames', (select coalesce(json_agg(pr.display_name order by pr.display_name), '[]'::json) from public.profiles pr where pr.id = any (t.members)),
                'entry', (select json_build_object('title', en.title, 'description', en.description, 'link', en.link, 'updatedAt', en.updated_at) from public.hack_entries en where en.team_id = t.id),
                'votes', case when x.stage = 'results' or public.is_class_teacher(x.class_id) then (select count(*) from public.hack_votes v where v.team_id = t.id) end)
              order by t.name), '[]'::json) from public.hack_teams t where t.hackathon_id = x.id))
  from public.hackathons x
  where x.class_id = p_class and public.is_class_member(p_class)
  order by x.created_at desc limit 1;
$$;

-- A team member hands in (or updates) the team's project, while building.
create or replace function public.save_hack_entry(p_team uuid, p_title text, p_description text, p_link text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_x public.hackathons;
begin
  select x.* into v_x from public.hack_teams t join public.hackathons x on x.id = t.hackathon_id
  where t.id = p_team and (select auth.uid()) = any (t.members);
  if not found then raise exception 'You are not in this team'; end if;
  if v_x.stage <> 'building' or now() < v_x.starts_at then raise exception 'Projects can only be handed in while the hackathon is running'; end if;
  if char_length(btrim(coalesce(p_title, ''))) = 0 then raise exception 'Give your project a name'; end if;
  if nullif(btrim(p_link), '') is not null and btrim(p_link) !~ '^https://' then raise exception 'The link must start with https://'; end if;
  insert into public.hack_entries (team_id, title, description, link) values (p_team, left(btrim(p_title), 120), left(coalesce(p_description, ''), 3000), nullif(btrim(p_link), ''))
  on conflict (team_id) do update set title = excluded.title, description = excluded.description, link = excluded.link, updated_at = now();
end $$;

-- One vote per student, not for their own team, while voting is open.
create or replace function public.vote_hack(p_hack uuid, p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_x public.hackathons;
begin
  select * into v_x from public.hackathons x where x.id = p_hack;
  if not found or not exists (select 1 from public.enrollments e where e.class_id = v_x.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Hackathon not found';
  end if;
  if v_x.stage <> 'voting' then raise exception 'Voting is not open'; end if;
  if not exists (select 1 from public.hack_teams t where t.id = p_team and t.hackathon_id = p_hack) then raise exception 'Team not found'; end if;
  if exists (select 1 from public.hack_teams t where t.id = p_team and (select auth.uid()) = any (t.members)) then raise exception 'Vote for another team''s project'; end if;
  insert into public.hack_votes (hackathon_id, voter_id, team_id) values (p_hack, (select auth.uid()), p_team)
  on conflict (hackathon_id, voter_id) do update set team_id = excluded.team_id;
end $$;

-- ------------------------------------------------------- pair programming --

drop policy if exists "read pairs" on public.pairs;
create policy "read pairs" on public.pairs for select to authenticated
  using (public.is_class_teacher(class_id) or a = (select auth.uid()) or b = (select auth.uid()));

-- The teacher sets all the pairs in a class at once: [[studentA, studentB], ...].
create or replace function public.set_pairs(p_class uuid, p_pairs jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pair jsonb;
  v_a uuid;
  v_b uuid;
  v_seen uuid[] := '{}';
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class''s teachers can pair students'; end if;
  if jsonb_typeof(p_pairs) <> 'array' then raise exception 'Bad pairs'; end if;
  delete from public.pairs where class_id = p_class;
  for v_pair in select * from jsonb_array_elements(p_pairs) loop
    v_a := least((v_pair->>0)::uuid, (v_pair->>1)::uuid);
    v_b := greatest((v_pair->>0)::uuid, (v_pair->>1)::uuid);
    if v_a = v_b or v_a = any (v_seen) or v_b = any (v_seen) then raise exception 'Each student can be in one pair'; end if;
    if (select count(*) from public.enrollments e where e.class_id = p_class and e.kind = 'student' and e.student_id in (v_a, v_b)) <> 2 then
      raise exception 'Both students must be in this class';
    end if;
    insert into public.pairs (class_id, a, b) values (p_class, v_a, v_b);
    v_seen := v_seen || v_a || v_b;
  end loop;
end $$;

-- The caller's partner in a class: their name and workspace.
create or replace function public.my_partner(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('studentId', e.student_id, 'name', pr.display_name, 'workspaceId', e.id)
  from public.pairs p
  join public.enrollments e on e.class_id = p.class_id and e.kind = 'student'
       and e.student_id = case when p.a = (select auth.uid()) then p.b else p.a end
  join public.profiles pr on pr.id = e.student_id
  where p.class_id = p_class and (select auth.uid()) in (p.a, p.b)
  limit 1;
$$;

-- ---------------------------------------------------------- family view --
-- A student makes a private link for their family: a read-only page with
-- their classes, work, marks and attendance. Anyone with the link can see it,
-- so the student (or their teacher) can turn it off at any time.

create table if not exists public.family_links (
  token text primary key check (char_length(token) between 20 and 64),
  student_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_viewed timestamptz
);
create index if not exists family_links_by_student on public.family_links (student_id);
alter table public.family_links enable row level security;
drop policy if exists "own family links" on public.family_links;
create policy "own family links" on public.family_links for select to authenticated using (student_id = (select auth.uid()));
drop policy if exists "delete own family links" on public.family_links;
create policy "delete own family links" on public.family_links for delete to authenticated using (student_id = (select auth.uid()));

create or replace function public.create_family_link() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
begin
  if not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student') then
    raise exception 'Only students can make a family link';
  end if;
  if (select count(*) from public.family_links f where f.student_id = (select auth.uid())) >= 5 then
    raise exception 'You can have up to 5 family links. Turn one off first.';
  end if;
  insert into public.family_links (token, student_id) values (v_token, (select auth.uid()));
  return v_token;
end $$;

-- The family page (no sign-in). Classes whose school switched the family view off are left out.
create or replace function public.family_report(p_token text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_student uuid;
begin
  select f.student_id into v_student from public.family_links f where f.token = p_token;
  if v_student is null then return null; end if;
  update public.family_links set last_viewed = now() where token = p_token;
  return (
    with cls as (
      select c.*, e.id as ws from public.enrollments e join public.classes c on c.id = e.class_id
      left join public.organizations o on o.id = c.org_id
      where e.student_id = v_student and e.kind = 'student' and coalesce((o.features->>'family')::boolean, true))
    select json_build_object(
      'name', (select split_part(p.display_name, ' ', 1) from public.profiles p where p.id = v_student),
      'classes', (select coalesce(json_agg(json_build_object(
          'name', c.name,
          'teacher', (select t.display_name from public.profiles t where t.id = c.teacher_id),
          'school', (select o.name from public.organizations o where o.id = c.org_id),
          'logo', (select o.logo from public.organizations o where o.id = c.org_id),
          'daysActive30', (select count(*) from public.attendance a where a.workspace_id = c.ws and a.day >= current_date - 29),
          'lastActive', (select max(a.day) from public.attendance a where a.workspace_id = c.ws),
          'work', (select coalesce(json_agg(json_build_object('title', a.title, 'dueAt', a.due_at, 'points', a.points,
                     'status', coalesce(s.status, 'not started'), 'score', case when s.status = 'returned' then s.score end,
                     'feedback', case when s.status = 'returned' then nullif(s.feedback, '') end) order by a.due_at nulls last, a.created_at), '[]'::json)
                   from public.assignments a left join public.submissions s on s.assignment_id = a.id and s.student_id = v_student
                   where a.class_id = c.id and public.cc_open(a.published, a.settings) and public.cc_for(a.assignees, v_student)))
        order by c.name), '[]'::json) from cls c)));
end $$;

-- --------------------------------------------------- watch grid & seating --

-- Each student's most recently changed file (first 4000 characters), for the
-- teacher's "watch the class" grid.
create or replace function public.class_snapshot(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class''s teachers can watch the class'; end if;
  return (select coalesce(json_agg(json_build_object(
      'workspaceId', e.id, 'studentId', e.student_id, 'name', p.display_name,
      'path', f.path, 'content', left(f.content, 4000), 'updatedAt', f.updated_at,
      'files', (select count(*) from public.files x where x.workspace_id = e.id and right(x.path, 1) <> '/'))
      order by p.display_name), '[]'::json)
    from public.enrollments e
    join public.profiles p on p.id = e.student_id
    left join lateral (select x.path, x.content, x.updated_at from public.files x
                       where x.workspace_id = e.id and right(x.path, 1) <> '/'
                       order by x.updated_at desc limit 1) f on true
    where e.class_id = p_class and e.kind = 'student');
end $$;

-- Where each student sits: { "<studentId>": { "x": col, "y": row } }.
create table if not exists public.class_seating (
  class_id uuid primary key references public.classes (id) on delete cascade,
  cols int not null default 6 check (cols between 1 and 12),
  rows int not null default 5 check (rows between 1 and 12),
  layout jsonb not null default '{}'::jsonb check (octet_length(layout::text) <= 50000),
  updated_at timestamptz not null default now()
);
alter table public.class_seating enable row level security;
drop policy if exists "teachers manage seating" on public.class_seating;
create policy "teachers manage seating" on public.class_seating for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));

-- ------------------------------------------------- data protection (PDPA) --
-- Thailand's Personal Data Protection Act (and similar laws) give people the
-- right to get a copy of their data, have it corrected or deleted, object, and
-- withdraw consent. Requests go to the admins of the person's school or CCA.

-- Can the caller (an admin or owner) act for this person? Owners: anyone.
-- Admins: staff of their school, and students in their school's classes.
create or replace function public.admin_of_user(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles me where me.id = (select auth.uid()) and (
    me.role = 'owner'
    or (me.role = 'admin' and (
      exists (select 1 from public.profiles u where u.id = p_user and u.role <> 'student' and u.role <> 'owner' and u.org_id is not distinct from me.org_id)
      or exists (select 1 from public.enrollments e join public.classes c on c.id = e.class_id
                 where e.student_id = p_user and c.org_id is not distinct from me.org_id)))));
$$;

create table if not exists public.data_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  requester_name text not null default '',
  kind text not null check (kind in ('access', 'correct', 'delete', 'object', 'withdraw', 'other')),
  message text not null default '' check (char_length(message) <= 2000),
  status text not null default 'open' check (status in ('open', 'done', 'declined')),
  response text not null default '' check (char_length(response) <= 2000),
  handled_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.data_requests enable row level security;
drop policy if exists "own or admin data requests" on public.data_requests;
create policy "own or admin data requests" on public.data_requests for select to authenticated
  using (user_id = (select auth.uid()) or public.admin_of_user(user_id) or (user_id is null and public.is_owner()));

create or replace function public.make_data_request(p_kind text, p_message text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'Please sign in'; end if;
  if (select count(*) from public.data_requests r where r.user_id = (select auth.uid()) and r.status = 'open') >= 5 then
    raise exception 'You already have 5 open requests. Please wait for an answer.';
  end if;
  insert into public.data_requests (user_id, requester_name, kind, message)
  values ((select auth.uid()), (select p.display_name from public.profiles p where p.id = (select auth.uid())), p_kind, left(coalesce(p_message, ''), 2000))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.answer_data_request(p_id uuid, p_status text, p_response text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  select r.user_id into v_user from public.data_requests r where r.id = p_id;
  if not found then raise exception 'Request not found'; end if;
  if not (public.admin_of_user(v_user) or (v_user is null and public.is_owner())) then raise exception 'Only the school''s admins can answer this request'; end if;
  if p_status not in ('open', 'done', 'declined') then raise exception 'Unknown status'; end if;
  update public.data_requests set status = p_status, response = left(coalesce(p_response, ''), 2000),
    handled_by = (select auth.uid()), updated_at = now() where id = p_id;
end $$;

-- Each person's agreement to the privacy notice (and, for students, a parent's or guardian's).
create table if not exists public.consents (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  version int not null,
  guardian_name text not null default '' check (char_length(guardian_name) <= 100),
  guardian_relation text not null default '' check (char_length(guardian_relation) <= 40),
  accepted_at timestamptz not null default now()
);
alter table public.consents enable row level security;
drop policy if exists "own or admin consents" on public.consents;
create policy "own or admin consents" on public.consents for select to authenticated
  using (user_id = (select auth.uid()) or public.admin_of_user(user_id));

create or replace function public.give_consent(p_version int, p_guardian text, p_relation text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Please sign in'; end if;
  insert into public.consents (user_id, version, guardian_name, guardian_relation)
  values ((select auth.uid()), p_version, left(coalesce(p_guardian, ''), 100), left(coalesce(p_relation, ''), 40))
  on conflict (user_id) do update set version = excluded.version, guardian_name = excluded.guardian_name,
    guardian_relation = excluded.guardian_relation, accepted_at = now();
end $$;

-- Withdrawing consent: the record goes, and the school is told (a data request).
create or replace function public.withdraw_consent(p_message text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.consents where user_id = (select auth.uid());
  perform public.make_data_request('withdraw', p_message);
end $$;

-- Students in an admin's school/CCA classes with their consent (for the admin's PDPA page).
create or replace function public.consent_status(p_org uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_admin_org(p_org) then raise exception 'Only the school''s admins can see this'; end if;
  return (select coalesce(json_agg(json_build_object('userId', p.id, 'name', p.display_name, 'role', p.role,
      'version', c.version, 'guardian', c.guardian_name, 'relation', c.guardian_relation, 'acceptedAt', c.accepted_at,
      'lastActive', (select max(a.day) from public.attendance a join public.enrollments e2 on e2.id = a.workspace_id where e2.student_id = p.id))
      order by p.display_name), '[]'::json)
    from public.profiles p left join public.consents c on c.user_id = p.id
    where p.id in (select e.student_id from public.enrollments e join public.classes k on k.id = e.class_id where k.org_id is not distinct from p_org and e.kind = 'student'));
end $$;

-- Everything ClassCode keeps about the caller, as one JSON file (the right to a copy of your data).
create or replace function public.my_data_export() returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := (select auth.uid());
begin
  if v is null then raise exception 'Please sign in'; end if;
  return json_build_object(
    'exportedAt', now(),
    'account', (select json_build_object('id', p.id, 'name', p.display_name, 'role', p.role, 'createdAt', p.created_at,
                 'email', (select u.email from auth.users u where u.id = p.id)) from public.profiles p where p.id = v),
    'consent', (select to_json(c) from public.consents c where c.user_id = v),
    'classes', (select coalesce(json_agg(json_build_object('class', k.name, 'joinedAt', e.created_at,
        'files', (select coalesce(json_agg(json_build_object('path', f.path, 'content', f.content, 'updatedAt', f.updated_at) order by f.path), '[]'::json) from public.files f where f.workspace_id = e.id),
        'attendance', (select coalesce(json_agg(json_build_object('day', a.day, 'minutes', a.minutes) order by a.day), '[]'::json) from public.attendance a where a.workspace_id = e.id))), '[]'::json)
      from public.enrollments e join public.classes k on k.id = e.class_id where e.student_id = v),
    'submissions', (select coalesce(json_agg(json_build_object('assignment', a.title, 'status', s.status, 'turnedInAt', s.turned_in_at,
        'score', case when s.status = 'returned' then s.score end, 'feedback', case when s.status = 'returned' then s.feedback end,
        'files', s.files, 'answers', s.answers)), '[]'::json)
      from public.submissions s join public.assignments a on a.id = s.assignment_id where s.student_id = v),
    'helpRequests', (select coalesce(json_agg(json_build_object('message', r.message, 'status', r.status, 'createdAt', r.created_at,
        'replies', (select coalesce(json_agg(json_build_object('body', x.body, 'createdAt', x.created_at) order by x.created_at), '[]'::json) from public.help_replies x where x.request_id = r.id))), '[]'::json)
      from public.help_requests r where r.student_id = v),
    'pollAnswers', (select coalesce(json_agg(json_build_object('question', q.question, 'answer', pa.answer)), '[]'::json)
      from public.poll_answers pa join public.polls q on q.id = pa.poll_id where pa.student_id = v),
    'dailyChallenge', (select coalesce(json_agg(json_build_object('day', d.day, 'correct', d.correct) order by d.day), '[]'::json)
      from public.daily_answers d where d.student_id = v),
    'errorJournal', (select coalesce(json_agg(json_build_object('kind', e.kind, 'n', e.n, 'firstAt', e.first_at, 'lastAt', e.last_at, 'note', e.note) order by e.kind), '[]'::json)
      from public.error_journal e where e.student_id = v),
    'journal', (select coalesce(json_agg(json_build_object('kind', j.kind, 'body', j.body, 'mood', j.mood, 'done', j.done, 'due', j.due, 'teacherNote', j.teacher_note, 'createdAt', j.created_at) order by j.created_at), '[]'::json)
      from public.journal_entries j where j.student_id = v),
    'kudosReceived', (select coalesce(json_agg(json_build_object('reason', k.reason, 'at', k.created_at) order by k.created_at), '[]'::json)
      from public.kudos k where k.to_id = v),
    'peerReviewsWritten', (select coalesce(json_agg(json_build_object('good', r.good, 'better', r.better, 'submittedAt', r.submitted_at)), '[]'::json)
      from public.peer_reviews r where r.reviewer_id = v),
    'signatures', (select coalesce(json_agg(json_build_object('title', g.signed_title, 'name', g.signer_name, 'guardian', g.guardian_name, 'signedAt', g.signed_at)), '[]'::json)
      from public.signatures g where g.student_id = v),
    'publishedSites', (select coalesce(json_agg(json_build_object('slug', w.slug, 'title', w.title)), '[]'::json) from public.published_sites w where w.author_id = v),
    'familyLinks', (select coalesce(json_agg(json_build_object('createdAt', fl.created_at, 'lastViewed', fl.last_viewed)), '[]'::json) from public.family_links fl where fl.student_id = v),
    'dataRequests', (select coalesce(json_agg(json_build_object('kind', d.kind, 'message', d.message, 'status', d.status, 'response', d.response, 'createdAt', d.created_at)), '[]'::json)
      from public.data_requests d where d.user_id = v));
end $$;

-- ------------------------------------------------------------- safety --

-- The school's safety settings: extra blocked words and quiet hours, e.g.
-- {"words": ["..."], "quiet": {"on": true, "from": "21:00", "to": "06:00", "days": [7], "tz": "Asia/Bangkok"}}
alter table public.organizations add column if not exists safety jsonb not null default '{}'
  check (jsonb_typeof(safety) = 'object' and octet_length(safety::text) <= 20000);

-- Is a feature switched on for this school or CCA? (classes with none: everything is on)
create or replace function public.feature_on(p_org uuid, p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (o.features ->> p_key) is distinct from 'false' from public.organizations o where o.id = p_org), true);
$$;

-- Words the filter hides (whole English words, with -s/-ed/-ing endings; Thai anywhere in the text).
-- The same list is in docs/js/safety.js for the demo.
create or replace function public.cc_default_words() returns text[]
language sql immutable as $$
  select array['fuck', 'motherfucker', 'shit', 'bullshit', 'bitch', 'bastard', 'asshole', 'ass', 'dick', 'cunt', 'piss',
    'slut', 'whore', 'wanker', 'twat', 'fag', 'faggot', 'nigger', 'nigga', 'retard', 'kys', 'kill yourself', 'stfu',
    'เหี้ย', 'ควย', 'เย็ด', 'ชิบหาย', 'ไอ้สัตว์', 'อีสัตว์', 'ระยำ', 'อีดอก', 'ส้นตีน', 'แม่มึง', 'พ่อมึง', 'สัส']
$$;

-- The text with blocked words replaced by ****, if the school's word filter is on.
create or replace function public.cc_clean(p_text text, p_org uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v text := p_text;
  w text;
  esc text;
begin
  if p_text is null or p_text = '' or not public.feature_on(p_org, 'wordfilter') then return p_text; end if;
  foreach w in array public.cc_default_words()
      || coalesce((select array(select jsonb_array_elements_text(case when jsonb_typeof(o.safety -> 'words') = 'array' then o.safety -> 'words' else '[]'::jsonb end))
                   from public.organizations o where o.id = p_org), '{}') loop
    w := lower(btrim(w));
    continue when w = '' or char_length(w) > 40;
    esc := regexp_replace(w, '([.^$*+?(){}|\[\]\\-])', '\\\1', 'g');
    if w ~ '^[a-z0-9 '']+$' then
      v := regexp_replace(v, '\m' || esc || '(s|es|ed|er|ers|ing|in)?\M', '****', 'gi');
    else
      v := regexp_replace(v, esc, '****', 'gi');
    end if;
  end loop;
  return v;
end $$;

-- Something a student (or the word filter) reported to the class's teachers and the school's admins.
create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  class_id uuid references public.classes (id) on delete cascade,
  org_id uuid references public.organizations (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('site', 'peer', 'hack', 'help', 'other', 'auto')),
  target text check (target is null or char_length(target) <= 200),
  target_user uuid references public.profiles (id) on delete cascade,
  excerpt text not null default '' check (char_length(excerpt) <= 1000),
  reason text not null check (reason in ('unkind', 'rude', 'unsafe', 'personal', 'copied', 'other', 'word')),
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  action text not null default '' check (char_length(action) <= 1000),
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists content_reports_by_class on public.content_reports (class_id, status, created_at desc);
create index if not exists content_reports_by_org on public.content_reports (org_id, status, created_at desc);
alter table public.content_reports enable row level security;
drop policy if exists "staff read reports" on public.content_reports;
create policy "staff read reports" on public.content_reports for select to authenticated
  using (public.is_class_teacher(class_id) or (class_id is null and public.can_admin_org(org_id)));

-- Hide blocked words in what students write for others to read, and tell the teacher.
create or replace function public.cc_filter_text() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_class uuid;
  v_org uuid;
  v_author uuid := (select auth.uid());
  v_before text;
  v_after text;
begin
  if tg_table_name = 'profiles' then
    new.display_name := coalesce(public.cc_clean(new.display_name, new.org_id), new.display_name);
    if new.display_name !~ '[^* ]' then new.display_name := 'Student'; end if;
    return new;
  end if;
  if tg_table_name = 'help_requests' then
    v_class := new.class_id;
  elsif tg_table_name = 'help_replies' then
    select r.class_id into v_class from public.help_requests r where r.id = new.request_id;
  elsif tg_table_name = 'peer_reviews' then
    select a.class_id into v_class from public.assignments a where a.id = new.assignment_id;
  elsif tg_table_name = 'hack_entries' then
    select x.class_id into v_class from public.hack_teams t join public.hackathons x on x.id = t.hackathon_id where t.id = new.team_id;
  end if;
  select c.org_id into v_org from public.classes c where c.id = v_class;
  if not public.feature_on(v_org, 'wordfilter') then return new; end if;
  if tg_table_name = 'help_requests' then
    v_before := new.message; new.message := public.cc_clean(new.message, v_org); v_after := new.message;
  elsif tg_table_name = 'help_replies' then
    v_before := new.body; new.body := public.cc_clean(new.body, v_org); v_after := new.body;
  elsif tg_table_name = 'peer_reviews' then
    v_before := concat_ws(E'\n', new.good, new.better);
    new.good := public.cc_clean(new.good, v_org); new.better := public.cc_clean(new.better, v_org);
    v_after := concat_ws(E'\n', new.good, new.better);
  elsif tg_table_name = 'hack_entries' then
    v_before := concat_ws(E'\n', new.title, new.description);
    new.title := public.cc_clean(new.title, v_org); new.description := public.cc_clean(new.description, v_org);
    v_after := concat_ws(E'\n', new.title, new.description);
  end if;
  if v_before is distinct from v_after and v_author is not null and not public.is_class_teacher(v_class) then
    insert into public.content_reports (class_id, org_id, kind, target, target_user, excerpt, reason, note)
    values (v_class, v_org, 'auto', tg_table_name, v_author, left(v_before, 1000), 'word', 'The word filter hid words in this.');
  end if;
  return new;
end $$;

drop trigger if exists classcode_filter_text on public.help_requests;
create trigger classcode_filter_text before insert or update of message on public.help_requests for each row execute function public.cc_filter_text();
drop trigger if exists classcode_filter_text on public.help_replies;
create trigger classcode_filter_text before insert or update of body on public.help_replies for each row execute function public.cc_filter_text();
drop trigger if exists classcode_filter_text on public.peer_reviews;
create trigger classcode_filter_text before insert or update of good, better on public.peer_reviews for each row execute function public.cc_filter_text();
drop trigger if exists classcode_filter_text on public.hack_entries;
create trigger classcode_filter_text before insert or update of title, description on public.hack_entries for each row execute function public.cc_filter_text();
drop trigger if exists classcode_filter_text on public.profiles;
create trigger classcode_filter_text before insert or update of display_name on public.profiles for each row execute function public.cc_filter_text();

-- A student (or teacher) reports something in their class.
create or replace function public.report_content(p_class uuid, p_kind text, p_target text, p_excerpt text, p_reason text, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid;
  v_user uuid;
  v_id uuid;
begin
  if not public.is_class_member(p_class) then raise exception 'Class not found'; end if;
  select c.org_id into v_org from public.classes c where c.id = p_class;
  if not public.feature_on(v_org, 'reporting') then raise exception 'Reporting is switched off for this school'; end if;
  if p_kind not in ('site', 'peer', 'hack', 'help', 'other') then raise exception 'Unknown kind of report'; end if;
  if p_reason not in ('unkind', 'rude', 'unsafe', 'personal', 'copied', 'other') then raise exception 'Pick a reason'; end if;
  if (select count(*) from public.content_reports r where r.reporter_id = (select auth.uid()) and r.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'You have sent a lot of reports. Talk to your teacher.';
  end if;
  -- who wrote it is looked up here, so a student never learns who wrote an anonymous peer review
  if p_kind = 'site' then
    select s.author_id into v_user from public.published_sites s where s.slug = p_target and s.class_id = p_class;
  elsif p_kind = 'peer' then
    select r.reviewer_id into v_user from public.peer_reviews r join public.assignments a on a.id = r.assignment_id
    where r.id::text = p_target and a.class_id = p_class and (r.author_id = (select auth.uid()) or public.is_class_teacher(p_class));
    if v_user is null then raise exception 'Review not found'; end if;
    select concat_ws(E'\n', r.good, r.better) into p_excerpt from public.peer_reviews r where r.id::text = p_target;
  end if;
  insert into public.content_reports (class_id, org_id, reporter_id, kind, target, target_user, excerpt, reason, note)
  values (p_class, v_org, (select auth.uid()), p_kind, left(p_target, 200), v_user, left(coalesce(p_excerpt, ''), 1000), p_reason, left(btrim(coalesce(p_note, '')), 1000))
  returning id into v_id;
  return v_id;
end $$;

-- Reports for a class (its teachers) or for a whole school (its admins; p_class null).
create or replace function public.reports_for(p_class uuid, p_org uuid, p_open_only boolean default true) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_class is not null and not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if p_class is null and not public.can_admin_org(p_org) then raise exception 'Only the school''s admins can see this'; end if;
  return (select coalesce(json_agg(json_build_object('id', r.id, 'classId', r.class_id, 'className', k.name, 'kind', r.kind, 'target', r.target,
      'targetUser', r.target_user, 'targetName', t.display_name, 'reporterName', p.display_name, 'excerpt', r.excerpt, 'reason', r.reason,
      'note', r.note, 'status', r.status, 'action', r.action, 'handledBy', hb.display_name, 'handledAt', r.handled_at, 'createdAt', r.created_at)
      order by (r.status <> 'open'), r.created_at desc), '[]'::json)
    from public.content_reports r
    left join public.classes k on k.id = r.class_id
    left join public.profiles t on t.id = r.target_user
    left join public.profiles p on p.id = r.reporter_id
    left join public.profiles hb on hb.id = r.handled_by
    where (case when p_class is not null then r.class_id = p_class else r.org_id is not distinct from p_org end)
      and (not p_open_only or r.status = 'open')
      and r.created_at > now() - interval '400 days');
end $$;

create or replace function public.handle_report(p_id uuid, p_status text, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.content_reports;
begin
  select * into v from public.content_reports r where r.id = p_id;
  if not found or not (public.is_class_teacher(v.class_id) or public.can_admin_org(v.org_id)) then raise exception 'Report not found'; end if;
  if p_status not in ('open', 'resolved', 'dismissed') then raise exception 'Unknown status'; end if;
  update public.content_reports set status = p_status, action = left(btrim(coalesce(p_action, '')), 1000),
    handled_by = case when p_status = 'open' then null else (select auth.uid()) end,
    handled_at = case when p_status = 'open' then null else now() end
  where id = p_id;
end $$;

-- The school's safety settings (admins).
create or replace function public.set_org_safety(p_org uuid, p_safety jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb := p_safety -> 'quiet';
begin
  if not public.can_admin_org(p_org) or p_org is null then raise exception 'Only this school''s admins can change its settings'; end if;
  if jsonb_typeof(p_safety) <> 'object' then raise exception 'Bad settings'; end if;
  if p_safety ? 'words' and (jsonb_typeof(p_safety -> 'words') <> 'array' or jsonb_array_length(p_safety -> 'words') > 300) then raise exception 'Up to 300 blocked words'; end if;
  if q is not null then
    if coalesce(q ->> 'from', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(q ->> 'to', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Quiet hours need a start and end time like 21:00';
    end if;
    if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = coalesce(q ->> 'tz', 'Asia/Bangkok')) then raise exception 'Unknown time zone'; end if;
  end if;
  update public.organizations set safety = p_safety where id = p_org;
end $$;

-- Is it quiet hours for students of this school right now?
create or replace function public.cc_quiet_now(p_org uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  q jsonb;
  v_now timestamp;
  v_t time;
  v_from time;
  v_to time;
begin
  select o.safety -> 'quiet' into q from public.organizations o where o.id = p_org;
  if q is null or coalesce((q ->> 'on')::boolean, false) is not true or not public.feature_on(p_org, 'quiethours') then return false; end if;
  v_now := now() at time zone coalesce(q ->> 'tz', 'Asia/Bangkok');
  if jsonb_typeof(q -> 'days') = 'array' and (q -> 'days') @> to_jsonb(extract(isodow from v_now)::int) then return true; end if;
  v_t := v_now::time;
  v_from := (q ->> 'from')::time;
  v_to := (q ->> 'to')::time;
  if v_from = v_to then return false; end if;
  return case when v_from < v_to then v_t >= v_from and v_t < v_to else v_t >= v_from or v_t < v_to end;
end $$;

-- Students can't save code during their school's quiet hours (teachers can).
create or replace function public.quiet_hours_files() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.enrollments e join public.classes c on c.id = e.class_id
             where e.id = new.workspace_id and e.kind = 'student' and e.student_id = (select auth.uid()) and public.cc_quiet_now(c.org_id)) then
    raise exception 'Quiet hours: your school has ClassCode resting right now. Your work is safe; try again later.';
  end if;
  return new;
end $$;
drop trigger if exists classcode_quiet_hours on public.files;
create trigger classcode_quiet_hours before insert or update on public.files for each row execute function public.quiet_hours_files();

-- The workspace's view of its school: switches, and quiet hours (not the word list).
create or replace function public.workspace_info(p_ws uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'id', e.id, 'classId', c.id, 'className', c.name,
    'studentId', s.id, 'studentName', s.display_name,
    'role', public.workspace_role(e.id), 'kind', e.kind,
    'features', coalesce((select o.features from public.organizations o where o.id = c.org_id), '{}'::jsonb),
    'quiet', case when public.feature_on(c.org_id, 'quiethours') then (select o.safety -> 'quiet' from public.organizations o where o.id = c.org_id) end,
    'archived', c.archived_at is not null)
  from public.enrollments e
  join public.classes c on c.id = e.class_id
  join public.profiles s on s.id = e.student_id
  where e.id = p_ws and public.workspace_role(e.id) is not null;
$$;

-- ------------------------------------------------------- school admin --

-- End of term: an archived class is read-only for students and can't be joined.
alter table public.classes add column if not exists archived_at timestamptz;
-- The school's colour (buttons and links) and its calendar:
-- {"terms": [{"name": "Term 1", "start": "2026-05-11", "end": "2026-09-25"}], "holidays": [{"date": "2026-12-10", "name": "Constitution Day"}]}
alter table public.organizations add column if not exists color text check (color is null or color ~ '^#[0-9a-f]{6}$');
alter table public.organizations add column if not exists calendar jsonb not null default '{}'
  check (jsonb_typeof(calendar) = 'object' and octet_length(calendar::text) <= 20000);

-- What admins and teachers changed, for the school's activity log.
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid references public.organizations (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text not null default '',
  action text not null check (char_length(action) <= 200),
  detail text not null default '' check (char_length(detail) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists audit_log_by_org on public.audit_log (org_id, created_at desc);
alter table public.audit_log enable row level security;
drop policy if exists "admins read the log" on public.audit_log;
create policy "admins read the log" on public.audit_log for select to authenticated using (public.can_admin_org(org_id));

create or replace function public.cc_log(p_org uuid, p_action text, p_detail text default '') returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (org_id, actor_id, actor_name, action, detail)
  values (p_org, (select auth.uid()), coalesce((select p.display_name from public.profiles p where p.id = (select auth.uid())), 'ClassCode (admin tools)'),
          left(p_action, 200), left(coalesce(p_detail, ''), 2000));
$$;

-- Log changes to schools, classes, roles, reports and data requests as they happen.
create or replace function public.cc_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  k text;
  v_list text[] := '{}';
  v_org uuid;
begin
  if tg_table_name = 'organizations' then
    if new.features is distinct from old.features then
      for k in select x from jsonb_object_keys(new.features || old.features) x loop
        if (new.features ->> k) is distinct from (old.features ->> k) then
          v_list := v_list || (k || case when new.features ->> k = 'false' then ' off' else ' on' end);
        end if;
      end loop;
      perform public.cc_log(new.id, 'Changed feature switches', array_to_string(v_list, ', '));
    end if;
    if new.safety is distinct from old.safety then perform public.cc_log(new.id, 'Changed safety settings'); end if;
    if new.logo is distinct from old.logo then perform public.cc_log(new.id, 'Changed the school logo'); end if;
    if new.color is distinct from old.color then perform public.cc_log(new.id, 'Changed the school colour', coalesce(new.color, 'default')); end if;
    if new.calendar is distinct from old.calendar then perform public.cc_log(new.id, 'Changed term dates and holidays'); end if;
    if new.name is distinct from old.name or new.slug is distinct from old.slug then perform public.cc_log(new.id, 'Renamed the school', new.name); end if;
  elsif tg_table_name = 'classes' then
    if tg_op = 'INSERT' then
      perform public.cc_log(new.org_id, 'Created a class', new.name);
    elsif tg_op = 'DELETE' then
      perform public.cc_log(old.org_id, 'Deleted a class', old.name);
      return old;
    else
      if new.archived_at is distinct from old.archived_at then
        perform public.cc_log(new.org_id, case when new.archived_at is null then 'Restored a class' else 'Archived a class (end of term)' end, new.name);
      end if;
      if new.teacher_id is distinct from old.teacher_id then
        perform public.cc_log(new.org_id, 'Changed a class''s teacher', new.name || ' → ' || coalesce((select p.display_name from public.profiles p where p.id = new.teacher_id), '?'));
      end if;
      if new.org_id is distinct from old.org_id then perform public.cc_log(new.org_id, 'Moved a class into this school', new.name); end if;
    end if;
  elsif tg_table_name = 'profiles' then
    if tg_op = 'DELETE' then
      for v_org in select distinct c.org_id from public.enrollments e join public.classes c on c.id = e.class_id where e.student_id = old.id
                   union select old.org_id where old.role <> 'student' loop
        perform public.cc_log(v_org, case when old.role = 'student' then 'Deleted a student account' else 'Removed a staff account' end, old.display_name);
      end loop;
      return old;
    end if;
    if new.role is distinct from old.role then perform public.cc_log(new.org_id, 'Changed a role', new.display_name || ': ' || old.role || ' → ' || new.role); end if;
    if new.org_id is distinct from old.org_id and new.role <> 'student' then perform public.cc_log(new.org_id, 'Added staff to the school', new.display_name); end if;
  elsif tg_table_name = 'content_reports' then
    if new.status is distinct from old.status then
      perform public.cc_log(new.org_id, 'Safety report: ' || case new.status when 'resolved' then 'dealt with' when 'dismissed' then 'no action' else 'opened again' end,
                            coalesce((select k2.name from public.classes k2 where k2.id = new.class_id), '') || coalesce(': ' || nullif(new.action, ''), ''));
    end if;
  elsif tg_table_name = 'data_requests' then
    if new.status is distinct from old.status then
      perform public.cc_log((select p.org_id from public.profiles p where p.id = (select auth.uid())), 'Data request ' || new.status, new.kind || coalesce(' from ' || nullif(new.requester_name, ''), ''));
    end if;
  end if;
  return new;
end $$;

drop trigger if exists classcode_audit on public.organizations;
create trigger classcode_audit after update on public.organizations for each row execute function public.cc_audit();
drop trigger if exists classcode_audit on public.classes;
create trigger classcode_audit after insert or update or delete on public.classes for each row execute function public.cc_audit();
drop trigger if exists classcode_audit on public.profiles;
create trigger classcode_audit after update of role, org_id on public.profiles for each row execute function public.cc_audit();
drop trigger if exists classcode_audit_delete on public.profiles;
create trigger classcode_audit_delete before delete on public.profiles for each row execute function public.cc_audit();
drop trigger if exists classcode_audit on public.content_reports;
create trigger classcode_audit after update of status on public.content_reports for each row execute function public.cc_audit();
drop trigger if exists classcode_audit on public.data_requests;
create trigger classcode_audit after update of status on public.data_requests for each row execute function public.cc_audit();

create or replace function public.activity_log(p_org uuid, p_limit int default 300) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_admin_org(p_org) then raise exception 'Only the school''s admins can see this'; end if;
  return (select coalesce(json_agg(json_build_object('id', l.id, 'actor', l.actor_name, 'action', l.action, 'detail', l.detail, 'at', l.created_at) order by l.id desc), '[]'::json)
    from (select * from public.audit_log a where a.org_id is not distinct from p_org order by a.id desc limit least(greatest(p_limit, 1), 2000)) l);
end $$;

-- Archive (or restore) classes at the end of term.
create or replace function public.set_classes_archived(p_classes uuid[], p_archived boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare
  c uuid;
  n int := 0;
begin
  foreach c in array coalesce(p_classes, '{}') loop
    if not public.can_manage_class(c) then raise exception 'Only the class''s teacher or an admin can archive it'; end if;
    update public.classes set archived_at = case when p_archived then coalesce(archived_at, now()) end where id = c;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Students can't save in an archived class, or during quiet hours.
create or replace function public.quiet_hours_files() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_class public.classes;
begin
  select c.* into v_class from public.enrollments e join public.classes c on c.id = e.class_id
  where e.id = new.workspace_id and e.kind = 'student' and e.student_id = (select auth.uid());
  if not found then return new; end if;
  if v_class.archived_at is not null then raise exception 'This class has ended, so its workspace is read-only. Download your files to keep them.'; end if;
  if public.cc_quiet_now(v_class.org_id) then
    raise exception 'Quiet hours: your school has ClassCode resting right now. Your work is safe; try again later.';
  end if;
  return new;
end $$;

-- Archived classes can't be joined.
create or replace function public.no_join_archived() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.classes c where c.id = new.class_id and c.archived_at is not null) and new.kind = 'student' then
    raise exception 'This class has ended. Ask your teacher for the code of this term''s class.';
  end if;
  return new;
end $$;
drop trigger if exists classcode_no_join_archived on public.enrollments;
create trigger classcode_no_join_archived before insert on public.enrollments for each row execute function public.no_join_archived();

-- The school dashboard: every class with this week's numbers.
create or replace function public.school_dashboard(p_org uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_admin_org(p_org) then raise exception 'Only the school''s admins can see this'; end if;
  return (select coalesce(json_agg(json_build_object(
      'id', c.id, 'name', c.name, 'teacherName', t.display_name, 'archivedAt', c.archived_at, 'createdAt', c.created_at,
      'students', (select count(*) from public.enrollments e where e.class_id = c.id and e.kind = 'student'),
      'active7', (select count(distinct e.student_id) from public.attendance a join public.enrollments e on e.id = a.workspace_id
                  where e.class_id = c.id and e.kind = 'student' and a.day >= current_date - 6),
      'minutes7', (select coalesce(sum(a.minutes), 0) from public.attendance a join public.enrollments e on e.id = a.workspace_id
                   where e.class_id = c.id and e.kind = 'student' and a.day >= current_date - 6),
      'handIns7', (select count(*) from public.submissions s where s.class_id = c.id and s.turned_in_at >= now() - interval '7 days'),
      'toMark', (select count(*) from public.submissions s where s.class_id = c.id and s.status = 'turned_in'),
      'oldestToMark', (select min(s.turned_in_at) from public.submissions s where s.class_id = c.id and s.status = 'turned_in'),
      'openHelp', (select count(*) from public.help_requests r where r.class_id = c.id and r.status = 'open'),
      'openReports', (select count(*) from public.content_reports r where r.class_id = c.id and r.status = 'open'))
      order by (c.archived_at is not null), lower(c.name)), '[]'::json)
    from public.classes c join public.profiles t on t.id = c.teacher_id
    where c.org_id is not distinct from p_org);
end $$;

-- A message to every (current) class in the school.
create or replace function public.school_announce(p_org uuid, p_body text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  if not public.can_admin_org(p_org) then raise exception 'Only the school''s admins can do this'; end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 or char_length(p_body) > 2000 then raise exception 'Write a message of up to 2000 characters'; end if;
  insert into public.announcements (class_id, author_id, body)
  select c.id, (select auth.uid()), btrim(p_body) from public.classes c where c.org_id is not distinct from p_org and c.archived_at is null;
  get diagnostics n = row_count;
  perform public.cc_log(p_org, 'Sent a message to the whole school', left(btrim(p_body), 300));
  return n;
end $$;

create or replace function public.set_org_look(p_org uuid, p_color text, p_calendar jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only this school''s admins can change its settings'; end if;
  if p_calendar is not null and (jsonb_typeof(p_calendar) <> 'object'
      or exists (select 1 from jsonb_array_elements(coalesce(p_calendar -> 'terms', '[]')) x where not (x ->> 'start' ~ '^\d{4}-\d{2}-\d{2}$' and x ->> 'end' ~ '^\d{4}-\d{2}-\d{2}$' and x ->> 'start' <= x ->> 'end'))
      or exists (select 1 from jsonb_array_elements(coalesce(p_calendar -> 'holidays', '[]')) x where not (x ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'))) then
    raise exception 'Check the dates: each term needs a start and an end, and each holiday a date';
  end if;
  update public.organizations set color = nullif(lower(p_color), ''), calendar = coalesce(p_calendar, calendar) where id = p_org;
exception when check_violation then
  raise exception 'Pick a colour like #2563eb';
end $$;

create or replace function public.org_by_slug(p_slug text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('id', o.id, 'name', o.name, 'kind', o.kind, 'slug', o.slug, 'logo', o.logo, 'color', o.color)
  from public.organizations o where o.slug = lower(btrim(coalesce(p_slug, '')));
$$;

-- Classes for the signed-in user (staff: the classes they teach or manage; students: the ones they joined).
create or replace function public.my_classes() returns json
language sql stable security definer set search_path = '' as $$
  select case
    when public.is_staff() then (
      select coalesce(json_agg(json_build_object(
               'id', c.id, 'name', c.name, 'joinCode', c.join_code, 'archivedAt', c.archived_at, 'backdrop', c.backdrop,
               'studentCount', (select count(*) from public.enrollments e where e.class_id = c.id and e.kind = 'student'),
               'teacherName', t.display_name, 'teacherId', c.teacher_id,
               'orgId', c.org_id, 'orgName', (select o.name from public.organizations o where o.id = c.org_id),
               'features', coalesce((select o.features from public.organizations o where o.id = c.org_id), '{}'::jsonb),
               'coTeacher', c.teacher_id <> (select auth.uid()) and exists (select 1 from public.class_teachers x where x.class_id = c.id and x.teacher_id = (select auth.uid())),
               'mine', c.teacher_id = (select auth.uid()) or exists (select 1 from public.class_teachers x where x.class_id = c.id and x.teacher_id = (select auth.uid())))
             order by (c.teacher_id = (select auth.uid())) desc, c.created_at desc), '[]'::json)
      from public.classes c join public.profiles t on t.id = c.teacher_id
      where public.is_class_teacher(c.id))
    else (
      select coalesce(json_agg(json_build_object(
               'id', c.id, 'name', c.name, 'teacherName', t.display_name, 'workspaceId', e.id, 'orgId', c.org_id, 'archivedAt', c.archived_at, 'backdrop', c.backdrop,
               'meetLink', case when c.archived_at is null then c.meet_link end,
               'features', coalesce(o.features, '{}'::jsonb), 'orgColor', o.color, 'holidays', o.calendar -> 'holidays')
             order by (c.archived_at is not null), e.created_at desc), '[]'::json)
      from public.enrollments e
      join public.classes c on c.id = e.class_id
      join public.profiles t on t.id = c.teacher_id
      left join public.organizations o on o.id = c.org_id
      where e.student_id = (select auth.uid()) and e.kind = 'student')
  end;
$$;

-- 🎒 The classes I am learning in: for a student, the same as my_classes();
-- for a teacher, the classes they joined as a student (e.g. a CCA).
create or replace function public.learning_classes() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object(
           'id', c.id, 'name', c.name, 'teacherName', t.display_name, 'workspaceId', e.id, 'orgId', c.org_id, 'archivedAt', c.archived_at, 'backdrop', c.backdrop,
           'meetLink', case when c.archived_at is null then c.meet_link end,
           'features', coalesce(o.features, '{}'::jsonb), 'orgColor', o.color, 'holidays', o.calendar -> 'holidays')
         order by (c.archived_at is not null), e.created_at desc), '[]'::json)
  from public.enrollments e
  join public.classes c on c.id = e.class_id
  join public.profiles t on t.id = c.teacher_id
  left join public.organizations o on o.id = c.org_id
  where e.student_id = (select auth.uid()) and e.kind = 'student';
$$;
revoke all on function public.learning_classes() from public, anon;
grant execute on function public.learning_classes() to authenticated;

-- ---------------------------------------------------------------- grants --

grant select on public.profiles to authenticated;
grant select, delete on public.classes to authenticated;
grant select, delete on public.enrollments to authenticated;
grant select, insert, update, delete on public.files to authenticated;
grant select, insert, update, delete on public.class_files to authenticated;
grant select, insert, delete on public.announcements to authenticated;
grant select, insert, update, delete on public.materials to authenticated;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.limit_workspace_files() from public, anon, authenticated;
revoke all on function public.limit_class_files() from public, anon, authenticated;
revoke all on function public.copy_starter_files(uuid) from public, anon;
revoke all on function public.teacher_workspace(uuid) from public, anon;
grant execute on function public.teacher_workspace(uuid) to authenticated;
revoke all on function public.class_announcements(uuid, int) from public, anon;
revoke all on function public.is_class_member(uuid) from public, anon;
grant execute on function public.class_announcements(uuid, int) to authenticated;
revoke all on function public.class_materials(uuid) from public, anon;
revoke all on function public.limit_materials() from public, anon, authenticated;
grant execute on function public.class_materials(uuid) to authenticated;
grant execute on function public.is_class_member(uuid) to authenticated;
grant execute on function public.copy_starter_files(uuid) to authenticated;
revoke all on function public.create_class(text, uuid) from public, anon;
revoke all on function public.admin_set_class_teacher(uuid, uuid) from public, anon;
grant execute on function public.admin_set_class_teacher(uuid, uuid) to authenticated;
revoke all on function public.admin_set_join_code(uuid, text) from public, anon;
grant execute on function public.admin_set_join_code(uuid, text) to authenticated;
revoke all on function public.join_class(text, uuid) from public, anon;
revoke all on function public.my_classes() from public, anon;
revoke all on function public.class_roster(uuid) from public, anon;
revoke all on function public.workspace_info(uuid) from public, anon;
revoke all on function public.admin_list_staff() from public, anon;
revoke all on function public.is_staff() from public, anon;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.admin_list_staff() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.create_class(text, uuid) to authenticated;
grant execute on function public.join_class(text, uuid) to authenticated;
grant execute on function public.my_classes() to authenticated;
grant execute on function public.class_roster(uuid) to authenticated;
grant execute on function public.workspace_info(uuid) to authenticated;
revoke all on function public.is_class_teacher(uuid) from public, anon;
revoke all on function public.workspace_role(uuid) from public, anon;
revoke all on function public.can_use_topic(text) from public, anon;
grant execute on function public.is_class_teacher(uuid) to authenticated;
grant execute on function public.workspace_role(uuid) to authenticated;
grant execute on function public.can_use_topic(text) to authenticated;
grant select, insert, update, delete on public.assignments to authenticated;
grant select, insert, update, delete on public.assignment_keys to authenticated;
grant select, insert, update, delete on public.submissions to authenticated;
revoke all on function public.submission_defaults() from public, anon, authenticated;
revoke all on function public.limit_assignments() from public, anon, authenticated;
revoke all on function public.quiz_score(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.cc_calc(text, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.cc_norm(text) from public, anon;
revoke all on function public.cc_number(text) from public, anon;
grant execute on function public.cc_norm(text) to authenticated;
grant execute on function public.cc_number(text) to authenticated;
revoke all on function public.submission_json(public.submissions, boolean) from public, anon, authenticated;
revoke all on function public.turn_in(uuid, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.reveal_hint(uuid, boolean) from public, anon;
grant execute on function public.reveal_hint(uuid, boolean) to authenticated;
revoke all on function public.start_quiz(uuid) from public, anon;
grant execute on function public.start_quiz(uuid) to authenticated;
revoke all on function public.answer_daily(date, int, boolean) from public, anon;
grant execute on function public.answer_daily(date, int, boolean) to authenticated;
revoke all on function public.my_daily(date) from public, anon;
grant execute on function public.my_daily(date) to authenticated;
revoke all on function public.cc_streak(uuid, date) from public, anon, authenticated;
grant select on public.daily_answers to authenticated;
revoke all on function public.unsubmit(uuid) from public, anon;
revoke all on function public.class_assignments(uuid) from public, anon;
revoke all on function public.get_assignment(uuid) from public, anon;
revoke all on function public.class_gradebook(uuid) from public, anon;
grant execute on function public.turn_in(uuid, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.unsubmit(uuid) to authenticated;
grant execute on function public.class_assignments(uuid) to authenticated;
grant execute on function public.get_assignment(uuid) to authenticated;
grant execute on function public.class_gradebook(uuid) to authenticated;
grant select on public.attendance to authenticated;
grant select, insert, update, delete on public.class_invites to authenticated;
revoke all on function public.keep_file_version() from public, anon, authenticated;
revoke all on function public.class_state(uuid) from public, anon;
revoke all on function public.set_class_state(uuid, jsonb) from public, anon;
revoke all on function public.mark_present(uuid, date) from public, anon;
revoke all on function public.class_attendance(uuid, int) from public, anon;
revoke all on function public.claim_invites() from public, anon;
revoke all on function public.file_history(uuid, text) from public, anon;
grant execute on function public.class_state(uuid) to authenticated;
grant execute on function public.set_class_state(uuid, jsonb) to authenticated;
grant execute on function public.mark_present(uuid, date) to authenticated;
grant execute on function public.class_attendance(uuid, int) to authenticated;
grant execute on function public.claim_invites() to authenticated;
grant execute on function public.file_history(uuid, text) to authenticated;
grant select on public.help_requests to authenticated;
grant select on public.help_replies to authenticated;
revoke all on function public.create_help_request(uuid, text, text, int) from public, anon;
revoke all on function public.reply_help_request(uuid, text) from public, anon;
revoke all on function public.set_help_status(uuid, text) from public, anon;
revoke all on function public.help_requests_for(uuid, boolean) from public, anon;
grant execute on function public.create_help_request(uuid, text, text, int) to authenticated;
grant execute on function public.reply_help_request(uuid, text) to authenticated;
grant execute on function public.set_help_status(uuid, text) to authenticated;
grant execute on function public.help_requests_for(uuid, boolean) to authenticated;
grant select, insert, update, delete on public.documents to authenticated;
grant select, delete on public.signatures to authenticated;
revoke all on function public.sign_document(uuid, text, text, text, text) from public, anon;
revoke all on function public.class_documents(uuid) from public, anon;
grant execute on function public.sign_document(uuid, text, text, text, text) to authenticated;
grant execute on function public.class_documents(uuid) to authenticated;
grant select on public.organizations to authenticated;
grant select on public.class_teachers to authenticated;
revoke all on function public.is_owner() from public, anon;
revoke all on function public.can_admin_org(uuid) from public, anon;
revoke all on function public.can_manage_class(uuid) from public, anon;
revoke all on function public.list_orgs() from public, anon;
revoke all on function public.save_org(uuid, text, text, text) from public, anon;
revoke all on function public.org_by_slug(text) from public;
revoke all on function public.delete_org(uuid) from public, anon;
revoke all on function public.set_user_org(uuid, uuid) from public, anon;
revoke all on function public.add_co_teacher(uuid, uuid) from public, anon;
revoke all on function public.remove_co_teacher(uuid, uuid) from public, anon;
revoke all on function public.class_teacher_choices(uuid) from public, anon;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.can_admin_org(uuid) to authenticated;
grant execute on function public.can_manage_class(uuid) to authenticated;
grant execute on function public.list_orgs() to authenticated;
grant execute on function public.save_org(uuid, text, text, text) to authenticated;
grant execute on function public.org_by_slug(text) to anon, authenticated;
grant execute on function public.delete_org(uuid) to authenticated;
grant execute on function public.set_user_org(uuid, uuid) to authenticated;
grant execute on function public.add_co_teacher(uuid, uuid) to authenticated;
grant execute on function public.remove_co_teacher(uuid, uuid) to authenticated;
grant execute on function public.class_teacher_choices(uuid) to authenticated;
grant execute on function public.classcode_schema_version() to anon, authenticated;
revoke all on function public.set_org_features(uuid, jsonb) from public, anon;
grant execute on function public.set_org_features(uuid, jsonb) to authenticated;
revoke all on function public.class_progress(uuid) from public, anon;
grant execute on function public.class_progress(uuid) to authenticated;
grant select, delete on public.published_sites to authenticated;
revoke all on function public.publish_site(uuid, text, text, text, jsonb, boolean) from public, anon;
revoke all on function public.get_site(text) from public;
revoke all on function public.class_gallery(uuid) from public, anon;
revoke all on function public.usage_stats() from public, anon;
grant execute on function public.publish_site(uuid, text, text, text, jsonb, boolean) to authenticated;
grant execute on function public.get_site(text) to anon, authenticated;
grant execute on function public.class_gallery(uuid) to authenticated;
grant execute on function public.usage_stats() to authenticated;
grant select, insert, update, delete on public.polls to authenticated;
grant select on public.poll_answers to authenticated;
grant select, insert, update, delete on public.class_sessions to authenticated;
revoke all on function public.answer_poll(uuid, text) from public, anon;
revoke all on function public.current_poll(uuid) from public, anon;
revoke all on function public.poll_answers_for(uuid) from public, anon;
grant execute on function public.answer_poll(uuid, text) to authenticated;
grant execute on function public.current_poll(uuid) to authenticated;
grant execute on function public.poll_answers_for(uuid) to authenticated;
revoke all on function public.school_export(uuid) from public, anon;
grant execute on function public.school_export(uuid) to authenticated;
grant select, insert, update, delete on public.lessons to authenticated;
grant select on public.lesson_progress to authenticated;
grant select, insert, update, delete on public.peer_review_rounds to authenticated;
grant select, update, delete on public.peer_reviews to authenticated;
grant select, insert, update, delete on public.hackathons, public.hack_teams, public.hack_entries to authenticated;
revoke all on function public.set_lesson_done(uuid, int) from public, anon;
revoke all on function public.lesson_progress_for(uuid) from public, anon;
revoke all on function public.my_peer_reviews(uuid) from public, anon;
revoke all on function public.submit_peer_review(uuid, text, text) from public, anon;
revoke all on function public.peer_reviews_for(uuid) from public, anon;
revoke all on function public.class_hackathon(uuid) from public, anon;
revoke all on function public.save_hack_entry(uuid, text, text, text) from public, anon;
revoke all on function public.vote_hack(uuid, uuid) from public, anon;
grant execute on function public.set_lesson_done(uuid, int) to authenticated;
grant execute on function public.lesson_progress_for(uuid) to authenticated;
grant execute on function public.my_peer_reviews(uuid) to authenticated;
grant execute on function public.submit_peer_review(uuid, text, text) to authenticated;
grant execute on function public.peer_reviews_for(uuid) to authenticated;
grant execute on function public.class_hackathon(uuid) to authenticated;
grant execute on function public.save_hack_entry(uuid, text, text, text) to authenticated;
grant execute on function public.vote_hack(uuid, uuid) to authenticated;
revoke all on function public.set_org_logo(uuid, text) from public, anon;
grant execute on function public.set_org_logo(uuid, text) to authenticated;
grant select on public.pairs to authenticated;
grant select, delete on public.family_links to authenticated;
revoke all on function public.set_pairs(uuid, jsonb) from public, anon;
revoke all on function public.my_partner(uuid) from public, anon;
revoke all on function public.create_family_link() from public, anon;
revoke all on function public.family_report(text) from public;
grant execute on function public.set_pairs(uuid, jsonb) to authenticated;
grant execute on function public.my_partner(uuid) to authenticated;
grant execute on function public.create_family_link() to authenticated;
grant execute on function public.family_report(text) to anon, authenticated;
revoke all on function public.class_snapshot(uuid) from public, anon;
grant execute on function public.class_snapshot(uuid) to authenticated;
grant select, insert, update, delete on public.class_seating to authenticated;
grant select on public.data_requests, public.consents to authenticated;
revoke all on function public.admin_of_user(uuid) from public, anon;
revoke all on function public.make_data_request(text, text) from public, anon;
revoke all on function public.answer_data_request(uuid, text, text) from public, anon;
revoke all on function public.give_consent(int, text, text) from public, anon;
revoke all on function public.withdraw_consent(text) from public, anon;
revoke all on function public.consent_status(uuid) from public, anon;
revoke all on function public.my_data_export() from public, anon;
grant execute on function public.admin_of_user(uuid) to authenticated;
grant execute on function public.make_data_request(text, text) to authenticated;
grant execute on function public.answer_data_request(uuid, text, text) to authenticated;
grant execute on function public.give_consent(int, text, text) to authenticated;
grant execute on function public.withdraw_consent(text) to authenticated;
grant execute on function public.consent_status(uuid) to authenticated;
grant execute on function public.my_data_export() to authenticated;
grant select on public.content_reports to authenticated;
revoke all on function public.feature_on(uuid, text) from public, anon;
revoke all on function public.cc_clean(text, uuid) from public, anon;
revoke all on function public.cc_quiet_now(uuid) from public, anon;
revoke all on function public.report_content(uuid, text, text, text, text, text) from public, anon;
revoke all on function public.reports_for(uuid, uuid, boolean) from public, anon;
revoke all on function public.handle_report(uuid, text, text) from public, anon;
revoke all on function public.set_org_safety(uuid, jsonb) from public, anon;
grant execute on function public.feature_on(uuid, text) to authenticated;
grant execute on function public.cc_clean(text, uuid) to authenticated;
grant execute on function public.cc_quiet_now(uuid) to authenticated;
grant execute on function public.report_content(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.reports_for(uuid, uuid, boolean) to authenticated;
grant execute on function public.handle_report(uuid, text, text) to authenticated;
grant execute on function public.set_org_safety(uuid, jsonb) to authenticated;
grant select on public.audit_log to authenticated;
revoke all on function public.cc_log(uuid, text, text) from public, anon, authenticated;
revoke all on function public.activity_log(uuid, int) from public, anon;
revoke all on function public.set_classes_archived(uuid[], boolean) from public, anon;
revoke all on function public.school_dashboard(uuid) from public, anon;
revoke all on function public.school_announce(uuid, text) from public, anon;
revoke all on function public.set_org_look(uuid, text, jsonb) from public, anon;
grant execute on function public.activity_log(uuid, int) to authenticated;
grant execute on function public.set_classes_archived(uuid[], boolean) to authenticated;
grant execute on function public.school_dashboard(uuid) to authenticated;
grant execute on function public.school_announce(uuid, text) to authenticated;
grant execute on function public.set_org_look(uuid, text, jsonb) to authenticated;

-- ============================================ student features (v33) ==

-- Kudos: give one (3 a day, one per classmate a day), read your own, teachers read all.
create or replace function public.give_kudos(p_class uuid, p_to uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
begin
  if not exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = v_me and e.kind = 'student')
     or not exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = p_to and e.kind = 'student') then
    raise exception 'Pick a classmate from this class';
  end if;
  if p_to = v_me then raise exception 'Give kudos to a classmate, not yourself'; end if;
  if not public.feature_on((select c.org_id from public.classes c where c.id = p_class), 'kudos') then raise exception 'Kudos are switched off for this class'; end if;
  if (select count(*) from public.kudos k where k.from_id = v_me and k.created_at > now() - interval '1 day') >= 3 then
    raise exception 'You can give 3 kudos a day. Try again tomorrow!';
  end if;
  if exists (select 1 from public.kudos k where k.from_id = v_me and k.to_id = p_to and k.class_id = p_class and k.created_at > now() - interval '1 day') then
    raise exception 'You already thanked them today';
  end if;
  insert into public.kudos (class_id, from_id, to_id, reason) values (p_class, v_me, p_to, p_reason);
end $$;

create or replace function public.class_kudos(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'mates', case when exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = (select auth.uid()) and e.kind = 'student') then
      (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.display_name) order by lower(p.display_name)), '[]'::json)
       from public.enrollments e join public.profiles p on p.id = e.student_id
       where e.class_id = p_class and e.kind = 'student' and e.student_id <> (select auth.uid())) end,
    'received', (select coalesce(json_agg(json_build_object('reason', k.reason, 'at', k.created_at) order by k.created_at desc), '[]'::json)
       from public.kudos k where k.class_id = p_class and k.to_id = (select auth.uid())),
    'givenToday', (select count(*) from public.kudos k where k.from_id = (select auth.uid()) and k.created_at > now() - interval '1 day'),
    'all', case when public.is_class_teacher(p_class) then
      (select coalesce(json_agg(json_build_object('from', f.display_name, 'to', t.display_name, 'reason', k.reason, 'at', k.created_at) order by k.created_at desc), '[]'::json)
       from (select * from public.kudos k0 where k0.class_id = p_class order by k0.created_at desc limit 300) k
       join public.profiles f on f.id = k.from_id join public.profiles t on t.id = k.to_id) end)
  where public.is_class_member(p_class);
$$;

-- Journal and goals: a student's own reflections and goals for a class, which
-- only they and the class's teachers can read.
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'entry' check (kind in ('entry', 'goal')),
  body text not null check (char_length(body) between 1 and 2000),
  mood smallint check (mood is null or mood between 1 and 5),
  done boolean not null default false,
  due date,
  teacher_note text not null default '' check (char_length(teacher_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists journal_by_class on public.journal_entries (class_id, student_id, created_at desc);
alter table public.journal_entries enable row level security;
drop policy if exists "own journal" on public.journal_entries;
create policy "own journal" on public.journal_entries for all to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()) and exists (select 1 from public.enrollments e where e.class_id = journal_entries.class_id and e.student_id = (select auth.uid()) and e.kind = 'student'));
drop policy if exists "teacher reads journals" on public.journal_entries;
create policy "teacher reads journals" on public.journal_entries for select to authenticated using (public.is_class_teacher(class_id));

create or replace function public.journal_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.journal_entries j where j.class_id = new.class_id and j.student_id = new.student_id) >= 500 then
    raise exception 'A journal can have at most 500 entries and goals';
  end if;
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.class_id := old.class_id;
    new.student_id := old.student_id;
    -- students can't write the teacher's note; teachers can only write that
    if (select auth.uid()) = old.student_id then new.teacher_note := old.teacher_note; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists classcode_journal_rules on public.journal_entries;
create trigger classcode_journal_rules before insert or update on public.journal_entries for each row execute function public.journal_rules();

-- A teacher's reply to a journal entry or goal.
create or replace function public.journal_note(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.journal_entries j set teacher_note = left(coalesce(p_note, ''), 1000)
  where j.id = p_id and public.is_class_teacher(j.class_id);
  if not found then raise exception 'Entry not found'; end if;
end $$;

-- Spotlight: the teacher shows off one published project on every student's class card.
alter table public.classes add column if not exists spotlight jsonb;
create or replace function public.set_spotlight(p_class uuid, p_slug text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_site public.published_sites;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if p_slug is null or p_slug = '' then
    update public.classes set spotlight = null where id = p_class;
    return;
  end if;
  select * into v_site from public.published_sites s where s.slug = p_slug and s.class_id = p_class;
  if not found then raise exception 'That page is not in this class'; end if;
  update public.classes set spotlight = jsonb_build_object('slug', v_site.slug, 'title', v_site.title,
    'author', (select split_part(p.display_name, ' ', 1) from public.profiles p where p.id = v_site.author_id),
    'note', left(coalesce(p_note, ''), 300), 'at', now())
  where id = p_class;
end $$;

create or replace function public.class_spotlight(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select c.spotlight::json from public.classes c
  where c.id = p_class and public.is_class_member(p_class)
    and (c.spotlight is null or exists (select 1 from public.published_sites s where s.slug = c.spotlight ->> 'slug' and s.class_id = p_class));
$$;

grant select on public.kudos to authenticated;
grant select, insert, update, delete on public.journal_entries to authenticated;
revoke all on function public.give_kudos(uuid, uuid, text) from public, anon;
grant execute on function public.give_kudos(uuid, uuid, text) to authenticated;
revoke all on function public.class_kudos(uuid) from public, anon;
grant execute on function public.class_kudos(uuid) to authenticated;
revoke all on function public.journal_note(uuid, text) from public, anon;
grant execute on function public.journal_note(uuid, text) to authenticated;
revoke all on function public.set_spotlight(uuid, text, text) from public, anon;
grant execute on function public.set_spotlight(uuid, text, text) to authenticated;
revoke all on function public.class_spotlight(uuid) from public, anon;
grant execute on function public.class_spotlight(uuid) to authenticated;

-- ============================================ coding contest (v34) ==
-- A timed contest: a few short problems with example checks. Students' code is
-- checked in their own browser, then they report a pass; the class sees a live
-- board (first names) ranked by problems solved, then by time plus 5 minutes a
-- wrong try. It is a classroom game, not an exam: checks run on the student's side.
create table if not exists public.contests (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  problems jsonb not null check (jsonb_typeof(problems) = 'array' and jsonb_array_length(problems) between 1 and 12 and octet_length(problems::text) <= 100000),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '1 day')
);
create index if not exists contests_by_class on public.contests (class_id, created_at desc);
create table if not exists public.contest_solves (
  contest_id uuid not null references public.contests (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  problem_id text not null check (char_length(problem_id) <= 60),
  tries int not null default 0,
  solved_at timestamptz,
  primary key (contest_id, student_id, problem_id)
);
alter table public.contests enable row level security;
alter table public.contest_solves enable row level security;
drop policy if exists "class reads contests" on public.contests;
create policy "class reads contests" on public.contests for select to authenticated using (public.is_class_member(class_id));
drop policy if exists "teacher runs contests" on public.contests;
create policy "teacher runs contests" on public.contests for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));

-- v35: ⛳ code golf. A contest's mode is 'race' (fastest) or 'golf' (shortest
-- passing code: characters, not counting spaces, new lines or comment lines).
alter table public.contests add column if not exists mode text not null default 'race';
alter table public.contests drop constraint if exists contests_mode_check;
alter table public.contests add constraint contests_mode_check check (mode in ('race', 'golf'));
alter table public.contest_solves add column if not exists best_chars int check (best_chars between 1 and 100000);
drop function if exists public.contest_attempt(uuid, text, boolean);
create or replace function public.contest_attempt(p_contest uuid, p_problem text, p_passed boolean, p_chars int default null) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_c public.contests;
  v_chars int := case when p_passed and p_chars between 1 and 100000 then p_chars end;
begin
  select * into v_c from public.contests c where c.id = p_contest;
  if not found or not exists (select 1 from public.enrollments e where e.class_id = v_c.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Contest not found';
  end if;
  if now() < v_c.starts_at or now() > v_c.ends_at then raise exception 'The contest is not running'; end if;
  if not exists (select 1 from jsonb_array_elements(v_c.problems) p where p ->> 'id' = p_problem) then raise exception 'Problem not found'; end if;
  if v_c.mode = 'golf' and p_passed and v_chars is null then raise exception 'Say how many characters the code has'; end if;
  insert into public.contest_solves as s (contest_id, student_id, problem_id, tries, solved_at, best_chars)
  values (p_contest, (select auth.uid()), p_problem, 1, case when p_passed then now() end, case when v_c.mode = 'golf' then v_chars end)
  on conflict (contest_id, student_id, problem_id) do update
    set tries = case when s.solved_at is null then s.tries + 1 else s.tries end,
        solved_at = coalesce(s.solved_at, case when p_passed then now() end),
        best_chars = case when v_c.mode = 'golf' and v_chars is not null then least(coalesce(s.best_chars, v_chars), v_chars) else s.best_chars end;
  return public.current_contest(v_c.class_id);
end $$;

-- The class's latest contest (up to a week after it ends), with the board.
create or replace function public.current_contest(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('id', c.id, 'title', c.title, 'problems', c.problems, 'startsAt', c.starts_at, 'endsAt', c.ends_at, 'mode', c.mode,
    'running', now() between c.starts_at and c.ends_at,
    'mine', (select coalesce(json_object_agg(s.problem_id, json_build_object('tries', s.tries, 'solvedAt', s.solved_at, 'chars', s.best_chars)), '{}'::json)
             from public.contest_solves s where s.contest_id = c.id and s.student_id = (select auth.uid())),
    'board', (select coalesce(json_agg(r order by r.solved desc, case when c.mode = 'golf' then r.chars else r.penalty end, r.name), '[]'::json) from (
        select case when public.is_class_teacher(c.class_id) then p.display_name else split_part(p.display_name, ' ', 1) end as name,
               e.student_id = (select auth.uid()) as me,
               count(s.solved_at) as solved,
               coalesce(sum(case when s.solved_at is not null then
                 floor(extract(epoch from s.solved_at - c.starts_at) / 60) + 5 * (s.tries - 1) end), 0)::int as penalty,
               coalesce(sum(s.best_chars) filter (where s.solved_at is not null), 0)::int as chars
        from public.enrollments e join public.profiles p on p.id = e.student_id
        left join public.contest_solves s on s.contest_id = c.id and s.student_id = e.student_id
        where e.class_id = c.class_id and e.kind = 'student'
        group by e.student_id, p.display_name) r))
  from public.contests c
  where c.class_id = p_class and public.is_class_member(p_class) and c.ends_at > now() - interval '7 days'
  order by c.created_at desc limit 1;
$$;

grant select, insert, update, delete on public.contests to authenticated;
grant select on public.contest_solves to authenticated;
revoke all on function public.contest_attempt(uuid, text, boolean, int) from public, anon;
grant execute on function public.contest_attempt(uuid, text, boolean, int) to authenticated;
revoke all on function public.current_contest(uuid) from public, anon;
grant execute on function public.current_contest(uuid) to authenticated;


-- ------------------------------------------------- v35: official printing --
-- The school's letterhead details, set by its admins.
create or replace function public.set_org_print(p_org uuid, p_print jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare clean jsonb;
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only this school''s admins can change its settings'; end if;
  clean := jsonb_strip_nulls(jsonb_build_object(
    'address', left(nullif(trim(p_print->>'address'), ''), 300),
    'phone', left(nullif(trim(p_print->>'phone'), ''), 60),
    'email', left(nullif(trim(p_print->>'email'), ''), 120),
    'principalTitle', left(nullif(trim(p_print->>'principalTitle'), ''), 80),
    'principalName', left(nullif(trim(p_print->>'principalName'), ''), 120),
    'dpoName', left(nullif(trim(p_print->>'dpoName'), ''), 120),
    'dpoContact', left(nullif(trim(p_print->>'dpoContact'), ''), 160),
    'dbRegion', left(nullif(trim(p_print->>'dbRegion'), ''), 80),
    'beDates', case when (p_print->>'beDates')::boolean then true end));
  update public.organizations set print = clean where id = p_org;
  if not found then raise exception 'School or CCA not found'; end if;
end $$;
revoke all on function public.set_org_print(uuid, jsonb) from public, anon;
grant execute on function public.set_org_print(uuid, jsonb) to authenticated;

-- v35: 🎨 themes. The owner picks a theme for everyone without a school, and for the
-- schools they tick; a school's admins can pick their own school's theme instead.
-- A theme is 'off' (the classic look), 'monthly' (changes by itself each month)
-- or one month's theme ('jan' .. 'dec').
create table if not exists public.site_settings (
  key text primary key check (key ~ '^[a-z_]{1,40}$'),
  value jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
alter table public.organizations add column if not exists theme text not null default '';
alter table public.organizations drop constraint if exists organizations_theme_check;
alter table public.organizations add constraint organizations_theme_check check (theme ~ '^(|site|off|monthly|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)$');

create or replace function public.cc_theme_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p, '') ~ '^(off|monthly|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)$';
$$;

-- the owner's choice: { theme, orgs: [school ids it also applies to] }
create or replace function public.site_theme() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce((select json_build_object('theme', coalesce(s.value ->> 'theme', 'off'), 'orgs', coalesce(s.value -> 'orgs', '[]'::jsonb))
                   from public.site_settings s where s.key = 'theme'), json_build_object('theme', 'off', 'orgs', '[]'::json));
$$;

create or replace function public.set_site_theme(p_theme text, p_orgs uuid[] default '{}') returns json
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can change the site theme'; end if;
  if not public.cc_theme_ok(p_theme) then raise exception 'Unknown theme'; end if;
  insert into public.site_settings (key, value, updated_at)
  values ('theme', jsonb_build_object('theme', p_theme, 'orgs', to_jsonb(coalesce((select array_agg(distinct o.id) from public.organizations o where o.id = any(p_orgs)), '{}'::uuid[]))), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return public.site_theme();
end $$;

-- a school's own choice: '' / 'site' (use the owner's, if the owner ticked this school), or a theme
create or replace function public.set_org_theme(p_org uuid, p_theme text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only this school''s admins can change its theme'; end if;
  if not (coalesce(p_theme, '') in ('', 'site') or public.cc_theme_ok(p_theme)) then raise exception 'Unknown theme'; end if;
  update public.organizations o set theme = case when p_theme = 'site' then '' else coalesce(p_theme, '') end where o.id = p_org;
end $$;

-- v35: 🎉 event themes: a school's own (organizations.events) or the owner's (site_settings 'events'),
-- each { id, name, deco, colour (a month theme's colours), from, to (dates) }. On those dates the
-- event's theme is shown instead of the usual one.
alter table public.organizations add column if not exists events jsonb not null default '[]';
alter table public.organizations drop constraint if exists organizations_events_check;
alter table public.organizations add constraint organizations_events_check check (jsonb_typeof(events) = 'array' and jsonb_array_length(events) <= 30 and octet_length(events::text) <= 12000);

create or replace function public.cc_events_clean(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  e jsonb;
  v_out jsonb := '[]';
  v_from date;
  v_to date;
begin
  if p is null or jsonb_typeof(p) <> 'array' then raise exception 'Events must be a list'; end if;
  if jsonb_array_length(p) > 30 then raise exception 'Up to 30 events'; end if;
  for e in select x from jsonb_array_elements(p) x loop
    if jsonb_typeof(e) <> 'object' then raise exception 'Each event needs a name and dates'; end if;
    if char_length(trim(coalesce(e ->> 'name', ''))) not between 1 and 40 then raise exception 'Give each event a name of up to 40 characters'; end if;
    if char_length(coalesce(e ->> 'deco', '')) > 40 then raise exception 'Decorations: up to 40 characters'; end if;
    if not public.cc_theme_ok(coalesce(e ->> 'colour', '')) or (e ->> 'colour') in ('off', 'monthly') then raise exception 'Pick the colours for each event'; end if;
    begin
      v_from := (e ->> 'from')::date;
      v_to := (e ->> 'to')::date;
    exception when others then raise exception 'Each event needs a start and end date';
    end;
    if v_from is null or v_to is null or v_to < v_from or v_to - v_from > 62 then raise exception 'An event ends on or after its start, and lasts up to 2 months'; end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('id', left(coalesce(e ->> 'id', md5(random()::text)), 40), 'name', trim(e ->> 'name'),
      'deco', coalesce(e ->> 'deco', ''), 'colour', e ->> 'colour', 'from', v_from, 'to', v_to));
  end loop;
  return v_out;
end $$;

-- the event on today's date (Thailand time) in a list of events, as 'ev:{json}', or null
create or replace function public.cc_event_today(p jsonb) returns text
language sql stable set search_path = '' as $$
  select 'ev:' || json_build_object('name', e ->> 'name', 'deco', e ->> 'deco', 'colour', e ->> 'colour')::text
  from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]' end) e
  where (now() at time zone 'Asia/Bangkok')::date between (e ->> 'from')::date and (e ->> 'to')::date
  order by (e ->> 'to')::date - (e ->> 'from')::date limit 1;
$$;

create or replace function public.org_events(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only this school''s admins can see its events'; end if;
  return (select o.events from public.organizations o where o.id = p_org);
end $$;

create or replace function public.set_org_events(p_org uuid, p_events jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb := public.cc_events_clean(p_events);
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only this school''s admins can change its events'; end if;
  update public.organizations o set events = v where o.id = p_org;
  return v;
end $$;

create or replace function public.site_events() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can see the site events'; end if;
  return coalesce((select s.value from public.site_settings s where s.key = 'events'), '[]');
end $$;

create or replace function public.set_site_events(p_events jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb := public.cc_events_clean(p_events);
begin
  if not public.is_owner() then raise exception 'Only the owner can change the site events'; end if;
  insert into public.site_settings (key, value, updated_at) values ('events', v, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return v;
end $$;

-- the theme to show this person (or a visitor who isn't signed in)
create or replace function public.my_theme(p_org uuid default null) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_site jsonb := coalesce((select s.value from public.site_settings s where s.key = 'theme'), '{}');
  v_org uuid := p_org;
  v_own text;
begin
  if v_org is null and (select auth.uid()) is not null then
    v_org := coalesce((select p.org_id from public.profiles p where p.id = (select auth.uid())),
                      (select c.org_id from public.enrollments e join public.classes c on c.id = e.class_id
                        where e.student_id = (select auth.uid()) and c.org_id is not null and c.archived_at is null order by e.created_at desc limit 1));
  end if;
  if v_org is not null then
    -- 🎉 the school's own event on today's date comes first
    v_own := public.cc_event_today((select o.events from public.organizations o where o.id = v_org));
    if v_own is not null then return v_own; end if;
    v_own := (select o.theme from public.organizations o where o.id = v_org);
    if coalesce(v_own, '') <> '' then return v_own; end if;
    -- the owner's theme reaches a school only if the owner ticked it
    if not coalesce(v_site -> 'orgs', '[]') ? v_org::text then return 'off'; end if;
  end if;
  return coalesce(public.cc_event_today((select s.value from public.site_settings s where s.key = 'events')), v_site ->> 'theme', 'off');
end $$;

revoke all on function public.set_site_theme(text, uuid[]) from public, anon;
grant execute on function public.set_site_theme(text, uuid[]) to authenticated;
revoke all on function public.set_org_theme(uuid, text) from public, anon;
grant execute on function public.set_org_theme(uuid, text) to authenticated;
grant execute on function public.site_theme() to anon, authenticated;
grant execute on function public.my_theme(uuid) to anon, authenticated;
revoke all on function public.cc_events_clean(jsonb) from public, anon, authenticated;
revoke all on function public.cc_event_today(jsonb) from public, anon, authenticated;
revoke all on function public.org_events(uuid) from public, anon;
grant execute on function public.org_events(uuid) to authenticated;
revoke all on function public.set_org_events(uuid, jsonb) from public, anon;
grant execute on function public.set_org_events(uuid, jsonb) to authenticated;
revoke all on function public.site_events() from public, anon;
grant execute on function public.site_events() to authenticated;
revoke all on function public.set_site_events(jsonb) from public, anon;
grant execute on function public.set_site_events(jsonb) to authenticated;

-- v35: 🧪 ClassCode Remote test codes. The owner keeps a list of codes (site_settings
-- 'remote_tests': [{ code, label }]) that open a pretend smartboard on classcode.net/remote,
-- so people can try the remote without a real board. Anyone may ask whether one code is a
-- test code; only the owner can see or change the list.
create or replace function public.cc_remote_tests_clean(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x ->> 'code'), '[]') from (
    select distinct on (upper(e ->> 'code')) jsonb_build_object('code', upper(e ->> 'code'), 'label', left(coalesce(e ->> 'label', ''), 60)) as x
    from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]' end) e
    where jsonb_typeof(e) = 'object' and upper(coalesce(e ->> 'code', '')) ~ '^[A-Z0-9]{8}$'
    limit 50
  ) t;
$$;

create or replace function public.remote_test_codes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can see the remote test codes'; end if;
  return coalesce((select s.value from public.site_settings s where s.key = 'remote_tests'), '[]');
end $$;

create or replace function public.set_remote_test_codes(p_codes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb := public.cc_remote_tests_clean(p_codes);
begin
  if not public.is_owner() then raise exception 'Only the owner can change the remote test codes'; end if;
  insert into public.site_settings (key, value, updated_at) values ('remote_tests', v, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return v;
end $$;

create or replace function public.is_remote_test_code(p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_code, '') ~ '^[A-Za-z0-9]{8}$' and exists (
    select 1 from public.site_settings s, jsonb_array_elements(s.value) e
    where s.key = 'remote_tests' and jsonb_typeof(s.value) = 'array' and e ->> 'code' = upper(p_code));
$$;

revoke all on function public.cc_remote_tests_clean(jsonb) from public, anon, authenticated;
revoke all on function public.remote_test_codes() from public, anon;
grant execute on function public.remote_test_codes() to authenticated;
revoke all on function public.set_remote_test_codes(jsonb) from public, anon;
grant execute on function public.set_remote_test_codes(jsonb) to authenticated;
revoke all on function public.is_remote_test_code(text) from public;
grant execute on function public.is_remote_test_code(text) to anon, authenticated;

-- Issued documents: every certificate, report and record that is printed gets
-- a reference number here, so anyone holding the paper can check it is genuine
-- (verify.html?ref=...). The page shows the student's full name, the school,
-- the class, the document and the date, nothing else.
create table if not exists public.issued_documents (
  ref text primary key check (ref ~ '^[A-Z]{2,5}-[0-9]{4}-[A-Z0-9]{6,12}$'),
  org_id uuid references public.organizations (id) on delete cascade,
  class_id uuid references public.classes (id) on delete set null,
  student_id uuid references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('certificate', 'report', 'record', 'marksheet', 'register', 'letter', 'other')),
  title text not null check (char_length(title) between 1 and 120),
  student_name text not null default '' check (char_length(student_name) <= 120),
  class_name text not null default '' check (char_length(class_name) <= 120),
  school_name text not null default '' check (char_length(school_name) <= 160),
  issued_by uuid references public.profiles (id) on delete set null,
  issued_at timestamptz not null default now(),
  printed_count int not null default 1,
  revoked_at timestamptz,
  revoked_reason text not null default '' check (char_length(revoked_reason) <= 300)
);
create index if not exists issued_documents_by_class on public.issued_documents (class_id, issued_at desc);
create index if not exists issued_documents_by_org on public.issued_documents (org_id, issued_at desc);
alter table public.issued_documents enable row level security;
drop policy if exists "staff read issued documents" on public.issued_documents;
create policy "staff read issued documents" on public.issued_documents for select to authenticated
  using ((class_id is not null and public.is_class_teacher(class_id)) or (org_id is not null and public.can_admin_org(org_id)) or public.is_owner());

-- A teacher records the documents they are printing: [{ ref, studentId, title }].
create or replace function public.issue_documents(p_class uuid, p_kind text, p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare c public.classes; it jsonb; n int := 0;
begin
  select * into c from public.classes where id = p_class;
  if c.id is null or not public.is_class_teacher(p_class) then raise exception 'Only this class''s teachers can issue its documents'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 300 then raise exception 'Up to 300 documents at a time'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    insert into public.issued_documents (ref, org_id, class_id, student_id, kind, title, student_name, class_name, school_name, issued_by)
    values (it->>'ref', c.org_id, c.id, nullif(it->>'studentId', '')::uuid, p_kind, left(coalesce(nullif(it->>'title', ''), 'Document'), 120),
            coalesce((select p.display_name from public.profiles p join public.enrollments e on e.student_id = p.id
                      where p.id = nullif(it->>'studentId', '')::uuid and e.class_id = c.id), ''),
            c.name, coalesce((select o.name from public.organizations o where o.id = c.org_id), ''), (select auth.uid()))
    on conflict (ref) do update set printed_count = public.issued_documents.printed_count + 1
      where public.issued_documents.class_id = c.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Anyone (signed in or not) can check one reference number.
create or replace function public.verify_document(p_ref text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('ref', d.ref, 'kind', d.kind, 'title', d.title, 'studentName', d.student_name, 'className', d.class_name,
                           'schoolName', d.school_name, 'issuedAt', d.issued_at, 'revoked', d.revoked_at is not null,
                           'revokedAt', d.revoked_at, 'revokedReason', d.revoked_reason)
  from public.issued_documents d where d.ref = upper(trim(p_ref));
$$;

-- The school's register of issued documents (teachers see their classes'; admins the whole school).
create or replace function public.list_issued(p_class uuid default null, p_org uuid default null, p_limit int default 300) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('ref', d.ref, 'kind', d.kind, 'title', d.title, 'studentName', d.student_name, 'className', d.class_name,
                           'issuedAt', d.issued_at, 'printedCount', d.printed_count, 'issuedBy', (select p.display_name from public.profiles p where p.id = d.issued_by),
                           'revoked', d.revoked_at is not null, 'revokedReason', d.revoked_reason) order by d.issued_at desc), '[]'::json)
  from (select * from public.issued_documents d
        where ((p_class is not null and d.class_id = p_class and public.is_class_teacher(p_class))
            or (p_org is not null and d.org_id = p_org and public.can_admin_org(p_org)))
        order by d.issued_at desc limit least(greatest(p_limit, 1), 2000)) d;
$$;

create or replace function public.revoke_document(p_ref text, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare d public.issued_documents;
begin
  select * into d from public.issued_documents where ref = p_ref;
  if d.ref is null or not ((d.class_id is not null and public.is_class_teacher(d.class_id)) or (d.org_id is not null and public.can_admin_org(d.org_id)) or public.is_owner()) then
    raise exception 'Document not found';
  end if;
  update public.issued_documents set revoked_at = case when revoked_at is null then now() end, revoked_reason = case when revoked_at is null then left(coalesce(p_reason, ''), 300) else '' end
  where ref = p_ref;
end $$;

grant select on public.issued_documents to authenticated;
revoke all on function public.issue_documents(uuid, text, jsonb) from public, anon;
grant execute on function public.issue_documents(uuid, text, jsonb) to authenticated;
revoke all on function public.verify_document(text) from public;
grant execute on function public.verify_document(text) to anon, authenticated;
revoke all on function public.list_issued(uuid, uuid, int) from public, anon;
grant execute on function public.list_issued(uuid, uuid, int) to authenticated;
revoke all on function public.revoke_document(text, text) from public, anon;
grant execute on function public.revoke_document(text, text) to authenticated;


-- ===================================================================
-- v35: the school library (shared assignments, lessons, quiz questions
-- and feedback comments) and cover-teacher links
-- ===================================================================

create table if not exists public.school_library (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('assignment', 'lesson', 'question', 'comment')),
  title text not null check (char_length(title) between 1 and 160),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 300000),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists school_library_by_org on public.school_library (org_id, kind, created_at desc);
alter table public.school_library enable row level security;
-- read and write only through the functions below
drop policy if exists "no direct access" on public.school_library;

-- Staff share with their own school (or, without one, keep it for themselves).
create or replace function public.library_add(p_kind text, p_title text, p_data jsonb, p_tags text[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_org uuid;
begin
  if not public.is_staff() then raise exception 'Only teachers can share to the school library'; end if;
  select p.org_id into v_org from public.profiles p where p.id = (select auth.uid());
  insert into public.school_library (org_id, kind, title, data, tags, created_by)
  values (v_org, p_kind, left(trim(p_title), 160), coalesce(p_data, '{}'), coalesce(p_tags[1:10], '{}'), (select auth.uid()))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.library_list(p_kind text default null) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', l.id, 'kind', l.kind, 'title', l.title, 'data', l.data, 'tags', l.tags, 'createdAt', l.created_at,
           'author', (select p.display_name from public.profiles p where p.id = l.created_by), 'mine', l.created_by = (select auth.uid()))
         order by l.created_at desc), '[]'::json)
  from public.school_library l, public.profiles me
  where me.id = (select auth.uid()) and me.role in ('teacher', 'admin', 'owner')
    and (p_kind is null or l.kind = p_kind)
    and ((l.org_id is not null and l.org_id = me.org_id) or l.created_by = me.id or me.role = 'owner');
$$;

create or replace function public.library_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.school_library l where l.id = p_id
    and (l.created_by = (select auth.uid()) or (l.org_id is not null and public.can_admin_org(l.org_id)) or public.is_owner());
  if not found then raise exception 'Only the teacher who shared it, or a school admin, can remove it'; end if;
end $$;

-- A link for a cover (substitute) teacher: the class's student names, the
-- teacher's plan and the current work, for a few hours, without an account.
create table if not exists public.cover_links (
  token text primary key,
  class_id uuid not null references public.classes (id) on delete cascade,
  note text not null default '' check (char_length(note) <= 4000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists cover_links_by_class on public.cover_links (class_id);
alter table public.cover_links enable row level security;

create or replace function public.cover_create(p_class uuid, p_note text, p_hours int default 8) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only this class''s teachers can make a cover link'; end if;
  delete from public.cover_links where class_id = p_class and expires_at < now();
  insert into public.cover_links (token, class_id, note, created_by, expires_at)
  values (v_token, p_class, left(coalesce(p_note, ''), 4000), (select auth.uid()), now() + make_interval(hours => least(greatest(coalesce(p_hours, 8), 1), 48)));
  return v_token;
end $$;

create or replace function public.cover_list(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('token', l.token, 'note', l.note, 'expiresAt', l.expires_at, 'createdAt', l.created_at) order by l.created_at desc), '[]'::json)
  from public.cover_links l where l.class_id = p_class and l.expires_at > now() and public.is_class_teacher(p_class);
$$;

create or replace function public.cover_delete(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_class uuid;
begin
  select class_id into v_class from public.cover_links where token = p_token;
  if v_class is null or not public.is_class_teacher(v_class) then raise exception 'Link not found'; end if;
  delete from public.cover_links where token = p_token;
end $$;

-- Anyone with the link, until it runs out.
create or replace function public.cover_view(p_token text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'className', c.name, 'note', l.note, 'expiresAt', l.expires_at,
    'teacher', (select p.display_name from public.profiles p where p.id = c.teacher_id),
    'school', (select o.name from public.organizations o where o.id = c.org_id),
    'logo', (select o.logo from public.organizations o where o.id = c.org_id),
    'students', coalesce((select json_agg(p.display_name order by p.display_name) from public.enrollments e join public.profiles p on p.id = e.student_id
                          where e.class_id = c.id and coalesce(e.kind, 'student') = 'student'), '[]'::json),
    'work', coalesce((select json_agg(json_build_object('title', a.title, 'kind', a.kind, 'dueAt', a.due_at) order by a.due_at nulls last)
                      from public.assignments a where a.class_id = c.id and public.cc_open(a.published, a.settings) and (a.due_at is null or a.due_at > now() - interval '7 days')), '[]'::json))
  from public.cover_links l join public.classes c on c.id = l.class_id
  where l.token = p_token and l.expires_at > now();
$$;

revoke all on function public.library_add(text, text, jsonb, text[]) from public, anon;
grant execute on function public.library_add(text, text, jsonb, text[]) to authenticated;
revoke all on function public.library_list(text) from public, anon;
grant execute on function public.library_list(text) to authenticated;
revoke all on function public.library_delete(uuid) from public, anon;
grant execute on function public.library_delete(uuid) to authenticated;
revoke all on function public.cover_create(uuid, text, int) from public, anon;
grant execute on function public.cover_create(uuid, text, int) to authenticated;
revoke all on function public.cover_list(uuid) from public, anon;
grant execute on function public.cover_list(uuid) to authenticated;
revoke all on function public.cover_delete(text) from public, anon;
grant execute on function public.cover_delete(text) to authenticated;
revoke all on function public.cover_view(text) from public;
grant execute on function public.cover_view(text) to anon, authenticated;

-- v35: extra time on timed quizzes for a student (percent, 0 to 200).
create or replace function public.set_extra_time(p_class uuid, p_student uuid, p_pct int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only this class''s teachers can change extra time'; end if;
  update public.enrollments set extra_time = least(greatest(coalesce(p_pct, 0), 0), 200)
  where class_id = p_class and student_id = p_student and kind = 'student';
  if not found then raise exception 'Student not found in this class'; end if;
end $$;
revoke all on function public.set_extra_time(uuid, uuid, int) from public, anon;
grant execute on function public.set_extra_time(uuid, uuid, int) to authenticated;
revoke all on function public.cc_time_limit(jsonb, uuid, uuid) from public, anon;
grant execute on function public.cc_time_limit(jsonb, uuid, uuid) to authenticated;

-- ===================================================================
-- v35: test-mode tab log, equipment loans, end-of-term surveys
-- ===================================================================

-- While test mode is on, a student's page records when it was hidden
-- (another tab or app) and for how long. Teachers of the class read it.
create table if not exists public.focus_events (
  id bigint generated always as identity primary key,
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  left_at timestamptz not null,
  seconds int not null check (seconds between 1 and 86400)
);
create index if not exists focus_events_by_class on public.focus_events (class_id, left_at desc);
alter table public.focus_events enable row level security;

create or replace function public.log_focus(p_class uuid, p_left timestamptz, p_seconds int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = (select auth.uid()) and e.kind = 'student') then return; end if;
  if not exists (select 1 from public.classes c where c.id = p_class and c.test_mode) then return; end if;
  if (select count(*) from public.focus_events f where f.class_id = p_class and f.student_id = (select auth.uid()) and f.left_at > now() - interval '1 hour') >= 200 then return; end if;
  insert into public.focus_events (class_id, student_id, left_at, seconds)
  values (p_class, (select auth.uid()), least(coalesce(p_left, now()), now()), least(greatest(coalesce(p_seconds, 1), 1), 86400));
end $$;

create or replace function public.focus_log(p_class uuid, p_hours int default 12) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('studentId', f.student_id, 'name', p.display_name, 'leftAt', f.left_at, 'seconds', f.seconds) order by f.left_at desc), '[]'::json)
  from public.focus_events f join public.profiles p on p.id = f.student_id
  where f.class_id = p_class and public.is_class_teacher(p_class) and f.left_at > now() - make_interval(hours => least(greatest(p_hours, 1), 720));
$$;

-- 🔥 Common errors right now: the kind of error (e.g. IndentationError) when a
-- student's program fails, kept for a day, for the live lesson.
create table if not exists public.error_events (
  id bigint generated always as identity primary key,
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind ~ '^[A-Za-z]{1,40}$'),
  at timestamptz not null default now()
);
create index if not exists error_events_by_class on public.error_events (class_id, at desc);
alter table public.error_events enable row level security;

-- v35: 📓 each student's error journal: how often they met each kind of error, and their own note on fixing it
create table if not exists public.error_journal (
  student_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind ~ '^[A-Za-z]{1,40}$'),
  n int not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  note text not null default '' check (char_length(note) <= 500),
  primary key (student_id, kind)
);
alter table public.error_journal enable row level security;

create or replace function public.log_error(p_class uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind is null or p_kind !~ '^[A-Za-z]{1,40}$' then return; end if;
  if not exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = (select auth.uid()) and e.kind = 'student') then return; end if;
  if (select count(*) from public.error_events x where x.class_id = p_class and x.student_id = (select auth.uid()) and x.at > now() - interval '1 hour') >= 120 then return; end if;
  delete from public.error_events x where x.class_id = p_class and x.at < now() - interval '1 day';
  insert into public.error_events (class_id, student_id, kind) values (p_class, (select auth.uid()), p_kind);
  -- v35: 📓 the student's own error journal (kept, private to them)
  insert into public.error_journal as j (student_id, kind) values ((select auth.uid()), p_kind)
  on conflict (student_id, kind) do update set n = j.n + 1, last_at = now();
end $$;

-- 🏁 robot map challenges: each student's best run on a class map (the race board)
create table if not exists public.robot_runs (
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  map_key text not null check (map_key ~ '^[a-z0-9]{4,16}$'),
  map_name text not null default '' check (char_length(map_name) <= 40),
  seconds numeric(8, 2) not null check (seconds >= 0 and seconds <= 3600),
  hits int not null default 0 check (hits between 0 and 9999),
  passed boolean not null default false,
  code text not null default '' check (char_length(code) <= 20000),
  trail jsonb not null default '[]'::jsonb check (pg_column_size(trail) <= 60000),
  at timestamptz not null default now(),
  primary key (class_id, map_key, student_id)
);
alter table public.robot_runs enable row level security;

-- keeps a run if it is the student's best: passed beats not passed, then the faster, then fewer hits
create or replace function public.submit_robot_run(p_class uuid, p_map text, p_name text, p_seconds numeric, p_hits int, p_passed boolean, p_code text, p_trail jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare old public.robot_runs;
begin
  if not exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Only students in this class can post a run';
  end if;
  if p_map is null or p_map !~ '^[a-z0-9]{4,16}$' then raise exception 'Unknown map'; end if;
  select * into old from public.robot_runs r where r.class_id = p_class and r.map_key = p_map and r.student_id = (select auth.uid());
  if found and (old.passed and not coalesce(p_passed, false)
               or old.passed = coalesce(p_passed, false) and (old.seconds < p_seconds or old.seconds = p_seconds and old.hits <= p_hits)) then
    return false;
  end if;
  insert into public.robot_runs as r (class_id, student_id, map_key, map_name, seconds, hits, passed, code, trail)
  values (p_class, (select auth.uid()), p_map, left(coalesce(p_name, ''), 40), round(p_seconds, 2), greatest(0, coalesce(p_hits, 0)), coalesce(p_passed, false), left(coalesce(p_code, ''), 20000),
          case when jsonb_typeof(p_trail) = 'array' then p_trail else '[]'::jsonb end)
  on conflict (class_id, map_key, student_id) do update set map_name = excluded.map_name, seconds = excluded.seconds, hits = excluded.hits, passed = excluded.passed,
    code = excluded.code, trail = excluded.trail, at = now();
  return true;
end $$;

-- the class's board for one map; only teachers see the code
create or replace function public.robot_board(p_class uuid, p_map text)
returns table (student_id uuid, display_name text, seconds numeric, hits int, passed boolean, at timestamptz, trail jsonb, code text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_member(p_class) then raise exception 'Not your class'; end if;
  return query select r.student_id, p.display_name, r.seconds, r.hits, r.passed, r.at, r.trail,
                      case when public.is_class_teacher(p_class) or r.student_id = (select auth.uid()) then r.code else '' end
    from public.robot_runs r join public.profiles p on p.id = r.student_id
    where r.class_id = p_class and r.map_key = p_map
    order by r.passed desc, r.seconds, r.hits;
end $$;

-- 🔐 escape rooms and 🐛 bug bounties: a class's puzzles. The answers (key) never reach students.
create table if not exists public.class_puzzles (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  kind text not null check (kind in ('escape', 'bugs')),
  title text not null check (char_length(title) between 1 and 120),
  body jsonb not null default '{}'::jsonb check (pg_column_size(body) <= 100000),
  key jsonb not null default '[]'::jsonb check (pg_column_size(key) <= 50000),
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists class_puzzles_class on public.class_puzzles (class_id);
alter table public.class_puzzles enable row level security;
create table if not exists public.puzzle_progress (
  puzzle_id uuid not null references public.class_puzzles (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  solved int not null default 0,
  tries int not null default 0,
  finds jsonb not null default '[]'::jsonb,
  finished_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (puzzle_id, student_id)
);
alter table public.puzzle_progress enable row level security;

create or replace function public.save_puzzle(p_class uuid, p_id uuid, p_kind text, p_title text, p_body jsonb, p_key jsonb, p_published boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class''s teachers can do that'; end if;
  if p_kind not in ('escape', 'bugs') then raise exception 'Unknown kind'; end if;
  if jsonb_typeof(p_key) <> 'array' or jsonb_array_length(p_key) < 1 or jsonb_array_length(p_key) > 30 then raise exception 'Add 1 to 30 puzzles or bugs'; end if;
  if p_id is null then
    if (select count(*) from public.class_puzzles x where x.class_id = p_class) >= 100 then raise exception 'A class can have up to 100 of these'; end if;
    insert into public.class_puzzles (class_id, kind, title, body, key, published) values (p_class, p_kind, btrim(p_title), coalesce(p_body, '{}'), p_key, coalesce(p_published, false)) returning id into v_id;
  else
    update public.class_puzzles x set title = btrim(p_title), body = coalesce(p_body, '{}'), key = p_key, published = coalesce(p_published, false)
     where x.id = p_id and x.class_id = p_class returning x.id into v_id;
    if v_id is null then raise exception 'Not found'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.delete_puzzle(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher((select x.class_id from public.class_puzzles x where x.id = p_id)) then raise exception 'Only the class''s teachers can do that'; end if;
  delete from public.class_puzzles x where x.id = p_id;
end $$;

-- the class's puzzles: teachers get everything; students get the published ones, an escape room only up to
-- the clue they are on, and never the key
create or replace function public.class_puzzle_list(p_class uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare teacher boolean := public.is_class_teacher(p_class);
begin
  if not public.is_class_member(p_class) then raise exception 'Not your class'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', x.id, 'kind', x.kind, 'title', x.title, 'published', x.published, 'createdAt', x.created_at,
      'total', jsonb_array_length(x.key),
      'body', case when teacher or x.kind = 'bugs' then x.body
                   else jsonb_set(x.body, '{clues}', coalesce((select jsonb_agg(c order by i) from jsonb_array_elements(x.body -> 'clues') with ordinality t(c, i)
                                                               where i <= coalesce(pp.solved, 0) + 1), '[]')) end,
      'key', case when teacher then x.key else null end,
      'mine', case when pp.student_id is null then null else jsonb_build_object('solved', pp.solved, 'finishedAt', pp.finished_at,
               'finds', (select coalesce(jsonb_agg(f - 'why'), '[]') from jsonb_array_elements(pp.finds) f)) end
    ) order by x.created_at desc)
    from public.class_puzzles x
    left join public.puzzle_progress pp on pp.puzzle_id = x.id and pp.student_id = (select auth.uid())
    where x.class_id = p_class and (teacher or x.published)), '[]');
end $$;

-- 🔐 an answer to the clue the student is on
create or replace function public.puzzle_try(p_id uuid, p_answer text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.class_puzzles; pp public.puzzle_progress; v_ok boolean; v_right jsonb;
begin
  select * into x from public.class_puzzles c where c.id = p_id and c.published and c.kind = 'escape';
  if not found or not exists (select 1 from public.enrollments e where e.class_id = x.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then raise exception 'Not found'; end if;
  insert into public.puzzle_progress (puzzle_id, student_id) values (p_id, (select auth.uid())) on conflict do nothing;
  select * into pp from public.puzzle_progress q where q.puzzle_id = p_id and q.student_id = (select auth.uid()) for update;
  if pp.solved >= jsonb_array_length(x.key) then return jsonb_build_object('ok', true, 'solved', pp.solved, 'done', true); end if;
  if pp.tries >= 300 then raise exception 'That''s a lot of guesses. Ask your teacher for a hint.'; end if;
  v_right := x.key -> pp.solved;
  v_ok := exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(v_right) = 'array' then v_right else jsonb_build_array(v_right) end) a
                  where public.cc_norm(a) = public.cc_norm(p_answer));
  update public.puzzle_progress q set tries = q.tries + 1, updated_at = now(),
         solved = q.solved + case when v_ok then 1 else 0 end,
         finished_at = case when v_ok and q.solved + 1 >= jsonb_array_length(x.key) then now() else q.finished_at end
   where q.puzzle_id = p_id and q.student_id = (select auth.uid());
  return jsonb_build_object('ok', v_ok, 'solved', pp.solved + case when v_ok then 1 else 0 end, 'done', v_ok and pp.solved + 1 >= jsonb_array_length(x.key));
end $$;

-- 🐛 a student says line N has a bug, and why
create or replace function public.report_bug(p_id uuid, p_line int, p_why text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.class_puzzles; pp public.puzzle_progress; v_ok boolean; v_n int;
begin
  select * into x from public.class_puzzles c where c.id = p_id and c.published and c.kind = 'bugs';
  if not found or not exists (select 1 from public.enrollments e where e.class_id = x.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then raise exception 'Not found'; end if;
  if char_length(btrim(coalesce(p_why, ''))) < 3 then raise exception 'Say what is wrong with the line'; end if;
  insert into public.puzzle_progress (puzzle_id, student_id) values (p_id, (select auth.uid())) on conflict do nothing;
  select * into pp from public.puzzle_progress q where q.puzzle_id = p_id and q.student_id = (select auth.uid()) for update;
  if exists (select 1 from jsonb_array_elements(pp.finds) f where (f ->> 'line')::int = p_line) then raise exception 'You already reported line %', p_line; end if;
  if (select count(*) from jsonb_array_elements(pp.finds) f where not (f ->> 'ok')::boolean) >= 10 then raise exception 'You''ve used your 10 wrong guesses. Read the code carefully, then ask your teacher.'; end if;
  v_ok := exists (select 1 from jsonb_array_elements(x.key) b where (b ->> 'line')::int = p_line);
  update public.puzzle_progress q set finds = q.finds || jsonb_build_array(jsonb_build_object('line', p_line, 'why', left(btrim(p_why), 300), 'ok', v_ok, 'at', now())),
         solved = q.solved + case when v_ok then 1 else 0 end, updated_at = now(),
         finished_at = case when v_ok and q.solved + 1 >= jsonb_array_length(x.key) then now() else q.finished_at end
   where q.puzzle_id = p_id and q.student_id = (select auth.uid())
   returning q.solved into v_n;
  return jsonb_build_object('ok', v_ok, 'found', v_n, 'total', jsonb_array_length(x.key));
end $$;

-- the leaderboard: everyone in the class sees names and scores; teachers also see each find and why
create or replace function public.puzzle_board(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_class uuid := (select x.class_id from public.class_puzzles x where x.id = p_id); teacher boolean;
begin
  if v_class is null or not public.is_class_member(v_class) then raise exception 'Not found'; end if;
  teacher := public.is_class_teacher(v_class);
  return coalesce((select jsonb_agg(jsonb_build_object('studentId', pp.student_id, 'name', p.display_name, 'solved', pp.solved, 'tries', pp.tries, 'finishedAt', pp.finished_at,
            'finds', case when teacher then pp.finds else null end) order by pp.solved desc, pp.finished_at nulls last, pp.updated_at)
    from public.puzzle_progress pp join public.profiles p on p.id = pp.student_id where pp.puzzle_id = p_id), '[]');
end $$;

-- ⚙ Settings: staff change their own name; students' names are set by their teacher or school
create or replace function public.set_my_name(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare v text := btrim(coalesce(p_name, ''));
begin
  if (select p.role from public.profiles p where p.id = (select auth.uid())) not in ('teacher', 'admin', 'owner') then
    raise exception 'Ask your teacher to change your name';
  end if;
  if char_length(v) < 1 or char_length(v) > 60 then raise exception 'A name is 1 to 60 characters'; end if;
  update public.profiles p set display_name = v where p.id = (select auth.uid());
  return v;
end $$;

-- 🖼 Profile picture: a small picture (made 160×160 in the browser) or an emoji, for everyone
alter table public.profiles add column if not exists avatar text;
alter table public.profiles drop constraint if exists profiles_avatar_check;
alter table public.profiles add constraint profiles_avatar_check check (avatar is null
  or (avatar ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' and char_length(avatar) <= 60000)
  or (avatar ~ '^emoji:' and char_length(avatar) <= 20));
create or replace function public.set_my_avatar(p_avatar text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_avatar is not null and not (
       (p_avatar ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' and char_length(p_avatar) <= 60000)
       or (p_avatar ~ '^emoji:' and char_length(p_avatar) <= 20)) then
    raise exception 'That picture is too big or not a picture';
  end if;
  update public.profiles p set avatar = p_avatar where p.id = (select auth.uid());
end $$;

-- 🧷 My snippets: pieces of code a person keeps for themselves (up to 60), shown in the
-- workspace's snippet menu on any computer they sign in on.
create table if not exists public.my_snippets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  lang text not null check (lang in ('python', 'javascript', 'html', 'css')),
  code text not null check (char_length(code) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists my_snippets_by_user on public.my_snippets (user_id, created_at);
alter table public.my_snippets enable row level security;
drop policy if exists my_snippets_own on public.my_snippets;
create policy my_snippets_own on public.my_snippets for select using (user_id = (select auth.uid()));

create or replace function public.my_snippet_list() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', s.id, 'name', s.name, 'lang', s.lang, 'code', s.code) order by s.created_at), '[]'::json)
  from public.my_snippets s where s.user_id = (select auth.uid());
$$;

create or replace function public.save_my_snippet(p_name text, p_lang text, p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'Give the snippet a name of up to 60 characters'; end if;
  if coalesce(p_lang, '') not in ('python', 'javascript', 'html', 'css') then raise exception 'Snippets work in Python, JavaScript, HTML and CSS'; end if;
  if char_length(coalesce(p_code, '')) not between 1 and 4000 then raise exception 'A snippet can be up to 4000 characters'; end if;
  if (select count(*) from public.my_snippets s where s.user_id = (select auth.uid())) >= 60 then raise exception 'You have 60 snippets: delete one to save another'; end if;
  insert into public.my_snippets (user_id, name, lang, code) values ((select auth.uid()), trim(p_name), p_lang, p_code) returning id into v_id;
  return v_id;
end $$;

create or replace function public.delete_my_snippet(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.my_snippets s where s.id = p_id and s.user_id = (select auth.uid());
$$;

-- ⏳ Ask for more time: a student asks for a few more days and says why; a teacher
-- approves (the student's own due date moves) or declines. One request per piece of work
-- at a time; asking again after a decision replaces the old request.
create table if not exists public.extension_requests (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  days int not null check (days between 1 and 30),
  reason text not null check (char_length(reason) between 3 and 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  reply text not null default '' check (char_length(reply) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  unique (assignment_id, student_id)
);
create index if not exists extension_requests_by_class on public.extension_requests (class_id, status);
alter table public.extension_requests enable row level security;

create or replace function public.request_extension(p_assignment uuid, p_days int, p_reason text) returns json
language plpgsql security definer set search_path = '' as $$
declare v_a public.assignments;
begin
  select * into v_a from public.assignments a where a.id = p_assignment and public.cc_open(a.published, a.settings) and public.cc_for(a.assignees, (select auth.uid()));
  if not found or not exists (select 1 from public.enrollments e where e.class_id = v_a.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Assignment not found';
  end if;
  if v_a.due_at is null then raise exception 'This work has no due date'; end if;
  if coalesce(p_days, 0) not between 1 and 30 then raise exception 'Ask for 1 to 30 days'; end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 3 and 300 then raise exception 'Say why in a few words (up to 300 characters)'; end if;
  if exists (select 1 from public.submissions s where s.assignment_id = p_assignment and s.student_id = (select auth.uid()) and s.status = 'returned') then
    raise exception 'This work has already been marked';
  end if;
  if exists (select 1 from public.extension_requests r where r.assignment_id = p_assignment and r.student_id = (select auth.uid()) and r.status = 'pending') then
    raise exception 'You have already asked: wait for your teacher to answer';
  end if;
  insert into public.extension_requests as r (assignment_id, class_id, student_id, days, reason)
  values (p_assignment, v_a.class_id, (select auth.uid()), p_days, trim(p_reason))
  on conflict (assignment_id, student_id) do update set days = excluded.days, reason = excluded.reason, status = 'pending', reply = '',
    created_at = now(), decided_at = null, decided_by = null;
  return public.my_extension(p_assignment);
end $$;

create or replace function public.my_extension(p_assignment uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('days', r.days, 'reason', r.reason, 'status', r.status, 'reply', r.reply, 'createdAt', r.created_at, 'decidedAt', r.decided_at,
    'extendedTo', (select s.extended_to from public.submissions s where s.assignment_id = r.assignment_id and s.student_id = r.student_id))
  from public.extension_requests r where r.assignment_id = p_assignment and r.student_id = (select auth.uid());
$$;

create or replace function public.class_extension_requests(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  return (select coalesce(json_agg(json_build_object('id', r.id, 'assignmentId', r.assignment_id, 'title', a.title, 'dueAt', a.due_at,
      'studentId', r.student_id, 'studentName', p.display_name, 'days', r.days, 'reason', r.reason, 'status', r.status, 'reply', r.reply,
      'createdAt', r.created_at, 'decidedAt', r.decided_at,
      'extendedTo', (select s.extended_to from public.submissions s where s.assignment_id = r.assignment_id and s.student_id = r.student_id))
      order by (r.status <> 'pending'), r.created_at desc), '[]'::json)
    from public.extension_requests r join public.assignments a on a.id = r.assignment_id join public.profiles p on p.id = r.student_id
    where r.class_id = p_class and (r.status = 'pending' or r.decided_at > now() - interval '30 days'));
end $$;

-- p_days: the days to give (the teacher can change what was asked); counted from the due date, or from now if that has passed
create or replace function public.decide_extension(p_id uuid, p_approve boolean, p_days int default null, p_reply text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.extension_requests;
  v_due timestamptz;
  v_days int;
begin
  select * into v_r from public.extension_requests r where r.id = p_id;
  if not found or not public.is_class_teacher(v_r.class_id) then raise exception 'Request not found'; end if;
  v_days := coalesce(p_days, v_r.days);
  if p_approve and v_days not between 1 and 60 then raise exception 'Give 1 to 60 days'; end if;
  update public.extension_requests set status = case when p_approve then 'approved' else 'declined' end, reply = left(coalesce(p_reply, ''), 300),
    days = case when p_approve then v_days else days end, decided_at = now(), decided_by = (select auth.uid())
  where id = p_id;
  if p_approve then
    v_due := greatest((select a.due_at from public.assignments a where a.id = v_r.assignment_id), now()) + make_interval(days => v_days);
    insert into public.submissions as s (assignment_id, class_id, student_id, extended_to)
    values (v_r.assignment_id, v_r.class_id, v_r.student_id, v_due)
    on conflict (assignment_id, student_id) do update set extended_to = excluded.extended_to;
  end if;
end $$;

-- 🗂 Rubric bank: a teacher's saved rubrics, and the ones other teachers in the same school shared
create table if not exists public.rubric_bank (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  org_id uuid references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  rubric jsonb not null check (jsonb_typeof(rubric) = 'array' and jsonb_array_length(rubric) between 1 and 20 and octet_length(rubric::text) <= 8000),
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists rubric_bank_by_owner on public.rubric_bank (owner_id);
create index if not exists rubric_bank_by_org on public.rubric_bank (org_id) where shared;
alter table public.rubric_bank enable row level security;

create or replace function public.rubric_bank_list() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', r.id, 'name', r.name, 'rubric', r.rubric, 'shared', r.shared,
      'mine', r.owner_id = (select auth.uid()), 'ownerName', p.display_name) order by (r.owner_id <> (select auth.uid())), lower(r.name)), '[]'::json)
  from public.rubric_bank r join public.profiles p on p.id = r.owner_id
  where public.is_staff() and (r.owner_id = (select auth.uid())
     or (r.shared and r.org_id is not null and r.org_id = (select me.org_id from public.profiles me where me.id = (select auth.uid()))));
$$;

create or replace function public.save_rubric(p_name text, p_rubric jsonb, p_shared boolean default false, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_clean jsonb;
begin
  if not public.is_staff() then raise exception 'Only teachers can save rubrics'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 80 then raise exception 'Give the rubric a name of up to 80 characters'; end if;
  if jsonb_typeof(p_rubric) <> 'array' or jsonb_array_length(p_rubric) not between 1 and 20 then raise exception 'A rubric has 1 to 20 criteria'; end if;
  select jsonb_agg(jsonb_build_object('id', left(coalesce(x ->> 'id', md5(random()::text)), 40), 'text', left(x ->> 'text', 300),
                                      'points', greatest(0, least(1000, coalesce((x ->> 'points')::numeric, 0)))))
    into v_clean from jsonb_array_elements(p_rubric) x where char_length(trim(coalesce(x ->> 'text', ''))) > 0;
  if v_clean is null then raise exception 'Write at least one criterion'; end if;
  if (select count(*) from public.rubric_bank r where r.owner_id = (select auth.uid())) >= 100 and p_id is null then raise exception 'You have 100 saved rubrics: delete one first'; end if;
  if p_id is not null then
    update public.rubric_bank r set name = trim(p_name), rubric = v_clean, shared = coalesce(p_shared, false)
    where r.id = p_id and r.owner_id = (select auth.uid()) returning r.id into v_id;
    if v_id is null then raise exception 'Rubric not found'; end if;
  else
    insert into public.rubric_bank (owner_id, org_id, name, rubric, shared)
    values ((select auth.uid()), (select p.org_id from public.profiles p where p.id = (select auth.uid())), trim(p_name), v_clean, coalesce(p_shared, false))
    returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.delete_rubric(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.rubric_bank r where r.id = p_id and r.owner_id = (select auth.uid());
$$;

-- 📊 Question analysis: every handed-in quiz's answers, for the class's teachers
create or replace function public.quiz_answers(p_assignment uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_class uuid := (select a.class_id from public.assignments a where a.id = p_assignment);
begin
  if v_class is null or not public.is_class_teacher(v_class) then raise exception 'Assignment not found'; end if;
  return (select coalesce(json_agg(json_build_object('studentId', s.student_id, 'answers', s.answers - '__self')), '[]'::json)
          from public.submissions s where s.assignment_id = p_assignment and s.status in ('turned_in', 'returned'));
end $$;

-- 🧾 Second marking: another teacher of the class marks a sample without seeing the first marks
create table if not exists public.second_marks (
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  marker_id uuid not null references public.profiles (id) on delete cascade,
  score numeric check (score is null or score between 0 and 100000),
  rubric_scores jsonb not null default '{}' check (jsonb_typeof(rubric_scores) = 'object' and octet_length(rubric_scores::text) <= 4000),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  primary key (assignment_id, student_id, marker_id)
);
alter table public.second_marks enable row level security;

create or replace function public.set_second_mark_sample(p_assignment uuid, p_students uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_class uuid := (select a.class_id from public.assignments a where a.id = p_assignment);
begin
  if v_class is null or not public.is_class_teacher(v_class) then raise exception 'Assignment not found'; end if;
  if coalesce(array_length(p_students, 1), 0) > 40 then raise exception 'Pick up to 40 pieces of work'; end if;
  update public.assignments a set settings = coalesce(a.settings, '{}') || jsonb_build_object('secondMark', jsonb_build_object(
    'sample', to_jsonb(coalesce((select array_agg(distinct e.student_id) from public.enrollments e where e.class_id = v_class and e.kind = 'student' and e.student_id = any(p_students)), '{}'::uuid[])),
    'by', (select auth.uid()), 'at', now()))
  where a.id = p_assignment;
end $$;

create or replace function public.save_second_mark(p_assignment uuid, p_student uuid, p_score numeric, p_rubric jsonb default '{}', p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v_class uuid := (select a.class_id from public.assignments a where a.id = p_assignment);
begin
  if v_class is null or not public.is_class_teacher(v_class) then raise exception 'Assignment not found'; end if;
  if not exists (select 1 from public.assignments a where a.id = p_assignment and a.settings #> '{secondMark,sample}' ? p_student::text) then
    raise exception 'That work is not in the sample';
  end if;
  insert into public.second_marks as m (assignment_id, student_id, marker_id, score, rubric_scores, note)
  values (p_assignment, p_student, (select auth.uid()), p_score, case when jsonb_typeof(p_rubric) = 'object' then p_rubric else '{}' end, left(coalesce(p_note, ''), 1000))
  on conflict (assignment_id, student_id, marker_id) do update set score = excluded.score, rubric_scores = excluded.rubric_scores, note = excluded.note, created_at = now();
end $$;

create or replace function public.second_marks_list(p_assignment uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_class uuid := (select a.class_id from public.assignments a where a.id = p_assignment);
begin
  if v_class is null or not public.is_class_teacher(v_class) then raise exception 'Assignment not found'; end if;
  return (select coalesce(json_agg(json_build_object('studentId', m.student_id, 'markerId', m.marker_id, 'markerName', p.display_name,
            'score', m.score, 'rubricScores', m.rubric_scores, 'note', m.note, 'at', m.created_at)), '[]'::json)
          from public.second_marks m join public.profiles p on p.id = m.marker_id where m.assignment_id = p_assignment);
end $$;

-- 📝 Lesson log: a dated record the teacher saves at the end of a lesson
create table if not exists public.lesson_logs (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  title text not null check (char_length(title) between 1 and 120),
  note text not null default '' check (char_length(note) <= 4000),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 60000)
);
create index if not exists lesson_logs_by_class on public.lesson_logs (class_id, created_at desc);
alter table public.lesson_logs enable row level security;

create or replace function public.save_lesson_log(p_class uuid, p_title text, p_note text, p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 120 then raise exception 'Give the lesson a title of up to 120 characters'; end if;
  if (select count(*) from public.lesson_logs l where l.class_id = p_class) >= 400 then raise exception 'This class has 400 lesson logs: delete old ones first'; end if;
  insert into public.lesson_logs (class_id, created_by, title, note, data)
  values (p_class, (select auth.uid()), trim(p_title), left(coalesce(p_note, ''), 4000), case when jsonb_typeof(p_data) = 'object' then p_data else '{}' end)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.class_lesson_logs(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  return (select coalesce(json_agg(json_build_object('id', l.id, 'title', l.title, 'note', l.note, 'data', l.data, 'createdAt', l.created_at,
            'by', (select p.display_name from public.profiles p where p.id = l.created_by)) order by l.created_at desc), '[]'::json)
          from public.lesson_logs l where l.class_id = p_class);
end $$;

create or replace function public.delete_lesson_log(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.lesson_logs l where l.id = p_id and public.is_class_teacher(l.class_id)) then raise exception 'Lesson log not found'; end if;
  delete from public.lesson_logs where id = p_id;
end $$;

-- 🔄 New school year: put every student of one class into another (with its starter files),
-- for the school's admins, or a teacher of both classes.
create or replace function public.move_students(p_from uuid, p_to uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_n int := 0;
  r record;
  v_ws uuid;
begin
  if p_from = p_to then raise exception 'Pick two different classes'; end if;
  if not ((public.is_class_teacher(p_from) and public.is_class_teacher(p_to))
          or (public.can_admin_org((select c.org_id from public.classes c where c.id = p_from))
              and public.can_admin_org((select c.org_id from public.classes c where c.id = p_to)))) then
    raise exception 'Class not found';
  end if;
  for r in select e.student_id from public.enrollments e where e.class_id = p_from and e.kind = 'student'
           and not exists (select 1 from public.enrollments x where x.class_id = p_to and x.student_id = e.student_id) loop
    insert into public.enrollments (class_id, student_id) values (p_to, r.student_id) returning id into v_ws;
    insert into public.files (workspace_id, path, content) select v_ws, cf.path, cf.content from public.class_files cf where cf.class_id = p_to;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- 🧑‍🤝‍🧑 Departments: groups of teachers in a school, with a shared page of links
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
create table if not exists public.department_members (
  department_id uuid not null references public.departments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  is_head boolean not null default false,
  primary key (department_id, user_id)
);
create table if not exists public.department_links (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  url text not null check (url ~ '^https?://' and char_length(url) <= 1000),
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.departments enable row level security;
alter table public.department_members enable row level security;
alter table public.department_links enable row level security;

create or replace function public.cc_in_department(p_dept uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.department_members m where m.department_id = p_dept and m.user_id = (select auth.uid()))
      or public.can_admin_org((select d.org_id from public.departments d where d.id = p_dept));
$$;

-- the school's departments (admins: all; teachers: the ones they're in)
create or replace function public.org_departments(p_org uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', d.id, 'name', d.name,
      'members', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.display_name, 'head', m.is_head) order by m.is_head desc, lower(p.display_name)), '[]'::json)
                  from public.department_members m join public.profiles p on p.id = m.user_id where m.department_id = d.id))
      order by lower(d.name)), '[]'::json)
  from public.departments d
  where d.org_id = p_org and public.is_staff()
    and (public.can_admin_org(p_org) or exists (select 1 from public.department_members m where m.department_id = d.id and m.user_id = (select auth.uid())));
$$;

create or replace function public.save_department(p_org uuid, p_id uuid, p_name text, p_members uuid[], p_heads uuid[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id;
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only the school''s admins can change departments'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 80 then raise exception 'Give the department a name of up to 80 characters'; end if;
  if v_id is null then
    if (select count(*) from public.departments d where d.org_id = p_org) >= 50 then raise exception 'Up to 50 departments'; end if;
    insert into public.departments (org_id, name) values (p_org, trim(p_name)) returning id into v_id;
  else
    update public.departments d set name = trim(p_name) where d.id = v_id and d.org_id = p_org;
    if not found then raise exception 'Department not found'; end if;
  end if;
  delete from public.department_members m where m.department_id = v_id;
  insert into public.department_members (department_id, user_id, is_head)
  select v_id, p.id, p.id = any(coalesce(p_heads, '{}')) from public.profiles p
  where p.id = any(coalesce(p_members, '{}')) and p.role in ('teacher', 'admin', 'owner') and p.org_id is not distinct from p_org;
  return v_id;
end $$;

create or replace function public.delete_department(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_admin_org((select d.org_id from public.departments d where d.id = p_id)) then raise exception 'Department not found'; end if;
  delete from public.departments where id = p_id;
end $$;

-- one department's page: members, their classes this term, and the shared links
create or replace function public.department_page(p_id uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.cc_in_department(p_id) then raise exception 'Department not found'; end if;
  return (select json_build_object('id', d.id, 'name', d.name,
    'members', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.display_name, 'head', m.is_head) order by m.is_head desc, lower(p.display_name)), '[]'::json)
                from public.department_members m join public.profiles p on p.id = m.user_id where m.department_id = d.id),
    'classes', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'teacherName', t.display_name,
                  'students', (select count(*) from public.enrollments e where e.class_id = c.id and e.kind = 'student'),
                  'handIns7', (select count(*) from public.submissions s where s.class_id = c.id and s.turned_in_at >= now() - interval '7 days'),
                  'toMark', (select count(*) from public.submissions s where s.class_id = c.id and s.status = 'turned_in')) order by lower(t.display_name), lower(c.name)), '[]'::json)
                from public.classes c join public.profiles t on t.id = c.teacher_id
                where c.archived_at is null and c.teacher_id in (select m.user_id from public.department_members m where m.department_id = d.id)),
    'links', (select coalesce(json_agg(json_build_object('id', l.id, 'title', l.title, 'url', l.url, 'by', (select p.display_name from public.profiles p where p.id = l.added_by),
                'mine', l.added_by = (select auth.uid()), 'at', l.created_at) order by l.created_at desc), '[]'::json)
              from public.department_links l where l.department_id = d.id))
    from public.departments d where d.id = p_id);
end $$;

create or replace function public.add_department_link(p_id uuid, p_title text, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.cc_in_department(p_id) then raise exception 'Department not found'; end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 120 then raise exception 'Give the link a title'; end if;
  if coalesce(p_url, '') !~ '^https?://' or char_length(p_url) > 1000 then raise exception 'Links start with https://'; end if;
  if (select count(*) from public.department_links l where l.department_id = p_id) >= 200 then raise exception 'Up to 200 links'; end if;
  insert into public.department_links (department_id, title, url, added_by) values (p_id, trim(p_title), trim(p_url), (select auth.uid()));
end $$;

create or replace function public.delete_department_link(p_link uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_l public.department_links;
begin
  select * into v_l from public.department_links l where l.id = p_link;
  if not found or not (v_l.added_by = (select auth.uid())
       or exists (select 1 from public.department_members m where m.department_id = v_l.department_id and m.user_id = (select auth.uid()) and m.is_head)
       or public.can_admin_org((select d.org_id from public.departments d where d.id = v_l.department_id))) then
    raise exception 'Link not found';
  end if;
  delete from public.department_links where id = p_link;
end $$;

-- 📣 Staff notices: admins post to the school's teachers and see who has read them
create table if not exists public.staff_notices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 4000),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists staff_notices_by_org on public.staff_notices (org_id, created_at desc);
create table if not exists public.staff_notice_reads (
  notice_id uuid not null references public.staff_notices (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notice_id, user_id)
);
alter table public.staff_notices enable row level security;
alter table public.staff_notice_reads enable row level security;

create or replace function public.post_staff_notice(p_org uuid, p_title text, p_body text, p_pinned boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only the school''s admins can post staff notices'; end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 120 then raise exception 'Give the notice a title of up to 120 characters'; end if;
  if char_length(coalesce(p_body, '')) > 4000 then raise exception 'A notice can be up to 4000 characters'; end if;
  insert into public.staff_notices (org_id, author_id, title, body, pinned) values (p_org, (select auth.uid()), trim(p_title), coalesce(p_body, ''), coalesce(p_pinned, false))
  returning id into v_id;
  -- the author has read it
  insert into public.staff_notice_reads (notice_id, user_id) values (v_id, (select auth.uid())) on conflict do nothing;
  return v_id;
end $$;

create or replace function public.delete_staff_notice(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_admin_org((select n.org_id from public.staff_notices n where n.id = p_id)) then raise exception 'Notice not found'; end if;
  delete from public.staff_notices where id = p_id;
end $$;

-- the notices for the caller's school (staff only), newest first, pinned on top
create or replace function public.my_staff_notices(p_org uuid default null) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', n.id, 'title', n.title, 'body', n.body, 'pinned', n.pinned, 'createdAt', n.created_at,
      'author', (select p.display_name from public.profiles p where p.id = n.author_id),
      'read', exists (select 1 from public.staff_notice_reads r where r.notice_id = n.id and r.user_id = (select auth.uid())),
      'readCount', case when public.can_admin_org(n.org_id) then (select count(*) from public.staff_notice_reads r join public.profiles p on p.id = r.user_id where r.notice_id = n.id and p.org_id = n.org_id and p.role in ('teacher', 'admin')) end,
      'staffCount', case when public.can_admin_org(n.org_id) then (select count(*) from public.profiles p where p.org_id = n.org_id and p.role in ('teacher', 'admin')) end)
      order by n.pinned desc, n.created_at desc), '[]'::json)
  from (select * from public.staff_notices n
        where public.is_staff() and n.org_id = coalesce(p_org, (select me.org_id from public.profiles me where me.id = (select auth.uid())))
          and (n.org_id = (select me.org_id from public.profiles me where me.id = (select auth.uid())) or public.can_admin_org(n.org_id))
        order by n.pinned desc, n.created_at desc limit 40) n;
$$;

create or replace function public.mark_notice_read(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff_notices n where n.id = p_id and n.org_id = (select me.org_id from public.profiles me where me.id = (select auth.uid()))) then
    raise exception 'Notice not found';
  end if;
  insert into public.staff_notice_reads (notice_id, user_id) values (p_id, (select auth.uid())) on conflict do nothing;
end $$;

create or replace function public.notice_readers(p_id uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid := (select n.org_id from public.staff_notices n where n.id = p_id);
begin
  if v_org is null or not public.can_admin_org(v_org) then raise exception 'Notice not found'; end if;
  return (select coalesce(json_agg(json_build_object('name', p.display_name, 'readAt', r.read_at) order by r.read_at nulls first, lower(p.display_name)), '[]'::json)
          from public.profiles p left join public.staff_notice_reads r on r.notice_id = p_id and r.user_id = p.id
          where p.org_id = v_org and p.role in ('teacher', 'admin'));
end $$;

-- 🔐 Sign-in activity: failed sign-ins are counted per account per day (the sign-in page
-- reports them); admins see them with each person's last sign-in and recent sign-ins.
create table if not exists public.failed_sign_ins (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  count int not null default 0,
  last_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.failed_sign_ins enable row level security;

create or replace function public.note_failed_sign_in(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select u.id from auth.users u where lower(u.email) = lower(trim(coalesce(p_email, ''))) limit 1);
begin
  if v_user is null then return; end if;
  insert into public.failed_sign_ins as f (user_id, day, count) values (v_user, current_date, 1)
  on conflict (user_id, day) do update set count = least(f.count + 1, 10000), last_at = now();
  delete from public.failed_sign_ins f where f.day < current_date - 90;
end $$;

-- everyone in the school: staff with the school, and students in its classes
create or replace function public.org_sign_in_activity(p_org uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_audit boolean := to_regclass('auth.audit_log_entries') is not null;
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only the school''s admins can see this'; end if;
  return (select coalesce(json_agg(x order by (x ->> 'flag') is null, lower(x ->> 'name')), '[]'::json) from (
    select jsonb_strip_nulls(jsonb_build_object('id', p.id, 'name', p.display_name, 'role', p.role, 'email', u.email,
      'lastSignIn', u.last_sign_in_at, 'mustChange', p.must_change_password,
      'failed7', (select coalesce(sum(f.count), 0) from public.failed_sign_ins f where f.user_id = p.id and f.day >= current_date - 6),
      'signIns30', case when v_audit then public.cc_sign_ins(p.id, 30) end,
      'places7', case when v_audit then public.cc_sign_in_places(p.id, 7) end,
      'flag', case when (select coalesce(sum(f.count), 0) from public.failed_sign_ins f where f.user_id = p.id and f.day >= current_date - 6) >= 5 then 'Many wrong passwords this week'
                   when v_audit and public.cc_sign_in_places(p.id, 7) >= 4 then 'Signed in from many places this week'
                   when u.last_sign_in_at is null then 'Never signed in' end)) as x
    from public.profiles p join auth.users u on u.id = p.id
    where p.org_id = p_org
       or p.id in (select e.student_id from public.enrollments e join public.classes c on c.id = e.class_id where c.org_id = p_org and c.archived_at is null)
    limit 3000) t);
end $$;

-- sign-ins (and distinct places) from the auth log, when the project keeps one
create or replace function public.cc_sign_ins(p_user uuid, p_days int) returns int
language plpgsql stable security definer set search_path = '' as $$
declare v int;
begin
  execute 'select count(*) from auth.audit_log_entries a where a.payload ->> ''actor_id'' = $1 and a.payload ->> ''action'' = ''login'' and a.created_at > now() - make_interval(days => $2)'
    into v using p_user::text, p_days;
  return v;
exception when others then return null;
end $$;
create or replace function public.cc_sign_in_places(p_user uuid, p_days int) returns int
language plpgsql stable security definer set search_path = '' as $$
declare v int;
begin
  execute 'select count(distinct a.ip_address) from auth.audit_log_entries a where a.payload ->> ''actor_id'' = $1 and a.payload ->> ''action'' = ''login'' and a.created_at > now() - make_interval(days => $2)'
    into v using p_user::text, p_days;
  return v;
exception when others then return null;
end $$;

-- the person must choose a new password the next time they sign in
create or replace function public.require_password_change(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles p where p.id = p_user and p.role <> 'owner'
                 and (public.can_admin_org(p.org_id)
                      or exists (select 1 from public.enrollments e join public.classes c on c.id = e.class_id
                                 where e.student_id = p.id and c.org_id is not null and public.can_admin_org(c.org_id)))) then
    raise exception 'Person not found';
  end if;
  update public.profiles set must_change_password = true where id = p_user;
end $$;

-- 📦 Storage use: how much each class keeps, and the biggest files
create or replace function public.org_storage(p_org uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only the school''s admins can see this'; end if;
  return json_build_object(
    'classes', (select coalesce(json_agg(json_build_object('id', c.id, 'name', c.name, 'teacherName', t.display_name, 'archivedAt', c.archived_at,
        'files', (select coalesce(sum(octet_length(f.content)), 0) from public.files f join public.enrollments e on e.id = f.workspace_id where e.class_id = c.id),
        'starter', (select coalesce(sum(octet_length(cf.content)), 0) from public.class_files cf where cf.class_id = c.id),
        'handIns', (select coalesce(sum(octet_length(s.files::text)), 0) from public.submissions s where s.class_id = c.id),
        'history', (select coalesce(sum(octet_length(v.content)), 0) from public.file_versions v join public.enrollments e on e.id = v.workspace_id where e.class_id = c.id))
        order by lower(c.name)), '[]'::json)
      from public.classes c join public.profiles t on t.id = c.teacher_id where c.org_id = p_org),
    'biggest', (select coalesce(json_agg(b), '[]'::json) from (
        select f.workspace_id as "workspaceId", f.path, octet_length(f.content) as size, f.updated_at as "updatedAt", c.name as "className", p.display_name as "owner"
        from public.files f join public.enrollments e on e.id = f.workspace_id join public.classes c on c.id = e.class_id join public.profiles p on p.id = e.student_id
        where c.org_id = p_org order by octet_length(f.content) desc limit 30) b));
end $$;

create or replace function public.admin_delete_file(p_workspace uuid, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_admin_org((select c.org_id from public.enrollments e join public.classes c on c.id = e.class_id where e.id = p_workspace)) then
    raise exception 'File not found';
  end if;
  delete from public.files f where f.workspace_id = p_workspace and f.path = p_path;
end $$;

-- 🎙 Spoken feedback: a short voice note from the teacher on one student's work (up to 2 minutes)
create table if not exists public.voice_feedback (
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  audio text not null check (audio ~ '^data:audio/(webm|ogg|mp4|mpeg|wav)(;codecs=[a-z0-9.,]+)?;base64,[A-Za-z0-9+/=]+$' and char_length(audio) <= 1500000),
  seconds int not null default 0 check (seconds between 0 and 120),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
alter table public.voice_feedback enable row level security;

create or replace function public.save_voice_feedback(p_assignment uuid, p_student uuid, p_audio text, p_seconds int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher((select a.class_id from public.assignments a where a.id = p_assignment)) then raise exception 'Assignment not found'; end if;
  if not exists (select 1 from public.enrollments e join public.assignments a on a.class_id = e.class_id where a.id = p_assignment and e.student_id = p_student and e.kind = 'student') then
    raise exception 'Student not found';
  end if;
  if p_audio is null or char_length(p_audio) > 1500000 or p_audio !~ '^data:audio/(webm|ogg|mp4|mpeg|wav)(;codecs=[a-z0-9.,]+)?;base64,[A-Za-z0-9+/=]+$' then
    raise exception 'That recording is too long or not a sound file (up to 2 minutes)';
  end if;
  insert into public.voice_feedback (assignment_id, student_id, audio, seconds, created_by)
  values (p_assignment, p_student, p_audio, least(greatest(coalesce(p_seconds, 0), 0), 120), (select auth.uid()))
  on conflict (assignment_id, student_id) do update set audio = excluded.audio, seconds = excluded.seconds, created_by = excluded.created_by, created_at = now();
end $$;

create or replace function public.delete_voice_feedback(p_assignment uuid, p_student uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher((select a.class_id from public.assignments a where a.id = p_assignment)) then raise exception 'Assignment not found'; end if;
  delete from public.voice_feedback v where v.assignment_id = p_assignment and v.student_id = p_student;
end $$;

-- the teacher, or the student once the work has been returned
create or replace function public.get_voice_feedback(p_assignment uuid, p_student uuid default null) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_student uuid := coalesce(p_student, (select auth.uid()));
begin
  if not (public.is_class_teacher((select a.class_id from public.assignments a where a.id = p_assignment))
          or (v_student = (select auth.uid()) and exists (select 1 from public.submissions s where s.assignment_id = p_assignment and s.student_id = v_student and s.status = 'returned'))) then
    return null;
  end if;
  return (select json_build_object('audio', v.audio, 'seconds', v.seconds, 'createdAt', v.created_at) from public.voice_feedback v where v.assignment_id = p_assignment and v.student_id = v_student);
end $$;

-- 🙋 Class question bank: students write questions for classmates; the teacher approves them first
create table if not exists public.student_questions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('choice', 'short')),
  text text not null check (char_length(text) between 1 and 500),
  options jsonb not null default '[]' check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) <= 4),
  answer text not null check (char_length(answer) between 1 and 200),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'rejected')),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists student_questions_by_class on public.student_questions (class_id, created_at desc);
alter table public.student_questions enable row level security;
create table if not exists public.student_question_tries (
  question_id uuid not null references public.student_questions (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  correct boolean not null,
  at timestamptz not null default now(),
  primary key (question_id, student_id)
);
alter table public.student_question_tries enable row level security;

create or replace function public.write_student_question(p_class uuid, p_kind text, p_text text, p_options jsonb, p_answer text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_opts jsonb;
begin
  if not exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = (select auth.uid()) and e.kind = 'student') then raise exception 'Class not found'; end if;
  if p_kind not in ('choice', 'short') then raise exception 'Choose a kind of question'; end if;
  if char_length(btrim(coalesce(p_text, ''))) not between 1 and 500 then raise exception 'Write a question of up to 500 characters'; end if;
  if char_length(btrim(coalesce(p_answer, ''))) not between 1 and 200 then raise exception 'Give the right answer'; end if;
  if (select count(*) from public.student_questions q where q.author_id = (select auth.uid()) and q.class_id = p_class and q.status = 'waiting') >= 10 then
    raise exception 'You have 10 questions waiting for your teacher: wait until they are checked';
  end if;
  v_opts := coalesce((select jsonb_agg(left(btrim(o), 200)) from jsonb_array_elements_text(case when jsonb_typeof(p_options) = 'array' then p_options else '[]' end) o where btrim(o) <> ''), '[]');
  if p_kind = 'choice' then
    if jsonb_array_length(v_opts) not between 2 and 4 then raise exception 'Give 2 to 4 choices'; end if;
    if not exists (select 1 from jsonb_array_elements_text(v_opts) o where o = btrim(p_answer)) then raise exception 'The right answer must be one of the choices'; end if;
  else
    v_opts := '[]';
  end if;
  insert into public.student_questions (class_id, author_id, kind, text, options, answer)
  values (p_class, (select auth.uid()), p_kind, btrim(p_text), v_opts, btrim(p_answer)) returning id into v_id;
  return v_id;
end $$;

-- teachers: every question with its answer; students: their own, and approved ones without the answer
create or replace function public.class_student_questions(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_teacher boolean := public.is_class_teacher(p_class);
begin
  if not public.is_class_member(p_class) then raise exception 'Class not found'; end if;
  return (select coalesce(json_agg(json_build_object('id', q.id, 'kind', q.kind, 'text', q.text, 'options', q.options, 'status', q.status, 'note', q.note, 'createdAt', q.created_at,
            'author', p.display_name, 'mine', q.author_id = (select auth.uid()),
            'answer', case when v_teacher or q.author_id = (select auth.uid()) then q.answer end,
            'tried', (select t.correct from public.student_question_tries t where t.question_id = q.id and t.student_id = (select auth.uid())),
            'tries', case when v_teacher or q.author_id = (select auth.uid()) then (select count(*) from public.student_question_tries t where t.question_id = q.id) end,
            'right', case when v_teacher or q.author_id = (select auth.uid()) then (select count(*) from public.student_question_tries t where t.question_id = q.id and t.correct) end)
          order by (q.status = 'waiting') desc, q.created_at desc), '[]'::json)
          from public.student_questions q join public.profiles p on p.id = q.author_id
          where q.class_id = p_class and (v_teacher or q.author_id = (select auth.uid()) or q.status = 'approved'));
end $$;

create or replace function public.review_student_question(p_id uuid, p_approve boolean, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.student_questions q where q.id = p_id and public.is_class_teacher(q.class_id)) then raise exception 'Question not found'; end if;
  update public.student_questions q set status = case when p_approve then 'approved' else 'rejected' end, note = left(coalesce(p_note, ''), 300) where q.id = p_id;
end $$;

create or replace function public.delete_student_question(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.student_questions q where q.id = p_id and (public.is_class_teacher(q.class_id) or (q.author_id = (select auth.uid()) and q.status <> 'approved'))) then
    raise exception 'Question not found';
  end if;
  delete from public.student_questions where id = p_id;
end $$;

-- a classmate answers an approved question: right or not (the answer itself isn't shown)
create or replace function public.try_student_question(p_id uuid, p_answer text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v public.student_questions; v_ok boolean;
begin
  select * into v from public.student_questions q where q.id = p_id and q.status = 'approved';
  if v.id is null or not public.is_class_member(v.class_id) or v.author_id = (select auth.uid()) then raise exception 'Question not found'; end if;
  v_ok := public.cc_norm(p_answer) = public.cc_norm(v.answer);
  insert into public.student_question_tries (question_id, student_id, correct) values (p_id, (select auth.uid()), v_ok)
  on conflict (question_id, student_id) do update set correct = public.student_question_tries.correct or excluded.correct, at = now();
  return v_ok;
end $$;

-- 🔁 Spaced review: questions a student got wrong come back after 1, 3, 7, 14 and 30 days
create table if not exists public.review_cards (
  student_id uuid not null references public.profiles (id) on delete cascade,
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  question_id text not null check (char_length(question_id) between 1 and 80),
  box smallint not null default 0 check (box between 0 and 5),
  due_on date not null default current_date,
  reviewed_at timestamptz not null default now(),
  primary key (student_id, assignment_id, question_id)
);
alter table public.review_cards enable row level security;

create or replace function public.my_review_cards() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('assignmentId', r.assignment_id, 'questionId', r.question_id, 'box', r.box, 'due', r.due_on) order by r.due_on), '[]'::json)
  from public.review_cards r where r.student_id = (select auth.uid());
$$;

create or replace function public.save_review_card(p_assignment uuid, p_question text, p_box int, p_due date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.submissions s where s.assignment_id = p_assignment and s.student_id = (select auth.uid()) and s.status = 'returned') then
    raise exception 'Assignment not found';
  end if;
  if p_question is null or char_length(p_question) not between 1 and 80 or p_box is null or p_box not between 0 and 5
     or p_due is null or p_due < current_date - 1 or p_due > current_date + 400 then
    raise exception 'That review card is not right';
  end if;
  insert into public.review_cards (student_id, assignment_id, question_id, box, due_on)
  values ((select auth.uid()), p_assignment, p_question, p_box, p_due)
  on conflict (student_id, assignment_id, question_id) do update set box = excluded.box, due_on = excluded.due_on, reviewed_at = now();
end $$;

-- 📖 Coding words: a class word list (word, meaning, example) with a practice quiz
create table if not exists public.class_words (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  word text not null check (char_length(word) between 1 and 60),
  meaning text not null check (char_length(meaning) between 1 and 400),
  example text not null default '' check (char_length(example) <= 1000),
  created_at timestamptz not null default now()
);
create unique index if not exists class_words_unique on public.class_words (class_id, lower(word));
alter table public.class_words enable row level security;

create or replace function public.class_word_list(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_member(p_class) then raise exception 'Class not found'; end if;
  return (select coalesce(json_agg(json_build_object('id', w.id, 'word', w.word, 'meaning', w.meaning, 'example', w.example) order by lower(w.word)), '[]'::json)
          from public.class_words w where w.class_id = p_class);
end $$;

-- add or change words: [{id?, word, meaning, example}], at most 300 a class
create or replace function public.save_class_words(p_class uuid, p_words jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare x jsonb; v_word text; v_meaning text; v_example text; n int := 0;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if jsonb_typeof(p_words) <> 'array' or jsonb_array_length(p_words) > 300 then raise exception 'Too many words at once'; end if;
  for x in select * from jsonb_array_elements(p_words) loop
    v_word := btrim(coalesce(x ->> 'word', '')); v_meaning := btrim(coalesce(x ->> 'meaning', '')); v_example := coalesce(x ->> 'example', '');
    if char_length(v_word) not between 1 and 60 or char_length(v_meaning) not between 1 and 400 or char_length(v_example) > 1000 then
      raise exception 'Each word needs a word (up to 60 letters) and a meaning (up to 400)';
    end if;
    if (x ->> 'id') is not null then
      update public.class_words w set word = v_word, meaning = v_meaning, example = v_example where w.id = (x ->> 'id')::uuid and w.class_id = p_class;
    else
      insert into public.class_words (class_id, word, meaning, example) values (p_class, v_word, v_meaning, v_example)
      on conflict (class_id, lower(word)) do nothing;
    end if;
    n := n + 1;
  end loop;
  if (select count(*) from public.class_words w where w.class_id = p_class) > 300 then raise exception 'A class can have at most 300 words'; end if;
  return n;
end $$;

create or replace function public.delete_class_word(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher((select w.class_id from public.class_words w where w.id = p_id)) then raise exception 'Word not found'; end if;
  delete from public.class_words w where w.id = p_id;
end $$;

-- 🚩 Project milestones: students hand in each stage of a long project (settings.milestones); the teacher replies
create table if not exists public.project_stages (
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  idx smallint not null check (idx between 0 and 7),
  note text not null default '' check (char_length(note) <= 500),
  done_at timestamptz not null default now(),
  feedback text not null default '' check (char_length(feedback) <= 1000),
  checked boolean not null default false,
  primary key (assignment_id, student_id, idx)
);
alter table public.project_stages enable row level security;

create or replace function public.stage_done(p_assignment uuid, p_idx int, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_a public.assignments;
begin
  select * into v_a from public.assignments a where a.id = p_assignment and public.cc_open(a.published, a.settings) and public.cc_for(a.assignees, (select auth.uid()));
  if v_a.id is null or not exists (select 1 from public.enrollments e where e.class_id = v_a.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Assignment not found';
  end if;
  if p_idx is null or p_idx < 0 or p_idx >= coalesce(jsonb_array_length(case when jsonb_typeof(v_a.settings -> 'milestones') = 'array' then v_a.settings -> 'milestones' end), 0) then
    raise exception 'Stage not found';
  end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'The note can be up to 500 letters'; end if;
  insert into public.project_stages (assignment_id, student_id, idx, note) values (p_assignment, (select auth.uid()), p_idx, coalesce(p_note, ''))
  on conflict (assignment_id, student_id, idx) do update set note = excluded.note, done_at = now(), checked = false;
end $$;

create or replace function public.stage_undo(p_assignment uuid, p_idx int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.project_stages s where s.assignment_id = p_assignment and s.student_id = (select auth.uid()) and s.idx = p_idx and not s.checked;
end $$;

-- the student's own stages, or every student's for the teacher
create or replace function public.project_stage_list(p_assignment uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_teacher boolean := public.is_class_teacher((select a.class_id from public.assignments a where a.id = p_assignment));
begin
  return (select coalesce(json_agg(json_build_object('studentId', s.student_id, 'name', p.display_name, 'idx', s.idx, 'note', s.note, 'doneAt', s.done_at, 'feedback', s.feedback, 'checked', s.checked) order by p.display_name, s.idx), '[]'::json)
          from public.project_stages s join public.profiles p on p.id = s.student_id
          where s.assignment_id = p_assignment and (v_teacher or s.student_id = (select auth.uid())));
end $$;

create or replace function public.stage_feedback(p_assignment uuid, p_student uuid, p_idx int, p_feedback text, p_checked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher((select a.class_id from public.assignments a where a.id = p_assignment)) then raise exception 'Assignment not found'; end if;
  if char_length(coalesce(p_feedback, '')) > 1000 then raise exception 'Feedback can be up to 1000 letters'; end if;
  update public.project_stages s set feedback = coalesce(p_feedback, ''), checked = coalesce(p_checked, false)
   where s.assignment_id = p_assignment and s.student_id = p_student and s.idx = p_idx;
  if not found then raise exception 'That stage has not been handed in'; end if;
end $$;

-- 🗂 Team project boards: the teacher splits a class into teams; each team shares a board of
-- cards (to do, doing, done) with who is doing each one. Students see only their own team.
create table if not exists public.team_boards (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now()
);
create index if not exists team_boards_class on public.team_boards (class_id);
alter table public.team_boards enable row level security;

create table if not exists public.board_teams (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.team_boards (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  pos smallint not null default 0
);
create index if not exists board_teams_board on public.board_teams (board_id);
alter table public.board_teams enable row level security;

create table if not exists public.board_members (
  board_id uuid not null references public.team_boards (id) on delete cascade,
  team_id uuid not null references public.board_teams (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  primary key (board_id, student_id)
);
create index if not exists board_members_team on public.board_members (team_id);
alter table public.board_members enable row level security;

create table if not exists public.board_cards (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.board_teams (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  notes text not null default '' check (char_length(notes) <= 2000),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  assignee uuid references public.profiles (id) on delete set null,
  pos int not null default 0,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
create index if not exists board_cards_team on public.board_cards (team_id);
alter table public.board_cards enable row level security;

-- may the signed-in user work on this team's cards? (a member, or a teacher of the class)
create or replace function public.board_team_ok(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.board_members m where m.team_id = p_team and m.student_id = (select auth.uid()))
      or public.is_class_teacher((select b.class_id from public.board_teams t join public.team_boards b on b.id = t.board_id where t.id = p_team));
$$;

create or replace function public.board_list(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_teacher boolean := public.is_class_teacher(p_class);
begin
  if not v_teacher and not public.is_class_member(p_class) then raise exception 'Class not found'; end if;
  return (select coalesce(json_agg(json_build_object('id', b.id, 'title', b.title, 'createdAt', b.created_at, 'teams', (
      select coalesce(json_agg(json_build_object(
        'id', t.id, 'name', t.name,
        'mine', exists (select 1 from public.board_members m where m.team_id = t.id and m.student_id = (select auth.uid())),
        'members', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.display_name) order by p.display_name), '[]'::json)
                    from public.board_members m join public.profiles p on p.id = m.student_id where m.team_id = t.id),
        'counts', (select json_build_object('todo', count(*) filter (where c.status = 'todo'), 'doing', count(*) filter (where c.status = 'doing'), 'done', count(*) filter (where c.status = 'done'), 'lastAt', max(c.updated_at))
                   from public.board_cards c where c.team_id = t.id)
      ) order by t.pos, t.name), '[]'::json)
      from public.board_teams t where t.board_id = b.id
        and (v_teacher or exists (select 1 from public.board_members m where m.team_id = t.id and m.student_id = (select auth.uid()))))
    ) order by b.created_at desc), '[]'::json)
    from public.team_boards b where b.class_id = p_class
      and (v_teacher or exists (select 1 from public.board_members m where m.board_id = b.id and m.student_id = (select auth.uid()))));
end $$;

-- the teacher creates or changes a board and its teams: [{id?, name, members: [student ids]}]
create or replace function public.board_save(p_class uuid, p_id uuid, p_title text, p_teams jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_team uuid;
  v_keep uuid[] := '{}';
  t jsonb;
  s text;
  i int := 0;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 120 then raise exception 'Give the board a title (up to 120 letters)'; end if;
  if jsonb_typeof(p_teams) <> 'array' or jsonb_array_length(p_teams) not between 1 and 30 then raise exception 'A board needs 1 to 30 teams'; end if;
  if v_id is null then
    insert into public.team_boards (class_id, title) values (p_class, trim(p_title)) returning id into v_id;
  else
    update public.team_boards b set title = trim(p_title) where b.id = v_id and b.class_id = p_class;
    if not found then raise exception 'Board not found'; end if;
  end if;
  -- teams that keep their id
  for t in select * from jsonb_array_elements(p_teams) loop
    if t ? 'id' and exists (select 1 from public.board_teams x where x.id = (t ->> 'id')::uuid and x.board_id = v_id) then
      v_keep := v_keep || (t ->> 'id')::uuid;
    end if;
  end loop;
  delete from public.board_teams x where x.board_id = v_id and x.id <> all (v_keep);
  delete from public.board_members m where m.board_id = v_id;
  for t in select * from jsonb_array_elements(p_teams) loop
    if char_length(trim(coalesce(t ->> 'name', ''))) not between 1 and 60 then raise exception 'Each team needs a name (up to 60 letters)'; end if;
    v_team := case when (t ->> 'id')::uuid = any (v_keep) then (t ->> 'id')::uuid end;
    if v_team is null then
      insert into public.board_teams (board_id, name, pos) values (v_id, trim(t ->> 'name'), i) returning id into v_team;
    else
      update public.board_teams x set name = trim(t ->> 'name'), pos = i where x.id = v_team;
    end if;
    i := i + 1;
    for s in select * from jsonb_array_elements_text(case when jsonb_typeof(t -> 'members') = 'array' then t -> 'members' else '[]' end) loop
      if not exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = s::uuid and e.kind = 'student') then
        raise exception 'Only students in this class can be in a team';
      end if;
      insert into public.board_members (board_id, team_id, student_id) values (v_id, v_team, s::uuid)
      on conflict (board_id, student_id) do nothing;
      if not found then raise exception 'A student can only be in one team on a board'; end if;
    end loop;
  end loop;
  -- cards keep their assignee only while that person is still in the team
  update public.board_cards c set assignee = null
   where c.team_id in (select x.id from public.board_teams x where x.board_id = v_id) and c.assignee is not null
     and not exists (select 1 from public.board_members m where m.team_id = c.team_id and m.student_id = c.assignee);
  return v_id;
end $$;

create or replace function public.board_delete(p_board uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher((select b.class_id from public.team_boards b where b.id = p_board)) then raise exception 'Board not found'; end if;
  delete from public.team_boards b where b.id = p_board;
end $$;

create or replace function public.board_card_list(p_team uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.board_team_ok(p_team) then raise exception 'Team not found'; end if;
  return (select coalesce(json_agg(json_build_object('id', c.id, 'title', c.title, 'notes', c.notes, 'status', c.status, 'assignee', c.assignee, 'assigneeName', a.display_name,
                                   'pos', c.pos, 'updatedAt', c.updated_at, 'updatedBy', u.display_name) order by c.pos, c.updated_at), '[]'::json)
          from public.board_cards c left join public.profiles a on a.id = c.assignee left join public.profiles u on u.id = c.updated_by
          where c.team_id = p_team);
end $$;

-- add or change a card: {id?, title, notes, status, assignee, pos}
create or replace function public.board_card_save(p_team uuid, p_card jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_assignee uuid := nullif(p_card ->> 'assignee', '')::uuid;
  v_status text := coalesce(p_card ->> 'status', 'todo');
begin
  if not public.board_team_ok(p_team) then raise exception 'Team not found'; end if;
  if char_length(trim(coalesce(p_card ->> 'title', ''))) not between 1 and 200 then raise exception 'A card needs a title (up to 200 letters)'; end if;
  if char_length(coalesce(p_card ->> 'notes', '')) > 2000 then raise exception 'Notes can be up to 2000 letters'; end if;
  if v_status not in ('todo', 'doing', 'done') then raise exception 'Unknown column'; end if;
  if v_assignee is not null and not exists (select 1 from public.board_members m where m.team_id = p_team and m.student_id = v_assignee) then
    raise exception 'Only people in the team can take a card';
  end if;
  if p_card ? 'id' then
    update public.board_cards c set title = trim(p_card ->> 'title'), notes = coalesce(p_card ->> 'notes', ''), status = v_status, assignee = v_assignee,
           pos = coalesce((p_card ->> 'pos')::int, c.pos), updated_at = now(), updated_by = (select auth.uid())
     where c.id = (p_card ->> 'id')::uuid and c.team_id = p_team returning c.id into v_id;
    if v_id is null then raise exception 'Card not found'; end if;
  else
    if (select count(*) from public.board_cards c where c.team_id = p_team) >= 200 then raise exception 'A board can hold 200 cards'; end if;
    insert into public.board_cards (team_id, title, notes, status, assignee, pos, updated_by)
    values (p_team, trim(p_card ->> 'title'), coalesce(p_card ->> 'notes', ''), v_status, v_assignee,
            coalesce((p_card ->> 'pos')::int, (select coalesce(max(c.pos), 0) + 1 from public.board_cards c where c.team_id = p_team)), (select auth.uid()))
    returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.board_card_delete(p_card uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.board_team_ok((select c.team_id from public.board_cards c where c.id = p_card)) then raise exception 'Card not found'; end if;
  delete from public.board_cards c where c.id = p_card;
end $$;

-- 📅 Booking: the teacher offers times; students book 🙋 help times, and parents book 👪 parents'
-- meetings from the family page (the family link stands in for a sign-in).
create table if not exists public.booking_slots (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  kind text not null check (kind in ('help', 'parents')),
  starts_at timestamptz not null,
  minutes smallint not null check (minutes between 5 and 120),
  place text not null default '' check (char_length(place) <= 300),
  note text not null default '' check (char_length(note) <= 300),
  student_id uuid references public.profiles (id) on delete set null,
  booked_name text not null default '' check (char_length(booked_name) <= 80),
  booked_note text not null default '' check (char_length(booked_note) <= 500),
  booked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists booking_slots_class on public.booking_slots (class_id, starts_at);
create index if not exists booking_slots_student on public.booking_slots (student_id) where student_id is not null;
alter table public.booking_slots enable row level security;
-- the key a parent gets when booking from a class's parents' meeting link, to cancel it later
alter table public.booking_slots add column if not exists booked_key text check (booked_key is null or char_length(booked_key) <= 64);

-- the teacher adds times: one slot for each start time
create or replace function public.booking_add(p_class uuid, p_kind text, p_starts timestamptz[], p_minutes int, p_place text, p_note text) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if p_kind not in ('help', 'parents') then raise exception 'Unknown kind of time'; end if;
  if p_minutes is null or p_minutes not between 5 and 120 then raise exception 'Each time can be 5 to 120 minutes'; end if;
  if coalesce(array_length(p_starts, 1), 0) not between 1 and 60 then raise exception 'Add 1 to 60 times at once'; end if;
  if exists (select 1 from unnest(p_starts) s where s < now()) then raise exception 'Times must be in the future'; end if;
  if char_length(coalesce(p_place, '')) > 300 or char_length(coalesce(p_note, '')) > 300 then raise exception 'Place and note can be up to 300 letters'; end if;
  if (select count(*) from public.booking_slots b where b.class_id = p_class and b.starts_at > now()) + array_length(p_starts, 1) > 300 then
    raise exception 'A class can have up to 300 future times';
  end if;
  insert into public.booking_slots (class_id, kind, starts_at, minutes, place, note)
  select p_class, p_kind, s, p_minutes, trim(coalesce(p_place, '')), trim(coalesce(p_note, '')) from (select distinct unnest(p_starts) as s) x;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function public.booking_delete(p_ids uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  delete from public.booking_slots b where b.id = any (p_ids) and public.is_class_teacher(b.class_id);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- teacher: every time from yesterday on, with who booked it. Student: free help times, and their own bookings.
create or replace function public.booking_list(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_teacher boolean := public.is_class_teacher(p_class);
begin
  if not v_teacher and not public.is_class_member(p_class) then raise exception 'Class not found'; end if;
  return (select coalesce(json_agg(json_build_object(
      'id', b.id, 'kind', b.kind, 'startsAt', b.starts_at, 'minutes', b.minutes, 'place', b.place, 'note', b.note,
      'taken', b.student_id is not null or b.booked_at is not null,
      'mine', coalesce(b.student_id = (select auth.uid()), false),
      'studentName', case when v_teacher or b.student_id = (select auth.uid()) then (select p.display_name from public.profiles p where p.id = b.student_id) end,
      'bookedName', case when v_teacher or b.student_id = (select auth.uid()) then b.booked_name end,
      'bookedNote', case when v_teacher or b.student_id = (select auth.uid()) then b.booked_note end,
      'bookedAt', case when v_teacher then b.booked_at end) order by b.starts_at), '[]'::json)
    from public.booking_slots b
    where b.class_id = p_class and b.starts_at > now() - interval '1 day'
      and (v_teacher or b.student_id = (select auth.uid()) or (b.kind = 'help' and b.starts_at > now())));
end $$;

-- a student books a help time (up to 2 upcoming in a class)
create or replace function public.booking_book(p_slot uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_s public.booking_slots;
begin
  select * into v_s from public.booking_slots b where b.id = p_slot for update;
  if v_s.id is null or v_s.kind <> 'help' or not exists (select 1 from public.enrollments e where e.class_id = v_s.class_id and e.student_id = (select auth.uid()) and e.kind = 'student')
     or not public.feature_on((select c.org_id from public.classes c where c.id = v_s.class_id), 'booking') then
    raise exception 'Time not found';
  end if;
  if v_s.starts_at <= now() then raise exception 'That time has passed'; end if;
  if v_s.booked_at is not null then raise exception 'Someone has just booked that time. Pick another one.'; end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'The note can be up to 500 letters'; end if;
  if (select count(*) from public.booking_slots b where b.class_id = v_s.class_id and b.kind = 'help' and b.student_id = (select auth.uid()) and b.starts_at > now()) >= 2 then
    raise exception 'You can book up to 2 help times at once. Cancel one first.';
  end if;
  update public.booking_slots b set student_id = (select auth.uid()), booked_name = '', booked_note = coalesce(p_note, ''), booked_at = now() where b.id = p_slot;
end $$;

-- the student cancels their own help time before it starts; a teacher can free any time
create or replace function public.booking_cancel(p_slot uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.booking_slots b set student_id = null, booked_name = '', booked_note = '', booked_at = null, booked_key = null
   where b.id = p_slot and (public.is_class_teacher(b.class_id) or (b.student_id = (select auth.uid()) and b.kind = 'help' and b.starts_at > now()));
  if not found then raise exception 'Booking not found'; end if;
end $$;

-- the family page: parents' meeting times in the student's classes (school has family view and booking on)
create or replace function public.family_booking_list(p_token text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_student uuid;
begin
  select f.student_id into v_student from public.family_links f where f.token = p_token;
  if v_student is null then return null; end if;
  return (select coalesce(json_agg(json_build_object('classId', c.id, 'className', c.name,
      'teacher', (select t.display_name from public.profiles t where t.id = c.teacher_id),
      'slots', (select coalesce(json_agg(json_build_object('id', b.id, 'startsAt', b.starts_at, 'minutes', b.minutes, 'place', b.place, 'note', b.note,
                  'taken', b.booked_at is not null, 'mine', coalesce(b.student_id = v_student, false),
                  'bookedName', case when b.student_id = v_student then b.booked_name end) order by b.starts_at), '[]'::json)
                from public.booking_slots b where b.class_id = c.id and b.kind = 'parents' and b.starts_at > now()
                  and (b.booked_at is null or b.student_id = v_student)
                  -- hide free times when the same teacher is already meeting another family then (another class)
                  and (b.booked_at is not null or not exists (select 1 from public.booking_slots b2 join public.classes c2 on c2.id = b2.class_id
                        where c2.teacher_id = c.teacher_id and b2.id <> b.id and b2.kind = 'parents' and b2.booked_at is not null and b2.student_id is distinct from v_student
                          and b2.starts_at < b.starts_at + make_interval(mins => b.minutes) and b.starts_at < b2.starts_at + make_interval(mins => b2.minutes))))) order by c.name), '[]'::json)
    from public.enrollments e join public.classes c on c.id = e.class_id
    where e.student_id = v_student and e.kind = 'student' and c.archived_at is null
      and public.feature_on(c.org_id, 'family') and public.feature_on(c.org_id, 'booking')
      and exists (select 1 from public.booking_slots b where b.class_id = c.id and b.kind = 'parents' and b.starts_at > now()));
end $$;

-- a parent books (one upcoming meeting for each class) or cancels
create or replace function public.family_book(p_token text, p_slot uuid, p_name text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_student uuid;
  v_s public.booking_slots;
begin
  select f.student_id into v_student from public.family_links f where f.token = p_token;
  select * into v_s from public.booking_slots b where b.id = p_slot for update;
  if v_student is null or v_s.id is null or v_s.kind <> 'parents'
     or not exists (select 1 from public.enrollments e join public.classes c on c.id = e.class_id
                    where e.class_id = v_s.class_id and e.student_id = v_student and e.kind = 'student'
                      and public.feature_on(c.org_id, 'family') and public.feature_on(c.org_id, 'booking')) then
    raise exception 'Time not found';
  end if;
  if v_s.starts_at <= now() then raise exception 'That time has passed'; end if;
  if v_s.booked_at is not null then raise exception 'Someone has just booked that time. Pick another one.'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 80 then raise exception 'Please give your name'; end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'The note can be up to 500 letters'; end if;
  if exists (select 1 from public.booking_slots b where b.class_id = v_s.class_id and b.kind = 'parents' and b.student_id = v_student and b.starts_at > now()) then
    raise exception 'You already have a meeting booked for this class. Cancel it first to pick another time.';
  end if;
  -- a parents' evening: no two meetings at once for the family, and none for the teacher
  if exists (select 1 from public.booking_slots b where b.kind = 'parents' and b.student_id = v_student and b.id <> v_s.id
               and b.starts_at < v_s.starts_at + make_interval(mins => v_s.minutes) and v_s.starts_at < b.starts_at + make_interval(mins => b.minutes)) then
    raise exception 'You already have a meeting booked at that time. Pick a different time.';
  end if;
  if exists (select 1 from public.booking_slots b join public.classes c on c.id = b.class_id
              where c.teacher_id = (select c2.teacher_id from public.classes c2 where c2.id = v_s.class_id) and b.id <> v_s.id
                and b.kind = 'parents' and b.booked_at is not null
                and b.starts_at < v_s.starts_at + make_interval(mins => v_s.minutes) and v_s.starts_at < b.starts_at + make_interval(mins => b.minutes)) then
    raise exception 'The teacher is meeting another family at that time. Pick another time.';
  end if;
  update public.booking_slots b set student_id = v_student, booked_name = trim(p_name), booked_note = coalesce(p_note, ''), booked_at = now() where b.id = p_slot;
end $$;

create or replace function public.family_cancel(p_token text, p_slot uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.booking_slots b set student_id = null, booked_name = '', booked_note = '', booked_at = null, booked_key = null
   where b.id = p_slot and b.kind = 'parents' and b.starts_at > now()
     and b.student_id = (select f.student_id from public.family_links f where f.token = p_token);
  if not found then raise exception 'Booking not found'; end if;
end $$;

-- 🏆 Robot tournaments: the teacher picks a map; students race it on the practice field (their best
-- run goes on the race board); when entries close, the runs are copied into the tournament and a
-- knockout bracket is played out from them, with both robots' paths raced side by side.
create table if not exists public.robot_tournaments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  map_key text not null check (map_key ~ '^[a-z0-9]{4,16}$'),
  map_name text not null default '' check (char_length(map_name) <= 40),
  map jsonb check (map is null or pg_column_size(map) <= 4000),
  closes_at timestamptz,
  closed_at timestamptz,
  entries jsonb not null default '[]'::jsonb check (pg_column_size(entries) <= 2000000),
  created_at timestamptz not null default now()
);
create index if not exists robot_tournaments_class on public.robot_tournaments (class_id);
alter table public.robot_tournaments enable row level security;

-- the maps the class has raced on (for picking a tournament map)
create or replace function public.robot_maps(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  return (select coalesce(json_agg(json_build_object('key', x.map_key, 'name', x.name, 'runs', x.n, 'passed', x.ok) order by x.n desc), '[]'::json)
          from (select r.map_key, max(r.map_name) as name, count(*) as n, count(*) filter (where r.passed) as ok
                from public.robot_runs r where r.class_id = p_class group by r.map_key) x);
end $$;

create or replace function public.tournament_save(p_class uuid, p_id uuid, p_title text, p_map_key text, p_map_name text, p_map jsonb, p_closes_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 80 then raise exception 'Give the tournament a name (up to 80 letters)'; end if;
  if p_map_key is null or p_map_key !~ '^[a-z0-9]{4,16}$' then raise exception 'Pick a map'; end if;
  if p_map is not null and (jsonb_typeof(p_map) <> 'object' or pg_column_size(p_map) > 4000) then raise exception 'That map file is not right'; end if;
  if v_id is null then
    if (select count(*) from public.robot_tournaments t where t.class_id = p_class) >= 50 then raise exception 'A class can have up to 50 tournaments'; end if;
    insert into public.robot_tournaments (class_id, title, map_key, map_name, map, closes_at)
    values (p_class, trim(p_title), p_map_key, left(coalesce(p_map_name, ''), 40), p_map, p_closes_at) returning id into v_id;
  else
    update public.robot_tournaments t set title = trim(p_title), map_key = p_map_key, map_name = left(coalesce(p_map_name, ''), 40), map = p_map, closes_at = p_closes_at
     where t.id = v_id and t.class_id = p_class and t.closed_at is null;
    if not found then raise exception 'Tournament not found (or its entries have closed)'; end if;
  end if;
  return v_id;
end $$;

-- closing entries copies everyone's best run on the map into the tournament; reopening clears them
create or replace function public.tournament_close(p_id uuid, p_close boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_t public.robot_tournaments;
begin
  select * into v_t from public.robot_tournaments t where t.id = p_id;
  if v_t.id is null or not public.is_class_teacher(v_t.class_id) then raise exception 'Tournament not found'; end if;
  if p_close then
    update public.robot_tournaments t set closed_at = now(), entries = (
      select coalesce(jsonb_agg(jsonb_build_object('studentId', r.student_id, 'name', p.display_name, 'seconds', r.seconds, 'hits', r.hits, 'passed', r.passed, 'trail', r.trail)
                                order by r.passed desc, r.seconds, r.hits, r.at), '[]'::jsonb)
      from public.robot_runs r join public.profiles p on p.id = r.student_id
      where r.class_id = v_t.class_id and r.map_key = v_t.map_key
        and exists (select 1 from public.enrollments e where e.class_id = v_t.class_id and e.student_id = r.student_id and e.kind = 'student'))
    where t.id = p_id;
  else
    update public.robot_tournaments t set closed_at = null, entries = '[]'::jsonb where t.id = p_id;
  end if;
end $$;

create or replace function public.tournament_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher((select t.class_id from public.robot_tournaments t where t.id = p_id)) then raise exception 'Tournament not found'; end if;
  delete from public.robot_tournaments t where t.id = p_id;
end $$;

-- the class's tournaments (no paths), with the student's own best run while entries are open
create or replace function public.tournament_list(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_member(p_class) then raise exception 'Class not found'; end if;
  return (select coalesce(json_agg(json_build_object('id', t.id, 'title', t.title, 'mapKey', t.map_key, 'mapName', t.map_name, 'hasMap', t.map is not null,
      'closesAt', t.closes_at, 'closedAt', t.closed_at, 'entries', case when t.closed_at is null then (select count(*) from public.robot_runs r where r.class_id = t.class_id and r.map_key = t.map_key) else jsonb_array_length(t.entries) end,
      'mine', (select json_build_object('seconds', r.seconds, 'hits', r.hits, 'passed', r.passed) from public.robot_runs r where r.class_id = t.class_id and r.map_key = t.map_key and r.student_id = (select auth.uid())))
      order by t.created_at desc), '[]'::json)
    from public.robot_tournaments t where t.class_id = p_class);
end $$;

-- one tournament with its map and, once closed, the entries and their paths
create or replace function public.tournament_get(p_id uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_t public.robot_tournaments;
begin
  select * into v_t from public.robot_tournaments t where t.id = p_id;
  if v_t.id is null or not public.is_class_member(v_t.class_id) then raise exception 'Tournament not found'; end if;
  return json_build_object('id', v_t.id, 'classId', v_t.class_id, 'title', v_t.title, 'mapKey', v_t.map_key, 'mapName', v_t.map_name, 'map', v_t.map,
                           'closesAt', v_t.closes_at, 'closedAt', v_t.closed_at, 'entries', v_t.entries);
end $$;

-- 🃏 Flashcards: teacher-made card sets for a class; each student's boxes (spaced review) and best match time
create table if not exists public.flash_sets (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  cards jsonb not null default '[]'::jsonb check (jsonb_typeof(cards) = 'array' and jsonb_array_length(cards) <= 300),
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists flash_sets_class on public.flash_sets (class_id);
alter table public.flash_sets enable row level security;

create table if not exists public.flash_progress (
  set_id uuid not null references public.flash_sets (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  progress jsonb not null default '{}'::jsonb check (jsonb_typeof(progress) = 'object' and octet_length(progress::text) <= 30000),
  updated_at timestamptz not null default now(),
  primary key (set_id, student_id)
);
alter table public.flash_progress enable row level security;

create or replace function public.flash_set_list(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_teacher boolean := public.is_class_teacher(p_class);
begin
  if not public.is_class_member(p_class) then raise exception 'Class not found'; end if;
  return (select coalesce(json_agg(json_build_object('id', s.id, 'title', s.title, 'cards', s.cards, 'published', s.published,
            'mine', (select fp.progress from public.flash_progress fp where fp.set_id = s.id and fp.student_id = (select auth.uid())))
            order by s.created_at desc), '[]'::json)
          from public.flash_sets s where s.class_id = p_class and (v_teacher or s.published));
end $$;

-- save a set: cards [{id, front, back}]
create or replace function public.flash_set_save(p_class uuid, p_id uuid, p_title text, p_cards jsonb, p_published boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_cards jsonb;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class teacher can do that'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 120 then raise exception 'Give the set a title (up to 120 letters)'; end if;
  if jsonb_typeof(p_cards) <> 'array' or jsonb_array_length(p_cards) = 0 then raise exception 'Add at least one card'; end if;
  if jsonb_array_length(p_cards) > 300 then raise exception 'A set can have at most 300 cards'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', left(coalesce(nullif(c ->> 'id', ''), md5(random()::text)), 20),
           'front', left(btrim(c ->> 'front'), 500), 'back', left(btrim(c ->> 'back'), 1000))), '[]'::jsonb)
    into v_cards from jsonb_array_elements(p_cards) c
    where coalesce(btrim(c ->> 'front'), '') <> '' and coalesce(btrim(c ->> 'back'), '') <> '';
  if jsonb_array_length(v_cards) = 0 then raise exception 'Each card needs a front and a back'; end if;
  if p_id is null then
    if (select count(*) from public.flash_sets s where s.class_id = p_class) >= 100 then raise exception 'A class can have at most 100 sets'; end if;
    insert into public.flash_sets (class_id, title, cards, published) values (p_class, btrim(p_title), v_cards, coalesce(p_published, true)) returning id into v_id;
  else
    update public.flash_sets s set title = btrim(p_title), cards = v_cards, published = coalesce(p_published, true), updated_at = now()
      where s.id = p_id and s.class_id = p_class returning s.id into v_id;
    if v_id is null then raise exception 'Set not found'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.flash_set_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher((select s.class_id from public.flash_sets s where s.id = p_id)) then raise exception 'Set not found'; end if;
  delete from public.flash_sets s where s.id = p_id;
end $$;

-- a student's own progress: {cardId: {box, due}, best}
create or replace function public.flash_progress_save(p_set uuid, p_progress jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_class uuid := (select s.class_id from public.flash_sets s where s.id = p_set and s.published);
begin
  if v_class is null or not exists (select 1 from public.enrollments e where e.class_id = v_class and e.student_id = (select auth.uid()) and e.kind = 'student') then raise exception 'Set not found'; end if;
  if jsonb_typeof(p_progress) <> 'object' or octet_length(p_progress::text) > 30000 then raise exception 'Progress is too big'; end if;
  insert into public.flash_progress (set_id, student_id, progress) values (p_set, (select auth.uid()), p_progress)
  on conflict (set_id, student_id) do update set progress = excluded.progress, updated_at = now();
end $$;

-- the teacher's view: each student's learnt (box 4+), seen and best match time
create or replace function public.flash_set_progress(p_set uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_class uuid := (select s.class_id from public.flash_sets s where s.id = p_set);
begin
  if v_class is null or not public.is_class_teacher(v_class) then raise exception 'Set not found'; end if;
  return (select coalesce(json_agg(json_build_object('name', p.display_name,
            'learnt', (select count(*) from jsonb_each(coalesce(fp.progress, '{}'::jsonb)) x where jsonb_typeof(x.value) = 'object' and coalesce((x.value ->> 'box')::int, 0) >= 4),
            'seen', (select count(*) from jsonb_each(coalesce(fp.progress, '{}'::jsonb)) x where jsonb_typeof(x.value) = 'object'),
            'best', case when jsonb_typeof(fp.progress -> 'best') = 'number' then (fp.progress ->> 'best')::numeric end)
            order by lower(p.display_name)), '[]'::json)
          from public.enrollments e join public.profiles p on p.id = e.student_id
          left join public.flash_progress fp on fp.set_id = p_set and fp.student_id = e.student_id
          where e.class_id = v_class and e.kind = 'student');
end $$;

-- 🎯 Targets and predicted grades: the class grade scale (grade → lowest %), and each student's
-- target grade with a short note. Predicted grades are worked out in the page from the marks.
create table if not exists public.class_grade_scales (
  class_id uuid primary key references public.classes (id) on delete cascade,
  scale jsonb not null default '[]'::jsonb check (jsonb_typeof(scale) = 'array' and jsonb_array_length(scale) <= 20),
  updated_at timestamptz not null default now()
);
alter table public.class_grade_scales enable row level security;

create table if not exists public.class_targets (
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  target text not null default '' check (char_length(target) <= 10),
  note text not null default '' check (char_length(note) <= 200),
  updated_at timestamptz not null default now(),
  primary key (class_id, student_id)
);
alter table public.class_targets enable row level security;

-- teacher: the scale and every student's row; student: the scale and their own row
create or replace function public.targets_get(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_teacher boolean := public.is_class_teacher(p_class);
begin
  if not public.is_class_member(p_class) then raise exception 'Class not found'; end if;
  return json_build_object(
    'scale', coalesce((select g.scale from public.class_grade_scales g where g.class_id = p_class), '[]'::jsonb),
    'rows', (select coalesce(json_agg(json_build_object('studentId', e.student_id, 'name', p.display_name, 'target', coalesce(t.target, ''), 'note', coalesce(t.note, '')) order by lower(p.display_name)), '[]'::json)
             from public.enrollments e join public.profiles p on p.id = e.student_id
             left join public.class_targets t on t.class_id = p_class and t.student_id = e.student_id
             where e.class_id = p_class and e.kind = 'student' and (v_teacher or e.student_id = (select auth.uid()))));
end $$;

-- scale: [{grade, min}] best grade first; rows: [{studentId, target, note}]
create or replace function public.targets_save(p_class uuid, p_scale jsonb, p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class teacher can do that'; end if;
  if p_scale is not null then
    if jsonb_typeof(p_scale) <> 'array' or jsonb_array_length(p_scale) > 20 then raise exception 'A scale can have up to 20 grades'; end if;
    if exists (select 1 from jsonb_array_elements(p_scale) x
               where char_length(coalesce(btrim(x ->> 'grade'), '')) not between 1 and 10 or jsonb_typeof(x -> 'min') <> 'number' or (x ->> 'min')::numeric not between 0 and 100) then
      raise exception 'Each grade needs a name (up to 10 letters) and a lowest %% from 0 to 100';
    end if;
    insert into public.class_grade_scales (class_id, scale) values (p_class, p_scale)
    on conflict (class_id) do update set scale = excluded.scale, updated_at = now();
  end if;
  if p_rows is not null then
    if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then raise exception 'Too many rows'; end if;
    if exists (select 1 from jsonb_array_elements(p_rows) x where char_length(coalesce(x ->> 'target', '')) > 10 or char_length(coalesce(x ->> 'note', '')) > 200) then
      raise exception 'Targets can be up to 10 letters and notes up to 200';
    end if;
    insert into public.class_targets (class_id, student_id, target, note)
    select p_class, (x ->> 'studentId')::uuid, btrim(coalesce(x ->> 'target', '')), btrim(coalesce(x ->> 'note', ''))
      from jsonb_array_elements(p_rows) x
     where exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = (x ->> 'studentId')::uuid and e.kind = 'student')
    on conflict (class_id, student_id) do update set target = excluded.target, note = excluded.note, updated_at = now();
  end if;
end $$;

-- 🏅 Class reward chart: shared class goals; the teacher adds points (with a reason) and the
-- class sees the bar fill up and celebrates when it is reached.
create table if not exists public.class_rewards (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  goal int not null check (goal between 1 and 1000),
  points int not null default 0 check (points between 0 and 100000),
  reward text not null default '' check (char_length(reward) <= 120),
  log jsonb not null default '[]'::jsonb check (jsonb_typeof(log) = 'array'),
  reached_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists class_rewards_class on public.class_rewards (class_id);
alter table public.class_rewards enable row level security;

create or replace function public.reward_list(p_class uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_member(p_class) then raise exception 'Class not found'; end if;
  return (select coalesce(json_agg(json_build_object('id', r.id, 'title', r.title, 'goal', r.goal, 'points', r.points, 'reward', r.reward,
            'log', r.log, 'reachedAt', r.reached_at, 'createdAt', r.created_at) order by (r.reached_at is not null), r.created_at desc), '[]'::json)
          from public.class_rewards r where r.class_id = p_class);
end $$;

create or replace function public.reward_save(p_class uuid, p_id uuid, p_title text, p_goal int, p_reward text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class teacher can do that'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80 then raise exception 'Give the goal a name (up to 80 letters)'; end if;
  if p_goal is null or p_goal not between 1 and 1000 then raise exception 'The goal can be 1 to 1000 points'; end if;
  if char_length(coalesce(p_reward, '')) > 120 then raise exception 'The reward can be up to 120 letters'; end if;
  if p_id is null then
    if (select count(*) from public.class_rewards r where r.class_id = p_class) >= 20 then raise exception 'A class can have up to 20 goals'; end if;
    insert into public.class_rewards (class_id, title, goal, reward) values (p_class, btrim(p_title), p_goal, btrim(coalesce(p_reward, ''))) returning id into v_id;
  else
    update public.class_rewards r set title = btrim(p_title), goal = p_goal, reward = btrim(coalesce(p_reward, '')),
           reached_at = case when r.points >= p_goal then coalesce(r.reached_at, now()) end
     where r.id = p_id and r.class_id = p_class returning r.id into v_id;
    if v_id is null then raise exception 'Goal not found'; end if;
  end if;
  return v_id;
end $$;

-- add (or take away) points with a reason; returns the new total
create or replace function public.reward_add(p_id uuid, p_delta int, p_why text) returns int
language plpgsql security definer set search_path = '' as $$
declare v_r public.class_rewards;
begin
  select * into v_r from public.class_rewards r where r.id = p_id for update;
  if v_r.id is null or not public.is_class_teacher(v_r.class_id) then raise exception 'Goal not found'; end if;
  if p_delta is null or p_delta = 0 or p_delta not between -50 and 50 then raise exception 'Add between -50 and 50 points at a time'; end if;
  if char_length(coalesce(p_why, '')) > 120 then raise exception 'The reason can be up to 120 letters'; end if;
  update public.class_rewards r
     set points = greatest(0, r.points + p_delta),
         reached_at = case when greatest(0, r.points + p_delta) >= r.goal then coalesce(r.reached_at, now()) end,
         log = (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select x from jsonb_array_elements(jsonb_build_array(jsonb_build_object('d', p_delta, 'why', btrim(coalesce(p_why, '')), 'at', now())) || r.log) x limit 20) y)
   where r.id = p_id returning r.points into v_r.points;
  return v_r.points;
end $$;

create or replace function public.reward_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher((select r.class_id from public.class_rewards r where r.id = p_id)) then raise exception 'Goal not found'; end if;
  delete from public.class_rewards r where r.id = p_id;
end $$;

-- 👪 Parent-teacher meetings (PTM): a school admin sets up one evening for many classes at once.
-- Each chosen class gets parents' meeting times (booking_slots, kind 'parents') linked to the
-- event; families book on the family page, one per class, never two at the same time.
create table if not exists public.ptm_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  minutes smallint not null check (minutes between 5 and 60),
  place text not null default '' check (char_length(place) <= 300),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ptm_events_org on public.ptm_events (org_id, starts_at);
alter table public.ptm_events enable row level security;
alter table public.booking_slots add column if not exists ptm_id uuid references public.ptm_events (id) on delete cascade;
create index if not exists booking_slots_ptm on public.booking_slots (ptm_id) where ptm_id is not null;

-- p_starts: every meeting start time (the page works them out from the date, times and length)
create or replace function public.ptm_create(p_org uuid, p_title text, p_starts timestamptz[], p_minutes int, p_place text, p_classes uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_n int := coalesce(array_length(p_starts, 1), 0); v_bad text;
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only this school''s admins can do that'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80 then raise exception 'Give the meetings a name (up to 80 letters)'; end if;
  if p_minutes is null or p_minutes not between 5 and 60 then raise exception 'Each meeting can be 5 to 60 minutes'; end if;
  if v_n not between 1 and 60 then raise exception 'Add 1 to 60 meeting times'; end if;
  if exists (select 1 from unnest(p_starts) s where s < now()) then raise exception 'Times must be in the future'; end if;
  if char_length(coalesce(p_place, '')) > 300 then raise exception 'The place can be up to 300 letters'; end if;
  if coalesce(array_length(p_classes, 1), 0) not between 1 and 300 then raise exception 'Pick 1 to 300 classes'; end if;
  if exists (select 1 from unnest(p_classes) x where not exists (select 1 from public.classes c where c.id = x and c.org_id = p_org and c.archived_at is null)) then
    raise exception 'Every class must be a current class in this school';
  end if;
  select c.name into v_bad from public.classes c where c.id = any (p_classes)
     and (select count(*) from public.booking_slots b where b.class_id = c.id and b.starts_at > now()) + v_n > 300 limit 1;
  if v_bad is not null then raise exception 'The class % would have more than 300 future times', v_bad; end if;
  insert into public.ptm_events (org_id, title, starts_at, ends_at, minutes, place, created_by)
  select p_org, btrim(p_title), min(s), max(s) + make_interval(mins => p_minutes), p_minutes, btrim(coalesce(p_place, '')), (select auth.uid()) from unnest(p_starts) s
  returning id into v_id;
  insert into public.booking_slots (class_id, kind, starts_at, minutes, place, note, ptm_id)
  select c, 'parents', s, p_minutes, btrim(coalesce(p_place, '')), btrim(p_title), v_id
    from (select distinct unnest(p_classes) as c) cs cross join (select distinct unnest(p_starts) as s) ss;
  return v_id;
end $$;

-- the school's meetings with how many times are booked
create or replace function public.ptm_list(p_org uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_org is null or not public.can_admin_org(p_org) then raise exception 'Only this school''s admins can do that'; end if;
  return (select coalesce(json_agg(json_build_object('id', e.id, 'title', e.title, 'startsAt', e.starts_at, 'endsAt', e.ends_at, 'minutes', e.minutes, 'place', e.place,
            'classes', (select count(distinct b.class_id) from public.booking_slots b where b.ptm_id = e.id),
            'slots', (select count(*) from public.booking_slots b where b.ptm_id = e.id),
            'booked', (select count(*) from public.booking_slots b where b.ptm_id = e.id and b.booked_at is not null)) order by e.starts_at desc), '[]'::json)
          from public.ptm_events e where e.org_id = p_org and e.ends_at > now() - interval '60 days');
end $$;

-- every teacher's timetable for the evening: [{teacher, className, startsAt, minutes, place, student, bookedName, bookedNote}]
create or replace function public.ptm_schedule(p_id uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid := (select e.org_id from public.ptm_events e where e.id = p_id);
begin
  if v_org is null or not public.can_admin_org(v_org) then raise exception 'Meetings not found'; end if;
  return (select coalesce(json_agg(json_build_object('teacher', t.display_name, 'className', c.name, 'startsAt', b.starts_at, 'minutes', b.minutes, 'place', b.place,
            'student', p.display_name, 'bookedName', b.booked_name, 'bookedNote', b.booked_note) order by lower(t.display_name), b.starts_at, lower(c.name)), '[]'::json)
          from public.booking_slots b join public.classes c on c.id = b.class_id join public.profiles t on t.id = c.teacher_id
          left join public.profiles p on p.id = b.student_id
          where b.ptm_id = p_id);
end $$;

create or replace function public.ptm_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_admin_org((select e.org_id from public.ptm_events e where e.id = p_id)) then raise exception 'Meetings not found'; end if;
  delete from public.ptm_events e where e.id = p_id;
end $$;

-- 🗓 Puzzle calendar: one coding puzzle a day (made in the page from the date). Only that a
-- student solved a day, their points and tries are kept. Points are capped: 10 for today, 5 for a
-- missed day this month (or in the last week), one solve per day.
create table if not exists public.puzzle_solves (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  points int not null check (points between 0 and 10),
  tries int not null default 1 check (tries between 1 and 99),
  solved_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.puzzle_solves enable row level security;

create or replace function public.puzzle_mine(p_from date, p_to date) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('day', s.day, 'points', s.points, 'tries', s.tries) order by s.day), '[]'::json)
  from public.puzzle_solves s where s.user_id = (select auth.uid()) and s.day between p_from and p_to;
$$;

create or replace function public.puzzle_solve(p_day date, p_points int, p_tries int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if (select auth.uid()) is null then raise exception 'Please sign in'; end if;
  -- a day's grace either side for other time zones
  if p_day is null or p_day > v_today + 1 then raise exception 'That day''s puzzle isn''t open yet'; end if;
  if date_trunc('month', p_day) <> date_trunc('month', v_today) and p_day < v_today - 7 then
    raise exception 'Missed days can be solved for points until the end of the month';
  end if;
  insert into public.puzzle_solves (user_id, day, points, tries)
  values ((select auth.uid()), p_day, greatest(0, least(case when p_day >= v_today - 1 then 10 else 5 end, coalesce(p_points, 0))), greatest(1, least(99, coalesce(p_tries, 1))))
  on conflict (user_id, day) do nothing;
end $$;

create or replace function public.puzzle_board(p_class uuid, p_month date) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_from date := date_trunc('month', p_month)::date;
begin
  if not (public.is_class_teacher(p_class) or public.is_class_member(p_class)) then raise exception 'Class not found'; end if;
  if not public.feature_on((select c.org_id from public.classes c where c.id = p_class), 'puzzlecal') then
    raise exception 'The puzzle calendar is switched off for this class';
  end if;
  return (select coalesce(json_agg(json_build_object('name', x.name, 'points', x.points, 'solved', x.solved, 'me', x.me) order by x.points desc, x.solved desc, lower(x.name)), '[]'::json)
    from (select p.display_name as name, e.student_id = (select auth.uid()) as me,
                 coalesce((select sum(s.points) from public.puzzle_solves s where s.user_id = e.student_id and s.day >= v_from and s.day < (v_from + interval '1 month')::date), 0)::int as points,
                 (select count(*) from public.puzzle_solves s where s.user_id = e.student_id and s.day >= v_from and s.day < (v_from + interval '1 month')::date)::int as solved
          from public.enrollments e join public.profiles p on p.id = e.student_id
          where e.class_id = p_class and e.kind = 'student') x);
end $$;

-- 🔥 Coding streak: the days the student had one of their workspaces open, and for how long
create or replace function public.my_activity_days(p_days int default 189) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('day', d.day, 'minutes', d.minutes) order by d.day), '[]'::json)
  from (select a.day, sum(a.minutes)::int as minutes
        from public.attendance a join public.enrollments e on e.id = a.workspace_id
        where e.student_id = (select auth.uid()) and e.kind = 'student'
          and a.day >= current_date - least(greatest(p_days, 1), 400)
        group by a.day) d;
$$;

-- 🔗 Parents' meeting link: a class's teacher shares one link; a parent opens it with no sign-in,
-- types their child's full name as it is on the class list, and books one of the class's free
-- meeting times. Only free times are shown (no names). A wrong child's name gets the same answer
-- whoever is in the class, and after 15 wrong names in an hour the link pauses for the hour, so the
-- class list can't be guessed. The booking key lets the same parent cancel from their device.
create table if not exists public.ptm_links (
  class_id uuid primary key references public.classes (id) on delete cascade,
  token text not null unique check (char_length(token) between 20 and 64),
  fails int not null default 0,
  fails_from timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.ptm_links enable row level security;

-- the teacher: the class's link (null when there is none); p_on true makes a new one, false turns it off
create or replace function public.ptm_link(p_class uuid, p_on boolean default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if not public.feature_on((select c.org_id from public.classes c where c.id = p_class), 'ptmlink') then raise exception 'Parents'' meeting links are turned off for this school'; end if;
  if p_on is true then
    v_token := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
    insert into public.ptm_links (class_id, token) values (p_class, v_token)
      on conflict (class_id) do update set token = excluded.token, fails = 0, fails_from = now();
  elsif p_on is false then
    delete from public.ptm_links l where l.class_id = p_class;
  end if;
  return (select l.token from public.ptm_links l where l.class_id = p_class);
end $$;

create or replace function public.ptm_link_class(p_token text) returns uuid
language sql stable security definer set search_path = '' as $$
  select l.class_id from public.ptm_links l join public.classes c on c.id = l.class_id
  where l.token = p_token and c.archived_at is null
    and public.feature_on(c.org_id, 'ptmlink') and public.feature_on(c.org_id, 'booking');
$$;

-- the parent's page: the class, the teacher and the free times (no one's names)
create or replace function public.ptm_public(p_token text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_class uuid := public.ptm_link_class(p_token);
begin
  if v_class is null then return null; end if;
  return (select json_build_object('className', c.name,
      'teacher', (select t.display_name from public.profiles t where t.id = c.teacher_id),
      'school', (select o.name from public.organizations o where o.id = c.org_id),
      'slots', (select coalesce(json_agg(json_build_object('id', b.id, 'startsAt', b.starts_at, 'minutes', b.minutes, 'place', b.place, 'note', b.note) order by b.starts_at), '[]'::json)
                from public.booking_slots b where b.class_id = c.id and b.kind = 'parents' and b.starts_at > now() and b.booked_at is null
                  and not exists (select 1 from public.booking_slots b2 join public.classes c2 on c2.id = b2.class_id
                        where c2.teacher_id = c.teacher_id and b2.id <> b.id and b2.kind = 'parents' and b2.booked_at is not null
                          and b2.starts_at < b.starts_at + make_interval(mins => b.minutes) and b.starts_at < b2.starts_at + make_interval(mins => b2.minutes))))
    from public.classes c where c.id = v_class);
end $$;

create or replace function public.ptm_public_book(p_token text, p_slot uuid, p_child text, p_name text, p_note text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_class uuid := public.ptm_link_class(p_token);
  v_link public.ptm_links;
  v_students uuid[];
  v_s public.booking_slots;
  v_key text;
  v_norm text := lower(regexp_replace(trim(coalesce(p_child, '')), '\s+', ' ', 'g'));
begin
  if v_class is null then raise exception 'This booking link was turned off. Ask the teacher for a new one.'; end if;
  select * into v_link from public.ptm_links l where l.class_id = v_class for update;
  if v_link.fails_from < now() - interval '1 hour' then
    update public.ptm_links l set fails = 0, fails_from = now() where l.class_id = v_class;
    v_link.fails := 0;
  end if;
  if v_link.fails >= 15 then return json_build_object('error', 'Too many names that did not match. Please try again in an hour, or ask the teacher.'); end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 80 then raise exception 'Please give your name'; end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'The note can be up to 500 letters'; end if;
  select array_agg(e.student_id) into v_students from public.enrollments e join public.profiles p on p.id = e.student_id
   where e.class_id = v_class and e.kind = 'student' and char_length(v_norm) >= 2
     and lower(regexp_replace(trim(p.display_name), '\s+', ' ', 'g')) = v_norm;
  if coalesce(array_length(v_students, 1), 0) <> 1 then
    -- answered, not raised, so the count of wrong names is kept
    update public.ptm_links l set fails = l.fails + 1 where l.class_id = v_class;
    return json_build_object('error', 'We could not match that name to the class list. Type your child''s first and last name as the school has them.');
  end if;
  select * into v_s from public.booking_slots b where b.id = p_slot and b.class_id = v_class and b.kind = 'parents' for update;
  if v_s.id is null then raise exception 'Time not found'; end if;
  if v_s.starts_at <= now() then raise exception 'That time has passed'; end if;
  if v_s.booked_at is not null then raise exception 'Someone has just booked that time. Pick another one.'; end if;
  if exists (select 1 from public.booking_slots b where b.class_id = v_class and b.kind = 'parents' and b.student_id = v_students[1] and b.starts_at > now()) then
    raise exception 'There is already a meeting booked for your child in this class. Ask the teacher if you need to change it.';
  end if;
  if exists (select 1 from public.booking_slots b where b.kind = 'parents' and b.student_id = v_students[1] and b.id <> v_s.id
               and b.starts_at < v_s.starts_at + make_interval(mins => v_s.minutes) and v_s.starts_at < b.starts_at + make_interval(mins => b.minutes)) then
    raise exception 'You already have a meeting booked at that time. Pick a different time.';
  end if;
  if exists (select 1 from public.booking_slots b join public.classes c on c.id = b.class_id
              where c.teacher_id = (select c2.teacher_id from public.classes c2 where c2.id = v_class) and b.id <> v_s.id
                and b.kind = 'parents' and b.booked_at is not null
                and b.starts_at < v_s.starts_at + make_interval(mins => v_s.minutes) and v_s.starts_at < b.starts_at + make_interval(mins => b.minutes)) then
    raise exception 'The teacher is meeting another family at that time. Pick another time.';
  end if;
  v_key := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  update public.booking_slots b set student_id = v_students[1], booked_name = trim(p_name), booked_note = coalesce(p_note, ''), booked_at = now(), booked_key = v_key where b.id = p_slot;
  return json_build_object('id', v_s.id, 'key', v_key, 'startsAt', v_s.starts_at, 'minutes', v_s.minutes, 'place', v_s.place);
end $$;

create or replace function public.ptm_public_cancel(p_token text, p_slot uuid, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_class uuid := public.ptm_link_class(p_token);
begin
  update public.booking_slots b set student_id = null, booked_name = '', booked_note = '', booked_at = null, booked_key = null
   where b.id = p_slot and b.class_id = v_class and b.kind = 'parents' and b.starts_at > now()
     and b.booked_key is not null and b.booked_key = p_key;
  if not found then raise exception 'Booking not found'; end if;
end $$;

-- 📊 Compare classes: the same numbers side by side for classes the caller teaches (or runs as a
-- school admin), so a teacher can see which group needs more time. Up to 12 classes at once.
create or replace function public.compare_classes(p_classes uuid[]) returns json
language sql stable security definer set search_path = '' as $$
  with cls as (
    select c.* from public.classes c
    where c.id = any (p_classes[1:12]) and (public.is_class_teacher(c.id) or public.can_admin_org(c.org_id))
  ), st as (
    select e.class_id, e.id as ws, e.student_id from public.enrollments e join cls on cls.id = e.class_id where e.kind = 'student'
  ), att as (
    select st.class_id, st.student_id, a.day, a.minutes from public.attendance a join st on st.ws = a.workspace_id where a.day >= current_date - 29
  ), work as (
    select a.id, a.class_id, a.due_at, a.points from public.assignments a join cls on cls.id = a.class_id where a.published
  ), sub as (
    select w.class_id, w.due_at, w.points, s.status, s.turned_in_at, s.score
    from public.submissions s join work w on w.id = s.assignment_id join st on st.class_id = w.class_id and st.student_id = s.student_id
  )
  select coalesce(json_agg(json_build_object(
      'id', c.id, 'name', c.name, 'teacherName', (select p.display_name from public.profiles p where p.id = c.teacher_id),
      'students', (select count(*) from st where st.class_id = c.id),
      'active7', (select count(distinct att.student_id) from att where att.class_id = c.id and att.day >= current_date - 6),
      'active30', (select count(distinct att.student_id) from att where att.class_id = c.id),
      'minutes30', (select coalesce(sum(att.minutes), 0) from att where att.class_id = c.id),
      'work', (select count(*) from work where work.class_id = c.id),
      'due', (select count(*) from work where work.class_id = c.id and work.due_at < now()),
      'handedIn', (select count(*) from sub where sub.class_id = c.id and sub.due_at < now() and sub.status in ('turned_in', 'returned')),
      'late', (select count(*) from sub where sub.class_id = c.id and sub.turned_in_at > sub.due_at),
      'toMark', (select count(*) from sub where sub.class_id = c.id and sub.status = 'turned_in'),
      'avgMark', (select round(avg(sub.score * 100 / sub.points)) from sub where sub.class_id = c.id and sub.status = 'returned' and sub.score is not null and sub.points > 0)
    ) order by c.name), '[]'::json)
  from cls c;
$$;

-- 🎮 Live quiz game: the teacher shows a question on the board, students answer on their own
-- screens against the clock, and a leaderboard follows each question. The server keeps the time
-- and works out the points (500 for a right answer, plus up to 500 more for speed), so nobody can
-- send their own score. Answers stay hidden from students until the teacher shows them.
create table if not exists public.quiz_games (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  -- [{"q": "...", "code": "...", "options": ["a","b",...], "answer": 0, "seconds": 20}]
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 30 and pg_column_size(questions) <= 60000),
  state text not null default 'ready' check (state in ('ready', 'lobby', 'question', 'reveal', 'done')),
  q_index int not null default 0,
  q_started_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists quiz_games_class on public.quiz_games (class_id, updated_at desc);
alter table public.quiz_games enable row level security;
create table if not exists public.quiz_game_answers (
  game_id uuid not null references public.quiz_games (id) on delete cascade,
  q_index int not null,
  student_id uuid not null references public.profiles (id) on delete cascade,
  choice smallint not null,
  ms int not null,
  points int not null default 0 check (points between 0 and 1000),
  primary key (game_id, q_index, student_id)
);
alter table public.quiz_game_answers enable row level security;

-- the teacher saves a game (new, or changes to one that is not being played)
create or replace function public.quiz_game_save(p_class uuid, p_id uuid, p_title text, p_questions jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_q jsonb;
begin
  if not public.is_class_teacher(p_class) or not public.feature_on((select c.org_id from public.classes c where c.id = p_class), 'quizgame') then raise exception 'Class not found'; end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 30 then raise exception 'A game has 1 to 30 questions'; end if;
  for v_q in select * from jsonb_array_elements(p_questions) loop
    if char_length(coalesce(v_q ->> 'q', '')) not between 1 and 300 or char_length(coalesce(v_q ->> 'code', '')) > 600
       or jsonb_typeof(v_q -> 'options') <> 'array' or jsonb_array_length(v_q -> 'options') not between 2 and 4
       or exists (select 1 from jsonb_array_elements_text(v_q -> 'options') o where char_length(o) not between 1 and 120)
       or coalesce((v_q ->> 'answer')::int, -1) not between 0 and jsonb_array_length(v_q -> 'options') - 1
       or coalesce((v_q ->> 'seconds')::int, 0) not between 5 and 120 then
      raise exception 'Each question needs text, 2 to 4 answers with one marked right, and 5 to 120 seconds';
    end if;
  end loop;
  if p_id is null then
    if (select count(*) from public.quiz_games g where g.class_id = p_class) >= 50 then raise exception 'A class can keep up to 50 games. Delete an old one first.'; end if;
    insert into public.quiz_games (class_id, title, questions) values (p_class, trim(p_title), p_questions) returning id into v_id;
  else
    update public.quiz_games g set title = trim(p_title), questions = p_questions, updated_at = now()
      where g.id = p_id and g.class_id = p_class and g.state in ('ready', 'done') returning g.id into v_id;
    if v_id is null then raise exception 'Stop the game before changing it'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.quiz_game_list(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', g.id, 'title', g.title, 'questions', g.questions, 'state', g.state, 'updatedAt', g.updated_at) order by g.updated_at desc), '[]'::json)
  from public.quiz_games g where g.class_id = p_class and public.is_class_teacher(p_class);
$$;

create or replace function public.quiz_game_delete(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.quiz_games g where g.id = p_id and public.is_class_teacher(g.class_id);
$$;

-- the teacher moves the game on: open (lobby, clears old answers), start/next (next question), reveal, end
create or replace function public.quiz_game_step(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_g public.quiz_games;
begin
  select * into v_g from public.quiz_games g where g.id = p_id for update;
  if v_g.id is null or not public.is_class_teacher(v_g.class_id) then raise exception 'Game not found'; end if;
  if p_action = 'open' then
    -- one game at a time in a class
    update public.quiz_games g set state = 'done', updated_at = now() where g.class_id = v_g.class_id and g.id <> p_id and g.state in ('lobby', 'question', 'reveal');
    delete from public.quiz_game_answers a where a.game_id = p_id;
    update public.quiz_games g set state = 'lobby', q_index = 0, q_started_at = null, updated_at = now() where g.id = p_id;
  elsif p_action = 'next' then
    if v_g.state = 'lobby' then
      update public.quiz_games g set state = 'question', q_index = 0, q_started_at = now(), updated_at = now() where g.id = p_id;
    elsif v_g.state in ('question', 'reveal') and v_g.q_index + 1 < jsonb_array_length(v_g.questions) then
      update public.quiz_games g set state = 'question', q_index = v_g.q_index + 1, q_started_at = now(), updated_at = now() where g.id = p_id;
    else
      update public.quiz_games g set state = 'done', updated_at = now() where g.id = p_id;
    end if;
  elsif p_action = 'reveal' and v_g.state = 'question' then
    update public.quiz_games g set state = 'reveal', updated_at = now() where g.id = p_id;
  elsif p_action = 'end' then
    update public.quiz_games g set state = 'done', updated_at = now() where g.id = p_id;
  elsif p_action = 'close' then
    update public.quiz_games g set state = 'ready', updated_at = now() where g.id = p_id;
  else
    raise exception 'Not now';
  end if;
end $$;

-- a student answers the current question; the server times it and scores it
create or replace function public.quiz_game_answer(p_id uuid, p_q int, p_choice int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_g public.quiz_games;
  v_q jsonb;
  v_ms int;
  v_secs int;
begin
  select * into v_g from public.quiz_games g where g.id = p_id;
  if v_g.id is null or not exists (select 1 from public.enrollments e where e.class_id = v_g.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Game not found';
  end if;
  if v_g.state <> 'question' or v_g.q_index <> p_q then raise exception 'Too late: that question has closed'; end if;
  v_q := v_g.questions -> v_g.q_index;
  v_secs := (v_q ->> 'seconds')::int;
  v_ms := floor(extract(epoch from now() - v_g.q_started_at) * 1000)::int;
  if v_ms > v_secs * 1000 + 1500 then raise exception 'Too late: time is up'; end if;
  if p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(v_q -> 'options') then raise exception 'Pick an answer'; end if;
  insert into public.quiz_game_answers (game_id, q_index, student_id, choice, ms, points)
  values (p_id, p_q, (select auth.uid()), p_choice, greatest(v_ms, 0),
          case when p_choice = (v_q ->> 'answer')::int then 500 + round(500 * greatest(0, 1 - greatest(v_ms, 0)::numeric / (v_secs * 1000)))::int else 0 end)
  on conflict (game_id, q_index, student_id) do nothing;
end $$;

-- what a screen shows now: the class's live game (or the game the teacher is hosting)
create or replace function public.quiz_game_state(p_class uuid, p_id uuid default null) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_g public.quiz_games;
  v_teacher boolean := public.is_class_teacher(p_class);
  v_me uuid := (select auth.uid());
  v_q jsonb;
begin
  if not public.is_class_member(p_class) or not public.feature_on((select c.org_id from public.classes c where c.id = p_class), 'quizgame') then return null; end if;
  select * into v_g from public.quiz_games g
   where g.class_id = p_class and ((v_teacher and g.id = p_id) or (p_id is null and g.state in ('lobby', 'question', 'reveal', 'done') and g.updated_at > now() - interval '3 hours'))
   order by g.updated_at desc limit 1;
  if v_g.id is null then return null; end if;
  v_q := v_g.questions -> v_g.q_index;
  return json_build_object(
    'id', v_g.id, 'title', v_g.title, 'state', v_g.state, 'qIndex', v_g.q_index, 'total', jsonb_array_length(v_g.questions),
    'elapsedMs', case when v_g.state = 'question' then floor(extract(epoch from now() - v_g.q_started_at) * 1000)::int end,
    'question', case when v_g.state in ('question', 'reveal') then json_build_object('q', v_q ->> 'q', 'code', v_q ->> 'code', 'options', v_q -> 'options', 'seconds', (v_q ->> 'seconds')::int,
                  'answer', case when v_g.state = 'reveal' then (v_q ->> 'answer')::int end) end,
    'players', (select count(distinct a.student_id) from public.quiz_game_answers a where a.game_id = v_g.id),
    'answered', (select count(*) from public.quiz_game_answers a where a.game_id = v_g.id and a.q_index = v_g.q_index),
    'classSize', (select count(*) from public.enrollments e where e.class_id = p_class and e.kind = 'student'),
    'counts', case when v_g.state in ('reveal', 'done') then (select coalesce(json_agg(n order by i), '[]'::json) from (
                select i, (select count(*) from public.quiz_game_answers a where a.game_id = v_g.id and a.q_index = v_g.q_index and a.choice = i) as n
                from generate_series(0, jsonb_array_length(v_q -> 'options') - 1) i) x) end,
    'mine', (select json_build_object('choice', a.choice, 'points', case when v_g.state <> 'question' then a.points end) from public.quiz_game_answers a where a.game_id = v_g.id and a.q_index = v_g.q_index and a.student_id = v_me),
    'myTotal', (select coalesce(sum(a.points), 0) from public.quiz_game_answers a where a.game_id = v_g.id and a.student_id = v_me and (a.q_index < v_g.q_index or v_g.state in ('reveal', 'done'))),
    'board', case when v_g.state in ('reveal', 'done') then (select coalesce(json_agg(json_build_object('name', x.name, 'points', x.points, 'me', x.student_id = v_me) order by x.points desc, x.name), '[]'::json) from (
                select a.student_id, (select p.display_name from public.profiles p where p.id = a.student_id) as name, sum(a.points)::int as points
                from public.quiz_game_answers a where a.game_id = v_g.id group by a.student_id order by 3 desc limit case when v_teacher or v_g.state = 'done' then 50 else 5 end) x) end,
    'myRank', case when v_g.state in ('reveal', 'done') and not v_teacher then (select r from (
                select a.student_id, rank() over (order by sum(a.points) desc) as r from public.quiz_game_answers a where a.game_id = v_g.id group by a.student_id) y where y.student_id = v_me) end
  );
end $$;

-- 📔 Class yearbook: a page for the end of the year with every student's card (days they coded
-- and puzzles they solved this year, never marks) and a short message each student writes. The
-- teacher can clear a message that isn't right for the yearbook.
create table if not exists public.yearbook_quotes (
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  quote text not null check (char_length(quote) between 1 and 140),
  updated_at timestamptz not null default now(),
  primary key (class_id, student_id)
);
alter table public.yearbook_quotes enable row level security;

create or replace function public.yearbook_quote(p_class uuid, p_quote text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.enrollments e join public.classes c on c.id = e.class_id
                 where e.class_id = p_class and e.student_id = (select auth.uid()) and e.kind = 'student' and public.feature_on(c.org_id, 'yearbook')) then
    raise exception 'Class not found';
  end if;
  if char_length(trim(coalesce(p_quote, ''))) = 0 then
    delete from public.yearbook_quotes q where q.class_id = p_class and q.student_id = (select auth.uid());
    return;
  end if;
  if char_length(trim(p_quote)) > 140 then raise exception 'Keep it to 140 letters'; end if;
  insert into public.yearbook_quotes (class_id, student_id, quote) values (p_class, (select auth.uid()), trim(p_quote))
  on conflict (class_id, student_id) do update set quote = excluded.quote, updated_at = now();
end $$;

create or replace function public.yearbook_clear(p_class uuid, p_student uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.yearbook_quotes q where q.class_id = p_class and q.student_id = p_student and public.is_class_teacher(p_class);
$$;

create or replace function public.yearbook(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  with c as (
    select c.* from public.classes c where c.id = p_class and public.is_class_member(p_class) and public.feature_on(c.org_id, 'yearbook')
  ), st as (
    select e.id as ws, e.student_id, p.display_name as name from public.enrollments e join public.profiles p on p.id = e.student_id
    where e.class_id = p_class and e.kind = 'student'
  ), cards as (
    select st.student_id, st.name,
      (select count(*) from public.attendance a where a.workspace_id = st.ws and a.day >= current_date - 364) as days,
      (select coalesce(sum(a.minutes), 0) from public.attendance a where a.workspace_id = st.ws and a.day >= current_date - 364) as minutes,
      (select count(*) from public.puzzle_solves s where s.user_id = st.student_id and s.day >= current_date - 364) as puzzles,
      (select q.quote from public.yearbook_quotes q where q.class_id = p_class and q.student_id = st.student_id) as quote
    from st
  )
  select json_build_object('className', c.name,
      'teacher', (select p.display_name from public.profiles p where p.id = c.teacher_id),
      'school', (select o.name from public.organizations o where o.id = c.org_id),
      'teacherView', public.is_class_teacher(p_class),
      'students', (select coalesce(json_agg(json_build_object('id', k.student_id, 'name', k.name, 'days', k.days, 'puzzles', k.puzzles, 'quote', k.quote,
                     'mine', k.student_id = (select auth.uid())) order by k.name), '[]'::json) from cards k),
      'totals', json_build_object('days', (select count(distinct a.day) from public.attendance a join st on st.ws = a.workspace_id where a.day >= current_date - 364),
                                  'minutes', (select coalesce(sum(k.minutes), 0) from cards k),
                                  'puzzles', (select coalesce(sum(k.puzzles), 0) from cards k),
                                  'handIns', (select count(*) from public.submissions s join public.assignments w on w.id = s.assignment_id join st on st.student_id = s.student_id
                                              where w.class_id = p_class and s.status in ('turned_in', 'returned'))))
  from c;
$$;

-- 📓 My errors: the student's own list, with how they fix each one
create or replace function public.my_errors() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('kind', j.kind, 'n', j.n, 'firstAt', j.first_at, 'lastAt', j.last_at, 'note', j.note) order by j.n desc), '[]'::json)
  from public.error_journal j where j.student_id = (select auth.uid());
$$;

create or replace function public.set_error_note(p_kind text, p_note text) returns void
language sql security definer set search_path = '' as $$
  update public.error_journal j set note = left(coalesce(p_note, ''), 500) where j.student_id = (select auth.uid()) and j.kind = p_kind;
$$;

-- 🔁 Practise a returned quiz: marks each answer, without showing the answer key
create or replace function public.quiz_practice(p_assignment uuid, p_answers jsonb) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_out jsonb := '{}';
  q jsonb;
begin
  if not exists (select 1 from public.submissions s where s.assignment_id = p_assignment and s.student_id = (select auth.uid()) and s.status = 'returned') then
    raise exception 'You can practise once your teacher has returned this quiz';
  end if;
  if jsonb_typeof(p_answers) <> 'object' then return '{}'; end if;
  for q in select * from jsonb_array_elements((select a.quiz from public.assignments a where a.id = p_assignment)) loop
    if p_answers ? (q ->> 'id') then
      v_out := v_out || jsonb_build_object(q ->> 'id', jsonb_build_object('got', public.quiz_score(p_assignment, jsonb_build_object(q ->> 'id', p_answers -> (q ->> 'id'))), 'max', coalesce((q ->> 'points')::numeric, 1)));
    end if;
  end loop;
  return v_out;
end $$;

create or replace function public.class_errors(p_class uuid, p_minutes int default 20) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('kind', g.kind, 'n', g.n, 'students', g.names) order by g.people desc, g.n desc), '[]'::json)
  from (select x.kind, count(*) as n, count(distinct x.student_id) as people,
               json_agg(distinct p.display_name) as names
        from public.error_events x join public.profiles p on p.id = x.student_id
        where x.class_id = p_class and public.is_class_teacher(p_class)
          and x.at > now() - make_interval(mins => least(greatest(p_minutes, 1), 240))
        group by x.kind) g;
$$;

-- 🙋 Peer helpers: students who have finished say they can help classmates (for 3 hours).
create table if not exists public.class_helpers (
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  topic text not null default '' check (char_length(topic) <= 60),
  since timestamptz not null default now(),
  primary key (class_id, student_id)
);
alter table public.class_helpers enable row level security;
drop policy if exists "class sees helpers" on public.class_helpers;
create policy "class sees helpers" on public.class_helpers for select to authenticated using (public.is_class_member(class_id));
drop policy if exists "students offer help" on public.class_helpers;
create policy "students offer help" on public.class_helpers for insert to authenticated
  with check (student_id = (select auth.uid()) and exists (select 1 from public.enrollments e where e.class_id = class_helpers.class_id and e.student_id = (select auth.uid()) and e.kind = 'student'));
drop policy if exists "students update their offer" on public.class_helpers;
create policy "students update their offer" on public.class_helpers for update to authenticated
  using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()));
drop policy if exists "students or teachers remove offers" on public.class_helpers;
create policy "students or teachers remove offers" on public.class_helpers for delete to authenticated
  using (student_id = (select auth.uid()) or public.is_class_teacher(class_id));
grant select, insert, update, delete on public.class_helpers to authenticated;
create or replace function public.list_helpers(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('studentId', x.student_id, 'name', p.display_name, 'topic', x.topic, 'since', x.since) order by x.since), '[]'::json)
  from public.class_helpers x join public.profiles p on p.id = x.student_id
  where x.class_id = p_class and public.is_class_member(p_class) and x.since > now() - interval '3 hours';
$$;
revoke all on function public.list_helpers(uuid) from public, anon;
grant execute on function public.list_helpers(uuid) to authenticated;

-- Equipment lent to students (robots, micro:bits, laptops).
create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid references public.profiles (id) on delete set null,
  item text not null check (char_length(item) between 1 and 120),
  note text not null default '' check (char_length(note) <= 300),
  out_at timestamptz not null default now(),
  due_at timestamptz,
  back_at timestamptz
);
create index if not exists loans_by_class on public.loans (class_id, out_at desc);
alter table public.loans enable row level security;
drop policy if exists "teachers manage loans" on public.loans;
create policy "teachers manage loans" on public.loans for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
drop policy if exists "students see their loans" on public.loans;
create policy "students see their loans" on public.loans for select to authenticated using (student_id = (select auth.uid()));
grant select, insert, update, delete on public.loans to authenticated;

-- End-of-term surveys: students answer once; teachers see totals and
-- comments without names.
create table if not exists public.surveys (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 20 and octet_length(questions::text) <= 20000),
  open boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists surveys_by_class on public.surveys (class_id, created_at desc);
alter table public.surveys enable row level security;
create table if not exists public.survey_answers (
  survey_id uuid not null references public.surveys (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 20000),
  created_at timestamptz not null default now(),
  primary key (survey_id, student_id)
);
alter table public.survey_answers enable row level security;

create or replace function public.save_survey(p_class uuid, p_id uuid, p_title text, p_questions jsonb, p_open boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only this class''s teachers can make surveys'; end if;
  if v_id is null then
    insert into public.surveys (class_id, title, questions, open) values (p_class, left(trim(p_title), 120), p_questions, coalesce(p_open, true)) returning id into v_id;
  else
    update public.surveys set title = left(trim(p_title), 120), questions = p_questions, open = coalesce(p_open, open) where id = v_id and class_id = p_class;
    if not found then raise exception 'Survey not found'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.delete_survey(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.surveys s where s.id = p_id and public.is_class_teacher(s.class_id);
  if not found then raise exception 'Survey not found'; end if;
end $$;

-- Teachers: every survey of the class with its results (no names).
create or replace function public.class_surveys(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', s.id, 'title', s.title, 'questions', s.questions, 'open', s.open, 'createdAt', s.created_at,
           'count', (select count(*) from public.survey_answers a where a.survey_id = s.id),
           'answers', (select coalesce(json_agg(a.answers order by md5(a.student_id::text || s.id::text)), '[]'::json) from public.survey_answers a where a.survey_id = s.id))
         order by s.created_at desc), '[]'::json)
  from public.surveys s where s.class_id = p_class and public.is_class_teacher(p_class);
$$;

-- Students: the open surveys of a class, and whether they have answered.
create or replace function public.open_surveys(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', s.id, 'title', s.title, 'questions', s.questions,
           'answered', exists (select 1 from public.survey_answers a where a.survey_id = s.id and a.student_id = (select auth.uid())))
         order by s.created_at desc), '[]'::json)
  from public.surveys s
  where s.class_id = p_class and s.open
    and exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = (select auth.uid()) and e.kind = 'student');
$$;

create or replace function public.answer_survey(p_survey uuid, p_answers jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.surveys;
begin
  select * into s from public.surveys where id = p_survey and open;
  if s.id is null or not exists (select 1 from public.enrollments e where e.class_id = s.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'This survey is closed';
  end if;
  insert into public.survey_answers (survey_id, student_id, answers) values (p_survey, (select auth.uid()), p_answers)
  on conflict (survey_id, student_id) do update set answers = excluded.answers, created_at = now();
end $$;

revoke all on function public.log_focus(uuid, timestamptz, int) from public, anon;
grant execute on function public.log_focus(uuid, timestamptz, int) to authenticated;
revoke all on function public.log_error(uuid, text) from public, anon;
grant execute on function public.log_error(uuid, text) to authenticated;
revoke all on function public.submit_robot_run(uuid, text, text, numeric, int, boolean, text, jsonb) from public, anon;
grant execute on function public.submit_robot_run(uuid, text, text, numeric, int, boolean, text, jsonb) to authenticated;
revoke all on function public.robot_board(uuid, text) from public, anon;
grant execute on function public.robot_board(uuid, text) to authenticated;
revoke all on function public.save_puzzle(uuid, uuid, text, text, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.save_puzzle(uuid, uuid, text, text, jsonb, jsonb, boolean) to authenticated;
revoke all on function public.delete_puzzle(uuid) from public, anon;
grant execute on function public.delete_puzzle(uuid) to authenticated;
revoke all on function public.class_puzzle_list(uuid) from public, anon;
grant execute on function public.class_puzzle_list(uuid) to authenticated;
revoke all on function public.puzzle_try(uuid, text) from public, anon;
grant execute on function public.puzzle_try(uuid, text) to authenticated;
revoke all on function public.report_bug(uuid, int, text) from public, anon;
grant execute on function public.report_bug(uuid, int, text) to authenticated;
revoke all on function public.puzzle_board(uuid) from public, anon;
grant execute on function public.puzzle_board(uuid) to authenticated;
revoke all on function public.set_my_name(text) from public, anon;
grant execute on function public.set_my_name(text) to authenticated;
revoke all on function public.request_extension(uuid, int, text) from public, anon;
grant execute on function public.request_extension(uuid, int, text) to authenticated;
revoke all on function public.my_extension(uuid) from public, anon;
grant execute on function public.my_extension(uuid) to authenticated;
revoke all on function public.class_extension_requests(uuid) from public, anon;
grant execute on function public.class_extension_requests(uuid) to authenticated;
revoke all on function public.decide_extension(uuid, boolean, int, text) from public, anon;
grant execute on function public.decide_extension(uuid, boolean, int, text) to authenticated;
revoke all on function public.rubric_bank_list() from public, anon;
grant execute on function public.rubric_bank_list() to authenticated;
revoke all on function public.save_rubric(text, jsonb, boolean, uuid) from public, anon;
grant execute on function public.save_rubric(text, jsonb, boolean, uuid) to authenticated;
revoke all on function public.delete_rubric(uuid) from public, anon;
grant execute on function public.delete_rubric(uuid) to authenticated;
revoke all on function public.quiz_answers(uuid) from public, anon;
grant execute on function public.quiz_answers(uuid) to authenticated;
revoke all on function public.set_second_mark_sample(uuid, uuid[]) from public, anon;
grant execute on function public.set_second_mark_sample(uuid, uuid[]) to authenticated;
revoke all on function public.save_second_mark(uuid, uuid, numeric, jsonb, text) from public, anon;
grant execute on function public.save_second_mark(uuid, uuid, numeric, jsonb, text) to authenticated;
revoke all on function public.second_marks_list(uuid) from public, anon;
grant execute on function public.second_marks_list(uuid) to authenticated;
revoke all on function public.save_lesson_log(uuid, text, text, jsonb) from public, anon;
grant execute on function public.save_lesson_log(uuid, text, text, jsonb) to authenticated;
revoke all on function public.class_lesson_logs(uuid) from public, anon;
grant execute on function public.class_lesson_logs(uuid) to authenticated;
revoke all on function public.delete_lesson_log(uuid) from public, anon;
grant execute on function public.delete_lesson_log(uuid) to authenticated;
revoke all on function public.move_students(uuid, uuid) from public, anon;
grant execute on function public.move_students(uuid, uuid) to authenticated;
revoke all on function public.org_departments(uuid) from public, anon;
grant execute on function public.org_departments(uuid) to authenticated;
revoke all on function public.save_department(uuid, uuid, text, uuid[], uuid[]) from public, anon;
grant execute on function public.save_department(uuid, uuid, text, uuid[], uuid[]) to authenticated;
revoke all on function public.delete_department(uuid) from public, anon;
grant execute on function public.delete_department(uuid) to authenticated;
revoke all on function public.department_page(uuid) from public, anon;
grant execute on function public.department_page(uuid) to authenticated;
revoke all on function public.add_department_link(uuid, text, text) from public, anon;
grant execute on function public.add_department_link(uuid, text, text) to authenticated;
revoke all on function public.delete_department_link(uuid) from public, anon;
grant execute on function public.delete_department_link(uuid) to authenticated;
revoke all on function public.post_staff_notice(uuid, text, text, boolean) from public, anon;
grant execute on function public.post_staff_notice(uuid, text, text, boolean) to authenticated;
revoke all on function public.delete_staff_notice(uuid) from public, anon;
grant execute on function public.delete_staff_notice(uuid) to authenticated;
revoke all on function public.my_staff_notices(uuid) from public, anon;
grant execute on function public.my_staff_notices(uuid) to authenticated;
revoke all on function public.mark_notice_read(uuid) from public, anon;
grant execute on function public.mark_notice_read(uuid) to authenticated;
revoke all on function public.notice_readers(uuid) from public, anon;
grant execute on function public.notice_readers(uuid) to authenticated;
revoke all on function public.org_sign_in_activity(uuid) from public, anon;
grant execute on function public.org_sign_in_activity(uuid) to authenticated;
revoke all on function public.require_password_change(uuid) from public, anon;
grant execute on function public.require_password_change(uuid) to authenticated;
revoke all on function public.org_storage(uuid) from public, anon;
grant execute on function public.org_storage(uuid) to authenticated;
revoke all on function public.admin_delete_file(uuid, text) from public, anon;
grant execute on function public.admin_delete_file(uuid, text) to authenticated;
revoke all on function public.cc_in_department(uuid) from public, anon, authenticated;
revoke all on function public.cc_sign_ins(uuid, int) from public, anon, authenticated;
revoke all on function public.cc_sign_in_places(uuid, int) from public, anon, authenticated;
revoke all on function public.note_failed_sign_in(text) from public;
grant execute on function public.note_failed_sign_in(text) to anon, authenticated;
revoke all on function public.set_my_avatar(text) from public, anon;
grant execute on function public.set_my_avatar(text) to authenticated;
revoke all on function public.save_voice_feedback(uuid, uuid, text, int) from public, anon;
grant execute on function public.save_voice_feedback(uuid, uuid, text, int) to authenticated;
revoke all on function public.delete_voice_feedback(uuid, uuid) from public, anon;
grant execute on function public.delete_voice_feedback(uuid, uuid) to authenticated;
revoke all on function public.get_voice_feedback(uuid, uuid) from public, anon;
grant execute on function public.get_voice_feedback(uuid, uuid) to authenticated;
revoke all on function public.write_student_question(uuid, text, text, jsonb, text) from public, anon;
grant execute on function public.write_student_question(uuid, text, text, jsonb, text) to authenticated;
revoke all on function public.class_student_questions(uuid) from public, anon;
grant execute on function public.class_student_questions(uuid) to authenticated;
revoke all on function public.review_student_question(uuid, boolean, text) from public, anon;
grant execute on function public.review_student_question(uuid, boolean, text) to authenticated;
revoke all on function public.delete_student_question(uuid) from public, anon;
grant execute on function public.delete_student_question(uuid) to authenticated;
revoke all on function public.try_student_question(uuid, text) from public, anon;
grant execute on function public.try_student_question(uuid, text) to authenticated;
revoke all on function public.my_review_cards() from public, anon;
grant execute on function public.my_review_cards() to authenticated;
revoke all on function public.save_review_card(uuid, text, int, date) from public, anon;
grant execute on function public.save_review_card(uuid, text, int, date) to authenticated;
revoke all on function public.class_word_list(uuid) from public, anon;
grant execute on function public.class_word_list(uuid) to authenticated;
revoke all on function public.save_class_words(uuid, jsonb) from public, anon;
grant execute on function public.save_class_words(uuid, jsonb) to authenticated;
revoke all on function public.delete_class_word(uuid) from public, anon;
grant execute on function public.delete_class_word(uuid) to authenticated;
revoke all on function public.stage_done(uuid, int, text) from public, anon;
grant execute on function public.stage_done(uuid, int, text) to authenticated;
revoke all on function public.stage_undo(uuid, int) from public, anon;
grant execute on function public.stage_undo(uuid, int) to authenticated;
revoke all on function public.project_stage_list(uuid) from public, anon;
grant execute on function public.project_stage_list(uuid) to authenticated;
revoke all on function public.stage_feedback(uuid, uuid, int, text, boolean) from public, anon;
grant execute on function public.stage_feedback(uuid, uuid, int, text, boolean) to authenticated;
revoke all on function public.board_team_ok(uuid) from public, anon;
grant execute on function public.board_team_ok(uuid) to authenticated;
revoke all on function public.board_list(uuid) from public, anon;
grant execute on function public.board_list(uuid) to authenticated;
revoke all on function public.board_save(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.board_save(uuid, uuid, text, jsonb) to authenticated;
revoke all on function public.board_delete(uuid) from public, anon;
grant execute on function public.board_delete(uuid) to authenticated;
revoke all on function public.board_card_list(uuid) from public, anon;
grant execute on function public.board_card_list(uuid) to authenticated;
revoke all on function public.board_card_save(uuid, jsonb) from public, anon;
grant execute on function public.board_card_save(uuid, jsonb) to authenticated;
revoke all on function public.board_card_delete(uuid) from public, anon;
grant execute on function public.board_card_delete(uuid) to authenticated;
revoke all on function public.booking_add(uuid, text, timestamptz[], int, text, text) from public, anon;
grant execute on function public.booking_add(uuid, text, timestamptz[], int, text, text) to authenticated;
revoke all on function public.booking_delete(uuid[]) from public, anon;
grant execute on function public.booking_delete(uuid[]) to authenticated;
revoke all on function public.booking_list(uuid) from public, anon;
grant execute on function public.booking_list(uuid) to authenticated;
revoke all on function public.booking_book(uuid, text) from public, anon;
grant execute on function public.booking_book(uuid, text) to authenticated;
revoke all on function public.booking_cancel(uuid) from public, anon;
grant execute on function public.booking_cancel(uuid) to authenticated;
revoke all on function public.family_booking_list(text) from public;
grant execute on function public.family_booking_list(text) to anon, authenticated;
revoke all on function public.family_book(text, uuid, text, text) from public;
grant execute on function public.family_book(text, uuid, text, text) to anon, authenticated;
revoke all on function public.family_cancel(text, uuid) from public;
grant execute on function public.family_cancel(text, uuid) to anon, authenticated;
revoke all on function public.robot_maps(uuid) from public, anon;
grant execute on function public.robot_maps(uuid) to authenticated;
revoke all on function public.tournament_save(uuid, uuid, text, text, text, jsonb, timestamptz) from public, anon;
grant execute on function public.tournament_save(uuid, uuid, text, text, text, jsonb, timestamptz) to authenticated;
revoke all on function public.tournament_close(uuid, boolean) from public, anon;
grant execute on function public.tournament_close(uuid, boolean) to authenticated;
revoke all on function public.tournament_delete(uuid) from public, anon;
grant execute on function public.tournament_delete(uuid) to authenticated;
revoke all on function public.tournament_list(uuid) from public, anon;
grant execute on function public.tournament_list(uuid) to authenticated;
revoke all on function public.tournament_get(uuid) from public, anon;
grant execute on function public.tournament_get(uuid) to authenticated;
revoke all on function public.flash_set_list(uuid) from public, anon;
grant execute on function public.flash_set_list(uuid) to authenticated;
revoke all on function public.flash_set_save(uuid, uuid, text, jsonb, boolean) from public, anon;
grant execute on function public.flash_set_save(uuid, uuid, text, jsonb, boolean) to authenticated;
revoke all on function public.flash_set_delete(uuid) from public, anon;
grant execute on function public.flash_set_delete(uuid) to authenticated;
revoke all on function public.flash_progress_save(uuid, jsonb) from public, anon;
grant execute on function public.flash_progress_save(uuid, jsonb) to authenticated;
revoke all on function public.flash_set_progress(uuid) from public, anon;
grant execute on function public.flash_set_progress(uuid) to authenticated;
revoke all on function public.targets_get(uuid) from public, anon;
grant execute on function public.targets_get(uuid) to authenticated;
revoke all on function public.targets_save(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.targets_save(uuid, jsonb, jsonb) to authenticated;
revoke all on function public.reward_list(uuid) from public, anon;
grant execute on function public.reward_list(uuid) to authenticated;
revoke all on function public.reward_save(uuid, uuid, text, int, text) from public, anon;
grant execute on function public.reward_save(uuid, uuid, text, int, text) to authenticated;
revoke all on function public.reward_add(uuid, int, text) from public, anon;
grant execute on function public.reward_add(uuid, int, text) to authenticated;
revoke all on function public.reward_delete(uuid) from public, anon;
grant execute on function public.reward_delete(uuid) to authenticated;
revoke all on function public.ptm_create(uuid, text, timestamptz[], int, text, uuid[]) from public, anon;
grant execute on function public.ptm_create(uuid, text, timestamptz[], int, text, uuid[]) to authenticated;
revoke all on function public.ptm_list(uuid) from public, anon;
grant execute on function public.ptm_list(uuid) to authenticated;
revoke all on function public.ptm_schedule(uuid) from public, anon;
grant execute on function public.ptm_schedule(uuid) to authenticated;
revoke all on function public.ptm_delete(uuid) from public, anon;
grant execute on function public.ptm_delete(uuid) to authenticated;
revoke all on function public.puzzle_mine(date, date) from public, anon;
grant execute on function public.puzzle_mine(date, date) to authenticated;
revoke all on function public.puzzle_solve(date, int, int) from public, anon;
grant execute on function public.puzzle_solve(date, int, int) to authenticated;
revoke all on function public.puzzle_board(uuid, date) from public, anon;
grant execute on function public.puzzle_board(uuid, date) to authenticated;
revoke all on function public.my_activity_days(int) from public, anon;
grant execute on function public.my_activity_days(int) to authenticated;
revoke all on function public.ptm_link(uuid, boolean) from public, anon;
grant execute on function public.ptm_link(uuid, boolean) to authenticated;
revoke all on function public.ptm_link_class(text) from public, anon, authenticated;
revoke all on function public.ptm_public(text) from public;
grant execute on function public.ptm_public(text) to anon, authenticated;
revoke all on function public.ptm_public_book(text, uuid, text, text, text) from public;
grant execute on function public.ptm_public_book(text, uuid, text, text, text) to anon, authenticated;
revoke all on function public.ptm_public_cancel(text, uuid, text) from public;
grant execute on function public.ptm_public_cancel(text, uuid, text) to anon, authenticated;
revoke all on function public.compare_classes(uuid[]) from public, anon;
grant execute on function public.compare_classes(uuid[]) to authenticated;
revoke all on function public.quiz_game_save(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.quiz_game_save(uuid, uuid, text, jsonb) to authenticated;
revoke all on function public.quiz_game_list(uuid) from public, anon;
grant execute on function public.quiz_game_list(uuid) to authenticated;
revoke all on function public.quiz_game_delete(uuid) from public, anon;
grant execute on function public.quiz_game_delete(uuid) to authenticated;
revoke all on function public.quiz_game_step(uuid, text) from public, anon;
grant execute on function public.quiz_game_step(uuid, text) to authenticated;
revoke all on function public.quiz_game_answer(uuid, int, int) from public, anon;
grant execute on function public.quiz_game_answer(uuid, int, int) to authenticated;
revoke all on function public.quiz_game_state(uuid, uuid) from public, anon;
grant execute on function public.quiz_game_state(uuid, uuid) to authenticated;
revoke all on function public.yearbook_quote(uuid, text) from public, anon;
grant execute on function public.yearbook_quote(uuid, text) to authenticated;
revoke all on function public.yearbook_clear(uuid, uuid) from public, anon;
grant execute on function public.yearbook_clear(uuid, uuid) to authenticated;
revoke all on function public.yearbook(uuid) from public, anon;
grant execute on function public.yearbook(uuid) to authenticated;
revoke all on function public.my_snippet_list() from public, anon;
grant execute on function public.my_snippet_list() to authenticated;
revoke all on function public.save_my_snippet(text, text, text) from public, anon;
grant execute on function public.save_my_snippet(text, text, text) to authenticated;
revoke all on function public.delete_my_snippet(uuid) from public, anon;
grant execute on function public.delete_my_snippet(uuid) to authenticated;
revoke all on function public.my_errors() from public, anon;
grant execute on function public.my_errors() to authenticated;
revoke all on function public.set_error_note(text, text) from public, anon;
grant execute on function public.set_error_note(text, text) to authenticated;
revoke all on function public.quiz_practice(uuid, jsonb) from public, anon;
grant execute on function public.quiz_practice(uuid, jsonb) to authenticated;
revoke all on function public.class_errors(uuid, int) from public, anon;
grant execute on function public.class_errors(uuid, int) to authenticated;
revoke all on function public.focus_log(uuid, int) from public, anon;
grant execute on function public.focus_log(uuid, int) to authenticated;
revoke all on function public.save_survey(uuid, uuid, text, jsonb, boolean) from public, anon;
grant execute on function public.save_survey(uuid, uuid, text, jsonb, boolean) to authenticated;
revoke all on function public.delete_survey(uuid) from public, anon;
grant execute on function public.delete_survey(uuid) to authenticated;
revoke all on function public.class_surveys(uuid) from public, anon;
grant execute on function public.class_surveys(uuid) to authenticated;
revoke all on function public.open_surveys(uuid) from public, anon;
grant execute on function public.open_surveys(uuid) to authenticated;
revoke all on function public.answer_survey(uuid, jsonb) from public, anon;
grant execute on function public.answer_survey(uuid, jsonb) to authenticated;


-- ---------------------------------------------------------- class stream --
-- Comments under posts, answers to question posts, and private comments
-- between a student and the class's teachers on an assignment.
create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.announcements (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_by_post on public.post_comments (post_id, created_at);
alter table public.post_comments enable row level security;

create table if not exists public.question_answers (
  post_id uuid not null references public.announcements (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  answer text not null check (char_length(answer) between 1 and 1000),
  created_at timestamptz not null default now(),
  primary key (post_id, student_id)
);
alter table public.question_answers enable row level security;

create table if not exists public.private_comments (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists private_comments_by_thread on public.private_comments (assignment_id, student_id, created_at);
alter table public.private_comments enable row level security;

-- May this student write in the stream? ('post' or 'comment')
create or replace function public.cc_stream_can(p_class uuid, p_what text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_class_teacher(p_class) or exists (
    select 1 from public.enrollments e join public.classes c on c.id = e.class_id
    where e.class_id = p_class and e.student_id = (select auth.uid()) and e.kind = 'student' and not e.stream_muted
      and (c.stream_mode = 'post' or (p_what = 'comment' and c.stream_mode = 'comment')));
$$;

create or replace function public.cc_stream_busy() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.post_comments x where x.author_id = (select auth.uid()) and x.created_at > now() - interval '1 hour')
       + (select count(*) from public.announcements a where a.author_id = (select auth.uid()) and a.by_student and a.created_at > now() - interval '1 hour') >= 60;
$$;

create or replace function public.stream_list(p_class uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'mode', (select c.stream_mode from public.classes c where c.id = p_class),
    'muted', coalesce((select e.stream_muted from public.enrollments e where e.class_id = p_class and e.student_id = (select auth.uid()) and e.kind = 'student'), false),
    'posts', coalesce((select json_agg(json_build_object(
        'id', a.id, 'body', a.body, 'createdAt', a.created_at, 'pinned', a.pinned, 'publishAt', a.publish_at,
        'kind', a.kind, 'question', a.question, 'byStudent', a.by_student, 'authorId', a.author_id,
        'authorName', coalesce(p.display_name, 'Teacher'),
        'comments', coalesce((select json_agg(json_build_object('id', x.id, 'body', x.body, 'createdAt', x.created_at, 'authorId', x.author_id,
                     'authorName', coalesce(q.display_name, ''), 'teacher', exists (select 1 from public.classes c2 where c2.id = p_class and c2.teacher_id = x.author_id) or exists (select 1 from public.enrollments e2 where e2.class_id = p_class and e2.student_id = x.author_id and e2.kind = 'teacher'))
                     order by x.created_at)
                   from public.post_comments x left join public.profiles q on q.id = x.author_id where x.post_id = a.id), '[]'::json),
        'myAnswer', (select qa.answer from public.question_answers qa where qa.post_id = a.id and qa.student_id = (select auth.uid())),
        'answers', case when a.kind = 'question' and (public.is_class_teacher(p_class)
                          or (coalesce((a.question ->> 'showAnswers')::boolean, false) and exists (select 1 from public.question_answers qa where qa.post_id = a.id and qa.student_id = (select auth.uid()))))
                   then coalesce((select json_agg(json_build_object('name', r.display_name, 'answer', qa.answer, 'createdAt', qa.created_at) order by qa.created_at)
                                  from public.question_answers qa join public.profiles r on r.id = qa.student_id where qa.post_id = a.id), '[]'::json) end)
        order by a.pinned desc, coalesce(a.publish_at, a.created_at) desc)
      from (select * from public.announcements x where x.class_id = p_class
              and (x.publish_at is null or x.publish_at <= now() or public.is_class_teacher(p_class))
            order by x.pinned desc, coalesce(x.publish_at, x.created_at) desc limit 100) a
      left join public.profiles p on p.id = a.author_id), '[]'::json))
  where public.is_class_member(p_class);
$$;

create or replace function public.stream_post(p_class uuid, p_body text, p_kind text default 'note', p_question jsonb default null, p_publish_at timestamptz default null, p_pinned boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_teacher boolean := public.is_class_teacher(p_class); v_id uuid;
begin
  if not public.cc_stream_can(p_class, 'post') then raise exception 'Only your teacher can post in this class'; end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 2000 then raise exception 'A post must be 1 to 2000 characters'; end if;
  if not v_teacher and public.cc_stream_busy() then raise exception 'You have posted a lot. Try again later.'; end if;
  if coalesce(p_kind, 'note') = 'question' and not v_teacher then raise exception 'Only teachers can ask question posts'; end if;
  insert into public.announcements (class_id, author_id, body, kind, question, publish_at, pinned, by_student)
  values (p_class, (select auth.uid()), btrim(p_body), coalesce(p_kind, 'note'), case when p_kind = 'question' then p_question end,
          case when v_teacher then p_publish_at end, v_teacher and coalesce(p_pinned, false), not v_teacher)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.stream_delete(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.announcements a where a.id = p_post
    and (public.is_class_teacher(a.class_id) or (a.by_student and a.author_id = (select auth.uid())));
end $$;

create or replace function public.stream_pin(p_post uuid, p_pinned boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.announcements a set pinned = coalesce(p_pinned, false) where a.id = p_post and public.is_class_teacher(a.class_id);
end $$;

create or replace function public.stream_comment(p_post uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_class uuid; v_id uuid;
begin
  select a.class_id into v_class from public.announcements a where a.id = p_post and (a.publish_at is null or a.publish_at <= now() or public.is_class_teacher(a.class_id));
  if v_class is null or not public.is_class_member(v_class) then raise exception 'Post not found'; end if;
  if not public.cc_stream_can(v_class, 'comment') then raise exception 'Comments are turned off for you in this class'; end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 1000 then raise exception 'A comment must be 1 to 1000 characters'; end if;
  if not public.is_class_teacher(v_class) and public.cc_stream_busy() then raise exception 'You have written a lot. Try again later.'; end if;
  insert into public.post_comments (post_id, author_id, body) values (p_post, (select auth.uid()), btrim(p_body)) returning id into v_id;
  return v_id;
end $$;

create or replace function public.stream_delete_comment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.post_comments x using public.announcements a
  where x.id = p_id and a.id = x.post_id and (x.author_id = (select auth.uid()) or public.is_class_teacher(a.class_id));
end $$;

create or replace function public.stream_answer(p_post uuid, p_answer text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_class uuid;
begin
  select a.class_id into v_class from public.announcements a where a.id = p_post and a.kind = 'question' and (a.publish_at is null or a.publish_at <= now());
  if v_class is null or not exists (select 1 from public.enrollments e where e.class_id = v_class and e.student_id = (select auth.uid()) and e.kind = 'student') then raise exception 'Question not found'; end if;
  if char_length(btrim(coalesce(p_answer, ''))) not between 1 and 1000 then raise exception 'Write an answer of up to 1000 characters'; end if;
  insert into public.question_answers (post_id, student_id, answer) values (p_post, (select auth.uid()), btrim(p_answer))
  on conflict (post_id, student_id) do update set answer = excluded.answer, created_at = now();
end $$;

create or replace function public.stream_settings(p_class uuid, p_mode text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if p_mode not in ('post', 'comment', 'none') then raise exception 'Unknown setting'; end if;
  update public.classes c set stream_mode = p_mode where c.id = p_class;
end $$;

create or replace function public.stream_mute(p_class uuid, p_student uuid, p_muted boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  update public.enrollments e set stream_muted = coalesce(p_muted, false) where e.class_id = p_class and e.student_id = p_student and e.kind = 'student';
end $$;

-- Private comments: a student and the class's teachers, about one assignment.
create or replace function public.private_thread(p_assignment uuid, p_student uuid default null) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', x.id, 'body', x.body, 'createdAt', x.created_at, 'authorName', coalesce(p.display_name, ''), 'mine', x.author_id = (select auth.uid())) order by x.created_at), '[]'::json)
  from public.private_comments x join public.assignments a on a.id = x.assignment_id left join public.profiles p on p.id = x.author_id
  where x.assignment_id = p_assignment
    and ((public.is_class_teacher(a.class_id) and x.student_id = p_student)
      or (x.student_id = (select auth.uid()) and coalesce(p_student, x.student_id) = x.student_id));
$$;

create or replace function public.private_comment(p_assignment uuid, p_body text, p_student uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_a public.assignments; v_student uuid; v_id uuid;
begin
  select * into v_a from public.assignments a where a.id = p_assignment;
  if not found then raise exception 'Assignment not found'; end if;
  if public.is_class_teacher(v_a.class_id) then
    v_student := p_student;
    if not exists (select 1 from public.enrollments e where e.class_id = v_a.class_id and e.student_id = v_student and e.kind = 'student') then raise exception 'Student not found'; end if;
  else
    v_student := (select auth.uid());
    if not public.cc_open(v_a.published, v_a.settings) or not public.cc_for(v_a.assignees, v_student) or not exists (select 1 from public.enrollments e where e.class_id = v_a.class_id and e.student_id = v_student and e.kind = 'student') then raise exception 'Assignment not found'; end if;
    if (select count(*) from public.private_comments x where x.author_id = v_student and x.created_at > now() - interval '1 hour') >= 30 then raise exception 'You have written a lot. Try again later.'; end if;
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 1000 then raise exception 'A comment must be 1 to 1000 characters'; end if;
  insert into public.private_comments (assignment_id, student_id, author_id, body) values (p_assignment, v_student, (select auth.uid()), btrim(p_body)) returning id into v_id;
  return v_id;
end $$;

revoke all on function public.cc_stream_can(uuid, text) from public, anon;
revoke all on function public.cc_stream_busy() from public, anon;
revoke all on function public.stream_list(uuid) from public, anon;
revoke all on function public.stream_post(uuid, text, text, jsonb, timestamptz, boolean) from public, anon;
revoke all on function public.stream_delete(uuid) from public, anon;
revoke all on function public.stream_pin(uuid, boolean) from public, anon;
revoke all on function public.stream_comment(uuid, text) from public, anon;
revoke all on function public.stream_delete_comment(uuid) from public, anon;
revoke all on function public.stream_answer(uuid, text) from public, anon;
revoke all on function public.stream_settings(uuid, text) from public, anon;
revoke all on function public.stream_mute(uuid, uuid, boolean) from public, anon;
revoke all on function public.private_thread(uuid, uuid) from public, anon;
revoke all on function public.private_comment(uuid, text, uuid) from public, anon;
grant execute on function public.stream_list(uuid) to authenticated;
grant execute on function public.stream_post(uuid, text, text, jsonb, timestamptz, boolean) to authenticated;
grant execute on function public.stream_delete(uuid) to authenticated;
grant execute on function public.stream_pin(uuid, boolean) to authenticated;
grant execute on function public.stream_comment(uuid, text) to authenticated;
grant execute on function public.stream_delete_comment(uuid) to authenticated;
grant execute on function public.stream_answer(uuid, text) to authenticated;
grant execute on function public.stream_settings(uuid, text) to authenticated;
grant execute on function public.stream_mute(uuid, uuid, boolean) to authenticated;
grant execute on function public.private_thread(uuid, uuid) to authenticated;
grant execute on function public.private_comment(uuid, text, uuid) to authenticated;

-- ---------------------------------------------------------------- classwork --
-- Topics in order, and where each assignment sits: p_order is [{ id, topic, position }].
create or replace function public.set_classwork(p_class uuid, p_topics jsonb, p_order jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_t jsonb;
  v_x jsonb;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class teacher can change this'; end if;
  if jsonb_typeof(coalesce(p_topics, '[]')) <> 'array' or jsonb_typeof(coalesce(p_order, '[]')) <> 'array' then raise exception 'Bad order'; end if;
  select coalesce(jsonb_agg(distinct_t.t order by distinct_t.i), '[]') into v_t
    from (select btrim(x #>> '{}') t, min(i) i from jsonb_array_elements(coalesce(p_topics, '[]')) with ordinality as e(x, i)
          where jsonb_typeof(x) = 'string' and char_length(btrim(x #>> '{}')) between 1 and 60 group by btrim(x #>> '{}')) distinct_t;
  update public.classes c set topics = v_t where c.id = p_class;
  for v_x in select * from jsonb_array_elements(coalesce(p_order, '[]')) loop
    update public.assignments a
       set topic = nullif(btrim(coalesce(v_x ->> 'topic', '')), ''),
           position = coalesce((v_x ->> 'position')::double precision, a.position)
     where a.id = (v_x ->> 'id')::uuid and a.class_id = p_class;
  end loop;
end $$;

create or replace function public.class_topics(p_class uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select c.topics from public.classes c where c.id = p_class and (public.is_class_teacher(p_class) or public.is_class_member(p_class));
$$;

-- A fresh join code, or turn joining off and on.
create or replace function public.reset_join_code(p_class uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
  v_abc text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class teacher can change this'; end if;
  loop
    select string_agg(substr(v_abc, 1 + (get_byte(b, i) % 31), 1), '') into v_code
      from (select extensions.gen_random_bytes(8) as b) r, generate_series(0, 7) i;
    exit when not exists (select 1 from public.classes c where c.join_code = v_code);
  end loop;
  update public.classes c set join_code = v_code where c.id = p_class;
  return v_code;
end $$;

create or replace function public.set_join_open(p_class uuid, p_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class teacher can change this'; end if;
  update public.classes c set join_open = coalesce(p_open, true) where c.id = p_class;
end $$;

revoke all on function public.cc_for(uuid[], uuid) from public, anon;
grant execute on function public.cc_for(uuid[], uuid) to authenticated;
revoke all on function public.set_classwork(uuid, jsonb, jsonb) from public, anon;
revoke all on function public.class_topics(uuid) from public, anon;
revoke all on function public.reset_join_code(uuid) from public, anon;
revoke all on function public.set_join_open(uuid, boolean) from public, anon;
grant execute on function public.set_classwork(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.class_topics(uuid) to authenticated;
grant execute on function public.reset_join_code(uuid) to authenticated;
grant execute on function public.set_join_open(uuid, boolean) to authenticated;

-- ------------------------------------------------------------------ grading --
-- Categories with weights, grading periods, and whether students see their overall grade.
create or replace function public.set_grading(p_class uuid, p_grading jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_sum numeric;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class teacher can change this'; end if;
  if jsonb_typeof(p_grading) <> 'object' or octet_length(p_grading::text) > 8000 then raise exception 'Bad grading settings'; end if;
  if jsonb_typeof(coalesce(p_grading -> 'categories', '[]')) <> 'array' or jsonb_array_length(coalesce(p_grading -> 'categories', '[]')) > 12
     or jsonb_typeof(coalesce(p_grading -> 'periods', '[]')) <> 'array' or jsonb_array_length(coalesce(p_grading -> 'periods', '[]')) > 8 then
    raise exception 'Up to 12 categories and 8 grading periods';
  end if;
  select coalesce(sum((x ->> 'weight')::numeric), 0) into v_sum from jsonb_array_elements(coalesce(p_grading -> 'categories', '[]')) x;
  if v_sum > 100 then raise exception 'The category weights add up to more than 100%%'; end if;
  update public.classes c set grading = p_grading where c.id = p_class;
end $$;

create or replace function public.class_grading(p_class uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select c.grading from public.classes c where c.id = p_class and (public.is_class_teacher(p_class) or public.is_class_member(p_class));
$$;

revoke all on function public.set_grading(uuid, jsonb) from public, anon;
revoke all on function public.class_grading(uuid) from public, anon;
grant execute on function public.set_grading(uuid, jsonb) to authenticated;
grant execute on function public.class_grading(uuid) to authenticated;

-- ------------------------------------------------------- video call link --
create or replace function public.set_meet_link(p_class uuid, p_link text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v text := nullif(btrim(coalesce(p_link, '')), '');
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class teacher can change this'; end if;
  if v is not null and v !~ '^https://[^\s<>"]{4,400}$' then raise exception 'The link must start with https://'; end if;
  update public.classes c set meet_link = v where c.id = p_class;
end $$;
revoke all on function public.set_meet_link(uuid, text) from public, anon;
grant execute on function public.set_meet_link(uuid, text) to authenticated;

-- ------------------------------------------------------ class backdrop --
create or replace function public.set_class_backdrop(p_class uuid, p_backdrop text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v text := nullif(btrim(coalesce(p_backdrop, '')), '');
begin
  if not public.is_class_teacher(p_class) then raise exception 'Only the class teacher can change this'; end if;
  if v is not null and v !~ '^[a-z]{2,20}$' then raise exception 'Pick one of the backdrops'; end if;
  update public.classes c set backdrop = v where c.id = p_class;
end $$;
revoke all on function public.set_class_backdrop(uuid, text) from public, anon;
grant execute on function public.set_class_backdrop(uuid, text) to authenticated;

-- --------------------------------------------------------------- drafts --
-- Students save work in progress (written answers, drawings...) without handing it in.
create or replace function public.save_draft(p_assignment uuid, p_files jsonb default '[]', p_answers jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.assignments;
begin
  select * into v_a from public.assignments a where a.id = p_assignment and public.cc_open(a.published, a.settings) and public.cc_for(a.assignees, (select auth.uid()));
  if not found or not exists (select 1 from public.enrollments e where e.class_id = v_a.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Assignment not found';
  end if;
  if jsonb_typeof(coalesce(p_files, '[]')) <> 'array' or jsonb_typeof(coalesce(p_answers, '{}')) <> 'object' then raise exception 'Bad draft'; end if;
  insert into public.submissions as s (assignment_id, class_id, student_id, status, files, answers)
  values (p_assignment, v_a.class_id, (select auth.uid()), 'working', coalesce(p_files, '[]'), coalesce(p_answers, '{}'))
  on conflict (assignment_id, student_id) do update
    set files = excluded.files, answers = excluded.answers
    where s.status = 'working';
end $$;
revoke all on function public.save_draft(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_draft(uuid, jsonb, jsonb) to authenticated;

-- An earlier v35 draft had general flashcards; they were taken out. Revision flashcards for
-- coding words and quiz questions came back later as flash_set_* (above): these drops only remove the old ones.
drop function if exists public.flash_sets(uuid);
drop function if exists public.flash_save_set(uuid, uuid, text, jsonb, boolean);
drop function if exists public.flash_delete_set(uuid);
drop function if exists public.flash_save_progress(uuid, jsonb);
drop function if exists public.flash_class_progress(uuid);
drop table if exists public.flashcard_progress;
drop table if exists public.flashcard_sets;

-- ------------------------------------------------- v35: guest trial accounts --
-- An admin makes a guest account (a word to sign in with, and a password) so
-- someone can try ClassCode. It stops working when guest_until passes: the
-- account and everything it made are deleted. Only the admin-users function
-- (service role) sets guest_until; people cannot change their own.
alter table public.profiles add column if not exists guest_until timestamptz;

-- Deletes guest accounts whose time is up. Safe for anyone to call (it only
-- removes expired guests); the sign-in page calls it before signing in.
create or replace function public.purge_expired_guests() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
begin
  with gone as (
    delete from auth.users u where u.id in (select p.id from public.profiles p where p.guest_until is not null and p.guest_until < now())
    returning 1)
  select count(*) into v_n from gone;
  return v_n;
end $$;

-- Admins: the guest accounts in their school or CCA (owners: all).
create or replace function public.admin_list_guests() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only admins can see this'; end if;
  return (
    select coalesce(json_agg(json_build_object('id', p.id, 'displayName', p.display_name, 'role', p.role,
             'name', split_part(u.email, '@', 1), 'guestUntil', p.guest_until, 'lastSignIn', u.last_sign_in_at,
             'classCount', (select count(*) from public.classes c where c.teacher_id = p.id))
           order by p.guest_until), '[]'::json)
    from public.profiles p join auth.users u on u.id = p.id
    where p.guest_until is not null and (public.is_owner() or public.can_admin_org(p.org_id)));
end $$;

-- Signed in: when my guest trial ends (null for normal accounts).
create or replace function public.my_guest_until() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select p.guest_until from public.profiles p where p.id = (select auth.uid());
$$;

revoke all on function public.purge_expired_guests() from public;
revoke all on function public.admin_list_guests() from public, anon;
revoke all on function public.my_guest_until() from public, anon;
grant execute on function public.purge_expired_guests() to anon, authenticated;
grant execute on function public.admin_list_guests() to authenticated;
grant execute on function public.my_guest_until() to authenticated;

-- ----------------------------------------- v35: whole-workspace code replay --
-- Every kept version of every file, plus the files as they are now, in time
-- order, for a teacher to scrub through. The analysis is done here on the
-- server: how many characters each step added, and flags for a likely paste
-- (text arriving faster than about 3 characters a second, 200 or more at once)
-- and pauses of 10 minutes or more.
create or replace function public.workspace_timeline(p_ws uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_steps json;
begin
  if public.workspace_role(p_ws) is distinct from 'teacher' then raise exception 'Workspace not found'; end if;
  with snaps as (
    select v.path, v.content, v.deleted, v.saved_at as at from public.file_versions v where v.workspace_id = p_ws
    union all
    select f.path, f.content, false, f.updated_at from public.files f
    where f.workspace_id = p_ws and f.path not like '%/' and f.content not like 'data:%' and octet_length(f.content) <= 300000
  ), steps as (
    select s.*, length(s.content) - coalesce(lag(length(s.content)) over w, 0) as delta,
           extract(epoch from s.at - lag(s.at) over w) as gap_file,
           extract(epoch from s.at - lag(s.at) over (order by s.at, s.path)) as gap
    from snaps s window w as (partition by s.path order by s.at)
  )
  select coalesce(json_agg(json_build_object('path', st.path, 'at', st.at, 'content', st.content, 'deleted', st.deleted,
           'delta', st.delta, 'lines', array_length(string_to_array(st.content, E'\n'), 1),
           'flag', case when st.delta >= 200 and st.gap_file > 0 and st.delta / st.gap_file > 3 then 'paste'
                        when coalesce(st.gap, 0) >= 600 then 'pause' end,
           'gap', st.gap) order by st.at, st.path), '[]'::json)
  into v_steps from steps st;
  return v_steps;
end $$;
revoke all on function public.workspace_timeline(uuid) from public, anon;
grant execute on function public.workspace_timeline(uuid) to authenticated;

-- --------------------------------------- v35: hidden checks and challenges --
-- A teacher can mark some automatic checks as hidden: the expected output is
-- kept in assignment_keys.answers -> '__hidden' and never sent to students.
-- Students run their program on the hidden inputs and send what it printed;
-- the server compares, says which checks passed and what kind of difference
-- there was (never the answer), and keeps each student's best result.
create table if not exists public.challenge_results (
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  passed integer not null default 0,
  total integer not null default 0,
  tries integer not null default 0,
  best_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
alter table public.challenge_results enable row level security;
drop policy if exists "no direct access" on public.challenge_results;
create policy "no direct access" on public.challenge_results for select to authenticated using (false);

-- Output as compared: no carriage returns, no spaces at line ends, no blank lines around it.
create or replace function public.cc_out_norm(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(replace(coalesce(p, ''), E'\r', ''), '[ \t]+(\n|$)', '\1', 'g'), E' \n\t');
$$;

create or replace function public.check_hidden(p_assignment uuid, p_outputs jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_a public.assignments;
  v_hidden jsonb;
  v_t jsonb;
  v_got text;
  v_want text;
  v_pass boolean;
  v_why text;
  v_out jsonb := '[]';
  v_passed integer := 0;
  v_total integer := 0;
  v_tries integer;
begin
  select * into v_a from public.assignments a where a.id = p_assignment and a.kind = 'code' and public.cc_open(a.published, a.settings) and public.cc_for(a.assignees, (select auth.uid()));
  if not found or not exists (select 1 from public.enrollments e where e.class_id = v_a.class_id and e.student_id = (select auth.uid()) and e.kind = 'student') then
    raise exception 'Assignment not found';
  end if;
  if jsonb_typeof(coalesce(p_outputs, '{}')) <> 'object' or octet_length(p_outputs::text) > 200000 then raise exception 'Bad results'; end if;
  select coalesce(k.answers -> '__hidden', '[]') into v_hidden from public.assignment_keys k where k.assignment_id = p_assignment;
  if v_hidden is null or jsonb_array_length(v_hidden) = 0 then raise exception 'This assignment has no hidden checks'; end if;
  select r.tries into v_tries from public.challenge_results r where r.assignment_id = p_assignment and r.student_id = (select auth.uid());
  if coalesce(v_tries, 0) >= 300 then raise exception 'That is a lot of tries! Ask your teacher to look at your code with you.'; end if;
  for v_t in select * from jsonb_array_elements(v_hidden) loop
    v_total := v_total + 1;
    v_got := public.cc_out_norm(p_outputs ->> (v_t ->> 'id'));
    v_want := public.cc_out_norm(v_t ->> 'expected');
    v_pass := case when v_t ->> 'match' = 'contains' then position(v_want in v_got) > 0 else v_got = v_want end;
    v_why := case
      when v_pass then null
      when v_got = '' then 'nothing'
      when lower(v_got) = lower(v_want) then 'case'
      when regexp_replace(v_got, '\s', '', 'g') = regexp_replace(v_want, '\s', '', 'g') then 'space'
      when position(v_want in v_got) > 0 then 'extra'
      when position(v_got in v_want) = 1 then 'missing'
      when array_length(string_to_array(v_got, E'\n'), 1) <> array_length(string_to_array(v_want, E'\n'), 1) then 'lines'
      else 'different' end;
    if v_pass then v_passed := v_passed + 1; end if;
    v_out := v_out || jsonb_build_object('id', v_t ->> 'id', 'name', coalesce(nullif(v_t ->> 'name', ''), 'Hidden check ' || v_total), 'input', v_t ->> 'input', 'pass', v_pass, 'why', v_why);
  end loop;
  insert into public.challenge_results as r (assignment_id, class_id, student_id, passed, total, tries, best_at, updated_at)
  values (p_assignment, v_a.class_id, (select auth.uid()), v_passed, v_total, 1, now(), now())
  on conflict (assignment_id, student_id) do update
    set tries = r.tries + 1, updated_at = now(), total = excluded.total,
        best_at = case when excluded.passed > r.passed then now() else r.best_at end,
        passed = greatest(r.passed, excluded.passed);
  return json_build_object('passed', v_passed, 'total', v_total, 'results', v_out);
end $$;

-- The class leaderboard for an assignment's hidden checks: most passed, then who got there first.
-- Teachers always; students when the teacher turned the board on (settings.board).
create or replace function public.challenge_board(p_assignment uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_a public.assignments;
begin
  select * into v_a from public.assignments a where a.id = p_assignment;
  if not found or not (public.is_class_teacher(v_a.class_id)
      or (coalesce((v_a.settings ->> 'board')::boolean, false) and public.cc_open(v_a.published, v_a.settings) and public.is_class_member(v_a.class_id))) then
    raise exception 'Leaderboard not found';
  end if;
  return (select coalesce(json_agg(json_build_object('studentId', case when public.is_class_teacher(v_a.class_id) or r.student_id = (select auth.uid()) then r.student_id end,
            'name', p.display_name, 'passed', r.passed, 'total', r.total, 'tries', r.tries, 'at', r.best_at, 'me', r.student_id = (select auth.uid()))
            order by r.passed desc, r.best_at), '[]'::json)
          from public.challenge_results r join public.profiles p on p.id = r.student_id
          where r.assignment_id = p_assignment);
end $$;

-- Students: the hidden checks' names and inputs (never the expected output).
create or replace function public.hidden_checks(p_assignment uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', x ->> 'id', 'name', x ->> 'name', 'input', x ->> 'input')), '[]'::json)
  from public.assignments a join public.assignment_keys k on k.assignment_id = a.id,
       jsonb_array_elements(coalesce(k.answers -> '__hidden', '[]')) x
  where a.id = p_assignment and (public.is_class_teacher(a.class_id)
    or (public.cc_open(a.published, a.settings) and public.cc_for(a.assignees, (select auth.uid())) and public.is_class_member(a.class_id)));
$$;

revoke all on function public.cc_out_norm(text) from public, anon;
revoke all on function public.check_hidden(uuid, jsonb) from public, anon;
revoke all on function public.challenge_board(uuid) from public, anon;
revoke all on function public.hidden_checks(uuid) from public, anon;
grant execute on function public.cc_out_norm(text) to authenticated;
grant execute on function public.check_hidden(uuid, jsonb) to authenticated;
grant execute on function public.challenge_board(uuid) to authenticated;
grant execute on function public.hidden_checks(uuid) to authenticated;

-- ------------------------------------------------- v35: ⚔️ code battles --
-- Two classmates race on the same short problem. The challenger's page sends
-- the problem's checks once; after that both players only send what their
-- program printed, and the server compares, keeps the score and picks the winner.
create table if not exists public.battles (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  problem jsonb not null check (jsonb_typeof(problem) = 'object' and octet_length(problem::text) <= 20000),
  tests jsonb not null check (jsonb_typeof(tests) = 'array' and jsonb_array_length(tests) between 1 and 10 and octet_length(tests::text) <= 20000),
  a uuid not null references public.profiles (id) on delete cascade,
  b uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'running', 'done', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  a_passed integer not null default 0,
  b_passed integer not null default 0,
  a_at timestamptz,
  b_at timestamptz,
  a_tries integer not null default 0,
  b_tries integer not null default 0,
  winner uuid,
  ended_at timestamptz,
  check (a <> b)
);
create index if not exists battles_by_class on public.battles (class_id, created_at desc);
alter table public.battles enable row level security;
drop policy if exists "no direct access" on public.battles;
create policy "no direct access" on public.battles for select to authenticated using (false);

-- A battle lasts up to 10 minutes after the 5-second countdown; then the one with more checks passed wins (a draw if equal).
create or replace function public.cc_battle_settle(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.battles set status = 'done', ended_at = started_at + interval '10 minutes 5 seconds',
    winner = case when a_passed > b_passed then a when b_passed > a_passed then b end
  where id = p_id and status = 'running' and now() > started_at + interval '10 minutes 5 seconds';
  update public.battles set status = 'cancelled', ended_at = now()
  where id = p_id and status = 'invited' and now() > created_at + interval '10 minutes';
$$;

create or replace function public.cc_battle_json(b public.battles) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('id', b.id, 'classId', b.class_id, 'problem', b.problem,
    'inputs', (select coalesce(json_agg(json_build_object('id', t ->> 'id', 'input', t ->> 'input')), '[]'::json) from jsonb_array_elements(b.tests) t),
    'total', jsonb_array_length(b.tests), 'status', b.status, 'createdAt', b.created_at, 'startsAt', b.started_at, 'endedAt', b.ended_at,
    'a', json_build_object('id', b.a, 'name', (select p.display_name from public.profiles p where p.id = b.a), 'passed', b.a_passed, 'at', b.a_at, 'tries', b.a_tries),
    'b', json_build_object('id', b.b, 'name', (select p.display_name from public.profiles p where p.id = b.b), 'passed', b.b_passed, 'at', b.b_at, 'tries', b.b_tries),
    'winner', b.winner, 'me', (select auth.uid()));
$$;

create or replace function public.battle_challenge(p_class uuid, p_opponent uuid, p_problem jsonb, p_tests jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_b public.battles;
  v_t jsonb;
  v_clean jsonb := '[]';
  v_i integer := 0;
begin
  if not exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = v_me and e.kind = 'student')
     or not exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = p_opponent and e.kind = 'student') then
    raise exception 'Pick a classmate from this class';
  end if;
  if p_opponent = v_me then raise exception 'Pick a classmate, not yourself'; end if;
  if not public.feature_on((select c.org_id from public.classes c where c.id = p_class), 'battle') then raise exception 'Code battles are switched off for this class'; end if;
  if jsonb_typeof(coalesce(p_tests, 'null')) <> 'array' or jsonb_array_length(p_tests) not between 1 and 10 then raise exception 'A battle needs 1 to 10 checks'; end if;
  for v_t in select * from jsonb_array_elements(p_tests) loop
    v_i := v_i + 1;
    v_clean := v_clean || jsonb_build_object('id', 't' || v_i, 'input', left(coalesce(v_t ->> 'input', ''), 2000), 'expected', left(coalesce(v_t ->> 'expected', ''), 4000));
  end loop;
  delete from public.battles x where x.class_id = p_class and x.created_at < now() - interval '90 days';
  update public.battles x set status = 'cancelled', ended_at = now()
    where x.status = 'invited' and x.created_at < now() - interval '10 minutes' and x.class_id = p_class;
  if exists (select 1 from public.battles x where x.class_id = p_class and x.status in ('invited', 'running')
               and (x.a in (v_me, p_opponent) or x.b in (v_me, p_opponent))
               and not (x.status = 'running' and now() > x.started_at + interval '10 minutes 5 seconds')) then
    raise exception 'One of you is already in a battle. Finish it first!';
  end if;
  if (select count(*) from public.battles x where x.a = v_me and x.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'That is a lot of battles! Take a break and try again later.';
  end if;
  insert into public.battles (class_id, problem, tests, a, b)
  values (p_class, jsonb_build_object('id', left(p_problem ->> 'id', 60), 'title', left(coalesce(p_problem ->> 'title', 'Battle'), 120),
            'text', left(coalesce(p_problem ->> 'text', ''), 2000), 'starter', left(coalesce(p_problem ->> 'starter', ''), 2000), 'level', (p_problem ->> 'level')::int),
          v_clean, v_me, p_opponent)
  returning * into v_b;
  return public.cc_battle_json(v_b);
end $$;

create or replace function public.battle_respond(p_id uuid, p_action text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_b public.battles;
begin
  perform public.cc_battle_settle(p_id);
  select * into v_b from public.battles x where x.id = p_id and v_me in (x.a, x.b) for update;
  if not found then raise exception 'Battle not found'; end if;
  if p_action = 'accept' and v_b.status = 'invited' and v_me = v_b.b then
    update public.battles set status = 'running', started_at = now() + interval '5 seconds' where id = p_id returning * into v_b;
  elsif p_action = 'decline' and v_b.status = 'invited' and v_me = v_b.b then
    update public.battles set status = 'declined', ended_at = now() where id = p_id returning * into v_b;
  elsif p_action = 'cancel' and v_b.status = 'invited' and v_me = v_b.a then
    update public.battles set status = 'cancelled', ended_at = now() where id = p_id returning * into v_b;
  elsif p_action = 'give_up' and v_b.status = 'running' then
    update public.battles set status = 'done', ended_at = now(), winner = case when v_me = a then b else a end where id = p_id returning * into v_b;
  else
    raise exception 'That battle has already started or ended';
  end if;
  return public.cc_battle_json(v_b);
end $$;

create or replace function public.battle_submit(p_id uuid, p_outputs jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_b public.battles;
  v_t jsonb;
  v_got text;
  v_want text;
  v_pass boolean;
  v_why text;
  v_out jsonb := '[]';
  v_passed integer := 0;
  v_total integer := 0;
  v_is_a boolean;
begin
  perform public.cc_battle_settle(p_id);
  select * into v_b from public.battles x where x.id = p_id and v_me in (x.a, x.b) for update;
  if not found then raise exception 'Battle not found'; end if;
  if v_b.status <> 'running' then raise exception 'This battle has ended'; end if;
  if now() < v_b.started_at then raise exception 'Wait for the countdown!'; end if;
  if jsonb_typeof(coalesce(p_outputs, '{}')) <> 'object' or octet_length(p_outputs::text) > 100000 then raise exception 'Bad results'; end if;
  v_is_a := v_me = v_b.a;
  if (case when v_is_a then v_b.a_tries else v_b.b_tries end) >= 100 then raise exception 'That is a lot of tries! Read the problem again slowly.'; end if;
  for v_t in select * from jsonb_array_elements(v_b.tests) loop
    v_total := v_total + 1;
    v_got := public.cc_out_norm(p_outputs ->> (v_t ->> 'id'));
    v_want := public.cc_out_norm(v_t ->> 'expected');
    v_pass := v_got = v_want;
    v_why := case
      when v_pass then null
      when v_got = '' then 'nothing'
      when lower(v_got) = lower(v_want) then 'case'
      when regexp_replace(v_got, '\s', '', 'g') = regexp_replace(v_want, '\s', '', 'g') then 'space'
      when position(v_want in v_got) > 0 then 'extra'
      when position(v_got in v_want) = 1 then 'missing'
      when array_length(string_to_array(v_got, E'\n'), 1) <> array_length(string_to_array(v_want, E'\n'), 1) then 'lines'
      else 'different' end;
    if v_pass then v_passed := v_passed + 1; end if;
    v_out := v_out || jsonb_build_object('id', v_t ->> 'id', 'input', v_t ->> 'input', 'pass', v_pass, 'why', v_why);
  end loop;
  if v_is_a then
    update public.battles set a_tries = a_tries + 1,
      a_at = case when v_passed > a_passed then now() else a_at end, a_passed = greatest(a_passed, v_passed)
    where id = p_id returning * into v_b;
  else
    update public.battles set b_tries = b_tries + 1,
      b_at = case when v_passed > b_passed then now() else b_at end, b_passed = greatest(b_passed, v_passed)
    where id = p_id returning * into v_b;
  end if;
  if v_passed = v_total then
    update public.battles set status = 'done', ended_at = now(), winner = v_me where id = p_id returning * into v_b;
  end if;
  return json_build_object('passed', v_passed, 'total', v_total, 'results', v_out, 'battle', public.cc_battle_json(v_b));
end $$;

-- Students: their classmates and their own battles; teachers: every battle in the class.
create or replace function public.class_battles(p_class uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_teacher boolean := public.is_class_teacher(p_class);
  v_id uuid;
begin
  if not v_teacher and not exists (select 1 from public.enrollments e where e.class_id = p_class and e.student_id = v_me and e.kind = 'student') then
    raise exception 'Class not found';
  end if;
  for v_id in select x.id from public.battles x where x.class_id = p_class and x.status in ('invited', 'running') loop
    perform public.cc_battle_settle(v_id);
  end loop;
  return json_build_object(
    'mates', case when v_teacher then null else (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.display_name) order by lower(p.display_name)), '[]'::json)
              from public.enrollments e join public.profiles p on p.id = e.student_id
              where e.class_id = p_class and e.kind = 'student' and e.student_id <> v_me) end,
    'battles', (select coalesce(json_agg(public.cc_battle_json(x) order by x.created_at desc), '[]'::json) from (
              select * from public.battles x where x.class_id = p_class and (v_teacher or v_me in (x.a, x.b))
                and x.created_at > now() - interval '7 days' order by x.created_at desc limit 50) x),
    'wins', (select coalesce(json_agg(w order by w.wins desc, w.name), '[]'::json) from (
              select p.display_name as name, count(*) as wins from public.battles x join public.profiles p on p.id = x.winner
              where x.class_id = p_class and x.status = 'done' and x.created_at > now() - interval '30 days'
              group by p.display_name order by count(*) desc limit 10) w));
end $$;

revoke all on function public.cc_battle_settle(uuid) from public, anon, authenticated;
revoke all on function public.cc_battle_json(public.battles) from public, anon, authenticated;
revoke all on function public.battle_challenge(uuid, uuid, jsonb, jsonb) from public, anon;
revoke all on function public.battle_respond(uuid, text) from public, anon;
revoke all on function public.battle_submit(uuid, jsonb) from public, anon;
revoke all on function public.class_battles(uuid) from public, anon;
grant execute on function public.battle_challenge(uuid, uuid, jsonb, jsonb) to authenticated;
grant execute on function public.battle_respond(uuid, text) to authenticated;
grant execute on function public.battle_submit(uuid, jsonb) to authenticated;
grant execute on function public.class_battles(uuid) to authenticated;

-- ------------------------------------------- v35: teacher sets a password --
-- When a teacher sets a student's password (admin-users function, service
-- role), the student must choose their own after signing in.
alter table public.profiles add column if not exists must_change_password boolean not null default false;
create or replace function public.password_changed() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set must_change_password = false where id = (select auth.uid());
$$;
revoke all on function public.password_changed() from public, anon;
grant execute on function public.password_changed() to authenticated;

-- --------------------------------------- v35: search code, send a file --
-- 🔍 Teachers: find text in every student's files in a class (pictures skipped).
create or replace function public.class_code_search(p_class uuid, p_query text, p_case boolean default false) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := left(coalesce(p_query, ''), 100);
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if char_length(trim(v_q)) < 2 then raise exception 'Type at least 2 letters to search for'; end if;
  return (select coalesce(json_agg(json_build_object('workspaceId', m.ws, 'studentId', m.sid, 'name', m.name, 'path', m.path, 'line', m.n, 'text', left(m.line, 300))
            order by lower(m.name), m.path, m.n), '[]'::json)
          from (select e.id as ws, e.student_id as sid, p.display_name as name, f.path, l.n, l.line
                from public.enrollments e
                join public.profiles p on p.id = e.student_id
                join public.files f on f.workspace_id = e.id
                cross join lateral regexp_split_to_table(f.content, E'\n') with ordinality as l(line, n)
                where e.class_id = p_class and e.kind = 'student' and f.content not like 'data:%' and octet_length(f.content) <= 500000
                  and case when p_case then position(v_q in l.line) > 0 else position(lower(v_q) in lower(l.line)) > 0 end
                order by lower(p.display_name), f.path, l.n
                limit 500) m);
end $$;

-- 📤 Teachers: put a file into every student's workspace in a class, now.
-- p_replace: also replace it for students who already have that file (their old version stays in Code history).
create or replace function public.class_push_file(p_class uuid, p_path text, p_content text, p_replace boolean default false) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_added int;
  v_replaced int;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if p_path is null or p_path !~ '^[^/][^\\:*?"<>|]{0,199}$' or p_path ~ '(^|/)\.\.?(/|$)' or p_path ~ '/$' then raise exception 'That file name will not work'; end if;
  if octet_length(coalesce(p_content, '')) > 3500000 then raise exception 'That file is too big (about 3 MB at most)'; end if;
  select count(*) filter (where not exists (select 1 from public.files f where f.workspace_id = e.id and f.path = p_path)),
         count(*) filter (where exists (select 1 from public.files f where f.workspace_id = e.id and f.path = p_path))
    into v_added, v_replaced
  from public.enrollments e where e.class_id = p_class and e.kind = 'student';
  insert into public.files (workspace_id, path, content, updated_at)
  select e.id, p_path, coalesce(p_content, ''), now() from public.enrollments e where e.class_id = p_class and e.kind = 'student'
  on conflict (workspace_id, path) do update set content = excluded.content, updated_at = now()
    where p_replace and public.files.content is distinct from excluded.content;
  return json_build_object('added', v_added, 'replaced', case when p_replace then v_replaced else 0 end, 'kept', case when p_replace then 0 else v_replaced end);
end $$;

revoke all on function public.class_code_search(uuid, text, boolean) from public, anon;
revoke all on function public.class_push_file(uuid, text, text, boolean) from public, anon;
grant execute on function public.class_code_search(uuid, text, boolean) to authenticated;
grant execute on function public.class_push_file(uuid, text, text, boolean) to authenticated;

-- ------------------------------------------------- v35: plan the term --
-- 🗓 Teachers set when each assignment appears (settings.publishAt) and,
-- optionally, when it is due. p_plan: [{ id, publishAt, dueAt? }]; publishAt null = no plan.
create or replace function public.plan_assignments(p_class uuid, p_plan jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_x jsonb;
  v_n integer := 0;
begin
  if not public.is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  if jsonb_typeof(coalesce(p_plan, 'null')) <> 'array' or jsonb_array_length(p_plan) > 300 then raise exception 'Bad plan'; end if;
  for v_x in select * from jsonb_array_elements(p_plan) loop
    update public.assignments a set
      settings = case when nullif(v_x ->> 'publishAt', '') is null then a.settings - 'publishAt'
                      else a.settings || jsonb_build_object('publishAt', to_char((v_x ->> 'publishAt')::timestamptz at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) end,
      published = case when nullif(v_x ->> 'publishAt', '') is null then a.published else true end,
      due_at = case when v_x ? 'dueAt' then nullif(v_x ->> 'dueAt', '')::timestamptz else a.due_at end
    where a.id = (v_x ->> 'id')::uuid and a.class_id = p_class;
    if found then v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $$;
revoke all on function public.plan_assignments(uuid, jsonb) from public, anon;
grant execute on function public.plan_assignments(uuid, jsonb) to authenticated;

-- --------------------------------------------- v35: school coding report --
-- 📊 For the term report: per class, how the coding went since p_from.
create or replace function public.school_coding_report(p_org uuid, p_from timestamptz) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_admin_org(p_org) then raise exception 'Only this school''s admins can see this'; end if;
  return (select coalesce(json_agg(r order by r.class), '[]'::json) from (
    select c.name as class,
      (select count(*) from public.submissions s join public.assignments a on a.id = s.assignment_id
         where a.class_id = c.id and a.kind = 'code' and s.turned_in_at >= p_from) as "codeHandedIn",
      (select round(avg(x.share) * 100) from (
         select (select count(*) filter (where t ->> 'pass' = 'true')::numeric / nullif(count(*), 0) from jsonb_array_elements(s.check_results) t) as share
         from public.submissions s join public.assignments a on a.id = s.assignment_id
         where a.class_id = c.id and jsonb_typeof(s.check_results) = 'array' and s.turned_in_at >= p_from) x) as "checksPct",
      (select round(avg(r.passed::numeric / nullif(r.total, 0)) * 100) from public.challenge_results r
         where r.class_id = c.id and r.updated_at >= p_from) as "hiddenPct",
      (select count(*) from public.battles b where b.class_id = c.id and b.status = 'done' and b.created_at >= p_from) as battles,
      (select count(*) from public.contest_solves cs join public.contests k on k.id = cs.contest_id
         where k.class_id = c.id and cs.solved_at >= p_from) as "contestSolves",
      (select count(*) from public.published_sites x where x.class_id = c.id) as sites
    from public.classes c where c.org_id is not distinct from p_org) r);
end $$;
revoke all on function public.school_coding_report(uuid, timestamptz) from public, anon;
grant execute on function public.school_coding_report(uuid, timestamptz) to authenticated;

-- ======================================== v35: 🧭 where they got stuck ==
-- For a coding assignment's teacher: which checks fail most (from the latest
-- hand-ins), hidden checks, the errors students hit while it was open, how many
-- saves each student made in its folder, and which lines of the starter files
-- were changed most (each save compared with the one before, line by line).
create or replace function public.assignment_insights(p_assignment uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  v_a public.assignments;
  v_from timestamptz;
  v_to timestamptz;
  v_dir text;
begin
  select * into v_a from public.assignments a where a.id = p_assignment;
  if not found or not public.is_class_teacher(v_a.class_id) then raise exception 'Assignment not found'; end if;
  v_from := v_a.created_at;
  v_to := coalesce(v_a.due_at, now()) + interval '1 day';
  v_dir := nullif(v_a.folder, '') || '/';
  return json_build_object(
    'checks', (select coalesce(json_agg(json_build_object('name', x.name, 'failed', x.failed, 'total', x.total) order by x.n), '[]'::json) from (
        select t.n, max(t.val ->> 'name') as name, count(*) filter (where (t.val ->> 'pass')::boolean is not true) as failed, count(*) as total
        from public.submissions s, jsonb_array_elements(case when jsonb_typeof(s.check_results) = 'array' then s.check_results else '[]' end) with ordinality t(val, n)
        where s.assignment_id = p_assignment and s.status <> 'working'
        group by t.n) x),
    'hidden', (select json_build_object('students', count(*), 'allPassed', count(*) filter (where r.passed = r.total and r.total > 0), 'avgTries', round(avg(r.tries), 1))
               from public.challenge_results r where r.assignment_id = p_assignment),
    'errors', (select coalesce(json_agg(json_build_object('kind', x.kind, 'times', x.times, 'students', x.students) order by x.times desc), '[]'::json) from (
        select e.kind, count(*) as times, count(distinct e.student_id) as students
        from public.error_events e where e.class_id = v_a.class_id and e.at between v_from and v_to
        group by e.kind order by count(*) desc limit 12) x),
    'students', (select coalesce(json_agg(json_build_object('name', x.name, 'saves', x.saves, 'status', x.status, 'lastSave', x.last_save) order by x.saves desc, x.name), '[]'::json) from (
        select p.display_name as name,
               (select count(*) from public.file_versions v where v.workspace_id = e.id and v_dir is not null and v.path like v_dir || '%' and v.saved_at between v_from and v_to) as saves,
               (select max(v.saved_at) from public.file_versions v where v.workspace_id = e.id and v_dir is not null and v.path like v_dir || '%' and v.saved_at between v_from and v_to) as last_save,
               coalesce((select s.status from public.submissions s where s.assignment_id = p_assignment and s.student_id = e.student_id), 'not started') as status
        from public.enrollments e join public.profiles p on p.id = e.student_id
        where e.class_id = v_a.class_id and e.kind = 'student' and public.cc_for(v_a.assignees, e.student_id)) x),
    'lines', (select coalesce(json_agg(json_build_object('path', y.path, 'line', y.line, 'changes', y.changes, 'students', y.students) order by y.path, y.line), '[]'::json) from (
        select z.path, z.line, count(*) as changes, count(distinct z.workspace_id) as students from (
          select w.path, w.workspace_id, l.n as line
          from (select v.workspace_id, substr(v.path, length(v_dir) + 1) as path,
                       string_to_array(v.content, E'\n') as now_lines,
                       lag(string_to_array(v.content, E'\n')) over (partition by v.workspace_id, v.path order by v.saved_at) as before_lines
                from (select * from public.file_versions v
                      where v_dir is not null and v.path like v_dir || '%' and v.saved_at between v_from and v_to and not v.deleted
                        and v.workspace_id in (select e.id from public.enrollments e where e.class_id = v_a.class_id and e.kind = 'student')
                        and substr(v.path, length(v_dir) + 1) in (select f ->> 'path' from jsonb_array_elements(v_a.starter) f)
                        and length(v.content) < 100000
                      order by v.saved_at desc limit 5000) v) w,
               generate_series(1, least(400, greatest(coalesce(array_length(w.now_lines, 1), 0), coalesce(array_length(w.before_lines, 1), 0)))) l(n)
          where w.before_lines is not null and w.now_lines[l.n] is distinct from w.before_lines[l.n]) z
        group by z.path, z.line) y),
    'starter', (select coalesce(json_agg(json_build_object('path', f ->> 'path', 'content', left(f ->> 'content', 60000))), '[]'::json)
                from jsonb_array_elements(v_a.starter) f where (f ->> 'content') not like 'data:%'));
end $$;
revoke all on function public.assignment_insights(uuid) from public, anon;
grant execute on function public.assignment_insights(uuid) to authenticated;

-- ------------------------------------------------- v35: ✨ AI helper tokens --
-- Tokens each person used with the AI helper, one row a day (the ai-helper Edge
-- Function writes it with the service role; the daily limits are in
-- supabase/functions/ai-helper/limits.js). People can read only their own rows.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  tokens integer not null default 0 check (tokens >= 0),
  requests integer not null default 0 check (requests >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
drop policy if exists "read own ai usage" on public.ai_usage;
create policy "read own ai usage" on public.ai_usage for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.ai_usage from anon, authenticated;
grant select on public.ai_usage to authenticated;

create or replace function public.ai_add_usage(p_user uuid, p_day date, p_tokens integer) returns integer
language sql security definer set search_path = '' as $$
  insert into public.ai_usage as u (user_id, day, tokens, requests) values (p_user, p_day, greatest(coalesce(p_tokens, 0), 0), 1)
  on conflict (user_id, day) do update set tokens = u.tokens + excluded.tokens, requests = u.requests + 1, updated_at = now()
  returning tokens;
$$;
revoke all on function public.ai_add_usage(uuid, date, integer) from public, anon, authenticated;
grant execute on function public.ai_add_usage(uuid, date, integer) to service_role;

-- ------------------------------------------- v36: 📇 Pokémon card Pokédex --
-- classcode.net/pokemondex: every signed-in person (owner, teacher or student) keeps
-- their own Pokémon card collection. One row per card (language + TCGdex card id,
-- e.g. "th:SV2a-025") with how many copies they have. Only the owner of a row can
-- read it; it is changed only through the two functions below.
create table if not exists public.pokedex_cards (
  user_id uuid not null references auth.users (id) on delete cascade,
  card_key text not null check (card_key ~ '^(th|ja|en):[A-Za-z0-9_.\-]{2,60}$'),
  name text not null default '' check (char_length(name) <= 80),
  set_name text not null default '' check (char_length(set_name) <= 120),
  local_id text not null default '' check (char_length(local_id) <= 20),
  dex integer[] not null default '{}' check (cardinality(dex) <= 4),
  image text not null default '' check (image = '' or image ~ '^https://assets\.tcgdex\.net/[A-Za-z0-9_./\-]{1,200}$'),
  qty integer not null default 1 check (qty between 1 and 999),
  added_at timestamptz not null default now(),
  primary key (user_id, card_key)
);
alter table public.pokedex_cards enable row level security;
drop policy if exists "read own pokedex cards" on public.pokedex_cards;
create policy "read own pokedex cards" on public.pokedex_cards for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.pokedex_cards from anon, authenticated;
grant select on public.pokedex_cards to authenticated;

create or replace function public.pokedex_list() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('key', c.card_key, 'name', c.name, 'set', c.set_name, 'localId', c.local_id,
    'dex', c.dex, 'image', c.image, 'qty', c.qty, 'addedAt', c.added_at) order by c.added_at desc), '[]'::json)
  from public.pokedex_cards c where c.user_id = (select auth.uid());
$$;
revoke all on function public.pokedex_list() from public, anon;
grant execute on function public.pokedex_list() to authenticated;

-- adds a card or changes how many copies; p_qty 0 takes it out of the collection
create or replace function public.pokedex_save(p_key text, p_name text, p_set text, p_local text, p_dex integer[], p_image text, p_qty integer) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then raise exception 'Sign in first'; end if;
  if coalesce(p_qty, 0) <= 0 then
    delete from public.pokedex_cards c where c.user_id = v_me and c.card_key = p_key;
    return;
  end if;
  if not exists (select 1 from public.pokedex_cards c where c.user_id = v_me and c.card_key = p_key)
     and (select count(*) from public.pokedex_cards c where c.user_id = v_me) >= 5000 then
    raise exception 'Your collection has 5000 different cards, the most it can hold';
  end if;
  insert into public.pokedex_cards as c (user_id, card_key, name, set_name, local_id, dex, image, qty)
  values (v_me, p_key, left(coalesce(p_name, ''), 80), left(coalesce(p_set, ''), 120), left(coalesce(p_local, ''), 20),
          (select coalesce(array_agg(d), '{}') from (select d from unnest(coalesce(p_dex, '{}'::integer[])) d where d between 1 and 1025 limit 4) x),
          coalesce(p_image, ''), least(p_qty, 999))
  on conflict (user_id, card_key) do update set qty = excluded.qty, name = excluded.name, set_name = excluded.set_name,
    local_id = excluded.local_id, dex = excluded.dex, image = excluded.image;
end $$;
revoke all on function public.pokedex_save(text, text, text, text, integer[], text, integer) from public, anon;
grant execute on function public.pokedex_save(text, text, text, text, integer[], text, integer) to authenticated;
