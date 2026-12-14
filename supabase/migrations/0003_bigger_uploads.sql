-- Uploads now go straight from the browser to storage (no 4.5 MB server limit).
-- Allow originals up to 50 MB (Supabase free plan's maximum) and the formats we accept.
update storage.buckets
   set file_size_limit = 52428800,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']
 where id = 'media';
