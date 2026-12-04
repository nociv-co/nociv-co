-- NOCIV: Depop pieces on the shop + a fix for the public products view.
-- Safe to run twice.
--
-- 1. Two new columns on products:
--    depop_url   the Depop listing link. When it is set, the shop shows "Buy on Depop" instead of "Add to bag".
--    depop_size  the size shown on the card (Depop pieces are one of one, one size each).
-- 2. products_public (what the shop reads) gets those two columns.
-- 3. SECURITY FIX: products_public was writable by anyone (anon had INSERT, UPDATE, DELETE on it).
--    The view runs as its owner, so that skipped the products table's own rules.
--    The shop only ever reads it. Admin writes to products directly. So writes are taken away.

alter table public.products add column if not exists depop_url text;
alter table public.products add column if not exists depop_size text;

-- Only real Depop links are allowed in depop_url.
alter table public.products drop constraint if exists products_depop_url_check;
alter table public.products add constraint products_depop_url_check
  check (depop_url is null or depop_url ~* '^https://(www\.)?depop\.com/');

create or replace view public.products_public as
select id, name, description, price, shipping_cost, platform_fee_pct, category, status,
       image_url, extra_image_urls, stripe_price_id, inventory_count, shop, fulfillment_type,
       prodigi_sku, printify_product_id, created_at,
       depop_url, depop_size
from public.products;

revoke insert, update, delete, truncate, references, trigger on public.products_public from anon, authenticated;
grant select on public.products_public to anon, authenticated;
