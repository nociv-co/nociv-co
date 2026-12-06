// Supabase Edge Function: create-checkout-session
//
// Called from shop.html when someone hits Checkout in their bag.
// Takes everything in the bag, checks every item is real, for sale and in
// stock (right size, right amount), adds shipping, and hands back a Stripe
// Checkout link.
//
// Shipping (set in Admin, Shipping section, stored in app_settings):
//   shipping_mode        "weight" (default) prices shipping from the bag's weight,
//                        "flat" uses shipping_flat for every order
//   shipping_rates       weight table, e.g. [{"up_to_oz":8,"price":3.5}, ...]
//   packaging_oz         poly mailer weight added to every order (default 1)
//   shipping_flat        flat rate per order in dollars, only used in flat mode
//   free_shipping_over   free shipping when the bag is at least this much, blank = never
//   pickup_enabled       "true" offers free local pickup (only when everything in the
//                        bag is made by you, never for Printify or Prodigi items)
//   pickup_label         what the pickup option says at checkout
//
// Pin Packs (Admin, NOCIV Shop, Pin Packs. SQL: supabase-migration-pin-packs.sql):
//   { pinPacks: [{ size: 3 or 6, pins: [productId, ...] }] } next to items.
//   Pins are never sold one at a time. A pack is one Stripe line at
//   pin_pack_3_price or pin_pack_6_price. Pins ship on their own in a stamped
//   envelope: pin_ship_price is added once per order, on top of package
//   shipping. Free shipping covers the package only. Pickup is free for all.
//   Each pin goes into checkout_carts as its own line (size "Pin pack of 3"),
//   so the webhook records which designs to pack and takes them off stock.
//
// Sale codes (Admin, Sales and Codes, table discount_codes):
//   { items, code }      applies the code: free shipping, % off or $ off
//   { check: true, code } just checks a code for the bag, no checkout
//   % and $ codes become a Stripe coupon (made once, saved on the code).
//
// Still accepts the old one-item call { productId, variantId } so nothing
// breaks mid-deploy.
//
// Deploy:
//   supabase functions deploy create-checkout-session --no-verify-jwt
//
// Secrets: STRIPE_SECRET_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//          SITE_URL (https://nociv.co)

import Stripe from "npm:stripe@17";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_LINES = 20;
const MAX_QTY = 10;
const MAX_PACKS = 5;
const POD = ["printify", "prodigi"];

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type CartLine = { productId: number; variantId: string | null; quantity: number };
type PinPack = { size: number; pins: number[] };

// Turns whatever the page sent into a clean list: whole numbers, 1 to 10
// each, duplicate lines (same item, same size) merged together.
export function normalizeItems(body: any): CartLine[] {
  const raw = Array.isArray(body?.items)
    ? body.items
    : (body?.productId ? [{ productId: body.productId, variantId: body.variantId, quantity: 1 }] : []);
  const merged = new Map<string, CartLine>();
  for (const r of raw.slice(0, 50)) {
    const productId = Number(r?.productId);
    if (!Number.isInteger(productId) || productId <= 0) continue;
    const variantId = r?.variantId ? String(r.variantId) : null;
    let quantity = Math.floor(Number(r?.quantity ?? 1));
    if (!Number.isFinite(quantity) || quantity < 1) quantity = 1;
    const key = productId + "|" + (variantId ?? "");
    const prev = merged.get(key);
    merged.set(key, { productId, variantId, quantity: Math.min(MAX_QTY, (prev?.quantity ?? 0) + quantity) });
  }
  return [...merged.values()].slice(0, MAX_LINES);
}

// Pin packs as sent by the page. Returns null if any pack is malformed.
export function normalizePacks(body: any): PinPack[] | null {
  if (body?.pinPacks === undefined || body?.pinPacks === null) return [];
  if (!Array.isArray(body.pinPacks) || body.pinPacks.length > MAX_PACKS) return null;
  const out: PinPack[] = [];
  for (const p of body.pinPacks) {
    const size = Number(p?.size);
    if (size !== 3 && size !== 6) return null;
    if (!Array.isArray(p?.pins) || p.pins.length !== size) return null;
    const pins = p.pins.map((x: unknown) => Number(x));
    if (pins.some((x: number) => !Number.isInteger(x) || x <= 0)) return null;
    out.push({ size, pins });
  }
  return out;
}

