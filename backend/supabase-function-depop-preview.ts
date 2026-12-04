// Supabase Edge Function: depop-preview
//
// Called from admin.html's Depop panel. Takes a Depop listing link, reads the
// listing's public page (the same info a text message link preview shows),
// and hands back name, price, size, description and the main photo.
// The photo is copied into the product-images bucket so the shop never
// depends on Depop's image links staying the same.
//
// If Depop blocks the read, it returns { ok: false } and the admin form just
// lets you type the fields yourself. Nothing breaks.
//
// SECURITY: admin only (same check as create-stripe-price). Only depop.com and
// depop.app.link links are fetched, so this can not be used to fetch other sites.
//
// Deploy with Verify JWT OFF (the login is checked inside, like create-stripe-price).
// Secrets: none new. SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY are added by Supabase.

const ADMIN_EMAIL = (Deno.env.get("ADMIN_EMAIL") || "nociv.co@gmail.com").toLowerCase();
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const ALLOWED = /^(www\.)?depop\.com$|^depop\.app\.link$/i;
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

function decode(s: string) {
  return s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).trim();
}
function meta(html: string, key: string): string {
  // <meta property="og:title" content="..."> in either attribute order
  const k = key.replace(/[.:]/g, (c) => "\\" + c);
  const a = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)["']`, "i"));
  const b = html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`, "i"));
  return decode((a && a[1]) || (b && b[1]) || "");
}
// Pull the first "key": value from any JSON-LD block on the page.
function ld(html: string, key: string): string {
  const blocks = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  for (const b of blocks) {
    const m = b.match(new RegExp(`"${key}"\\s*:\\s*"?([^",}\\]]+)"?`, "i"));
    if (m) return decode(m[1]);
  }
  return "";
}
function cleanTitle(t: string) {
  return t.replace(/\s*[|\-–]\s*Depop\s*$/i, "").replace(/\s+/g, " ").trim().slice(0, 120);
}
function findSize(...texts: string[]) {
  for (const t of texts) {
    const m = (t || "").match(/\bsize[:\s]+([A-Z0-9]{1,4}(?:\/[A-Z0-9]{1,4})?|XX?S|XX?L|XXXL|S|M|L)\b/i);
    if (m) return m[1].toUpperCase();
  }
  return "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    // 1. Must be the admin
    const auth = req.headers.get("Authorization") || "";
    if (!auth.toLowerCase().startsWith("bearer ")) return json({ ok: false, error: "Log in to Admin first." }, 401);
    const who = await fetch(`${SB_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: Deno.env.get("SUPABASE_ANON_KEY")! } });
    if (!who.ok) return json({ ok: false, error: "Log in to Admin first." }, 401);
    const me = await who.json().catch(() => ({}));
    if (String(me?.email || "").toLowerCase() !== ADMIN_EMAIL) return json({ ok: false, error: "Only the admin can do this." }, 403);

    // 2. Check the link
    const { url } = await req.json().catch(() => ({}));
    let u: URL;
    try { u = new URL(String(url || "").trim()); } catch { return json({ ok: false, error: "That is not a link." }, 400); }
    if (u.protocol !== "https:" || !ALLOWED.test(u.hostname)) return json({ ok: false, error: "Paste a Depop link (depop.com or depop.app.link)." }, 400);

    // 3. Read the page. Follow redirects by hand so every hop stays on Depop.
    let html = "", finalUrl = u.toString();
    for (let hop = 0; hop < 5; hop++) {
      const r = await fetch(finalUrl, { headers: { "User-Agent": UA, "Accept": "text/html", "Accept-Language": "en-US" }, redirect: "manual" });
      if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
        const next = new URL(r.headers.get("location")!, finalUrl);
        if (!ALLOWED.test(next.hostname)) break; // app store or anything else: stop, use what we have
        finalUrl = next.toString();
        continue;
      }
      if (!r.ok) return json({ ok: false, error: `Depop said ${r.status}. Fill in the fields yourself.` });
      html = await r.text();
      break;
    }
    if (!html) return json({ ok: false, error: "Could not read that page. Fill in the fields yourself." });

    // The real listing link: og:url if it is on depop.com, else where we ended up.
    const ogUrl = meta(html, "og:url");
    let depopUrl = /^https:\/\/(www\.)?depop\.com\//i.test(ogUrl) ? ogUrl : finalUrl;
    if (!/^https:\/\/(www\.)?depop\.com\//i.test(depopUrl)) depopUrl = "";
    // Branch links (depop.app.link) sometimes carry the real link in $canonical_url or a JS redirect.
    if (!depopUrl) {
      const m = html.match(/https:\\?\/\\?\/(?:www\.)?depop\.com\\?\/products\\?\/[A-Za-z0-9\-_]+\\?\/?/);
      if (m) depopUrl = m[0].replace(/\\\//g, "/");
    }

    const title = cleanTitle(meta(html, "og:title") || meta(html, "twitter:title") || ld(html, "name"));
    const description = (meta(html, "og:description") || meta(html, "description") || ld(html, "description")).slice(0, 1500);
    const priceRaw = meta(html, "product:price:amount") || meta(html, "og:price:amount") || ld(html, "price");
    const price = parseFloat(String(priceRaw).replace(/[^0-9.]/g, "")) || null;
    const size = findSize(ld(html, "size"), description, title);
    const imageSrc = meta(html, "og:image") || meta(html, "twitter:image") || ld(html, "image");

    // 4. Copy the photo into our own storage
    let image_url = "";
    if (imageSrc && /^https:\/\//i.test(imageSrc)) {
      try {
        const img = await fetch(imageSrc, { headers: { "User-Agent": UA } });
        const type = img.headers.get("content-type") || "";
        if (img.ok && type.startsWith("image/")) {
          const bytes = new Uint8Array(await img.arrayBuffer());
          if (bytes.length < 12_000_000) {
            const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
            const name = `depop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
            const up = await fetch(`${SB_URL}/storage/v1/object/product-images/${name}`, {
              method: "POST",
              headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": type, "x-upsert": "false" },
              body: bytes,
            });
            if (up.ok) image_url = `${SB_URL}/storage/v1/object/public/product-images/${name}`;
          }
        }
      } catch { /* photo is optional, the form lets her upload one */ }
    }

    const got = [title, price, image_url].filter(Boolean).length;
    return json({ ok: got > 0, name: title, price, size, description, image_url, depop_url: depopUrl,
      note: got === 3 ? "" : "Some fields did not come through. Fill in what is missing." });
  } catch (e) {
    return json({ ok: false, error: "Something went wrong reading Depop. Fill in the fields yourself." }, 200);
  }
});
