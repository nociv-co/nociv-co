# Case Zero status

Last updated: 2026-12-07 (setup session: first audit, core docs created)

Read this first every session, then team-lanes.md and game-plan.md. Update it at the end of every work session.

## Where things live

| What | Where |
| --- | --- |
| Repo | nociv-co/casezero (private, starter set ready 2026-12-07, waiting on Jasilyn to create the empty repo) |
| Site | casezerotech.com, own Cloudflare account (nameservers set at Namecheap, waiting to go active) |
| Home page | index.html (3 doors: Build, Cortex early preview, Shop coming soon) |
| Builder (old testbed, still live) | nociv.co/casezero/build/, retire with a redirect once casezerotech.com is live |
| Builder code | build/ (builder.js 4,404 lines, parts.js, geo.js, board.js, wiring.js, capture.js, char3d.js, index.html, sw.js) |
| Admin notes | admin-casezero.js (private notes, kits listed: Base, Premium, FACETYPE) |
| CI | .github/workflows/ci.yml: firmware check for every preset (ci/firmware.mjs) + 375 px phone load check (ci/mobile375.cjs) |
| Backend | None yet. Plan: a new Supabase project "casezero" in Jasilyn's existing Supabase account. NOCIV backend (Stripe, Resend, Shippo functions) stays in nociv-co and is the pattern to copy |
| Hosting | Cloudflare Workers with static assets: build.sh makes _site (leaves out claude/ and ci/), wrangler.jsonc names the worker "casezero" |

## What works today (checked 2026-12-07)

- Builder loads clean on a 390 px phone: no console errors, no sideways scroll (local Playwright run). CI on main is green.
- 3 rooms: DESIGN, PLAY (simulator), BUILD. Simple and Pro modes. Start Hub with 3 doors: Pick a Project, Design a Box or Panel, Make a Custom Board.
- 17 project presets (Beat maker, DJ pad, Game handheld, Offline desk assistant, Macro Pad, Desk Timer, Mini Synth, Voice Sampler, Cyberdeck, AI Desk-Bot, Mini 3D Scanner, Retro Cam, Wireless Gamepad, CYD Touch Deck, Pocket Arcade, Keychain Camera, Mini Holo-Fan).
- About 20 body shapes (Case Zero, Slate, Calculator, Handheld, Controller, Groovebox, Camera, Pocket Egg, Keychain, Pudge Cam, Trek Slate, Deck, Holo-Fan Ring, Panel and more).
- 89 parts. Closures (screws, snap clips, magnets, hinge), hatches, openings (USB-C, HDMI, audio, vents), raised shrouds.
- Exports: STL per piece, 3MF, G-code, full project zip with BUILD_GUIDE.html and firmware, wood templates, PCB/Gerber zip (Production and Prototype), keyboard PCBs.
- Cost ledger with Amazon search links, kit optimizer, print cost estimate from grams, share link (?build= in the URL), offline PWA, crash-safe autosave (localStorage).

## Not checked this session

- Whether each preset's exported files match the 3D view. A past E2E run said several do not. Treat exports as untrusted until a check exists.
- Desktop layout, iPad layout.
- Gerber output in a real factory viewer.

## Known gaps

1. Hidden: builder is noindex, lives inside the NOCIV clothing and zine site, and its card was removed from Tools (commit 694f3a8). Nobody can find it.
2. No revenue path: Amazon links carry no affiliate tag, no DigiKey links, no Case Zero product in the Shop or Stripe.
3. No accounts, no cloud saves, no public gallery. Builds live only in one browser.
4. Cortex (the beginner brain picker with body metaphors, skill/tools estimate) exists only in pieces (brain info, compatibility copilot, cost ledger). No skill or tools estimate at all.
5. builder.js is one 4,404 line file with very long lines. Every change risks breaking something else.
6. No automated check that exports match the screen.

## Loose ends

- PR #68 (Cyberdeck mouse tray): open since 2026-12-02, not reviewed.
- claude/keychain-camera-pocket-egg-0w7b0b: merged as PR #67. Done.
- From Scratch fixes on casezero-v2-local: likely lost, but From Scratch work continued on main after that (sw v88 to v90), so treat as superseded.
- 48 remote branches, most already merged. Safe to prune after a look.

## Decisions waiting on Jasilyn

- Jasilyn: create the empty private repo nociv-co/casezero so the starter set can be pushed (Claude cannot create repos on her account).
- Step 1 to build first (recommended: Export Truth, in the new repo).
- Jasilyn: once casezerotech.com is active in Cloudflare, import the repo (Workers & Pages, Import a repository).
- Icons are still the NOCIV shop icons (icons/shop-*.png). Need a Case Zero icon.

## Last session

- 2026-12-07: read the repo, PRs, branches and CI. Ran the builder on a phone viewport. Wrote claude/status.md, claude/team-lanes.md, claude/game-plan.md. No app code changed. build.sh now leaves claude/ out of the public site. Later: Jasilyn decided casezerotech.com is its own site on its own Cloudflare account; split plan added.

## Heads up

- nociv-co/nociv-co is public, so the claude/ copy there (PR 69) is readable on GitHub. This private repo is the home for these docs from now on.
- The Cloudflare connector in Claude is linked to the NOCIV Cloudflare account (worker "nociv"), not the new Case Zero account.
- 2026-12-07 (later): built the casezero starter set: builder moved to build/, vendor libs, CI paths fixed, new home page, 404, build.sh, wrangler.jsonc, README. Tested locally: firmware check OK (25 presets, 53 files), 375 px phone check OK, home page at 390 px with no errors, Macro Pad link opens the preset, builder back button returns home. Not tested: on Cloudflare, on a real iPhone, desktop.
