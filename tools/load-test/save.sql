\set s random(1, 2000)
\set f random(1, 8)
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '30000000-0000-0000-0000-' || lpad(:s::text, 12, '0'), true);
insert into public.files (workspace_id, path, content, updated_at) values (('50000000-0000-0000-0000-' || lpad(:s::text, 12, '0'))::uuid, 'file' || :f || '.py', repeat('x = 1 # edited' || chr(10), 100 + :f) || now()::text, now())
 on conflict (workspace_id, path) do update set content = excluded.content, updated_at = excluded.updated_at;
commit;
