# Case Zero game plan

Case Zero (casezerotech.com): software to hardware, like Tinkercad for everyday people and engineers, zero learning curve. Own, fix and tweak what you buy. For profit, B2C and B2B. Growth by word of mouth and shared builds, never paid ads.

## The 3 moving parts

| Part | What it is | Today |
| --- | --- | --- |
| 1. Shop | Finished builds, enclosures, soldering kits. Track manufacturing method, BOM cost, margin per item. | Nothing for sale. Admin has notes for Base, Premium, FACETYPE kits. NOCIV Shop checkout (Stripe, Resend, Shippo) already works and can be reused. |
| 2. Cortex | Beginner brain picker: brainstorm, pick a microcontroller, instant cost, skill and tools estimate. Body metaphors: brain, nerves, senses, limbs and voice, with cluster diagrams and presets. Optional affiliate links (DigiKey, Amazon), optional PCB step (JLCPCB). | In pieces: brain info, compatibility copilot, cost ledger, PCB generator. No skill or tools estimate, no body metaphor view, no affiliate tags. |
| 3. Body Builder + Simulator + Export | Enclosure presets XS, S, M, L, attachments (handles, latches, key locks, battery holders), exact scale cutouts, live simulator with the Cortex inside powering on, STL export (city libraries print), or send out. | Strongest part. 17 projects, about 20 shapes, 89 parts, PLAY simulator, many export types. Exports not verified against the screen. No XS/S/M/L naming. |

## Lane by lane audit (2026-12-07)

**CEO.** The product is deeper than most paid tools, but nobody can find it and it earns nothing. It is noindex, buried in a clothing site, and its Tools card was removed. Default: give it its own front door at casezerotech.com, keep one codebase.

**Computer Scientist.** Geometry and PCB generation are real work, and firmware compiles in CI for every preset. The weak spot is trust: a past run said several exports do not match the screen, and nothing checks it. A wrong print kills word of mouth. Default: an automated export check for every preset before new features.

**Product Developer.** Body Builder is ahead, Cortex is behind, Shop is empty. Presets are fun but have no skill level, tools list or published BOM. Default: pick one flagship preset (recommend Macro Pad: cheap, 5 parts, useful to engineers and beginners) and turn it into the first kit and the first Cortex walkthrough.

**Software Engineer.** Static site, offline PWA, green CI, crash-safe autosave: good base. Risks: builder.js is a 4,404 line file with very long lines, saves are only in one browser, 48 stale branches, PR #68 waiting. Default: no rewrite. Add tests around exports, split files only where we touch them, prune merged branches.

**Accountant.** Revenue today is zero. Cheapest first money: affiliate tags on the parts links the builder already shows (Amazon Associates now, DigiKey later; confirm rates and terms before counting on them). Next: one kit with a tracked BOM and margin. Hosting cost is near zero on Cloudflare static. Default: no paid tier until kits sell.

**Design / UX.** The phone layout is tight and on brand: warm canvas, hardware look, clear Start Hub. Gaps: many controls at once in Simple mode, no "you are done, here is what to do next" moment after export, no gallery to show off a build. Default: after download, one screen that says print it here, buy the parts here, share it here.

## Decision 2026-12-07: casezerotech.com is its own thing

Jasilyn: Case Zero gets its own Cloudflare account and its own site at casezerotech.com, separate from nociv.co.

### Plan (approved 2026-12-07: new private repo on her GitHub, existing Supabase account)

- **New private repo `nociv-co/casezero`** (default). Not the old public `case-zero-builder` repo (last push 2026-10-04, stale), and not a folder inside nociv-co (that repo is public and deploys nociv.co).
- **Starter files that move** (about 4 MB):
  - `casezero/build/*` to `build/` (builder.js, parts.js, geo.js, board.js, wiring.js, capture.js, char3d.js, charm_carabiner_hook.js, index.html, manifest.json, sw.js)
  - `casezero/build/ci/*` to `ci/`, `.github/workflows/ci.yml` (paths updated)
  - `vendor/three`, `vendor/clipper`, `vendor/jsqr` (the builder loads these from `/vendor/`)
  - `claude/` docs
  - New: `index.html` landing page (Build, Learn, Shop), own icons, `build.sh` and `wrangler.jsonc` for the new account
- **Small edits so it stands alone:** swap `/icons/shop-*.png` for Case Zero icons, drop links to nociv.co pages (about, community, creator-tools), remove `noindex`, title "Case Zero Builder".
- **Stays in nociv-co for now:** backend/ (Stripe, Resend, Shippo functions shared with the NOCIV shop).
- **Supabase vs Cloudflare:** Cloudflare hosts the site (free static hosting, domain, SSL). Supabase is the backend: sign in, saved builds, gallery, kit orders, Stripe and Resend functions, the same tools the NOCIV shop already uses. Cloudflare D1 and KV are not needed. Create a new Supabase project "casezero" in her existing account at Step 3 (first kit) or Step 5 (accounts), not before. Note: free Supabase projects pause after about a week with no traffic, so upgrade before real orders.
- **nociv.co/casezero/build/** keeps running until casezerotech.com is live, then redirects there.
- **Cloudflare:** Workers with static assets from Git (same setup as nociv.co): build command `bash build.sh`, deploy `npx wrangler deploy`, custom domain casezerotech.com.

This becomes Step 0. Export Truth stays Step 1 and runs in the new repo.

## Recommended Step 1: Export Truth

Make every preset's downloaded files match what the screen shows, and keep it that way.

- An automated check that loads each of the 17 presets, exports, and compares piece count, outer size and cutout positions to the 3D view. Runs in CI.
- Fix the mismatches it finds.
- Add the Amazon affiliate tag to existing parts links in the same pass (tiny change, first revenue).

Why first: every later step (Shop kits, shared builds, B2B) sells the promise that what you design is what you get. Without it, the first bad print is the last visit.

Default size: about 1 to 2 working sessions. Not started. Waiting on Jasilyn's yes.

## Then (proposed order)

2. casezerotech.com front door: a landing page with 3 doors (Build, Learn with Cortex, Shop), the builder linked, email signup, indexable.
3. Flagship kit: Macro Pad as Shop item 1 (BOM, margin, Stripe checkout reusing the NOCIV backend), with a matching Cortex walkthrough.
4. Cortex v1: body metaphor picker (brain, nerves, senses, limbs and voice), cost, skill and tools estimate, presets.
5. Accounts and public gallery: Supabase sign-in, saved builds, share a build page (the Instructables style loop).
6. B2B: classroom and makerspace packs, bulk kits, white label enclosures. Only after 3 to 5 are proven.

## Open questions for Jasilyn

- Should Case Zero leave the NOCIV brand fully (own site, own look) or stay a NOCIV product with its own domain? Default: own domain, same raw look, "by NOCIV" credit.
- Which kit ships first? Default: Macro Pad.
