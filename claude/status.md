# Case Zero status

Last updated: 2026-12-07 (setup session: first audit, core docs created)

Read this first every session, then team-lanes.md and game-plan.md. Update it at the end of every work session.

## Where things live

| What | Where |
| --- | --- |
| Builder (live testbed) | nociv.co/casezero/build/ |
| Builder code | casezero/build/ (builder.js 4,404 lines, parts.js, geo.js, board.js, wiring.js, capture.js, char3d.js, index.html, sw.js) |
| Old landing | casezero/index.html (now just redirects to the builder) |
| Admin notes | admin-casezero.js (private notes, kits listed: Base, Premium, FACETYPE) |
| CI | .github/workflows/ci.yml: firmware compile for every preset + 375 px phone load check |
| Backend | backend/ (Supabase functions and SQL, shared with the NOCIV shop: Stripe checkout, order emails via Resend, Shippo labels) |
| Hosting | Cloudflare (build.sh, wrangler.jsonc). CNAME is nociv.co |
| casezerotech.com | Its own site on its own Cloudflare account (decided 2026-12-07). Not live yet. Plan in game-plan.md |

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

- Create the private repo nociv-co/casezero and move the starter files there (Step 0, see game-plan.md).
- Step 1 to build first (recommended: Export Truth, in the new repo).
- Jasilyn: create the Case Zero Cloudflare account and add casezerotech.com.

## Last session

- 2026-12-07: read the repo, PRs, branches and CI. Ran the builder on a phone viewport. Wrote claude/status.md, claude/team-lanes.md, claude/game-plan.md. No app code changed. build.sh now leaves claude/ out of the public site. Later: Jasilyn decided casezerotech.com is its own site on its own Cloudflare account; split plan added.

## Heads up

- nociv-co/nociv-co is a public repo, so these claude/ docs (strategy, margins) are readable on GitHub. They move to the private repo with the split.
