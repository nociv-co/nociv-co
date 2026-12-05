// Supabase Edge Function: welcome-email (DEPLOYED 2026-12-05, Verify JWT OFF)
// Emails a new mailing list member their free shipping code, once.
// Called by the discount_code_welcome trigger (supabase-migration-welcome-email.sql).
// The call carries only a code id. Everything else is re-read from the database,
// so nobody can make this email a stranger or say something you did not write.
// Secrets used: RESEND_API_KEY, NOTIFY_EMAIL (reply-to), CUSTOMER_FROM (sender).

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') || '';
const NOTIFY_EMAIL = Deno.env.get('NOTIFY_EMAIL') || '';
const FROM_RAW = Deno.env.get('CUSTOMER_FROM') || Deno.env.get('PICKUP_FROM') || 'NOCIV <orders@nociv.co>';
const FROM_ADDR = (FROM_RAW.match(/<([^>]+)>/)?.[1] || FROM_RAW).trim();
const FROM = `NOCIV.CO <${FROM_ADDR}>`;
const SITE = (Deno.env.get('SITE_URL') || 'https://nociv.co').replace(/\/$/, '');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

const db = (path: string, init: RequestInit = {}) =>
  fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) },
  });

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

Deno.serve(async (req) => {
  try {
    const body = await req.json().catch(() => ({}));
    const id = Number(body.code_id);
    if (!Number.isFinite(id)) return json({ error: 'No code id.' }, 400);

    // Claim it first so it can only ever send once.
    const claim = await db(`discount_codes?id=eq.${id}&source=eq.signup&welcome_emailed_at=is.null`, {
      method: 'PATCH',
      body: JSON.stringify({ welcome_emailed_at: new Date().toISOString() }),
    });
    const rows = await claim.json();
    if (!Array.isArray(rows) || !rows.length) return json({ sent: false, reason: 'already sent or not a signup code' });

    const row = rows[0];
    const to = String(row.signup_contact || '').trim();
    if (!to.includes('@')) return json({ sent: false, reason: 'no email (phone signup)' });

    const code = String(row.code);
    const text = `You're on the list.\n\nFree shipping on your first order:\n\n${code}\n\nOne use. Put it in at checkout.\n\nShop: ${SITE}/shop\n\nWe only tell you where and when. No ads, no algorithms, just word of mouth.\n\nNOCIV.CO, Nothing Of Civilization. Phoenix, AZ\n\nYou got this because you joined the list at nociv.co. Not you, or want off the list? Just reply and we will take you off.`;
    const html = `<div style="display:none;max-height:0;overflow:hidden">Your one use free shipping code is inside.</div><div style="background:#e9e6df;padding:24px 12px"><div style="max-width:520px;margin:0 auto;background:#fff;border:2px solid #1a1a1a;padding:22px">
<table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse:collapse"><tr><td style="padding:0 12px 0 0;vertical-align:middle"><img src="https://nociv.co/email/logo.png" width="56" height="56" alt="NOCIV" style="display:block;border:0;border-radius:12px"></td><td style="vertical-align:middle"><div style="font:900 15px Helvetica,Arial,sans-serif;letter-spacing:.14em;color:#1a1a1a">NOCIV.CO</div><div style="font:12px Helvetica,Arial,sans-serif;color:#6b665c;margin-top:2px">Nothing Of Civilization. Phoenix, AZ</div></td></tr></table>
<h1 style="font:900 26px/1.15 Helvetica,Arial,sans-serif;margin:16px 0 8px;color:#1a1a1a">You're on the list.</h1>
<p style="margin:0 0 14px;font:16px/1.5 Helvetica,Arial,sans-serif;color:#1a1a1a">Free shipping on your first order:</p>
<div style="border:2px dashed #1a1a1a;padding:14px;text-align:center;font:900 26px Helvetica,Arial,sans-serif;letter-spacing:.12em;color:#1a1a1a">${esc(code)}</div>
<p style="margin:10px 0 18px;font:14px/1.5 Helvetica,Arial,sans-serif;color:#6b665c">One use. Put it in at checkout.</p>
<p style="margin:0 0 20px"><a href="${SITE}/shop" style="display:inline-block;background:#c8412f;color:#fff;text-decoration:none;font:900 14px Helvetica,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;padding:14px 22px">Shop with it</a></p>
<p style="margin:0 0 14px;font:14px/1.5 Helvetica,Arial,sans-serif;color:#1a1a1a">We only tell you where and when. No ads, no algorithms, just word of mouth.</p><p style="margin:0;padding-top:14px;border-top:1px solid #d9d3c4;font:12px/1.5 Helvetica,Arial,sans-serif;color:#6b665c">You got this because you joined the list at <a href="${SITE}" style="color:#6b665c">nociv.co</a>. Not you, or want off the list? Just reply to this email and we will take you off.</p></div></div>`;

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: [to],
        ...(NOTIFY_EMAIL ? { reply_to: NOTIFY_EMAIL } : {}),
        subject: 'Your free shipping code from NOCIV.CO',
        text,
        html,
      }),
    });
    if (!res.ok) {
      const err = await res.text();
      await db(`discount_codes?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ welcome_emailed_at: null }) });
      return json({ sent: false, error: err }, 502);
    }
    return json({ sent: true });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