// A product counts as a pin design for packs.
export function isPinProduct(p: any): boolean {
  return !!p && (p.bundle_kind === "pin" || /^pins?$/i.test(String(p.category ?? "").trim()));
}

export function money(v: unknown): number | null {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(String(v).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const toCents = (dollars: number) => Math.round(dollars * 100);

// Packed weight in ounces. Uses the weight from Admin, or a guess from the
// name so shipping still works for products nobody weighed yet.
export function guessWeightOz(p: any): number {
  const w = Number(p?.ship_weight_oz);
  if (Number.isFinite(w) && w > 0) return w;
  const t = `${p?.name ?? ""} ${p?.category ?? ""}`.toLowerCase();
  if (/hood|sweat|jacket|coat|fleece/.test(t)) return 18;
  if (/pant|jean|trouser|cargo|denim/.test(t)) return 20;
  if (/crew|long ?sleeve|flannel/.test(t)) return 12;
  if (/short/.test(t)) return 8;
  if (/tank|hat|cap|beanie|sock|bandana|tote/.test(t)) return 4;
  if (/zine|sticker|patch|card|print|poster/.test(t)) return 3;
  if (/tee|t-shirt|shirt/.test(t)) return 6;
  return 8;
}

export const DEFAULT_RATES = [
  { up_to_oz: 8, price: 3.5 }, { up_to_oz: 15.99, price: 7.5 }, { up_to_oz: 32, price: 10 },
  { up_to_oz: 48, price: 12 }, { up_to_oz: null, price: 15 },
];

export function parseRates(raw: unknown): { up_to_oz: number | null; price: number }[] {
  try {
    const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!Array.isArray(arr)) return DEFAULT_RATES;
    const clean = arr
      .map((r: any) => ({ up_to_oz: r?.up_to_oz === null || r?.up_to_oz === "" || r?.up_to_oz === undefined ? null : Number(r.up_to_oz), price: Number(r?.price) }))
      .filter((r) => Number.isFinite(r.price) && r.price >= 0 && (r.up_to_oz === null || (Number.isFinite(r.up_to_oz) && r.up_to_oz > 0)));
    if (!clean.length) return DEFAULT_RATES;
    return clean.sort((a, b) => (a.up_to_oz ?? Infinity) - (b.up_to_oz ?? Infinity));
  } catch { return DEFAULT_RATES; }
}

// Price for a package of this many ounces: the first tier it fits in.
// Heavier than every tier: the last tier's price.
export function rateFor(oz: number, rates: { up_to_oz: number | null; price: number }[]): number {
  for (const r of rates) if (r.up_to_oz === null || oz <= r.up_to_oz) return r.price;
  return rates[rates.length - 1].price;
}

// 14 becomes "about 2 weeks", 10 becomes "about 10 days".
export function leadPhrase(days: number): string {
  if (days === 1) return "1 day";
  return days % 7 === 0 ? `about ${days / 7} ${days === 7 ? "week" : "weeks"}` : `about ${days} days`;
}

export const cleanCode = (c: unknown) => String(c ?? "").replace(/\s/g, "").toUpperCase().slice(0, 40);

// Is this code usable right now? Returns a reason when it isn't.
export function codeProblem(row: any, subtotal: number | null, now = new Date()): string | null {
  if (!row) return "That code doesn't exist. Check the spelling.";
  if (!row.active) return "That code is turned off.";
  if (row.expires_at && new Date(row.expires_at) <= now) return "That code has ended.";
  if (row.max_uses !== null && row.max_uses !== undefined && Number(row.uses) >= Number(row.max_uses)) {
    return row.source === "signup" ? "That free shipping code was already used." : "That code is all used up.";
  }
  const min = money(row.min_subtotal);
  if (subtotal !== null && min !== null && min > 0 && subtotal < min) return `That code needs a bag of at least $${min.toFixed(2)}.`;
  return null;
}

export function codeLabel(row: any): string {
  if (row.kind === "free_shipping") return "Free shipping";
  if (row.kind === "percent") return `${Number(row.value)}% off`;
  return `$${Number(row.value).toFixed(2)} off`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const code = cleanCode(body?.code);
    let codeRow: any = null;
    if (code) {
      const { data } = await supabase.from("discount_codes").select("*").eq("code", code).maybeSingle();
      codeRow = data ?? null;
    }

    // Just checking a code from the bag.
    if (body?.check) {
      if (!code) return reply({ ok: false, error: "Type a code first." });
      const problem = codeProblem(codeRow, null);
      if (problem) return reply({ ok: false, error: problem });
      return reply({ ok: true, code, kind: codeRow.kind, value: Number(codeRow.value), label: codeLabel(codeRow), min_subtotal: money(codeRow.min_subtotal) });
    }

    const lines = normalizeItems(body);
    const packs = normalizePacks(body);
    if (packs === null) return reply({ error: "Something is off with a pin pack. Remove it and pick your pins again." }, 400);
    if (!lines.length && !packs.length) return reply({ error: "Your bag is empty." }, 400);

    const productIds = [...new Set(lines.map((l) => l.productId))];
    const pinIds = [...new Set(packs.flatMap((p) => p.pins))];
    const allIds = [...new Set([...productIds, ...pinIds])];
    const { data: products, error: pErr } = await supabase.from("products").select("*").in("id", allIds);
    if (pErr) throw pErr;
    let variants: any[] = [];
    if (productIds.length) {
      const { data: vRows, error: vErr } = await supabase.from("product_variants").select("*").in("product_id", productIds);
      if (vErr) throw vErr;
      variants = vRows ?? [];
    }

    const productById = new Map((products ?? []).map((p: any) => [Number(p.id), p]));
    const variantsByProduct = new Map<number, any[]>();
    for (const v of variants) {
      const k = Number(v.product_id);
      variantsByProduct.set(k, [...(variantsByProduct.get(k) ?? []), v]);
    }

    // Made to order cap: how many are already waiting to be made, per product.
    const openByProduct = new Map<number, number>();
    if ((products ?? []).some((p: any) => p.made_to_order === true && p.made_to_order_limit != null)) {
      const { data: openOrders } = await supabase.from("orders").select("items, make_status").eq("made_to_order", true);
      for (const o of openOrders ?? []) {
        if (o.make_status === "ready" || o.make_status === "cancelled" || !Array.isArray(o.items)) continue;
        for (const i of o.items) {
          const id = Number(i?.product_id);
          if (Number.isFinite(id)) openByProduct.set(id, (openByProduct.get(id) ?? 0) + (Math.floor(Number(i?.quantity)) || 1));
        }
      }
    }

    // Check every line before Stripe ever sees it.
    const checked: { line: CartLine; product: any; variant: any | null }[] = [];
    for (const line of lines) {
      const product = productById.get(line.productId);
      if (!product) return reply({ error: "Something in your bag isn't available anymore. Remove it and try again." }, 400);
      const name = product.name || "An item";
      if (isPinProduct(product) && product.shop === "art") {
        // Pins only sell in packs now.
        return reply({ error: `Pins come in packs of 3 or 6 now. Remove ${name} and pick a Pin Pack.` }, 400);
      }
      if (product.status !== "for_sale") return reply({ error: `${name} isn't for sale right now.` }, 400);
      if (!product.stripe_price_id && !(Number(product.price) > 0)) return reply({ error: `${name} isn't set up for checkout yet.` }, 400);

      const sizes = variantsByProduct.get(line.productId) ?? [];
      let variant: any = null;
      // Made to order items have no stock limit, they are made after the sale.
      const madeToOrder = product.made_to_order === true;
      if (madeToOrder && product.made_to_order_limit != null) {
        const room = Number(product.made_to_order_limit) - (openByProduct.get(line.productId) ?? 0);
        const inBag = lines.filter((l) => l.productId === line.productId).reduce((n, l) => n + l.quantity, 0);
        if (room <= 0) return reply({ error: `Pre-orders for ${name} are full right now. Check back soon.` }, 400);
        if (inBag > room) return reply({ error: `Only ${room} pre-order${room === 1 ? "" : "s"} left for ${name}.` }, 400);
      }
      if (sizes.length) {
        variant = sizes.find((v) => String(v.id) === line.variantId) ?? null;
        if (!variant) return reply({ error: `Pick a size for ${name}.` }, 400);
        const left = Number(variant.inventory_count ?? 0);
        if (!madeToOrder && left <= 0) return reply({ error: `${name} in ${variant.size} just sold out.` }, 400);
        if (!madeToOrder && line.quantity > left) return reply({ error: `Only ${left} left of ${name} in ${variant.size}.` }, 400);
      } else if (!madeToOrder && !POD.includes(product.fulfillment_type) && product.inventory_count !== null && product.inventory_count !== undefined) {
        const left = Number(product.inventory_count);
        if (left <= 0) return reply({ error: `${name} just sold out.` }, 400);
        if (line.quantity > left) return reply({ error: `Only ${left} left of ${name}.` }, 400);
      }
      checked.push({ line, product, variant });
    }

    // Shipping and pin pack settings
    const { data: settingRows } = await supabase.from("app_settings").select("key, value")
      .in("key", ["shipping_flat", "free_shipping_over", "pickup_enabled", "pickup_label", "shipping_mode", "shipping_rates", "packaging_oz", "free_shipping_all",
        "pin_pack_on", "pin_pack_3_price", "pin_pack_6_price", "pin_ship_price"]);
    const setting = Object.fromEntries((settingRows ?? []).map((r: any) => [r.key, r.value]));
    const flat = money(setting.shipping_flat) ?? 5;
    const freeOver = money(setting.free_shipping_over);
    const pickupOn = String(setting.pickup_enabled ?? "true").toLowerCase() === "true";
    const pickupLabel = (setting.pickup_label || "Local pickup, Phoenix").slice(0, 100);
    const byWeight = String(setting.shipping_mode ?? "weight").toLowerCase() !== "flat";
    const packaging = money(setting.packaging_oz) ?? 1;

    // Pin packs: every pick must be a real pin design that is in stock.
    const packPrice: Record<number, number | null> = { 3: money(setting.pin_pack_3_price), 6: money(setting.pin_pack_6_price) };
    const pinShip = money(setting.pin_ship_price) ?? 1.5;
    const packLines: { size: number; price: number; names: string[]; counts: Map<number, number> }[] = [];
    if (packs.length) {
      if (String(setting.pin_pack_on ?? "false").toLowerCase() !== "true") return reply({ error: "Pin packs are paused right now. Remove the pack to check out." }, 400);
      const picked = new Map<number, number>();
      for (const pack of packs) {
        const price = packPrice[pack.size];
        if (price === null || price <= 0) return reply({ error: `The ${pack.size} pack isn't priced yet. Remove it to check out.` }, 400);
        const counts = new Map<number, number>();
        const names: string[] = [];
        for (const id of pack.pins) {
          const p = productById.get(id);
          if (!p || !isPinProduct(p) || !p.image_url || !["for_sale", "coming_soon"].includes(p.status)) {
            return reply({ error: "One of the pins in your pack isn't available anymore. Remove the pack and pick again." }, 400);
          }
          counts.set(id, (counts.get(id) ?? 0) + 1);
          picked.set(id, (picked.get(id) ?? 0) + 1);
          names.push(p.name || "Pin");
        }
        packLines.push({ size: pack.size, price, names, counts });
      }
      for (const [id, n] of picked) {
        const p = productById.get(id);
        if (p.inventory_count !== null && p.inventory_count !== undefined && n > Number(p.inventory_count)) {
          const left = Math.max(0, Number(p.inventory_count));
          return reply({ error: left ? `Only ${left} left of the ${p.name} pin. Swap it in your pack.` : `The ${p.name} pin just sold out. Swap it in your pack.` }, 400);
        }
      }
    }

    const packSubtotal = packLines.reduce((s, p) => s + p.price, 0);
    const subtotal = checked.reduce((sum, c) => sum + (Number(c.product.price) || 0) * c.line.quantity, 0) + packSubtotal;
    const hasPod = checked.some((c) => POD.includes(c.product.fulfillment_type));
    const mtoDays = Math.max(0, ...checked.filter((c) => c.product.made_to_order === true).map((c) => Number(c.product.lead_time_days) || 14));
    // Package weight: only the pieces that go in the package. Pins go by envelope.
    const totalOz = checked.length ? checked.reduce((sum, c) => sum + guessWeightOz(c.product) * c.line.quantity, 0) + packaging : 0;
    const shipPrice = checked.length ? (byWeight ? rateFor(totalOz, parseRates(setting.shipping_rates)) : flat) : 0;
    const pinEnvelope = packLines.length ? pinShip : 0;

    // Sale code, checked again here (the bag check is only a preview).
    if (code) {
      const problem = codeProblem(codeRow, subtotal);
      if (problem) return reply({ error: problem }, 400);
    }
    const codeFreeShip = codeRow?.kind === "free_shipping";
    const freeAll = String(setting.free_shipping_all ?? "false").toLowerCase() === "true"; // the Free shipping switch in Admin, Shipping
    const freeShipping = codeFreeShip || freeAll || (freeOver !== null && freeOver > 0 && subtotal >= freeOver);

    // One shipping line at checkout: the package (free or not) plus the pin envelope.
    const pkgAmount = freeShipping ? 0 : shipPrice;
    let shipName: string;
    if (!checked.length) shipName = "Pins by mail (stamped envelope, no tracking)";
    else if (freeShipping) shipName = (codeFreeShip ? `Free shipping (${code})` : "Free shipping") + (pinEnvelope ? " + pins by envelope" : "");
    else shipName = "Shipping (USPS Ground Advantage)" + (pinEnvelope ? " + pins by envelope" : "");

    const shippingOptions: any[] = [{
      shipping_rate_data: {
        type: "fixed_amount",
        fixed_amount: { amount: toCents(pkgAmount + pinEnvelope), currency: "usd" },
        display_name: shipName,
        // A made to order bag has no honest delivery estimate, the message at checkout says it instead.
        ...(mtoDays ? {} : {
          delivery_estimate: {
            minimum: { unit: "business_day", value: hasPod ? 5 : 3 },
            maximum: { unit: "business_day", value: hasPod ? 12 : 7 },
          },
        }),
        metadata: { method: "ship" },
      },
    }];
    if (pickupOn && !hasPod) {
      shippingOptions.push({
        shipping_rate_data: {
          type: "fixed_amount",
          fixed_amount: { amount: 0, currency: "usd" },
          display_name: pickupLabel,
          metadata: { method: "pickup" },
        },
      });
    }

    // Save the bag so the webhook knows exactly what was bought, sizes included.
    // Each pin in a pack is its own line, so the order shows which designs to pack.
    const cartItems: any[] = checked.map((c) => ({
      productId: c.line.productId,
      variantId: c.variant ? String(c.variant.id) : null,
      size: c.variant ? c.variant.size : null,
      quantity: c.line.quantity,
    }));
    for (const pl of packLines) {
      for (const [id, n] of pl.counts) cartItems.push({ productId: id, variantId: null, size: `Pin pack of ${pl.size}`, quantity: n });
    }
    const { data: cart, error: cartErr } = await supabase.from("checkout_carts")
      .insert([{ items: cartItems }]).select().single();
    if (cartErr || !cart) throw cartErr ?? new Error("Could not save the bag.");

    const single = cartItems.length === 1 && !packLines.length ? cartItems[0] : null;
    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { apiVersion: "2024-06-20" });
    const siteUrl = Deno.env.get("SITE_URL") || "https://nociv.co";

    // % or $ off codes use a Stripe coupon, made the first time the code is used.
    const wantsCoupon = codeRow && (codeRow.kind === "percent" || codeRow.kind === "amount") && Number(codeRow.value) > 0;
    async function makeCoupon(): Promise<string> {
      const c = await stripe.coupons.create({
        name: code,
        duration: "once",
        ...(codeRow.kind === "percent"
          ? { percent_off: Number(codeRow.value) }
          : { amount_off: toCents(Number(codeRow.value)), currency: "usd" }),
      });
      await supabase.from("discount_codes").update({ stripe_coupon_id: c.id }).eq("id", codeRow.id);
      return c.id;
    }
    let couponId: string | null = wantsCoupon ? (codeRow.stripe_coupon_id || await makeCoupon()) : null;

    // Uses the saved Stripe price when it exists. If it does not (no price saved, or a
    // price made with the test keys while the site now runs on live keys), the price
    // set in Admin is sent instead, so switching test to live never breaks checkout.
    const inlinePrice = (c: { line: CartLine; product: any; variant: any | null }) => ({
      price_data: {
        currency: "usd",
        unit_amount: toCents(Number(c.product.price)),
        product_data: {
          name: String(c.product.name || "NOCIV item").slice(0, 250),
          ...(c.variant?.size ? { description: `Size: ${c.variant.size}` } : {}),
          ...(c.product.image_url && /^https:\/\//.test(c.product.image_url) ? { images: [c.product.image_url] } : {}),
        },
      },
      quantity: c.line.quantity,
    });
    let useInline = false;
    const productLines = () => checked.map((c) => (!useInline && c.product.stripe_price_id)
      ? { price: c.product.stripe_price_id, quantity: c.line.quantity }
      : inlinePrice(c));
    const lineItems: any[] = [];
    for (const pl of packLines) {
      lineItems.push({
        price_data: {
          currency: "usd",
          unit_amount: toCents(pl.price),
          product_data: { name: `Pin Pack of ${pl.size}`, description: pl.names.join(", ").slice(0, 300) || "Pins" },
        },
        quantity: 1,
      });
    }

    const params = (coupon: string | null): any => ({
      mode: "payment",
      line_items: [...productLines(), ...lineItems],
      shipping_address_collection: { allowed_countries: ["US"] },
      shipping_options: shippingOptions,
      ...(mtoDays ? { custom_text: { submit: { message: `Made to order. We make it after you order, so it ships in ${leadPhrase(mtoDays)}.` } } } : {}),
      // Stripe allows either our code or its own promo box, not both.
      ...(coupon ? { discounts: [{ coupon }] } : (code ? {} : { allow_promotion_codes: true })),
      success_url: `${siteUrl}/shop.html?checkout=success`,
      cancel_url: `${siteUrl}/shop.html?checkout=cancelled`,
      metadata: {
        cart_id: String(cart.id),
        ...(code ? { discount_code: code } : {}),
        // Package weight only. A pins-only order has no package.
        ...(totalOz > 0 ? { ship_weight_oz: String(Math.round(totalOz * 10) / 10) } : {}),
        ...(packLines.length ? { pin_packs: String(packLines.length), pin_envelope: "yes" } : {}),
        // Kept for one-item orders so an older webhook could still read it.
        ...(single ? { product_id: String(single.productId) } : {}),
        ...(single?.variantId ? { variant_id: single.variantId } : {}),
        ...(single?.size ? { size: String(single.size).slice(0, 100) } : {}),
      },
    });

    // Test and live keys do not share prices or coupons. If Stripe says a saved one is
    // missing, fix that one thing and try again (at most once for each).
    let session: any = null;
    let fixedCoupon = false;
    for (let attempt = 0; attempt < 3 && !session; attempt++) {
      try {
        session = await stripe.checkout.sessions.create(params(couponId));
      } catch (e: any) {
        const msg = String(e?.message ?? "");
        const param = String(e?.param ?? "");
        if (!useInline && (/price/i.test(param) || /no such price/i.test(msg))) { useInline = true; continue; }
        if (couponId && !fixedCoupon && (/coupon|discount/i.test(param) || /coupon/i.test(msg))) { fixedCoupon = true; couponId = await makeCoupon(); continue; }
        throw e;
      }
    }
    if (!session) throw new Error("Stripe did not make a checkout.");

    return reply({ url: session.url });
  } catch (err) {
    console.error("create-checkout-session error:", err);
    return reply({ error: "Something went wrong starting checkout. Try again in a minute." }, 500);
  }
});
