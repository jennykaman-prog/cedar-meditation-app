-- =====================================================================
-- OPERATOR STEP (run once per Supabase project, by an administrator of that project)
-- Exposes the `cedar` schema through the Supabase API (PostgREST) so the app can read it.
--
-- This is the ONLY project-level setting CEDAR needs. It is equivalent to adding "cedar" to
--   Dashboard > Project Settings > API > "Exposed schemas".
-- It APPENDS to the current list (it never replaces or removes another application's schema),
-- and does nothing if cedar is already listed. It is deliberately NOT part of the migrations
-- (the migration lint forbids altering roles) so it is always a conscious, reviewed action.
-- =====================================================================
do $$
declare
  cur text;
begin
  select substring(c from '^pgrst\.db_schemas=(.*)$') into cur
    from pg_roles r, unnest(r.rolconfig) c
   where r.rolname = 'authenticator' and c like 'pgrst.db_schemas=%';

  if cur is null then
    raise exception 'authenticator has no pgrst.db_schemas setting; add "cedar" in Dashboard > Settings > API > Exposed schemas instead';
  end if;

  if (select 'cedar' = any (string_to_array(replace(cur, ' ', ''), ','))) then
    raise notice 'cedar is already exposed (%)', cur;
  else
    execute format('alter role authenticator set pgrst.db_schemas = %L', cur || ',cedar');
    raise notice 'exposed schemas are now: %', cur || ',cedar';
  end if;
end $$;

notify pgrst, 'reload config';
notify pgrst, 'reload schema';
