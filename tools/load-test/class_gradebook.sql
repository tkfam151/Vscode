\set c random(1, 50)
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-' || lpad(:c::text, 12, '0'), true);
select length(public.class_gradebook(('40000000-0000-0000-0000-' || lpad(:c::text, 12, '0'))::uuid)::text);
commit;
