-- Share to WhatsApp: the line a workspace likes to end every message with. Saved only by the app's server.
alter table public.organizations add column if not exists whatsapp_ending text
  check (whatsapp_ending is null or char_length(whatsapp_ending) <= 300);
