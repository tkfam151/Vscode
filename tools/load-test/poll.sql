\set s random(1, 2000)
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '30000000-0000-0000-0000-' || lpad(:s::text, 12, '0'), true);
select public.current_poll(('40000000-0000-0000-0000-' || lpad(((:s - 1) / 40 + 1)::text, 12, '0'))::uuid);
commit;
