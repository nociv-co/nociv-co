-- NOCIV welcome email. Safe to run twice. ALREADY RUN on the live database 2026-12-05.
-- When someone joins the list with an email, the welcome-email edge function
-- sends them their free shipping code. Each code is emailed at most once.

create extension if not exists pg_net with schema extensions;
alter table public.discount_codes add column if not exists welcome_emailed_at timestamptz;

create or replace function public.discount_code_welcome() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  begin
    perform net.http_post(
      url := 'https://vscombrgcdtrfndqyugb.supabase.co/functions/v1/welcome-email',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object('code_id', new.id),
      timeout_milliseconds := 8000
    );
  exception when others then
    null; -- an email problem must never block a signup
  end;
  return null;
end $$;
revoke execute on function public.discount_code_welcome() from public, anon, authenticated;

drop trigger if exists discount_code_welcome on public.discount_codes;
create trigger discount_code_welcome after insert on public.discount_codes
  for each row when (new.source = 'signup') execute function public.discount_code_welcome();
