\set ON_ERROR_STOP 1
-- Test data for tools/load-test/run.sh. Never run this on a real project.
do $$ begin
  if exists (select 1 from auth.users where email not like '%.test') then
    raise exception 'This database has real accounts. The load test only runs on an empty test database.';
  end if;
end $$;
-- a school: 50 teachers, 2000 students, 50 classes of 40, 8 files each, 20 assignments a class, 30 days of attendance
delete from public.organizations where slug='loadschool';
delete from auth.users where email like '%@load.test';
insert into public.organizations (id,name,kind,slug) values ('10000000-0000-0000-0000-000000000001','Load School','school','loadschool');
insert into auth.users (id,email) select ('20000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid, 't'||g||'@load.test' from generate_series(1,50) g;
insert into auth.users (id,email) select ('30000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid, 's'||g||'@load.test' from generate_series(1,2000) g;
insert into public.profiles (id,display_name,role,org_id) select ('20000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid,'Teacher '||g,'teacher','10000000-0000-0000-0000-000000000001' from generate_series(1,50) g
 on conflict (id) do update set role=excluded.role, org_id=excluded.org_id, display_name=excluded.display_name;
insert into public.profiles (id,display_name,role,org_id) select ('30000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid,'Student '||g,'student','10000000-0000-0000-0000-000000000001' from generate_series(1,2000) g
 on conflict (id) do update set role=excluded.role, org_id=excluded.org_id, display_name=excluded.display_name;
insert into public.classes (id,name,teacher_id,join_code,org_id) select ('40000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid,'Class '||g,('20000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid,'LD'||lpad(g::text,6,'0'),'10000000-0000-0000-0000-000000000001' from generate_series(1,50) g;
insert into public.enrollments (id,class_id,student_id) select ('50000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid,('40000000-0000-0000-0000-'||lpad((((g-1)/40)+1)::text,12,'0'))::uuid,('30000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid from generate_series(1,2000) g;
alter table public.files disable trigger user; -- seeding only; the triggers run in the benchmark
insert into public.files (workspace_id,path,content) select ('50000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid, 'file'||f||'.py', repeat('print("hello world") # line of code'||chr(10), 60) from generate_series(1,2000) g, generate_series(1,8) f;
alter table public.files enable trigger user;
insert into public.assignments (id,class_id,title) select ('60000000-0000-0000-'||lpad(c::text,4,'0')||'-'||lpad(a::text,12,'0'))::uuid,('40000000-0000-0000-0000-'||lpad(c::text,12,'0'))::uuid,'Task '||a from generate_series(1,50) c, generate_series(1,20) a;
insert into public.submissions (assignment_id,class_id,student_id) select ('60000000-0000-0000-'||lpad((((g-1)/40)+1)::text,4,'0')||'-'||lpad(a::text,12,'0'))::uuid,('40000000-0000-0000-0000-'||lpad((((g-1)/40)+1)::text,12,'0'))::uuid,('30000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid from generate_series(1,2000) g, generate_series(1,12) a;
insert into public.attendance (workspace_id,day) select ('50000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid, current_date - d from generate_series(1,2000) g, generate_series(1,30) d on conflict do nothing;
analyze;
select (select count(*) from public.files) files, (select count(*) from public.submissions) subs, (select count(*) from public.attendance) att;
