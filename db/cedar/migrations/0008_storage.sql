-- =====================================================================
-- CEDAR Moments — 0008 storage buckets
-- Creates CEDAR-only buckets in Supabase Storage. Guarded: skipped when the storage schema
-- does not exist (plain Postgres). Touches ONLY rows with these two ids; no policies are added
-- to storage.objects. Uploads/deletes are performed server-side with the service role, and
-- reads use the buckets' public URLs (object keys are unguessable UUID paths).
--
--   cedar-audio  : narration / music-mixed audio       (Free plan: 50 MB per object limit)
--   cedar-media  : illustrations, impact-story images
-- =====================================================================
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage.buckets not found - skipping CEDAR bucket creation';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values
    ('cedar-audio', 'cedar-audio', true, 52428800,
       array['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/wav']),
    ('cedar-media', 'cedar-media', true, 5242880,
       array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
  on conflict (id) do nothing;
end $$;
