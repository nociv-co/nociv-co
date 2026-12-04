-- NOCIV: Pin Packs. Safe to run twice.
--
-- Pins are no longer sold one at a time. The Art shop shows one Pin Pack card:
-- the buyer picks 3 or 6 designs. Pins ship on their own in a stamped envelope,
-- with their own shipping charge.
--
-- Settings (change them in Admin, NOCIV Shop, Pin Packs):
--   pin_pack_on       "true" shows the Pin Pack card, "false" hides it
--   pin_pack_3_price  price of a 3 pack (start: 5)
--   pin_pack_6_price  price of a 6 pack (start: 7)
--   pin_ship_price    pin envelope shipping, once per order (start: 1.50)
--
-- Which pins are in the pack: every Art product whose Type is Pin or Pins
-- (or marked Pin as an add-on), with a photo, not sold out, For sale or Coming soon.

insert into public.app_settings (key, value) values
  ('pin_pack_on', 'true'),
  ('pin_pack_3_price', '5'),
  ('pin_pack_6_price', '7'),
  ('pin_ship_price', '1.50')
on conflict (key) do nothing;

-- The shop reads these four settings, nothing else.
create or replace view public.pin_pack_public as
select key, value from public.app_settings
where key = any (array['pin_pack_on', 'pin_pack_3_price', 'pin_pack_6_price', 'pin_ship_price']);

revoke insert, update, delete, truncate, references, trigger on public.pin_pack_public from anon, authenticated;
grant select on public.pin_pack_public to anon, authenticated;
