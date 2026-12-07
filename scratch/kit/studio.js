/* From Scratch Studio. Free to use, change and share (MIT).
   Runs in the browser only. Edits a copy of your site and hands you a .zip.
   Nothing here can change your live site, so it needs no password. */
(function () {
'use strict';

var KEYBASE = 'fromscratch-v1', KEY = KEYBASE, ORIGIN = location.origin;
var D = null, pane = 'look', editTab = null, editItem = null, pvHash = null, mode = 'pick', URLS = {}, db = null, ready = false, timer = null;

function $(s, el) { return (el || document).querySelector(s); }
function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function rid() { return Math.random().toString(36).slice(2, 8); }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function slug(s) { return String(s || 'page').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page'; }

/* color math, same as the site engine */
function hex(h) { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join(''); var n = parseInt(h, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function lum(h) { var w = [0.2126, 0.7152, 0.0722]; return hex(h).reduce(function (a, v, i) { v /= 255; v = v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); return a + v * w[i]; }, 0); }
function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
function onColor(bg) { return ratio(bg, '#000') >= ratio(bg, '#fff') ? '#000000' : '#ffffff'; }

/* ---------- starting points ---------- */
var TYPES = {
  home:    ['Home', 'A big welcome and a tile for every page.'],
  grid:    ['Items', 'Products or work. Each one gets its own page.'],
  page:    ['Page', 'Words and a photo. About, story, FAQ.'],
  gallery: ['Gallery', 'Photos only. Tap to view big.'],
  links:   ['Links', 'A list of big buttons to anywhere.'],
  contact: ['Contact', 'How to reach you.'],
  log:     ['Log', 'Dated entries, newest first. Document anything.'],
  finds:   ['Finds', 'Curated things from around the internet, each with its link.'],
  tracks:  ['Tracks', 'Beats, songs or packs with a play button and a buy button.'],
  book:    ['Book', 'Services, hours and a way to book you.']
};
var LISTY = { grid: 1, log: 1, finds: 1, tracks: 1 };
var T_ICON = { book: 'cal', home: 'home', grid: 'grid', page: 'page', gallery: 'image', links: 'link', contact: 'mail', log: 'page', finds: 'star', tracks: 'play' };
function ico(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[n] || ICONS.star) + '</svg>'; }
function today(off) { var d = new Date(Date.now() - (off || 0) * 864e5); return d.toISOString().slice(0, 10); }
function lit(title, date, text) { var x = it(title, '', '', text); x.date = date; return x; }
function fnd(title, link, tag, text) { var x = it(title, '', tag, text); x.buy = link; return x; }
var ICONS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>', grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  bag: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>', image: '<rect x="3" y="4" width="18" height="16" rx="1"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>',
  page: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7M9 8h3"/>', link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 7l9 6 9-6"/>', star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="1.5"/><path d="M3 10h18M8 3v4M16 3v4M8 14h3"/>', play: '<circle cx="12" cy="12" r="9"/><path d="M10 8l6 4-6 4z"/>'
};
var ICON_NAMES = Object.keys(ICONS);
var PALETTES = [
  ['Paper', '#fafaf7', '#141414', '#141414'], ['Ink', '#111111', '#f4f4f0', '#ffd23f'], ['Clay', '#f3ece2', '#2a1f17', '#b5482d'],
  ['Moss', '#eef1e8', '#1e2a1c', '#3f6b3a'], ['Ocean', '#eaf2f8', '#0e2233', '#1f6feb'], ['Night', '#0f1115', '#f2f2f2', '#7cf29a'],
  ['Blush', '#fbeff0', '#2b1418', '#d6336c'], ['Mono', '#ffffff', '#000000', '#000000'],
  ['Denim', '#1f2f45', '#f2ecd6', '#e0a240'], ['Poster', '#f2c230', '#141414', '#141414'], ['Linen', '#f6f1e9', '#22201c', '#7a5c3e'], ['Lime', '#d7ff3b', '#0f0f0f', '#0f0f0f'],
  ['Peach', '#ffe9dc', '#3a1d12', '#e2553d'], ['Midnight', '#0e1726', '#eef2f7', '#9cc4ff'], ['Ember', '#1a1210', '#f6e6dc', '#ff6a3d'], ['Electric', '#1d1dff', '#ffffff', '#f2ff3b']
];
/* ---------- looks: 30 ready-made looks in 6 families. Applying one keeps every word, photo and page. ---------- */
var FONT_H = { clean: 'system-ui,sans-serif', editorial: '"FS Fraunces",Georgia,serif', poster: 'Impact,"Arial Narrow Bold",sans-serif', type: '"FS IBM Plex Mono",Menlo,monospace', soft: '"FS Nunito",ui-rounded,sans-serif',
  grotesk: '"FS Inter Tight","Helvetica Neue",sans-serif', didone: '"FS DM Serif Display",Didot,Georgia,serif', slab: '"FS Roboto Slab",Rockwell,serif', condensed: '"FS Barlow Condensed","Arial Narrow",sans-serif', humanist: '"FS Tenor Sans",Optima,sans-serif', marker: '"FS Permanent Marker","Marker Felt",sans-serif', space: '"FS Space Grotesk",system-ui,sans-serif', block: '"FS Archivo Black","Arial Black",sans-serif', gallery: '"FS Syne",sans-serif', bricolage: '"FS Bricolage",sans-serif', journal: '"FS Instrument Serif",Georgia,serif', typed: '"FS Special Elite","Courier New",monospace', mono: '"FS Rubik Mono One",monospace' };
var FONT_W = { poster: 400, didone: 400, marker: 400, humanist: 400, grotesk: 800, condensed: 700, editorial: 700, type: 600, slab: 800, soft: 800, space: 700, block: 400, gallery: 800, bricolage: 800, journal: 400, typed: 400, mono: 400 };
var LOOK_KEYS = ['font', 'bg', 'text', 'accent', 'corner', 'density', 'header', 'layout', 'photo', 'btn', 'case', 'tex', 'card', 'motion'];
var LOOKS = {
  Clean: [['Gallery White', 'clean,#ffffff,#111111,#111111,sharp,comfy,left,grid,natural,outline,normal,none,plain,fade'], ['Soft Paper', 'humanist,#fafaf7,#1b1b1b,#2f6db5,soft,comfy,center,grid,portrait,solid,normal,none,plain,fade'],
    ['Swiss', 'space,#f4f4f2,#0a0a0a,#d92d20,sharp,compact,stack,list,square,solid,upper,grid,plain,slide'], ['Air', 'clean,#eef3f7,#10202e,#1f5fd6,round,comfy,left,grid,landscape,pill,normal,none,shadow,rise'],
    ['Linen', 'didone,#f6f1e9,#22201c,#22201c,sharp,comfy,center,masonry,natural,underline,normal,grain,plain,fade']],
  Street: [['Stencil', 'condensed,#e9e6df,#141414,#b83a2a,sharp,compact,stack,grid,portrait,solid,upper,grain,tape,slide'], ['Denim', 'grotesk,#1f2f45,#f2ecd6,#e0a240,soft,compact,left,grid,square,solid,upper,none,border,slide'],
    ['Sticker', 'marker,#fffbe8,#141414,#d1287a,round,comfy,center,grid,square,pill,normal,dots,shadow,zoom'], ['Concrete', 'condensed,#c9c6bf,#111111,#111111,sharp,compact,stack,list,landscape,outline,upper,grain,border,rise'],
    ['Skate', 'block,#141414,#f4f4f0,#f2c230,soft,compact,left,masonry,natural,solid,upper,none,tape,zoom']],
  Editorial: [['Magazine', 'didone,#ffffff,#111111,#b42318,sharp,comfy,stack,masonry,natural,underline,normal,none,plain,rise'], ['Archive', 'journal,#f3f1ec,#1d1d1b,#b23d0b,sharp,comfy,stack,masonry,natural,underline,normal,none,plain,rise'],
    ['Newsprint', 'editorial,#ecebe6,#1a1a1a,#1a1a1a,sharp,compact,center,list,landscape,outline,upper,lines,plain,fade'], ['Typewriter', 'typed,#f7f4ec,#222222,#2f5d8a,sharp,comfy,left,list,square,underline,normal,lines,plain,none'],
    ['Gallery Night', 'gallery,#121212,#f1efe9,#c9a96e,sharp,comfy,center,grid,portrait,outline,upper,none,plain,fade']],
  Warm: [['Clay', 'humanist,#f3ece2,#2a1f17,#a8432a,soft,comfy,left,grid,portrait,solid,normal,grain,plain,fade'], ['Market', 'slab,#fff6e5,#2b1d10,#2f7d4a,soft,comfy,center,list,square,solid,normal,none,border,rise'],
    ['Peach', 'soft,#ffe9dc,#3a1d12,#c4432c,round,comfy,center,grid,square,pill,normal,dots,shadow,zoom'], ['Olive', 'editorial,#eef0e3,#20251a,#4f5d27,soft,comfy,left,masonry,natural,outline,normal,grain,plain,fade'],
    ['Cocoa', 'humanist,#2b1d16,#f6ead8,#e0a240,soft,comfy,stack,grid,portrait,solid,normal,none,shadow,fade']],
  Loud: [['Poster', 'block,#f2c230,#141414,#141414,sharp,compact,stack,grid,square,solid,upper,none,border,zoom'], ['Signal', 'grotesk,#ffffff,#0a0a0a,#d92d20,sharp,compact,stack,grid,square,solid,upper,none,border,slide'],
    ['Electric', 'mono,#1d1dff,#ffffff,#f2ff3b,sharp,compact,stack,grid,square,solid,upper,none,plain,zoom'], ['Bubblegum', 'bricolage,#ffd6ec,#2a0f1f,#7a1fd1,round,comfy,center,grid,square,pill,normal,dots,shadow,zoom'],
    ['Lime', 'condensed,#d7ff3b,#0f0f0f,#0f0f0f,round,compact,left,grid,square,pill,upper,none,plain,slide']],
  Night: [['Ink', 'clean,#111111,#f4f4f0,#ffd23f,soft,comfy,left,grid,square,solid,normal,none,plain,fade'], ['Neon', 'space,#0f1115,#f2f2f2,#7cf29a,round,compact,left,grid,square,pill,normal,grid,plain,slide'],
    ['Midnight', 'didone,#0e1726,#eef2f7,#9cc4ff,sharp,comfy,center,masonry,natural,outline,normal,none,plain,rise'], ['Ember', 'slab,#1a1210,#f6e6dc,#ff6a3d,soft,compact,stack,grid,portrait,solid,upper,grain,shadow,fade'],
    ['Studio Black', 'condensed,#0a0a0a,#ffffff,#ffffff,sharp,compact,stack,list,landscape,outline,upper,none,border,slide']]
};
var LOOK_FAMS = Object.keys(LOOKS);

function lookStyle(spec) { var v = spec.split(','), o = {}; LOOK_KEYS.forEach(function (k, i) { o[k] = v[i]; }); return o; }
function lookTile(name, st, act, v) {
  var bt = st.btn === 'outline' || st.btn === 'underline' ? 'background:transparent;border:2px solid ' + (st.btn === 'underline' ? 'transparent;border-bottom-color:' + st.accent : st.text) : 'background:' + st.accent + ';border:2px solid ' + st.accent;
  var tex = { grid: 'background-image:linear-gradient(rgba(127,127,127,.18) 1px,transparent 1px),linear-gradient(90deg,rgba(127,127,127,.18) 1px,transparent 1px);background-size:10px 10px;', lines: 'background-image:repeating-linear-gradient(transparent 0 11px,rgba(127,127,127,.22) 11px 12px);', dots: 'background-image:radial-gradient(rgba(127,127,127,.35) 1px,transparent 1.3px);background-size:8px 8px;' }[st.tex] || '';
  var r = { sharp: '0', soft: '5px', round: '12px' }[st.corner] || '5px';
  var cards = '<span class="lk-c"><i style="border-radius:' + r + ';background:' + st.text + '"></i><i style="border-radius:' + r + ';background:' + st.text + '"></i></span>';
  return '<button type="button" class="lk" data-act="' + act + '" data-v="' + v + '" style="background-color:' + st.bg + ';color:' + st.text + ';' + tex + '">' +
    '<span class="lk-h" style="font-family:' + esc(FONT_H[st.font] || FONT_H.clean) + ';font-weight:' + (FONT_W[st.font] || 800) + ';' + (st.case === 'upper' ? 'text-transform:uppercase;' : '') + '">Aa</span>' +
    '<span class="lk-b" style="' + bt + ';border-radius:' + (st.btn === 'pill' ? '99px' : st.btn === 'underline' ? '0' : r) + '"></span>' + cards + '<small>' + esc(name) + '</small></button>';
}
function shuffleStyle(cur) {
  var pals = PALETTES.map(function (p) { return p.slice(1); });
  LOOK_FAMS.forEach(function (f) { LOOKS[f].forEach(function (l) { var x = lookStyle(l[1]); pals.push([x.bg, x.text, x.accent]); }); });
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  for (var n = 0; n < 40; n++) {
    var p = pick(pals), o = Object.assign({}, cur, {
      bg: p[0], text: p[1], accent: p[2], font: pick(Object.keys(FONT_H)), btn: pick(['solid', 'solid', 'outline', 'pill', 'underline']),
      case: pick(['normal', 'normal', 'upper']), tex: pick(['none', 'none', 'none', 'grain', 'grid', 'lines', 'dots']), card: pick(['plain', 'plain', 'border', 'shadow', 'tape']), corner: pick(['sharp', 'soft', 'round'])
    });
    if (o.bg === cur.bg && o.font === cur.font) continue;
    if (ratio(o.bg, o.text) >= 4.5 && ratio(o.accent, onColor(o.accent)) >= 4.5 && (o.btn === 'solid' || o.btn === 'pill' ? ratio(o.accent, o.bg) >= 1.6 : true)) return o;
  }
  return cur;
}

function it(title, price, tag, text) { return { id: rid(), title: title, price: price || '', tag: tag || '', text: text || '', images: [], buy: '', soldout: false }; }
function svc(title, dur, price, text) { return { id: rid(), title: title, dur: dur || '', price: price || '', text: text || '', buy: '', images: [] }; }
function tab(type, name, extra) { var t = { id: rid(), type: type, name: name || TYPES[type][0], intro: '', items: [] };
  if (type === 'book') { t.intro = 'Pick a service, then a time that works for you.'; t.cal = ''; t.hours = 'Tue to Sat: 10 to 6\nSun and Mon: closed'; t.policy = 'Running late? Text us. Need to cancel? Give us 24 hours, please.'; t.items = [svc('Consultation', '30 min', 'Free', 'A quick talk about what you want.')]; } for (var k in extra) t[k] = extra[k]; return t; }
var SELL = { stripe: ['Stripe', 'Buy', 'Stripe runs checkout, asks for the shipping address and emails the receipt. 2.9% + 30\u00a2 per US card.'],
  amazon: ['Amazon', 'Buy on Amazon', 'Paste your Amazon product page link (KDP books work too).'],
  lulu: ['Lulu', 'Buy on Lulu', 'Paste your Lulu bookstore link. Lulu prints and ships each order.'],
  bandcamp: ['Bandcamp', 'Get on Bandcamp', 'Paste your Bandcamp track or album link. Bandcamp handles downloads and streams.'],
  custom: ['Custom', '', 'Any https:// link works: a booking page, a preorder form, another shop.'] };
var QSEC = [['book', 'Booking'], ['grid', 'Shop / Books'], ['tracks', 'Music / Packs'], ['gallery', 'Gallery'], ['links', 'Links'], ['log', 'Log'], ['contact', 'Contact']];
var SHIP = { currency: 'USD', shipping: 'Ships in 3 to 5 business days. US only for now.', returns: 'Unused items can come back within 30 days. Email us first.' };
var PRESETS = {
  shop: function () { return { v: 1, base: 'shop', name: 'Corner Store', tagline: 'Small batch goods, made by hand.', notice: 'Free shipping on orders over $50', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: { nav: 'tabs', motion: 'fade', font: 'clean', bg: '#fafaf7', text: '#141414', accent: '#141414', corner: 'soft', density: 'comfy', header: 'left', layout: 'grid', photo: 'portrait' },
    shop: clone(SHIP),
    tabs: [tab('home', 'Home', { headline: 'Made slow. Sold direct.', intro: 'Small runs. When it is gone, it is gone.', button: 'Shop now', buttonTo: 1 }),
      tab('grid', 'Shop', { intro: 'Everything we have right now.', items: [it('Logo Tee', '32', 'Tees', 'Heavy cotton. Printed by hand.\n\nFits true to size.'), it('Pocket Tee', '30', 'Tees'), it('Poster No. 1', '20', 'Prints', '18 x 24 in. Signed.'), it('Sticker Pack', '8', 'Extras')] }),
      tab('page', 'About', { body: 'Tell people who you are and why you make what you make.\n\n# How it started\nOne paragraph is enough. People buy from people.' }),
      tab('contact', 'Contact', { body: 'Questions, custom orders or wholesale. We answer every email.' })] }; },
  archive: function () { return { v: 1, base: 'archive', name: 'Found Things', tagline: 'Things I keep coming back to.', notice: '', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'side' }, lookStyle('gallery,#f4f1ea,#161616,#2a46d6,sharp,comfy,stack,masonry,natural,underline,normal,none,plain,rise')),
    shop: clone(SHIP),
    tabs: [tab('finds', 'Finds', { intro: 'Collected from around the internet. Tap one to see where it lives.', items: [fnd('Bus stops of the 1970s', 'https://example.com', 'Photo', 'A whole archive of concrete bus shelters. Every one is different.'), fnd('Hand painted shop signs', 'https://example.com', 'Type', 'Letters nobody will ever paint the same way again.'), fnd('An old synth manual', 'https://example.com', 'Sound', 'The diagrams alone are worth it.'), fnd('A zine library, scanned', 'https://example.com', 'Print', 'Hundreds of zines, free to read.')] }),
      tab('log', 'Notes', { items: [lit('Why I keep this', today(2), 'Things worth seeing get buried fast. This is where I keep them.')] }),
      tab('page', 'About', { body: 'What you collect and why. One short paragraph.' }),
      tab('links', 'Elsewhere', { items: [{ id: rid(), title: 'Email me a find', buy: 'mailto:you@example.com', images: [] }] })] }; },
  archiveProducer: function () { return { v: 1, base: 'archive', name: 'Producer Name', tagline: 'Beats, packs and leftovers from the studio.', notice: '', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('space,#0d0d0d,#f2f2f2,#ff5c00,soft,compact,left,list,square,solid,upper,grain,plain,slide')),
    shop: clone(SHIP),
    tabs: [tab('tracks', 'Beats', { intro: 'Tap play to hear it. Buy to get the files.', items: [it('Night Drive', '30', 'Beat', '92 BPM, A minor. Lease or exclusive.'), it('Dust Kit', '25', 'Sample pack', '120 one shots and 40 loops.'), it('Warm Tape', '30', 'Beat', '84 BPM, F major.'), it('Studio Tee', '28', 'Merch', 'Heavy cotton. Printed by hand.')] }),
      tab('gallery', 'Studio', { intro: 'Where it gets made.', items: [it('Desk'), it('Gear'), it('Late night')] }),
      tab('contact', 'Work with me', { body: 'Custom beats, mixing and collabs. Tell me what you are working on.' })] }; },
  archiveLog: function () { return { v: 1, base: 'archive', name: 'Field Log', tagline: 'Documenting one thing, week by week.', notice: '', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('typed,#f3efe6,#222222,#2f5d8a,sharp,comfy,left,list,natural,underline,normal,lines,plain,fade')),
    shop: clone(SHIP),
    tabs: [tab('log', 'Log', { intro: 'Newest first.', items: [lit('Week 3: the roof', today(0), 'The roof came off today. You can see the old beams for the first time.'), lit('Week 2: first walls down', today(7), 'Two walls gone. The light changed the whole room.'), lit('Week 1: before', today(14), 'Taking pictures of everything before it changes.')] }),
      tab('gallery', 'Photos', { items: [it('Before'), it('During'), it('Detail')] }),
      tab('page', 'About', { body: 'What you are documenting, where, and why it matters to you.' })] }; },
  app: function () { return { v: 1, base: 'app', name: 'Pocket', tagline: 'Everything in one place.', notice: '', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: { nav: 'bottom', motion: 'slide', font: 'soft', bg: '#0f1115', text: '#f2f2f2', accent: '#7cf29a', corner: 'round', density: 'compact', header: 'left', layout: 'grid', photo: 'square' },
    shop: clone(SHIP),
    tabs: [tab('home', 'Home', { icon: 'home', headline: 'Hey.', intro: 'New drops every month. Tap around.', button: 'See drops', buttonTo: 1 }),
      tab('grid', 'Drops', { icon: 'bag', items: [it('Drop 01', '25', 'Now'), it('Drop 02', '25', 'Now'), it('Drop 00', '20', 'Past')] }),
      tab('gallery', 'Feed', { icon: 'image', items: [it('Today'), it('Studio'), it('Show')] }),
      tab('links', 'Links', { icon: 'link', items: [{ id: rid(), title: 'My music', buy: 'https://example.com', images: [] }, { id: rid(), title: 'Newsletter', buy: 'https://example.com', images: [] }] }),
      tab('page', 'Me', { icon: 'user', body: 'Who you are, in two lines.' })] }; },
  music: function () { return { v: 1, base: 'music', name: 'Band Name', tagline: 'New record out now.', notice: '', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('condensed,#0f0f0f,#f4f4f0,#ff3b30,sharp,compact,stack,grid,square,solid,upper,grain,plain,slide')),
    shop: clone(SHIP),
    tabs: [tab('home', 'Home', { headline: 'New record out now.', intro: 'Listen everywhere. See us live.', button: 'Listen', buttonTo: 3 }),
      tab('grid', 'Music', { items: [it('First Album', '', 'Album', 'Released 2026. 10 songs.'), it('Night EP', '', 'EP'), it('Single', '', 'Single')] }),
      tab('page', 'Shows', { body: '# Coming up\nMar 14, The Venue, City\nApr 2, Backyard show, City\n\n# Past\nDec 9, Record store set, City' }),
      tab('links', 'Listen', { items: [{ id: rid(), title: 'Bandcamp', buy: 'https://example.com', images: [] }, { id: rid(), title: 'Apple Music', buy: 'https://example.com', images: [] }, { id: rid(), title: 'Spotify', buy: 'https://example.com', images: [] }] }),
      tab('contact', 'Booking', { body: 'Shows, press and collabs.' })] }; },
  food: function () { return { v: 1, base: 'food', name: 'Corner Kitchen', tagline: 'Open Tue to Sun, 11 to 8.', notice: 'Call ahead for big orders', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('slab,#fff6e5,#2b1d10,#2f7d4a,soft,comfy,center,list,square,solid,normal,none,border,rise')),
    shop: clone(SHIP),
    tabs: [tab('home', 'Home', { headline: 'Made fresh, every day.', intro: 'Order at the window or call ahead.', button: 'See the menu', buttonTo: 1 }),
      tab('grid', 'Menu', { intro: 'Prices include tax.', items: [it('Street Tacos', '3', 'Mains', 'Corn tortilla, onion, cilantro.'), it('Big Burrito', '11', 'Mains'), it('Elote', '5', 'Sides'), it('Agua Fresca', '4', 'Drinks')] }),
      tab('page', 'Hours', { body: 'Tue to Fri: 11 to 8\nSat and Sun: 10 to 9\nClosed Mondays\n\n# Find us\nStreet name, City' }),
      tab('contact', 'Catering', { body: 'Parties, offices and events. Tell us the date and how many people.' })] }; },
  book: function () { return { v: 1, base: 'book', name: 'Your Studio', tagline: 'By appointment. Your city.', notice: 'New clients welcome', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('editorial,#f6f1e8,#1d1a16,#8a3b2a,soft,comfy,center,list,square,solid,normal,none,border,rise')),
    shop: clone(SHIP),
    tabs: [tab('home', 'Home', { headline: 'Book your spot.', intro: 'Pick a service and a time. You get a confirmation right away.', button: 'Book now', buttonTo: 1 }),
      tab('book', 'Book', { items: [svc('Haircut', '45 min', '35', 'Wash, cut and style.'), svc('Beard trim', '20 min', '15', 'Shape up and hot towel.'), svc('Cut and beard', '60 min', '45', 'The full thing.')] }),
      tab('gallery', 'Work', { items: [] }),
      tab('page', 'About', { body: 'Tell people who you are and how you work.\n\n# Where to find us\nStreet name, City. Parking out back.' }),
      tab('contact', 'Contact', { body: 'Questions before you book? Email us.' })] }; },
  course: function () { return { v: 1, base: 'course', name: 'Your Course', tagline: 'Learn the thing, step by step.', notice: '', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('humanist,#fafaf7,#1b1b1b,#2f6db5,soft,comfy,center,grid,portrait,solid,normal,none,plain,fade')),
    shop: clone(SHIP), members: { mode: 'link', joinUrl: '', loginUrl: '', joinTitle: 'Join the course', joinText: 'All lessons, at your own pace. Lifetime access.' },
    tabs: [tab('home', 'Home', { headline: 'Learn it the right way.', intro: 'Short lessons you can follow on your phone. Start today.', button: 'See the lessons', buttonTo: 1 }),
      tab('page', 'Lessons', { body: 'What you will learn, one lesson per line.\n\n# Lesson 1\nThe basics.\n\n# Lesson 2\nYour first project.\n\n# Lesson 3\nMaking it yours.' }),
      tab('page', 'FAQ', { body: '# How long do I have access?\nForever.\n\n# Can I get a refund?\nYes, within 14 days. Email me.' }),
      tab('contact', 'Contact', { body: 'Questions before you join? Email me.' })] }; },
  event: function () { return { v: 1, base: 'event', name: 'Night Market', tagline: 'Sat, May 3. 6 to 11 pm.', notice: '', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('grotesk,#f2c230,#141414,#141414,sharp,compact,stack,grid,landscape,solid,upper,none,border,zoom')),
    shop: clone(SHIP),
    tabs: [tab('home', 'Home', { headline: 'One night only.', intro: 'Food, music and 40 local makers.', button: 'Get tickets', buttonTo: 3 }),
      tab('page', 'Schedule', { body: '# Saturday\n6 pm, Doors\n7 pm, DJ set\n9 pm, Live band\n11 pm, Lights out' }),
      tab('grid', 'Vendors', { items: [it('Maker One', '', 'Food'), it('Maker Two', '', 'Art'), it('Maker Three', '', 'Clothes'), it('Maker Four', '', 'Art')] }),
      tab('links', 'Tickets', { items: [{ id: rid(), title: 'Get tickets', buy: 'https://example.com', images: [] }, { id: rid(), title: 'Become a vendor', buy: 'https://example.com', images: [] }] }),
      tab('gallery', 'Last year', { items: [it('Crowd'), it('Stage'), it('Stalls')] })] }; },
  links: function () { return { v: 1, base: 'links', name: 'Your Name', tagline: 'Artist. Your city.', notice: '', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('soft,#ffd6ec,#2a0f1f,#7a1fd1,round,comfy,center,list,square,pill,normal,dots,shadow,zoom')),
    shop: clone(SHIP),
    tabs: [tab('links', 'Links', { intro: 'Everything I do, in one place.', items: [{ id: rid(), title: 'New drop', buy: 'https://example.com', images: [] }, { id: rid(), title: 'My shop', buy: 'https://example.com', images: [] }, { id: rid(), title: 'Mailing list', buy: 'https://example.com', images: [] }, { id: rid(), title: 'Book me', buy: 'mailto:you@example.com', images: [] }] }),
      tab('page', 'About', { body: 'Two lines about you. What you make and where.' })] }; },
  software: function () { return { v: 1, base: 'software', name: 'Appname', tagline: 'The simple way to do the one thing.', notice: 'New: version 2.0 is out', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('grotesk,#f7f8fa,#0f172a,#3b5bfd,round,comfy,left,grid,landscape,pill,normal,none,border,fade')),
    shop: clone(SHIP),
    tabs: [tab('home', 'Home', { headline: 'Do the one thing. Faster.', intro: 'Appname turns a ten step chore into one tap. Free to start.', button: 'See pricing', buttonTo: 2 }),
      tab('grid', 'Features', { intro: 'What it does.', items: [it('Fast setup', '', 'Core', 'Up and running in two minutes.'), it('Works offline', '', 'Core', 'Keeps going without a connection.'), it('Team sharing', '', 'Teams', 'Invite people with a link.'), it('Exports', '', 'Teams', 'CSV, PDF and JSON.')] }),
      tab('grid', 'Pricing', { intro: 'Start free. Upgrade when it pays for itself.', items: [Object.assign(it('Free', '0', 'Plan', 'One user\nCore features\nCommunity help'), { cta: 'Start free' }), Object.assign(it('Pro', '9', 'Plan', 'Everything in Free\nExports\nEmail help'), { badge: 'Most popular', cta: 'Get Pro' }), Object.assign(it('Team', '29', 'Plan', 'Everything in Pro\nUp to 10 people\nPriority help'), { cta: 'Get Team' })] }),
      tab('log', 'Changelog', { intro: 'What changed, newest first.', items: [lit('2.0: offline mode', today(0), 'Everything works without a connection now.'), lit('1.4: exports', today(21), 'CSV and PDF exports.')] }),
      tab('page', 'Docs', { body: '# Getting started\nSign up, make your first project, invite your team.\n\n# Help\nEmail us any time. We answer within a day.' })] }; },
  tool: function () { return { v: 1, base: 'tool', name: 'Toolname', tagline: 'A small studio for making one kind of thing.', notice: '', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('space,#111214,#f1f1ee,#c6ff3d,soft,comfy,left,masonry,natural,solid,normal,grid,plain,rise')),
    shop: clone(SHIP),
    tabs: [tab('home', 'Home', { headline: 'Make it in a minute.', intro: 'Open the demo, pick a few settings, export the result.', button: 'Try the demo', buttonTo: 1 }),
      tab('page', 'Demo', { body: 'Paste a link to your live tool in Demo link and it runs right here. Or add a short screen recording as the video.', embed: '' }),
      tab('page', 'Guide', { body: '# 1. Start\nOpen the tool and pick a template.\n\n# 2. Adjust\nChange the settings until it looks right.\n\n# 3. Export\nDownload the file and use it anywhere.' }),
      tab('gallery', 'Made with it', { intro: 'Things people made.', items: [it('Example one'), it('Example two'), it('Example three'), it('Example four')] })] }; },
  community: function () { return { v: 1, base: 'community', name: 'Community Name', tagline: 'A place for people who make things.', notice: 'Front door only: members talk on our Discord', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('soft,#fff8ef,#2b1d14,#e2553d,round,comfy,center,list,landscape,pill,normal,none,plain,fade')),
    shop: clone(SHIP),
    tabs: [tab('home', 'Home', { headline: 'Come build with us.', intro: 'Meetups, critiques and a friendly chat for people who make things.', button: 'Join the chat', buttonTo: 3 }),
      tab('page', 'About', { body: 'Who this is for, what happens here and how it started.\n\n# Good to know\nThis site is the front door. Member accounts and chat live on an outside platform like Discord or Circle. A static site cannot hold logins or messages.' }),
      tab('log', 'Events', { intro: 'Next one first.', items: [lit('Monthly meetup', today(-14), 'Bring something you are working on.'), lit('Open critique night', today(-30), 'Share work, get kind and useful notes.')] }),
      tab('links', 'Join', { intro: 'Pick where you want to hang out.', items: [{ id: rid(), title: 'Discord', sub: 'Chat and voice rooms', buy: 'https://discord.com', images: [], style: 'button' }, { id: rid(), title: 'Circle', sub: 'Long posts and courses', buy: 'https://circle.so', images: [], style: 'button' }, { id: rid(), title: 'Newsletter', sub: 'Once a month', buy: 'mailto:you@example.com', images: [], style: 'button' }] }),
      tab('page', 'Guidelines', { body: '# Be kind\nCritique the work, never the person.\n\n# Share credit\nName who made it.\n\n# No spam\nAsk before you promote.' })] }; },
  dating: function () { return { v: 1, base: 'dating', name: 'Meet Slow', tagline: 'Real events for people tired of swiping.', notice: 'Waitlist and events only for now', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('editorial,#fbeff0,#2b1418,#d6336c,round,comfy,center,grid,portrait,pill,normal,none,shadow,fade')),
    shop: clone(SHIP),
    tabs: [tab('home', 'Home', { headline: 'Meet people in real life.', intro: 'Small hosted events in your city. Join the waitlist to hear first.', button: 'Join the waitlist', buttonTo: 1 }),
      tab('links', 'Waitlist', { intro: 'Tell us a little about you. It takes one minute.', items: [{ id: rid(), title: 'Join the waitlist', sub: 'A short form', buy: 'https://forms.gle/', images: [], style: 'button' }] }),
      tab('log', 'Events', { intro: 'Upcoming.', items: [lit('Board game night', today(-10), 'Twenty people, ten games, one host.'), lit('Gallery walk', today(-24), 'Look at art, talk about it, get a drink after.')] }),
      tab('page', 'How it works', { body: '# Today\nYou join the waitlist, we invite you to events.\n\n# Good to know\nThis site is a front door. Live profiles, matching and messages need a backend with accounts and a database, like Supabase or Cloudflare D1. A static site cannot keep people\'s private data safe on its own.' }),
      tab('contact', 'Contact', { body: 'Hosting in your city? Write to us.' })] }; },
  bookstore: function () { var bk = function (t, p, tag, txt, sell) { var x = it(t, p, tag, txt); x.sell = sell; x.cta = SELL[sell][1]; return x; };
    return { v: 1, base: 'shop', name: 'Small Press', tagline: 'Books and records, sold direct.', notice: 'Signed copies ship free in the US', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: Object.assign({ nav: 'tabs' }, lookStyle('editorial,#f7f3ea,#1c1a17,#7a2e1f,sharp,comfy,left,grid,portrait,solid,normal,grain,plain,fade')),
    shop: clone(SHIP),
    tabs: [tab('grid', 'Books', { intro: 'Every title we print. Signed copies ship from us.', items: [bk('The Long Field', '18', 'Paperback', 'Paperback, 212 pages.\nISBN 978-0-000000-01-1\n\nA novel about one summer on a farm.', 'stripe'), bk('Night Notes', '24', 'Hardcover', 'Hardcover, 140 pages.\nISBN 978-0-000000-02-8\n\nPoems, written after midnight.', 'lulu'), bk('Field Guide Zine', '6', 'Zine', 'Stapled, 32 pages. Risograph.\nNo ISBN.', 'stripe'), bk('The Long Field (Kindle)', '7', 'Ebook', 'Ebook edition.\nISBN 978-0-000000-03-5', 'amazon')] }),
      tab('tracks', 'Music', { intro: 'Tap play to hear it. Buy or stream the full record.', items: [bk('Side A', '1', 'Single', 'From the audiobook score. 3:40.', 'bandcamp'), bk('Reading Room', '9', 'Album', 'Eight instrumentals. Digital and cassette.', 'bandcamp')] }),
      tab('page', 'About', { body: 'Who you are and what you publish.\n\n# How we print\nSmall runs, real paper, no middlemen.' }),
      tab('contact', 'Contact', { body: 'Bookshops, readings, review copies. We answer every email.' })] }; },
  blank: function () { return { v: 1, base: 'shop', name: '', tagline: '', notice: '', email: '', footer: '', domain: '', description: '', logo: '', shareImage: '',
    style: { nav: 'tabs', motion: 'fade', font: 'clean', bg: '#ffffff', text: '#111111', accent: '#111111', corner: 'soft', density: 'comfy', header: 'left', layout: 'grid', photo: 'square' },
    shop: clone(SHIP), tabs: [tab('home', 'Home', { headline: 'Hello', button: '', buttonTo: null })] }; }
};

// starter categories per kind of site: offered as one-tap tags on every item
var CATS = { shop: ['Tees', 'Prints', 'Stickers', 'New'], archive: ['Photo', 'Type', 'Sound', 'Object'], archiveProducer: ['Beat', 'Sample pack', 'Merch'], archiveLog: ['Progress', 'Problem', 'Done'],
  app: ['New', 'Popular', 'Free'], music: ['Single', 'Album', 'Merch', 'Vinyl'], food: ['Mains', 'Sides', 'Drinks', 'Sweets'], event: ['Tickets', 'Merch', 'Vendors'], software: ['Core', 'Teams', 'Plan'], tool: ['Template', 'Export'], community: ['Meetup', 'Online'], bookstore: ['Paperback', 'Hardcover', 'Ebook', 'Zine', 'Single', 'Album'], dating: ['Event'], links: ['Featured'], blank: ['New'] };
['app', 'community', 'dating'].forEach(function (k) { var f = PRESETS[k]; if (f) PRESETS[k] = function () { var d = f(); if (!d.members) d.members = { mode: 'supabase', open: true }; return d; }; });
Object.keys(CATS).forEach(function (k) { var f = PRESETS[k]; if (f) PRESETS[k] = function () { var d = f(); d.cats = CATS[k].slice(); return d; }; });
var FUL = [['', 'Not set'], ['ready', 'Ready to ship'], ['store', 'Made in store'], ['custom', 'Custom order'], ['digital', 'Digital']];

/* ---------- schema: fill in fields newer than a save ---------- */
function migrate(d) {
  if (!d || typeof d !== 'object') return d;
  if (!d.shop) d.shop = clone(SHIP);
  if (!d.style) d.style = PRESETS.blank().style;
  if (!Array.isArray(d.tabs)) d.tabs = [];
  if (!Array.isArray(d.footerLinks)) d.footerLinks = [];
  if (!d.primaryView) d.primaryView = 'phone';
  if (!d.secondaryView) d.secondaryView = 'desktop';
  if (typeof d.enablePwa !== 'boolean') d.enablePwa = false;
  if (!d.tools || typeof d.tools !== 'object' || Array.isArray(d.tools)) d.tools = {};
  if (!d.members || typeof d.members !== 'object') d.members = { mode: '' };
  if (!d.signup || typeof d.signup !== 'object') d.signup = { on: false, title: '', text: '', button: '', code: '', where: 'home' };
  ['customCss', 'customHead', 'customBody'].forEach(function (k) { if (typeof d[k] !== 'string') d[k] = ''; });
  return d;
}
/* mark and sweep: drop stored files no save on this phone points at */
function sweep() {
  if (!db) return;
  var keep = {}, re = /(?:images|audio|video|fonts)\/[\w.-]+/g;
  function mark(t) { (String(t || '').match(re) || []).forEach(function (k) { keep[k] = 1; }); }
  try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(KEYBASE) === 0) mark(localStorage.getItem(k)); } } catch (e) { return; }
  mark(JSON.stringify(D));
  try {
    var tx = db.transaction('img', 'readwrite'), req = tx.objectStore('img').openCursor();
    req.onsuccess = function () { var c = req.result; if (!c) return; if (!keep[c.key]) { if (URLS[c.key]) { URL.revokeObjectURL(URLS[c.key]); delete URLS[c.key]; } c.delete(); } c.continue(); };
  } catch (e) {}
}

/* ---------- storage ---------- */
function idb() {
  return new Promise(function (res) {
    try {
      var r = indexedDB.open('fromscratch', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('img'); };
      r.onsuccess = function () { db = r.result; res(db); };
      r.onerror = function () { res(null); };
    } catch (e) { res(null); }
  });
}
function idbDo(mode, fn) { return new Promise(function (res) { if (!db) return res(null); var tx = db.transaction('img', mode), st = tx.objectStore('img'), out = fn(st); tx.oncomplete = function () { res(out && out.result); }; tx.onerror = function () { res(null); }; }); }
function putImg(k, blob) { return idbDo('readwrite', function (s) { return s.put(blob, k); }); }
function loadImgs() {
  return new Promise(function (res) {
    if (!db) return res();
    var tx = db.transaction('img', 'readonly'), req = tx.objectStore('img').openCursor();
    req.onsuccess = function () { var c = req.result; if (c) { URLS[c.key] = URL.createObjectURL(c.value); c.continue(); } else res(); };
    req.onerror = function () { res(); };
  });
}
function getBlob(k) { return idbDo('readonly', function (s) { return s.get(k); }); }

// every kind of site keeps its own save, so opening another kind never replaces your work
function keyFor(p) { return KEYBASE + ':' + (p || 'shop'); }
function readKey(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function save(soft, noTrack) {
  D._touched = true; KEY = keyFor(D._preset);
  if (!noTrack) track(soft);
  try { localStorage.setItem(KEY, JSON.stringify(D)); localStorage.setItem(KEYBASE + ':last', D._preset || 'shop'); flash('Saved'); } catch (e) { flash('Not saved, storage full'); }
  clearTimeout(timer); timer = setTimeout(push, 90);
}
/* undo / redo: snapshots of D. Typing within a second counts as one step. */
var UNDO = [], REDO = [], SNAP = null, typedAt = 0;
function snapOf() { var c = clone(D); delete c._touched; return JSON.stringify(c); }
function track(soft) {
  var s = snapOf(), now = Date.now();
  if (SNAP === null || s === SNAP) { SNAP = s; return; }
  if (!(soft && typedAt && now - typedAt < 1000)) { UNDO.push(SNAP); if (UNDO.length > 100) UNDO.shift(); }
  typedAt = soft ? now : 0; SNAP = s; REDO.length = 0; undoBtns();
}
function undoBtns() { var u = $('#undo'), r = $('#redo'); if (u) u.disabled = !UNDO.length; if (r) r.disabled = !REDO.length; }
function travel(from, to) {
  if (!from.length) return;
  to.push(SNAP); SNAP = from.pop(); typedAt = 0;
  D = JSON.parse(SNAP); if (!D.shop) D.shop = clone(SHIP);
  if (editTab != null && !D.tabs[editTab]) editTab = editItem = null;
  save(false, true); undoBtns(); draw();
}
function flash(t) { var s = $('#saved'); if (!s) return; s.textContent = t; s.classList.add('on'); clearTimeout(flash.t); flash.t = setTimeout(function () { s.classList.remove('on'); }, 900); }

/* ---------- preview ---------- */
function vis() { return D.tabs.filter(function (t) { return !t.hidden; }); }
function slugOf(ti) {
  var t = D.tabs[ti]; if (!t || t.hidden) return null;
  var seen = {}, out = null;
  vis().forEach(function (x) { var s = slug(x.name), b = s, n = 2; while (seen[s]) s = b + '-' + n++; seen[s] = 1; if (x === t) out = s; });
  return out;
}
function hashFor() {
  if (pvHash) return pvHash;
  if (editTab == null) return null;
  var s = slugOf(editTab); if (!s) return null;
  var t = D.tabs[editTab];
  if (editItem != null && LISTY[t.type] && t.items[editItem]) return '#/' + s + '/' + t.items[editItem].id;
  return '#/' + s;
}
function markFor() {
  if (pane === 'info') return { kind: 'site', label: 'Site: ' + (D.name || 'name') };
  if (pane !== 'pages' || editTab == null || !D.tabs[editTab]) return null;
  var t = D.tabs[editTab], sl = slugOf(editTab); if (!sl) return null;
  var x = editItem != null && t.items && t.items[editItem];
  return x ? { kind: 'item', slug: sl, item: x.id, label: 'Item: ' + (x.title || 'Untitled') } : { kind: 'tab', slug: sl, label: 'Page: ' + (t.name || 'Untitled') };
}
function post(m) { if (ready) try { $('#pv').contentWindow.postMessage(m, ORIGIN); } catch (e) {} }
function push() { if (!ready || !D) return; post({ type: 'site', site: D, images: URLS, hash: hashFor(), mark: markFor() }); post({ type: 'mode', pick: mode === 'pick' }); }
window.addEventListener('message', function (e) {
  if (e.origin !== ORIGIN || !e.data) return;
  if (e.data.type === 'ready') { ready = true; push(); return; }
  if (e.data.type === 'pick') {
    var d = e.data; pvHash = d.hash || null;
    if (d.kind === 'site') { pane = 'info'; editTab = editItem = null; }
    else {
      var ti = -1; D.tabs.forEach(function (t, i) { if (slugOf(i) === d.slug) ti = i; });
      if (ti < 0) return;
      pane = 'pages'; editTab = ti; editItem = null;
      if (d.item) (D.tabs[ti].items || []).forEach(function (x, j) { if (x.id === d.item) editItem = j; });
    }
    draw(true); $('.st-ed').scrollTop = 0; scrollTo(0, 0);
    if (d.field) {
      var fp = d.kind === 'site' ? d.field : 'tabs.' + editTab + (editItem != null ? '.items.' + editItem : '') + '.' + d.field;
      if (d.field === 'images' && D.tabs[editTab] && D.tabs[editTab].type === 'gallery' && editItem == null) focusSel('[data-gal="' + editTab + '"]');
      else focusSel(fieldSel(fp));
    }
  }
});

function demoMotion() {
  var list = vis(), i = 0;
  (function step() {
    if (i > Math.min(list.length, 4)) return;
    var ti = D.tabs.indexOf(list[i % list.length]);
    $('#pv').contentWindow.postMessage({ type: 'go', hash: '#/' + slugOf(ti) }, ORIGIN);
    i++; setTimeout(step, 750);
  })();
}

/* ---------- data paths ---------- */
function get(p) { return p.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, D); }
function set(p, v) { var ks = p.split('.'), o = D; for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = v; }
function url(p) { return URLS[p] || p; }

/* ---------- form helpers ---------- */
function fld(label, p, o) {
  o = o || {}; var v = get(p); v = v == null ? '' : v;
  var id = 'f' + p.replace(/\W/g, '_');
  var inp = o.area ? '<textarea id="' + id + '" data-b="' + p + '" rows="' + (o.rows || 4) + '" placeholder="' + esc(o.ph || '') + '">' + esc(v) + '</textarea>'
    : '<input id="' + id + '" data-b="' + p + '" type="' + (o.type || 'text') + '" value="' + esc(v) + '" placeholder="' + esc(o.ph || '') + '"' + (o.mode ? ' inputmode="' + o.mode + '"' : '') + (o.max ? ' maxlength="' + o.max + '"' : '') + ' autocomplete="off" autocapitalize="' + (o.type === 'url' || o.type === 'email' ? 'off' : 'sentences') + '">';
  return '<div class="f"><label for="' + id + '">' + label + '</label>' + inp + (o.help ? '<p class="help">' + o.help + '</p>' : '') + '</div>';
}
function chk(label, p) { return '<label class="tg"><input type="checkbox" data-b="' + p + '"' + (get(p) ? ' checked' : '') + '><span>' + label + '</span></label>'; }
function imgf(label, p) {
  var v = get(p);
  return '<div class="f"><span class="lab">' + label + '</span><div class="imgf">' + (v ? '<img src="' + esc(url(v)) + '" alt=""><button type="button" class="sm" data-act="imgclear" data-p="' + p + '">Remove</button>' : '') +
    '<label class="up">' + (v ? 'Change' : '+ Add photo') + '<input type="file" accept="image/*" data-up="' + p + '"></label></div></div>';
}
function picsf(label, p, help) {
  var arr = get(p) || [];
  return '<div class="f" data-sec="' + p + '"><span class="lab">' + label + '</span><div class="pics">' + arr.map(function (q, k) {
    return '<div class="pic"><img src="' + esc(url(q)) + '" alt=""><div><button type="button" class="ic" data-act="pleft" data-p="' + p + '" data-k="' + k + '" aria-label="Move left"' + (k ? '' : ' disabled') + '>‹</button><button type="button" class="ic" data-act="pdel" data-p="' + p + '" data-k="' + k + '" aria-label="Remove">×</button></div></div>';
  }).join('') + '<label class="pic up">+<input type="file" accept="image/*" multiple data-many="' + p + '"></label></div>' + (help ? '<p class="help">' + help + '</p>' : '') + '</div>';
}
function videof(p) {
  var v = get(p) || '', local = /^video\//.test(v);
  return '<div class="f" data-sec="' + p + '"><label for="v' + p.replace(/\W/g, '_') + '">Video <small class="opt">optional</small></label>' +
    (local ? '<div class="aud"><video src="' + esc(url(v)) + '" controls playsinline preload="metadata"></video><button type="button" class="sm" data-act="imgclear" data-p="' + p + '">Remove</button></div>'
      : '<input id="v' + p.replace(/\W/g, '_') + '" data-b="' + p + '" type="url" inputmode="url" value="' + esc(v) + '" placeholder="YouTube, Vimeo or .mp4 link" autocomplete="off" autocapitalize="off">') +
    '<label class="add up">' + (local ? 'Replace video' : '+ Or upload an mp4 / webm') + '<input type="file" accept="video/mp4,video/webm" data-video="' + p + '"></label><p class="help">Uploads up to 15 MB. Longer videos: put them on YouTube or Vimeo and paste the link.</p></div>';
}
function linksf(p) {
  var arr = get(p) || [];
  return '<div class="f" data-sec="' + p + '"><span class="lab">Links on this page</span>' + arr.map(function (x, j) {
    var q = p + '.' + j;
    return '<div class="lrow">' + fld('Words', q + '.title') + fld('Goes to', q + '.url', { type: 'url', mode: 'url', ph: 'https://' }) + fld('Small line under it', q + '.sub', { ph: 'Optional' }) +
      '<div class="ch lsty">' + [['thumb', 'Thumbnail card'], ['button', 'Button']].map(function (o) { return '<button type="button" class="c' + ((x.style || 'button') === o[0] ? ' on' : '') + '" data-act="lstyle" data-p="' + q + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      ((x.style || 'button') === 'thumb' ? imgf('Thumbnail', q + '.image') : '') + '<button type="button" class="sm" data-act="ldel" data-p="' + p + '" data-k="' + j + '">Remove link</button></div>';
  }).join('') + '<button type="button" class="add" data-act="lnew" data-p="' + p + '">+ Add link</button></div>';
}
function group(title, key, opts, note) {
  return '<div class="g"><h3>' + title + '</h3><div class="ch">' + opts.map(function (o) {
    return '<button type="button" class="c' + (D.style[key] === o[0] ? ' on' : '') + '" data-act="style" data-k="' + key + '" data-v="' + o[0] + '"' + (o[3] ? ' style="' + o[3] + '"' : '') + '>' + o[1] + (o[2] ? '<small>' + o[2] + '</small>' : '') + '</button>';
  }).join('') + '</div>' + (note ? '<p class="note">' + note + '</p>' : '') + '</div>';
}


/* ---------- Tools: the free accounts that run a site, and a place to keep their links ---------- */
var TOOLS = {
  cloudflare: ['Cloudflare', 'Put it online', 'Free hosting for your site, plus domains at cost (about $11 a year for .com). Start here.', 'https://dash.cloudflare.com'],
  stripe:     ['Stripe', 'Get paid', 'Takes card payments and sends you the money. 2.9% + 30¢ per US card, no monthly fee.', 'https://dashboard.stripe.com'],
  payhip:     ['Payhip', 'Courses and memberships', 'Hosts your course, members area or downloads, with its own logins and payments. Free to start, keeps 5% of each sale plus card fees.', 'https://payhip.com/dashboard'],
  cal:        ['Cal.com', 'Bookings', 'A free booking calendar. People pick an open time and you both get the email.', 'https://app.cal.com'],
  github:     ['GitHub', 'Keep your code', 'Saves every version of your site. Keep it private. You can also borrow open code from other projects (check the license).', 'https://github.com'],
  supabase:   ['Supabase', 'Back end', 'A database and logins, for when people sign up or save things. Free to start. Free projects pause after a quiet week.', 'https://supabase.com/dashboard'],
  resend:     ['Resend', 'Email', 'Sends email from your own address, like receipts and sign-up codes. Free for 100 a day.', 'https://resend.com/emails'],
  printify:   ['Printify', 'Print on demand', 'Tees, hoodies, mugs and more, printed and shipped when someone buys. No stock to hold.', 'https://printify.com/app/dashboard'],
  prodigi:    ['Prodigi', 'Print on demand', 'Art prints, canvas and framed pieces, printed and shipped for you.', 'https://dashboard.prodigi.com'],
  lulu:       ['Lulu', 'Print on demand', 'Books and zines printed one at a time, only when they sell.', 'https://www.lulu.com/account'],
  mailchimp:  ['Mailchimp', 'Email list', 'Collects emails for news, new drops and sales, and sends your newsletter. Free for 250 contacts and 500 emails a month.', 'https://admin.mailchimp.com'],
  mcf:        ['Amazon MCF', 'Warehouse ships for you (3PL)', 'Send your stock to Amazon warehouses and they pack and ship orders from your own site, in plain boxes. Pay per order plus storage.', 'https://supplychain.amazon.com/mcf'],
  shippo:     ['Shippo', 'Shipping labels', 'Cheaper USPS and UPS labels you print at home. Pay per label.', 'https://apps.goshippo.com']
};
var TOOL_GROUPS = [['Run your site', ['cloudflare', 'github']], ['Get paid and booked', ['stripe', 'cal', 'payhip']], ['Email list and email', ['mailchimp', 'resend', 'supabase']], ['Make and ship', ['printify', 'prodigi', 'lulu', 'shippo', 'mcf']]];
var TOOL_FOR = { shop: ['cloudflare', 'stripe', 'mailchimp', 'shippo'], bookstore: ['cloudflare', 'stripe', 'lulu', 'mailchimp'], food: ['cloudflare', 'stripe', 'mailchimp'], music: ['cloudflare', 'stripe', 'mailchimp', 'printify'],
  book: ['cloudflare', 'cal', 'stripe', 'mailchimp'], event: ['cloudflare', 'stripe', 'mailchimp'], links: ['cloudflare', 'mailchimp'], archive: ['cloudflare', 'github'], software: ['cloudflare', 'stripe', 'supabase', 'github'], course: ['cloudflare', 'payhip', 'mailchimp'],
  tool: ['cloudflare', 'github'], app: ['cloudflare', 'github', 'supabase'], community: ['cloudflare', 'supabase', 'resend'], dating: ['cloudflare', 'supabase', 'resend'] };
var WORDS = [['Front end', 'What people see: your pages, colors and buttons. Everything this kit makes is front end.'],
  ['Back end', 'The hidden part that saves things: logins, orders, sign-ups. Only add one when you need it.'],
  ['Hosting', 'Where your site files live online, so anyone can open them. Cloudflare does this free.'],
  ['Domain', 'Your address, like yourname.com. Optional. Your free link works without one.'],
  ['Print on demand', 'A printer makes and ships the item after it sells. Easy to start, smaller profit per piece.'],
  ['3PL', 'A warehouse that stores your stock and ships every order for you. You make it once, they handle the boxes.']];
function toolCard(k, mine) {
  var T = TOOLS[k], P = 'tools.' + k;
  if (mine) return '<div class="tl mine"><div class="tl-h"><b>' + T[0] + '</b><small>' + T[1] + '</small><a class="sm" href="' + esc(/^https:\/\//i.test(D.tools[k] || '') ? D.tools[k] : T[3]) + '" target="_blank" rel="noopener">Open ↗</a><button type="button" class="ic" data-act="tdel" data-v="' + k + '" aria-label="Remove ' + T[0] + '">&times;</button></div>' +
    fld('Your link <small class="opt">optional</small>', P, { type: 'url', mode: 'url', ph: T[3], help: 'Paste the exact page you use, like your project or store. Empty opens ' + T[0] + '.' }) +
    (k === 'mailchimp' ? '<p class="help">Signup box on your site: <b>' + (D.signup && D.signup.on ? (signupParse(D.signup.code) ? 'on and connected' : 'on, not connected yet') : 'off') + '</b></p><button type="button" class="sm" data-act="fix" data-v="info" data-f="signup.code">Set up the signup box</button>' : '') + '</div>';
  return '<div class="tl"><div class="tl-h"><b>' + T[0] + '</b><small>' + T[1] + '</small><button type="button" class="sm" data-act="tadd" data-v="' + k + '">+ I use this</button></div><p class="help">' + T[2] + '</p></div>';
}
function pTools() {
  var mine = Object.keys(D.tools || {}).filter(function (k) { return TOOLS[k]; });
  var base = TOOL_FOR[D.base] ? D.base : (TOOL_FOR[D._preset] ? D._preset : 'shop');
  var sug = (TOOL_FOR[base] || TOOL_FOR.shop).filter(function (k) { return mine.indexOf(k) < 0; });
  var rest = []; TOOL_GROUPS.forEach(function (g) { var ks = g[1].filter(function (k) { return mine.indexOf(k) < 0 && sug.indexOf(k) < 0; }); if (ks.length) rest.push([g[0], ks]); });
  var h = '<h2>Your tools</h2><p class="lede">The free accounts that run your site. Mark the ones you use and their buttons stay right here, so you always know where everything lives.</p>';
  h += mine.length ? '<h3>Yours <small>' + mine.length + '</small></h3>' + mine.map(function (k) { return toolCard(k, true); }).join('')
    : '<p class="help">Nothing saved yet. Most sites only need one or two.</p>';
  if (sug.length) h += '<h3>Good for your site</h3>' + sug.map(function (k) { return toolCard(k, false); }).join('');
  if (rest.length) h += '<details class="fine"><summary>More free tools, if you grow into them</summary>' + rest.map(function (g) { return '<h3>' + g[0] + '</h3>' + g[1].map(function (k) { return toolCard(k, false); }).join(''); }).join('') +
    '<p class="help"><b>Mind the shipping.</b> Each print on demand company ships from its own printer. A tee from one and a print from another arrive in two boxes, with two shipping charges. Price your shipping before you price your item.</p><p class="help"><b>When packing eats your week:</b> a 3PL (third party logistics) warehouse holds your stock and ships every order for you. Amazon MCF works for orders from your own site. Most 3PLs only pay off around a few hundred orders a month, and many have monthly minimums, so check before you send stock.</p></details>';
  h += '<details class="fine"><summary>Words worth knowing</summary><dl class="words">' + WORDS.map(function (w) { return '<dt>' + w[0] + '</dt><dd>' + w[1] + '</dd>'; }).join('') + '</dl></details>';
  h += '<p class="help">These links are saved in your site file, which anyone can open. Save normal links only, never passwords or secret keys.</p>';
  return h;
}

/* ---------- panes ---------- */

function pAdd() {
  return '<button type="button" class="back" data-act="pane" data-v="pages">&lsaquo; Pages</button><h2>Add a page</h2><p class="lede">It shows up in your menu.</p><div class="tools">' +
    Object.keys(TYPES).map(function (k) { return '<button type="button" data-act="add" data-v="' + k + '">' + ico(T_ICON[k]) + '<b>' + TYPES[k][0] + '</b><span>' + TYPES[k][1] + '</span></button>'; }).join('') + '</div>';
}

function pLook() {
  var s = D.style, n = vis().length, navNote = '';
  if (s.nav === 'menu' && n <= 5) navNote = 'Heads up: with ' + n + ' pages, tabs people can see get used more. Studies found hidden menus get found less often. Your call.';
  if (s.nav === 'bottom' && n > 5) navNote = 'Only 4 fit on the bar. The rest go under More.';
  if (s.nav === 'side') navNote = 'Side list on computers, tabs on phones.';
  var tr = ratio(s.bg, s.text), ar = ratio(s.accent, onColor(s.accent)), ab = ratio(s.accent, s.bg);
  function rd(r, need, what) { var ok = r >= need; return '<li class="' + (ok ? 'ok' : 'bad') + '">' + (ok ? '✓ ' : '! ') + what + ' <b>' + r.toFixed(1) + ':1</b>' + (ok ? '' : ' needs ' + need + ':1') + '</li>'; }
  var fam = lookFam || 'Clean';
  var gal = '<div class="lk-fams" role="tablist">' + LOOK_FAMS.map(function (f) { return '<button type="button" class="c' + (f === fam ? ' on' : '') + '" data-act="fam" data-v="' + f + '">' + f + '</button>'; }).join('') + '</div>' +
    '<div class="lk-grid">' + LOOKS[fam].map(function (l, i) { return lookTile(l[0], lookStyle(l[1]), 'look', fam + ':' + i); }).join('') +
    '<button type="button" class="lk lk-sh" data-act="shuffle"><b>Shuffle</b><small>New colors and type, same pages</small></button></div>' +
    (D._prevStyle ? '<button type="button" class="sm wide" data-act="lookundo">Undo last look</button>' : '') +
    '<p class="note">Looks change colors, type, buttons and spacing. Your words, photos and pages stay.</p>';
  var colors = '<p class="step-h">Colors</p><div class="dots">' + PALETTES.map(function (q) {
      var on = q[1] === s.bg && q[3] === s.accent;
      return '<button type="button" class="dot' + (on ? ' on' : '') + '" data-act="pal" data-v="' + q.slice(1).join(',') + '" aria-label="' + q[0] + '" style="background:linear-gradient(135deg,' + q[1] + ' 50%,' + q[3] + ' 50%);border-color:' + q[2] + '"></button>';
    }).join('') + '</div><p class="step-s">Or pick your own</p><div class="mine">' +
    [['style.bg', 'Background', s.bg], ['style.text', 'Words', s.text], ['style.accent', 'Buttons', s.accent]].map(function (c) {
      return '<label class="swatch"><input type="color" data-b="' + c[0] + '" value="' + esc(c[2]) + '"><i style="background:' + esc(c[2]) + '"></i><span>' + c[1] + '</span></label>';
    }).join('') + '</div><ul class="ratios">' + rd(tr, 4.5, 'Words are easy to read') + rd(ar, 4.5, 'Button words are easy to read') + '</ul>';
  var FL = [['clean', 'Clean'], ['space', 'Space Grotesk'], ['grotesk', 'Inter Tight'], ['block', 'Archivo Black'], ['gallery', 'Syne'], ['bricolage', 'Bricolage'], ['condensed', 'Barlow'], ['humanist', 'Tenor Sans'], ['soft', 'Nunito'], ['editorial', 'Fraunces'], ['journal', 'Instrument'], ['didone', 'DM Serif'], ['slab', 'Roboto Slab'], ['type', 'Plex Mono'], ['typed', 'Special Elite'], ['mono', 'Rubik Mono'], ['marker', 'Marker']];
  var FC = { Sans: ['clean', 'space', 'grotesk', 'condensed', 'humanist', 'soft'], Serif: ['editorial', 'journal', 'didone', 'slab'], Display: ['block', 'gallery', 'bricolage', 'marker'], Mono: ['type', 'typed', 'mono'] };
  var cat = fontCat || Object.keys(FC).filter(function (k) { return FC[k].indexOf(s.font) >= 0; })[0] || 'Sans', cf = s.customFont;
  if (cf && cf.key && URLS[cf.key]) customFace();
  var type = '<p class="step-h">Type</p><div class="lk-fams" role="tablist">' + Object.keys(FC).map(function (k) { return '<button type="button" class="c' + (k === cat ? ' on' : '') + '" data-act="fcat" data-v="' + k + '">' + k + '</button>'; }).join('') + '</div><div class="ftiles">' +
    (cf && cf.key ? '<button type="button" class="ft' + (s.font === 'custom' ? ' on' : '') + '" data-act="style" data-k="font" data-v="custom"><b style="font-family:\'FS Custom\',system-ui">Aa</b><span>' + esc(cf.name || 'Your font') + '</span></button>' : '') +
    FL.filter(function (f) { return FC[cat].indexOf(f[0]) >= 0; }).map(function (f) {
    return '<button type="button" class="ft' + (s.font === f[0] ? ' on' : '') + '" data-act="style" data-k="font" data-v="' + f[0] + '"><b style="font-family:' + FONT_H[f[0]].replace(/"/g, "'") + ';font-weight:' + (FONT_W[f[0]] || 800) + '">Aa</b><span>' + f[1] + '</span></button>';
  }).join('') + '<label class="ft up"><b>+</b><span>Upload font</span><input type="file" accept=".woff2,.woff,.ttf,font/woff2,font/woff,font/ttf" data-font="1"></label></div>';
  var lay = '<p class="step-h">Layout</p><div class="btiles">' + [['site', 'Site', 'Pages and a menu'], ['links', 'Linktree', 'One centered column of links']].map(function (x) {
    var on = (s.layout === 'links') === (x[0] === 'links');
    return '<button type="button" class="bt2' + (on ? ' on' : '') + '" data-act="layout" data-v="' + x[0] + '"><i style="background:' + s.bg + ';color:' + s.text + ';display:flex;flex-direction:' + (x[0] === 'links' ? 'column;align-items:center;gap:3px;padding:6px 18px' : 'row;gap:4px;padding:8px 10px') + '">' +
      (x[0] === 'links' ? '<em style="width:14px;height:14px;border-radius:50%;background:' + s.text + '"></em><em style="width:46px;height:6px;border:1.5px solid ' + s.text + ';border-radius:3px"></em><em style="width:46px;height:6px;border:1.5px solid ' + s.text + ';border-radius:3px"></em>'
        : '<em style="width:20px;height:22px;background:' + s.text + ';opacity:.25"></em><em style="width:20px;height:22px;background:' + s.text + ';opacity:.25"></em><em style="width:20px;height:22px;background:' + s.text + ';opacity:.25"></em>') +
      '</i><span>' + x[1] + '</span><small class="help" style="margin:0;text-align:center">' + x[2] + '</small></button>';
  }).join('') + '</div>';
  var acx = onColor(s.accent), rr = { sharp: '0', soft: '7px', round: '14px' }[s.corner] || '7px';
  var bstyle = { solid: 'background:' + s.accent + ';color:' + acx + ';border:2px solid ' + s.accent + ';border-radius:' + rr, outline: 'background:transparent;color:' + s.text + ';border:2px solid ' + s.text + ';border-radius:' + rr, pill: 'background:' + s.accent + ';color:' + acx + ';border:2px solid ' + s.accent + ';border-radius:99px', underline: 'background:transparent;color:' + s.text + ';border:0;border-bottom:3px solid ' + s.accent + ';border-radius:0' };
  var btns = '<p class="step-h">Buttons</p><div class="btiles">' + [['solid', 'Solid'], ['outline', 'Outline'], ['pill', 'Pill'], ['underline', 'Underline']].map(function (x) {
    return '<button type="button" class="bt2' + ((s.btn || 'solid') === x[0] ? ' on' : '') + '" data-act="style" data-k="btn" data-v="' + x[0] + '" style="background:' + s.bg + '"><i style="' + bstyle[x[0]] + '">Shop</i><span>' + x[1] + '</span></button>';
  }).join('') + '</div>';
  var ics = '<p class="step-h">Icons</p><div class="btiles">' + [['line', 'Line'], ['bold', 'Bold'], ['duo', 'Filled'], ['badge', 'Badge'], ['none', 'Words only']].map(function (x) {
    var st = x[0] === 'bold' ? 'stroke-width:2.7' : x[0] === 'duo' ? 'stroke-width:1.8' : 'stroke-width:1.8', fill = x[0] === 'duo' ? 'fill:currentColor;fill-opacity:.4' : 'fill:none';
    var one = function (n) { return '<svg viewBox="0 0 24 24" style="' + st + ';' + fill + (x[0] === 'badge' ? ';background:' + s.accent + ';color:' + acx + ';border-radius:6px;padding:3px' : '') + '">' + ICONS[n] + '</svg>'; };
    return '<button type="button" class="ic2' + ((s.icons || 'line') === x[0] ? ' on' : '') + '" data-act="style" data-k="icons" data-v="' + x[0] + '"><i>' + (x[0] === 'none' ? '<em>Home Shop</em>' : one('home') + one('bag') + one('user')) + '</i><span>' + x[1] + '</span></button>';
  }).join('') + '</div>';
  var VW = [['phone', 'Phone'], ['tablet', 'Tablet'], ['desktop', 'Desktop']];
  function vrow(k, title, help) { return '<p class="step-s">' + title + '</p><div class="ch vrow">' + VW.map(function (o) { return '<button type="button" class="c' + ((D[k] || (k === 'primaryView' ? 'phone' : 'desktop')) === o[0] ? ' on' : '') + '" data-act="view" data-k="' + k + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' + (help ? '<p class="help">' + help + '</p>' : ''); }
  var views = '<p class="step-h">Screens</p>' + vrow('primaryView', 'Built mostly for') + vrow('secondaryView', 'Also looks good on', 'Spacing, type and columns scale smoothly between the two. Check it with Phone, Tablet and Wide under the preview.');
  return gal + lay + colors + type + btns + ics + '<details class="fine"' + (fineOpen ? ' open' : '') + '><summary>Fine tune</summary>' + views +
    group('Menu', 'nav', [['tabs', 'Tabs', 'on top'], ['menu', 'Menu', 'button'], ['bottom', 'Bottom bar', 'like an app'], ['side', 'Side list', 'computer']], navNote) +
    group('Page change', 'motion', [['none', 'None'], ['fade', 'Fade'], ['slide', 'Slide'], ['rise', 'Rise'], ['zoom', 'Zoom']]) +
    '<button type="button" class="sm wide" data-act="demo">▶ Watch it</button>' +
    group('Corners', 'corner', [['sharp', 'Sharp'], ['soft', 'Soft'], ['round', 'Round']]) +
    group('Spacing', 'density', [['comfy', 'Roomy'], ['compact', 'Tight']]) +
    group('Name at top', 'header', [['left', 'Left'], ['center', 'Center'], ['stack', 'Big']]) +
    group('Item layout', 'layout', [['grid', 'Grid'], ['masonry', 'Stagger'], ['list', 'List'], ['links', 'Linktree']]) +
    group('Photo shape', 'photo', [['square', 'Square'], ['portrait', 'Tall'], ['landscape', 'Wide'], ['natural', 'As is']]) +
    group('Headings', 'case', [['normal', 'As typed'], ['upper', 'ALL CAPS']]) +
    group('Background', 'tex', [['none', 'Plain'], ['grain', 'Grain'], ['grid', 'Graph'], ['lines', 'Lined'], ['dots', 'Dots']]) +
    group('Photo frame', 'card', [['plain', 'None'], ['border', 'Line'], ['shadow', 'Shadow'], ['tape', 'Tape']]) + '</details>' +
    '<button type="button" class="next" data-act="pane" data-v="pages">Next: fill in your pages &rarr;</button>';
}

function pPages() {
  if (editTab != null && D.tabs[editTab]) return editItem != null ? pItem() : pTab();
  editTab = null;
  var rows = D.tabs.map(function (t, i) {
    var kids = (LISTY[t.type] || t.type === 'gallery' || t.type === 'links') ? (t.items || []) : [];
    var k = kids.slice(0, 8).map(function (x, j) {
      return '<li><button type="button" class="ly-k" data-act="pick" data-i="' + i + '" data-j="' + j + '"><i></i>' + esc(x.title || (t.type === 'gallery' ? 'Photo ' + (j + 1) : 'Untitled')) + '</button></li>';
    }).join('') + (kids.length > 8 ? '<li><button type="button" class="ly-k ly-more" data-act="open" data-i="' + i + '">+ ' + (kids.length - 8) + ' more</button></li>' : '');
    return '<li class="ly' + (t.hidden ? ' off' : '') + '"><div class="ly-row"><button type="button" class="ly-main" data-act="open" data-i="' + i + '">' + ico(t.icon || T_ICON[t.type]) + '<b>' + esc(t.name || 'Untitled') + '</b><small>' + TYPES[t.type][0] + (t.hidden ? ' . hidden' : '') + '</small></button>' +
      '<button type="button" class="ic" data-act="hide" data-i="' + i + '" aria-label="' + (t.hidden ? 'Show page' : 'Hide page') + '">' + (t.hidden ? '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-2.6 3.2M6.6 7.6C4.4 9.2 3 12 3 12s4 6 9 6c1.4 0 2.7-.4 3.9-1"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="3"/></svg>') + '</button>' +
      '<button type="button" class="ic" data-act="up" data-i="' + i + '" aria-label="Move up"' + (i ? '' : ' disabled') + '>&uarr;</button>' +
      '<button type="button" class="ic" data-act="down" data-i="' + i + '" aria-label="Move down"' + (i < D.tabs.length - 1 ? '' : ' disabled') + '>&darr;</button>' +
      '<button type="button" class="ic" data-act="del" data-i="' + i + '" aria-label="Delete page">&times;</button></div>' + (k ? '<ul class="ly-kids">' + k + '</ul>' : '') + '</li>';
  }).join('');
  var qs = '<div class="qsec" role="group" aria-label="Quick sections"><span class="lab">Quick sections</span><div class="ch">' + QSEC.map(function (q) {
    var on = D.tabs.some(function (x) { return x.type === q[0] && !x.hidden; });
    return '<button type="button" class="c qs' + (on ? ' on' : '') + '" data-act="qsec" data-v="' + q[0] + '" aria-pressed="' + on + '">' + (on ? '✓ ' : '+ ') + q[1] + '</button>';
  }).join('') + '</div></div>';
  return '<p class="lede">Tap a page or anything in it to fill it in. You can also tap things right in the preview.</p>' + qs + '<ul class="lys">' + rows + '</ul>' +
    '<button type="button" class="add" data-act="pane" data-v="add">+ Add a page</button>';
}

function pTab() {
  var t = D.tabs[editTab], P = 'tabs.' + editTab, h = '<button type="button" class="back" data-act="close">‹ Pages</button><h2>' + esc(t.name || 'Untitled') + ' <small>' + TYPES[t.type][0] + '</small></h2>';
  h += fld('Page name', P + '.name', { max: 24, help: 'Short works best. One or two words.' });
  if (D.style.nav === 'bottom') h += '<div class="f"><span class="lab">Icon</span><div class="icons">' + ICON_NAMES.map(function (n) { return '<button type="button" class="' + ((t.icon || '') === n ? 'on' : '') + '" data-act="icon" data-v="' + n + '" aria-label="' + n + '"><svg viewBox="0 0 24 24">' + ICONS[n] + '</svg></button>'; }).join('') + '</div></div>';
  if (t.type !== 'home' && D.members && D.members.mode === 'supabase') h += chk('Members only (people must log in to see it)', P + '.members');
  if (t.type === 'home') {
    h += fld('Big headline', P + '.headline', { ph: D.name }) + fld('Line under it', P + '.intro', { area: true, rows: 2, ph: D.tagline }) + imgf('Cover photo', P + '.image') +
      picsf('Slideshow photos', P + '.images', 'Add two or more with the cover to make a slideshow with arrows and dots.') + videof(P + '.video');
    h += fld('Button words', P + '.button', { ph: 'Shop now' }) + '<div class="f"><label for="bto">Button goes to</label><select id="bto" data-b="' + P + '.buttonTo" data-num="1"><option value="">No button</option><option value="-1"' + (t.buttonTo === -1 ? ' selected' : '') + '>A web link (https://)</option>' +
      vis().map(function (x) { if (x === t) return ''; return '<option value="' + vis().indexOf(x) + '"' + (t.buttonTo === vis().indexOf(x) ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></div>' +
      (t.buttonTo === -1 ? fld('Button link', P + '.buttonUrl', { type: 'url', mode: 'url', ph: 'https://', help: 'Any web address: a shop, a booking page, a video.' }) : '') + linksf(P + '.links');
  } else if (t.type === 'page') {
    h += imgf('Photo at top', P + '.image') + videof(P + '.video') + fld('Demo link <small class="opt">optional</small>', P + '.embed', { type: 'url', mode: 'url', ph: 'https://your-tool.app', help: 'A live tool, form or map that runs inside this page. Some sites block this; if it stays blank, link to it instead.' }) + fld('Words', P + '.body', { area: true, rows: 10, help: 'Leave a blank line for a new paragraph. Start a line with # and a space to make a heading.' }) + linksf(P + '.links');
  } else if (t.type === 'book') {
    h += fld('Intro', P + '.intro', { area: true, rows: 2, ph: 'Pick a service, then a time.' });
    h += '<h3>How people book</h3>' + fld('Booking link <small class="opt">optional</small>', P + '.cal', { type: 'url', mode: 'url', ph: 'https://cal.com/yourname', help: 'Free at cal.com: people see your open times, pick one, and both of you get an email. Leave it empty and people send you a request by email instead, and you confirm by hand.' }) +
      '<div class="ch golinks"><a class="sm" href="https://cal.com/signup" target="_blank" rel="noopener">Get a free Cal.com link ↗</a></div>';
    h += '<h3>Services <small>' + t.items.length + '</small></h3>' + t.items.map(function (x, j) {
      var q = P + '.items.' + j;
      return '<div class="lrow">' + fld('Service', q + '.title', { ph: 'Haircut' }) +
        '<div class="two">' + fld('How long', q + '.dur', { ph: '45 min' }) + fld('Price', q + '.price', { ph: '35 or Free' }) + '</div>' +
        fld('Small line under it', q + '.text', { ph: 'What is included' }) +
        fld('Its own booking link <small class="opt">optional</small>', q + '.buy', { type: 'url', mode: 'url', ph: 'https://cal.com/yourname/this-service', help: 'Only if this service has its own page on Cal.com. Otherwise the main link is used.' }) +
        '<div class="ch"><button type="button" class="sm" data-act="iup" data-j="' + j + '"' + (j ? '' : ' disabled') + '>Move up</button><button type="button" class="sm" data-act="idel" data-j="' + j + '">Remove</button></div></div>';
    }).join('') + '<button type="button" class="add" data-act="sadd">+ Add service</button>';
    h += fld('Hours', P + '.hours', { area: true, rows: 4, ph: 'Tue to Sat: 10 to 6', help: 'One line per day or group of days.' }) +
      fld('Good to know', P + '.policy', { area: true, rows: 3, ph: 'Deposits, late policy, cancellations', help: 'Short and kind. People read this right before they book.' });
    if (!t.cal && !(t.email || D.email)) h += '<p class="help"><b>Add your email in Info</b> so booking requests reach you.</p>';
  } else if (t.type === 'contact') {
    h += fld('Intro', P + '.intro', { area: true, rows: 2 }) + fld('Email', P + '.email', { type: 'email', mode: 'email', ph: D.email || 'you@yourname.com', help: 'Leave empty to use the email in Info.' }) + fld('More words', P + '.body', { area: true, rows: 4 });
  } else {
    h += fld('Intro', P + '.intro', { area: true, rows: 2, ph: 'Optional line at the top' });
    if (LISTY[t.type]) {
      h += '<h3>' + ({ log: 'Entries', finds: 'Finds', tracks: 'Tracks' }[t.type] || 'Items') + ' <small>' + t.items.length + '</small></h3><ul class="rows">' + t.items.map(function (x, j) {
        var p = x.images && x.images[0];
        return '<li class="row"><button type="button" class="row-main" data-act="item" data-j="' + j + '">' + (p ? '<img src="' + esc(url(p)) + '" alt="">' : '<span class="nopic"></span>') + '<span><b>' + esc(x.title || 'Untitled') + '</b><small>' + (t.type === 'log' ? esc(x.date || 'no date') : t.type === 'finds' ? esc((String(x.buy || '').match(/^https?:\/\/(?:www\.)?([^\/]+)/) || [, 'no link'])[1]) : (x.price ? '$' + esc(x.price) : '') + (t.type === 'tracks' ? (x.audio ? ' . has preview' : ' . no preview') : '') + (x.soldout ? ' . sold out' : '') + (x.price && !x.buy && !x.soldout ? ' . no buy link' : '')) + '</small></span></button>' +
          '<button type="button" class="ic" data-act="iup" data-j="' + j + '" aria-label="Move up"' + (j ? '' : ' disabled') + '>↑</button>' +
          '<button type="button" class="ic" data-act="idel" data-j="' + j + '" aria-label="Delete">×</button></li>';
      }).join('') + '</ul><button type="button" class="add" data-act="iadd">+ Add ' + ({ log: 'entry', finds: 'find', tracks: 'track' }[t.type] || 'item') + '</button>';
      if (t.type === 'grid') h += '<p class="help">Tags become filter buttons when you use two or more.</p>';
    } else if (t.type === 'gallery') {
      h += '<div class="g"><h3>Show as</h3><div class="ch">' + [['masonry', 'Masonry'], ['slideshow', 'Slideshow']].map(function (o) { return '<button type="button" class="c' + ((t.mode || 'masonry') === o[0] ? ' on' : '') + '" data-act="gmode" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></div>';
      h += '<h3>Photos <small>' + t.items.length + '</small></h3><div class="gthumbs">' + t.items.map(function (x, j) {
        var p = x.images && x.images[0];
        return '<div class="gt">' + (p ? '<img src="' + esc(url(p)) + '" alt="">' : '<span class="nopic"></span>') + '<input data-b="' + P + '.items.' + j + '.title" value="' + esc(x.title) + '" placeholder="Caption" aria-label="Caption"><button type="button" class="ic" data-act="idel" data-j="' + j + '" aria-label="Delete">×</button></div>';
      }).join('') + '</div><label class="add up">+ Add photos<input type="file" accept="image/*" multiple data-gal="' + editTab + '"></label>';
    } else if (t.type === 'links') {
      h += '<h3>Links</h3>' + t.items.map(function (x, j) {
        var q = P + '.items.' + j, st = x.style || (x.images && x.images[0] ? 'thumb' : 'button');
        return '<div class="lrow">' + fld('Words', q + '.title') + fld('Goes to', q + '.buy', { type: 'url', mode: 'url', ph: 'https://' }) + fld('Small line under it', q + '.sub', { ph: 'Optional' }) +
          '<div class="ch lsty">' + [['thumb', 'Thumbnail card'], ['button', 'Button']].map(function (o) { return '<button type="button" class="c' + (st === o[0] ? ' on' : '') + '" data-act="lstyle" data-p="' + q + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
          (st === 'thumb' ? imgf('Thumbnail', q + '.images.0') : '') + '<button type="button" class="sm" data-act="idel" data-j="' + j + '">Remove link</button></div>';
      }).join('') + '<button type="button" class="add" data-act="ladd">+ Add link</button>';
    }
  }
  return h;
}

function pItem() {
  var t = D.tabs[editTab], x = t.items[editItem], P = 'tabs.' + editTab + '.items.' + editItem;
  if (!x) { editItem = null; return pTab(); }
  var bad = x.buy && !/^(https:\/\/|mailto:)/i.test(x.buy);
  var pics = '<div class="f"><span class="lab">' + (t.type === 'tracks' ? 'Cover art' : 'Photos') + '</span><div class="pics">' + (x.images || []).map(function (p, k) {
      return '<div class="pic"><img src="' + esc(url(p)) + '" alt=""><div><button type="button" class="ic" data-act="pleft" data-k="' + k + '" aria-label="Move left"' + (k ? '' : ' disabled') + '>‹</button><button type="button" class="ic" data-act="pdel" data-k="' + k + '" aria-label="Remove">×</button></div></div>';
    }).join('') + '<label class="pic up">+<input type="file" accept="image/*" multiple data-many="' + P + '.images"></label></div>' +
    (t.type === 'grid' ? '<p class="help">First photo is the cover. Add one that shows the real size, like it in a hand or on a person. Shoppers look for that.</p>' : '') + '</div>';
  var top = '<button type="button" class="back" data-act="iclose">‹ ' + esc(t.name) + '</button><h2>' + esc(x.title || 'Untitled') + '</h2>';
  var del = '<button type="button" class="danger" data-act="idel" data-j="' + editItem + '">Delete this ' + ({ log: 'entry', finds: 'find', tracks: 'track' }[t.type] || 'item') + '</button>';
  if (t.type === 'log') return top + fld('Title', P + '.title') + fld('Date', P + '.date', { type: 'date', help: 'Entries sort newest first by this date.' }) + pics +
    fld('What happened', P + '.text', { area: true, rows: 8, help: 'Blank line for a new paragraph. Start a line with # for a heading.' }) + fld('Link (optional)', P + '.buy', { type: 'url', mode: 'url', ph: 'https://' }) + del;
  if (t.type === 'finds') return top + fld('What it is', P + '.title') + fld('Where it lives', P + '.buy', { type: 'url', mode: 'url', ph: 'https://', help: bad ? '<b class="warn">Links must start with https://</b>' : 'The page you found it on. People see "via" and the site name.' }) + pics +
    fld('Why you picked it', P + '.text', { area: true, rows: 5 }) + fld('Tag', P + '.tag', { ph: 'Photo, Type, Sound...' }) + del;
  var audio = t.type === 'tracks' ? '<div class="f"><span class="lab">Preview sound</span>' + (x.audio ? '<div class="aud"><audio controls src="' + esc(url(x.audio)) + '"></audio><button type="button" class="sm" data-act="imgclear" data-p="' + P + '.audio">Remove</button></div>' : '') +
    '<label class="add up">' + (x.audio ? 'Replace sound' : '+ Add an mp3 or m4a') + '<input type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav" data-audio="' + P + '.audio"></label><p class="help">Use a short tagged preview, 30 to 60 seconds. Sell the full file through your buy link. Up to 12 MB.</p></div>' : '';
  return top + audio + pics +
    fld('Name', P + '.title') +
    fld('Price', P + '.price', { mode: 'decimal', ph: 'Leave empty if not for sale' }) +
    sellf(x, P, bad) +
    fld('Button words', P + '.cta', { ph: x.price ? 'Buy' : 'Open' }) +
    tagsf(t, x, P) + (t.type === 'grid' ? fulf(x) + sizef(x) : '') + videof(P + '.video') +
    (t.type === 'grid' ? fld('Badge', P + '.badge', { ph: 'New, Last one, Preorder', max: 16 }) : '') +
    fld(t.type === 'tracks' ? 'Details' : 'Describe it', P + '.text', { area: true, rows: 6, help: t.type === 'tracks' ? 'BPM, key, what is in the pack, lease terms.' : 'Size, material, how it is made. Blank line for a new paragraph.' }) +
    chk('Sold out', P + '.soldout') + del;
}

function sellf(x, P, bad) {
  var sv = SELL[x.sell] ? x.sell : 'stripe', ph = { stripe: 'https://buy.stripe.com/...', amazon: 'https://www.amazon.com/dp/...', lulu: 'https://www.lulu.com/shop/...', bandcamp: 'https://you.bandcamp.com/...', custom: 'https://' }[sv];
  var h = '<div class="f"><span class="lab">Where it sells</span><div class="ch sell">' + Object.keys(SELL).map(function (k) { return '<button type="button" class="c' + (sv === k ? ' on' : '') + '" data-act="sell" data-v="' + k + '" aria-pressed="' + (sv === k) + '">' + SELL[k][0] + '</button>'; }).join('') + '</div></div>';
  h += fld('Buy link', P + '.buy', { type: 'url', mode: 'url', ph: ph, help: bad ? '<b class="warn">Links must start with https://</b>' : SELL[sv][2] });
  if (sv === 'stripe') h += '<div class="stl"><div class="ch"><a class="sm" href="https://dashboard.stripe.com/payment-links/create" target="_blank" rel="noopener">Create Stripe Link ↗</a><button type="button" class="sm" data-act="genlink">Generate 1-Click Link</button></div>' +
    '<ol class="help"><li>Enter title &amp; price</li><li>Turn on Shipping Address</li><li>Paste link here</li></ol><p class="help" id="glmsg" aria-live="polite"></p></div>';
  return h;
}
var ENV_STEP = 'In Cloudflare: your project, <b>Settings → Environment variables</b>. Add <code>STRIPE_SECRET_KEY</code> (your Stripe secret key), save, then drag your .zip in again.';
var STUDIO_NOTE = '<b>Two steps to turn on 1-Click Link.</b><ol class="help"><li>Download my site and drag-and-drop the .zip into Cloudflare Pages.</li><li>' + ENV_STEP + '</li></ol>Then use Generate 1-Click Link from yoursite/admin.html. Until then, Create Stripe Link ↗ works with no key.';
var KEY_NOTE = '<b>Almost there.</b> ' + ENV_STEP + ' Until then, use Create Stripe Link ↗.';
function genLink(x) {
  var m = $('#glmsg'), say = function (h) { if (m) m.innerHTML = h; };
  if (!x.title || !(parseFloat(x.price) > 0)) { say('<b class="warn">Add a name and a price first.</b>'); return; }
  if (/\/scratch\/(studio\.html)?$/.test(location.pathname) || location.protocol === 'file:') { say(STUDIO_NOTE); return; } /* the nociv.co studio has no worker: only the deployed site does */
  var json = function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._s = r.status; return j; }); };
  say('Making your link…');
  fetch('/api/health', { cache: 'no-store' }).then(json).then(function (h) {
    if (!h.ok) throw { needsKey: true }; /* no worker yet: an older zip, or not on Cloudflare Pages */
    if (!h.hasStripeKey) throw { needsKey: true };
    return fetch('/api/create-payment-link', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: x.title, price: x.price, currency: (D.shop && D.shop.currency) || 'USD' }) }).then(json);
  }).then(function (j) {
    if (j.url) { x.buy = j.url; x.sell = 'stripe'; save(); draw(); var n = $('#glmsg'); if (n) n.textContent = 'Done. Your Stripe link is in Buy link.'; return; }
    throw j;
  }).catch(function (j) {
    say(!j || j.needsKey || j._s === 404 || !j.error ? KEY_NOTE : '<b class="warn">' + esc(j.error) + '</b>');
  });
}

function tagsf(t, x, P) {
  if (x.tag && !x.tags) { x.tags = [x.tag]; x.tag = ''; }
  var mine = x.tags || [], sug = [];
  (D.cats || CATS[D._preset] || CATS.shop).concat([].concat.apply([], t.items.map(function (y) { return (y.tags || []).concat(y.tag ? [y.tag] : []); }))).forEach(function (g) { if (g && mine.indexOf(g) < 0 && sug.indexOf(g) < 0) sug.push(g); });
  return '<div class="f" data-sec="' + P + '.tags"><span class="lab">Categories</span><div class="tags">' +
    mine.map(function (g) { return '<button type="button" class="tagc on" data-act="tagdel" data-v="' + esc(g) + '" aria-label="Remove ' + esc(g) + '">' + esc(g) + ' <span aria-hidden="true">×</span></button>'; }).join('') +
    sug.slice(0, 10).map(function (g) { return '<button type="button" class="tagc" data-act="tagadd" data-v="' + esc(g) + '">+ ' + esc(g) + '</button>'; }).join('') +
    '</div><div class="tagnew"><input id="tagin" placeholder="New category" maxlength="24" autocomplete="off" aria-label="New category"><button type="button" class="sm" data-act="tagnew">Add</button></div><p class="help">An item can have several. Two or more make filter buttons.</p></div>';
}
function fulf(x) { return '<div class="g"><h3>How it is made</h3><div class="ch">' + FUL.map(function (o) { return '<button type="button" class="c' + ((x.ful || '') === o[0] ? ' on' : '') + '" data-act="ful" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div><p class="help">Shows on the card and becomes a filter.</p></div>'; }
function sizef(x) { return '<div class="g"><h3>Card size</h3><div class="ch">' + [['', 'Standard'], ['wide', 'Wide'], ['tall', 'Tall']].map(function (o) { return '<button type="button" class="c' + ((x.size || '') === o[0] ? ' on' : '') + '" data-act="isz" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div><p class="help">Mix sizes to make the grid feel like a magazine.</p></div>'; }

function signupParse(raw) {
  raw = String(raw || '').trim(); if (!raw) return null;
  var am = raw.match(/action\s*=\s*["'](https:\/\/[^"']+)["']/i);
  if (am) {
    var act = am[1].replace(/&amp;/g, '&'), host = (act.match(/^https:\/\/([^\/]+)/) || [])[1] || '';
    var fm = raw.match(/<input[^>]*type\s*=\s*["']email["'][^>]*>/i), nm = fm && fm[0].match(/name\s*=\s*["']([^"']+)["']/i);
    var field = nm ? nm[1] : /list-manage\.com/i.test(host) ? 'EMAIL' : /kit\.com|convertkit/i.test(host) ? 'email_address' : 'email';
    var hp = raw.match(/name\s*=\s*["'](b_[a-z0-9_]+)["']/i);
    return { kind: 'form', action: act, field: field, trap: hp ? hp[1] : '', app: /list-manage\.com/i.test(host) ? 'Mailchimp' : host.replace(/^www\./, '') };
  }
  var lm = raw.match(/https:\/\/[^\s"'<>]+/i);
  return lm ? { kind: 'link', url: lm[0] } : null;
}

var MEM_MODES = [['', 'Off'], ['link', 'Course or membership site'], ['stripe', 'Monthly subscription'], ['supabase', 'Built-in accounts']];
var MEM_INFO = {
  link: ['Best for courses, paid content and memberships.', 'A platform like Payhip hosts your course or members area. It handles logins, payments and who gets access, so paid material is truly locked. Payhip is free to start and keeps 5% of each sale, plus card fees. Your site gets Join and Log in buttons that go there.'],
  stripe: ['Best for a simple monthly or yearly plan.', 'Stripe charges the card every month and gives members their own page to update their card or cancel. It does not lock pages on your site. Pair it with a course site or built-in accounts, or send members their perks by email.'],
  supabase: ['Best for apps, software and communities where people need an account.', 'Real accounts on your own site. People type their email and get a sign-in link, no password. Supabase is free for up to 50,000 people signing in each month. Free projects pause after a quiet week, one tap wakes them. Members only pages are hidden from people who are not signed in, but their words still sit inside your site file, so never put paid or private material there. Saving things like profiles or messages needs a database built for it: a job for a developer or Claude Code (see Publish, Grow your site).']
};
function membersf() {
  var m = D.members || {}, h = '<h3>Sign-in and members</h3><p class="help">For software, apps, dating, courses or anything people pay monthly for.</p><div class="ch">' +
    MEM_MODES.map(function (o) { return '<button type="button" class="c' + ((m.mode || '') === o[0] ? ' on' : '') + '" data-act="memmode" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
  if (!m.mode) return h;
  var I = MEM_INFO[m.mode];
  h += '<div class="tl"><b>' + I[0] + '</b><p class="help">' + I[1] + '</p></div>';
  if (m.mode === 'link') {
    h += fld('Join link', 'members.joinUrl', { type: 'url', mode: 'url', ph: 'https://payhip.com/b/yourcourse', help: 'Where people buy or join. On Payhip: your product, Share, copy the link.' }) +
      fld('Log in link <small class="opt">optional</small>', 'members.loginUrl', { type: 'url', mode: 'url', ph: 'https://payhip.com/yourstore', help: 'Where members go to get back in. Shows as a Log in button at the top of every page.' }) +
      '<div class="ch golinks"><a class="sm" href="https://payhip.com" target="_blank" rel="noopener">Open Payhip ↗</a></div>';
  } else if (m.mode === 'stripe') {
    h += fld('Subscribe link', 'members.joinUrl', { type: 'url', mode: 'url', ph: 'https://buy.stripe.com/...', help: 'In Stripe: Payment Links, New, pick a product with a recurring price.' }) +
      fld('Manage subscription link <small class="opt">optional</small>', 'members.portalUrl', { type: 'url', mode: 'url', ph: 'https://billing.stripe.com/p/login/...', help: 'In Stripe: Settings, Billing, Customer portal, turn it on and copy the login link. Members cancel or update their card there.' }) +
      '<div class="ch golinks"><a class="sm" href="https://dashboard.stripe.com/payment-links/create" target="_blank" rel="noopener">New Stripe link ↗</a></div>';
  } else if (m.mode === 'supabase') {
    var ok = m.sbUrl && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(m.sbUrl.trim()) && m.sbKey;
    h += '<ol class="help"><li><a href="https://supabase.com/dashboard" target="_blank" rel="noopener">Make a free Supabase project ↗</a>.</li><li>In it: Project Settings, API. Copy the Project URL and the publishable (anon) key into the boxes below. That key is made to be public.</li><li>Authentication, URL Configuration: put your site address (like yourname.pages.dev) in Site URL and Redirect URLs.</li><li>Never paste the secret or service_role key anywhere here.</li></ol>' +
      fld('Project URL', 'members.sbUrl', { type: 'url', mode: 'url', ph: 'https://abcd1234.supabase.co' }) +
      fld('Publishable key', 'members.sbKey', { ph: 'sb_publishable_... or eyJ...' }) +
      fld('Join link <small class="opt">optional</small>', 'members.joinUrl', { type: 'url', mode: 'url', ph: 'https://buy.stripe.com/...', help: 'If people pay to join, put your Stripe subscribe link here.' }) +
      chk('Anyone can make an account', 'members.open') + '<p class="help">Turn off to only let in people you add yourself in Supabase, Authentication, Users.</p>' +
      '<p class="help"><b>' + (ok ? '✓ Ready. A Log in button shows at the top of your site. In Pages, mark any page Members only.' : 'Paste the Project URL and key to turn it on.') + '</b></p>';
    if (/service_role|sb_secret_/i.test(m.sbKey || '')) h += '<p class="help" style="color:var(--bad)"><b>That is a secret key. Delete it now and paste the publishable key instead.</b></p>';
  }
  return h + fld('Log in button words', 'members.loginWord', { max: 16, ph: 'Log in' });
}
function signupf() {
  var g = D.signup || {}, f = signupParse(g.code), st;
  if (!g.code) st = D.email ? 'Nothing pasted yet. Until you connect a list, Sign up opens an email to you.' : 'Nothing pasted yet. Paste your form code or link below.';
  else if (!f) st = 'That does not look like form code or a link. Paste the whole embed code, or your signup page link.';
  else if (f.kind === 'form') st = '✓ Connected to ' + esc(f.app) + '. Emails go straight into your list.';
  else st = '✓ Sign up opens ' + esc(f.url.replace(/^https:\/\//, '').slice(0, 40)) + '.';
  return '<h3>Signup box</h3>' + chk('Show a signup box', 'signup.on') + '<p class="help">For a newsletter, new drops and sales. People type their email and it goes into your list.</p>' +
    (g.on ? '<div class="ch">' + [['Hear it first', 'New drops, sales and dates. No spam.'], ['Get the drop first', 'Be first to know when new work drops.'], ['Sale alerts', 'Only when there is a sale. That is it.'], ['Newsletter', 'A short note now and then. What I am making and where I will be.']].map(function (o) {
      return '<button type="button" class="c' + (g.title === o[0] ? ' on' : '') + '" data-act="sutitle" data-t="' + esc(o[0]) + '" data-x="' + esc(o[1]) + '">' + esc(o[0]) + '</button>'; }).join('') + '</div>' +
      fld('Headline', 'signup.title', { max: 40, ph: 'Hear it first' }) + fld('Line under it', 'signup.text', { max: 120, ph: 'New drops, sales and dates. No spam.' }) + fld('Button words', 'signup.button', { max: 20, ph: 'Sign up' }) +
      fld('Your list', 'signup.code', { area: true, rows: 4, ph: 'Paste your Mailchimp embedded form code, or your signup page link', help: 'Mailchimp: Audience, Signup forms, Embedded forms, copy the code. Other email list apps work too if they give you form code or a link.' }) +
      '<p class="help"><b>' + st + '</b></p><div class="f"><label for="suw">Show it on</label><select id="suw" data-b="signup.where"><option value="home"' + (g.where !== 'all' ? ' selected' : '') + '>Home page only</option><option value="all"' + (g.where === 'all' ? ' selected' : '') + '>Every page</option></select></div>' : '');
}
function pInfo() {
  var c = ['USD', 'CAD', 'MXN', 'EUR', 'GBP', 'AUD', 'JPY'];
  return fld('Name', 'name', { max: 40 }) + fld('Tagline', 'tagline', { max: 90 }) + imgf('Logo', 'logo') +
    fld('Top banner', 'notice', { max: 70, ph: 'Free shipping over $50', help: 'A short line across the very top. Leave empty to hide.' }) +
    fld('Email', 'email', { type: 'email', mode: 'email', ph: 'you@yourname.com', help: 'Shown in the footer and on Contact.' }) + signupf() +
    membersf() + fld('Footer line', 'footer', { ph: '© ' + new Date().getFullYear() + ' ' + (D.name || 'Your Name') }) + footerf() +
    '<h3>Selling</h3><div class="f"><label for="cur">Money</label><select id="cur" data-b="shop.currency">' + c.map(function (k) { return '<option' + (D.shop.currency === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></div>' +
    fld('Shipping', 'shop.shipping', { area: true, rows: 3, help: 'Shows on every item page. Most shoppers look for this before they buy.' }) +
    fld('Returns', 'shop.returns', { area: true, rows: 3 }) +
    '<h3>Search and sharing</h3>' + fld('Your domain', 'domain', { type: 'url', mode: 'url', ph: 'yourname.com', help: 'So link previews in texts show your photo.' }) +
    fld('Description', 'description', { area: true, rows: 3, max: 160, help: 'One or two sentences. Google shows this under your name. Under 160 letters.' }) +
    imgf('Share photo', 'shareImage') +
    '<h3>Home screen app</h3>' + chk('Allow "Add to Home Screen" (App Mode)', 'enablePwa') + '<p class="help">Adds an Install App button to your footer. People can keep your site on their phone like an app, and it opens even with a weak connection.</p>' +
    codef();
}
function footerf() {
  var fl = D.footerLinks || [];
  return '<div class="f" data-sec="footerLinks"><span class="lab">Footer links</span>' + fl.map(function (x, j) {
    return '<div class="lrow fl">' + fld('Words', 'footerLinks.' + j + '.label') + fld('Goes to', 'footerLinks.' + j + '.url', { type: 'url', mode: 'url', ph: 'https:// or a page' }) + '<button type="button" class="sm" data-act="ldel" data-p="footerLinks" data-k="' + j + '">Remove</button></div>';
  }).join('') + '<div class="ch">' + [['contact', '+ Contact Us'], ['careers', '+ Careers'], ['privacy', '+ Privacy'], ['link', '+ Link']].map(function (o) { return '<button type="button" class="sm" data-act="fladd" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') +
    '<select class="sm" data-act-select="flpage" aria-label="Link a page"><option value="">+ A page</option>' + vis().map(function (t) { return '<option value="' + D.tabs.indexOf(t) + '">' + esc(t.name) + '</option>'; }).join('') + '</select></div></div>';
}
function codef() {
  return '<details class="fine" id="code"' + (codeOpen ? ' open' : '') + '><summary>Advanced / For Developers (Optional)</summary>' +
    fld('Custom CSS', 'customCss', { area: true, rows: 5, ph: '.hero-h { letter-spacing: 0 }', help: 'Applies right away in the preview and on your site.' }) +
    fld('Extra code in &lt;head&gt;', 'customHead', { area: true, rows: 3, ph: '<!-- analytics, fonts, verification tags -->', help: 'Added to index.html when you download. Not run in the preview.' }) +
    fld('Extra code before &lt;/body&gt;', 'customBody', { area: true, rows: 3, ph: '<script>...</script>' }) +
    '<div class="f"><label for="codejson">site.json</label><textarea id="codejson" rows="10" spellcheck="false" class="mono">' + esc(JSON.stringify(exportJson(), null, 2)) + '</textarea><div class="ch"><button type="button" class="sm" data-act="jsonapply">Apply</button><button type="button" class="sm" data-act="copy" data-v="codejson">Copy</button></div><p class="help" id="jsonmsg">Edit and tap Apply. It is checked first, and Undo brings back what was there.</p></div>' +
    '<div class="f"><span class="lab">index.html <small class="opt">read only</small></span><textarea id="codehtml" rows="8" readonly spellcheck="false" class="mono">' + esc(indexHtml()) + '</textarea><div class="ch"><button type="button" class="sm" data-act="copy" data-v="codehtml">Copy</button></div></div></details>';
}
function exportJson() { var j = clone(D); delete j._touched; delete j._preset; delete j._prevStyle; return j; }

function checks() {
  var out = [], s = D.style, priced = [], nolink = 0, badlink = 0, empty = 0, nopic = 0, at = {};
  function first(k, i, j, f) { if (!at[k]) at[k] = { i: i, j: j, f: f }; }
  D.tabs.forEach(function (t, i) {
    if (t.hidden) return;
    if ((t.type === 'grid' || t.type === 'gallery' || t.type === 'links') && !t.items.length) { empty++; first('empty', i, null, t.type === 'gallery' ? 'gal' : t.type === 'links' ? 'ladd' : 'iadd'); }
    if (t.type === 'page' && !t.body) { empty++; first('empty', i, null, 'body'); }
    (t.items || []).forEach(function (x, j) {
      var lj = t.type === 'links' ? null : j, lf = t.type === 'links' ? 'items.' + j + '.buy' : 'buy';
      if (t.type === 'grid' && x.price) { priced.push(x); if (!x.buy && !x.soldout) { nolink++; first('nolink', i, j, 'buy'); } }
      if (x.buy && !/^(https:\/\/|mailto:)/i.test(x.buy)) { badlink++; first('badlink', i, lj, lf); }
      if ((t.type === 'grid' || t.type === 'gallery') && !(x.images && x.images.length)) { nopic++; first('nopic', i, t.type === 'gallery' ? null : j, t.type === 'gallery' ? 'gal' : 'images'); }
    });
  });
  function c(ok, yes, no, go) { out.push({ ok: ok, t: ok ? yes : no, go: typeof go === 'string' ? { p: go } : go }); }
  function pg(k) { var a = at[k] || {}; return { p: 'pages', i: a.i, j: a.j, f: a.f }; }
  c(!!D.name, 'Your site has a name', 'Give your site a name', { p: 'info', f: 'name' });
  c(ratio(s.bg, s.text) >= 4.5, 'Text is easy to read', 'Text is hard to read on that background', 'look');
  c(!nolink, priced.length ? 'Every item for sale has a buy link' : 'Nothing priced yet, that is fine', nolink + ' priced item' + (nolink > 1 ? 's have' : ' has') + ' no buy link', pg('nolink'));
  c(!badlink, 'Links look right', badlink + ' link' + (badlink > 1 ? 's do' : ' does') + ' not start with https://', pg('badlink'));
  c(!priced.length || !!D.shop.shipping, 'Shipping info is on item pages', 'Add shipping info, shoppers look for it', { p: 'info', f: 'shop.shipping' });
  c(!nopic, 'Every item has a photo', nopic + ' item' + (nopic > 1 ? 's need' : ' needs') + ' a photo', pg('nopic'));
  var bk = -1; D.tabs.some(function (t, i) { if (t.type === 'book' && !t.hidden) { bk = i; return true; } return false; });
  if (bk > -1) { var bt = D.tabs[bk]; c(!!(bt.cal || bt.email || D.email), bt.cal ? 'People can book you online' : 'Booking requests go to your email', 'Add a booking link or your email so people can book you', { p: 'pages', i: bk, f: 'cal' }); }
  if (D.members && D.members.mode) { var mm = D.members, mok = mm.mode === 'supabase' ? !!(mm.sbUrl && mm.sbKey && !/service_role|sb_secret_/i.test(mm.sbKey)) : !!mm.joinUrl; c(mok, 'Sign-in is set up', mm.mode === 'supabase' && /service_role|sb_secret_/i.test(mm.sbKey || '') ? 'Remove the secret key from Sign-in now' : 'Sign-in is picked but not connected yet', { p: 'info', f: mm.mode === 'supabase' ? 'members.sbUrl' : 'members.joinUrl' }); }
  if (D.signup && D.signup.on) c(!!signupParse(D.signup.code), 'Signup box is connected to your list', 'Signup box is on but not connected to a list yet', { p: 'info', f: 'signup.code' });
  c(!empty, 'No empty pages', empty + ' page' + (empty > 1 ? 's are' : ' is') + ' empty', pg('empty'));
  c(!!D.description, 'Search description is set', 'Add a search description', { p: 'info', f: 'description' });
  c(true, D.domain ? 'Your own domain is set' : 'Free link works, no domain needed. You can add one any time in Info', '', 'info');
  return out;
}

function adminTest() {
  var host = String(D.domain || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '') || 'yourname.pages.dev';
  var json = JSON.stringify({ name: D.name, tagline: D.tagline, tabs: D.tabs.length + ' pages' }, null, 2);
  return '<div class="adm"><div class="adm-url"><i></i>' + esc(host) + '/admin.html</div>' +
    '<ol class="help"><li>Your site carries this studio as admin.html. It reads your own site.json.</li><li>Edits save only in this browser. Nothing goes to nociv.co or anyone else.</li><li>Download, upload to Cloudflare, and the live site changes.</li></ol>' +
    fld('Try it: change your site name', 'name', { max: 40, help: 'Watch the preview and the file below change. This is what admin.html does on your site.' }) +
    '<pre class="adm-json" id="admjson">site.json\n' + esc(json) + '</pre></div>';
}

/* ---------- Grow: keep it up to date, and build new features with AI (Claude Code reads CLAUDE.md on its own) ---------- */
var KIND = { shop: 'shop', bookstore: 'bookstore', food: 'food spot', music: 'music', book: 'booking', event: 'event', links: 'links', archive: 'archive', software: 'software', tool: 'tool', app: 'app', community: 'community', dating: 'dating', course: 'course' };
function kindOf() { return KIND[D.base] || 'small'; }
function startPrompt() {
  return 'Read CLAUDE.md first. Then look through this folder and tell me, in plain words: what my ' + kindOf() + ' site has now, what is missing, and the 3 best next features for it. Do not change anything yet. Wait for me to pick.';
}
function claudeMd() {
  var tools = Object.keys(D.tools || {}).filter(function (k) { return TOOLS[k]; }).map(function (k) { return '  - ' + TOOLS[k][0] + ' (' + TOOLS[k][1] + ')' + (D.tools[k] ? ': ' + D.tools[k] : ''); });
  var pages = D.tabs.filter(function (t) { return !t.hidden; }).map(function (t) { return '  - ' + t.name + ' (' + TYPES[t.type][0] + (t.members ? ', members only' : '') + ')'; });
  var m = D.members || {};
  return '# ' + (D.name || 'My site') + '\n\n' +
    'You are my small web team, led by a senior web developer. I own this site. I may not be a developer, so you bring the technical know-how, spot problems and suggest fixes without me finding them first.\n\n' +
    '## About this site\n- Kind: ' + kindOf() + ' site. ' + (D.tagline || '') + '\n- Pages:\n' + pages.join('\n') + '\n' +
    (m.mode ? '- Sign-in: ' + ({ link: 'course or membership platform (logins live there)', stripe: 'Stripe subscription links', supabase: 'Supabase Auth, email sign-in links' }[m.mode] || m.mode) + '\n' : '') +
    (D.signup && D.signup.on ? '- Signup box for news, drops and sales is on.\n' : '') +
    '- Tools I use:\n' + (tools.length ? tools.join('\n') : '  - None saved yet') + '\n\n' +
    '## How this site is built\n- Plain static site made with From Scratch (nociv.co/scratch). No build step.\n- index.html draws everything from site.json (all words, pages, colors). kit/site.js is the engine, kit/site.css the styles.\n' +
    '- admin.html is the visual editor. Simple edits (words, photos, prices) belong there, not in code.\n- site.json is public. Never put passwords, secret keys or private info in it or in any file here.\n- New features can be added to kit/ or as new files. Keep the look that is already there.\n\n' +
    '## How we work\n- When I ask for feedback or say "team", answer lane by lane: Lead dev, Design, Marketing, Money. Give a recommended default for each decision. Write no code until I decide.\n' +
    '- When I just ask for something, build it.\n- Ask at most 3 questions, only when a wrong guess would be expensive. Otherwise pick the sensible default, tell me what you picked, and keep going.\n' +
    '- After every task, tell me the gaps and next improvements you noticed, without being asked.\n- Push back when I am wrong. Be direct, plain words, no fluff.\n- Prefer free tools. Tell me what any new service costs and what I am getting into before adding it.\n\n' +
    '## Quality rules\n- Never say something is done until you tested it. If you could not test it, say so.\n- Everything must work on a phone first, then tablet and computer.\n- End every change with: what changed, how to put it live, and one thing to check on my phone.\n\n' +
    '## Putting it live\n- Cloudflare Pages: Create deployment, upload this folder or a zip. Or, if this folder is on GitHub and connected to Cloudflare, commit and push.\n';
}
function growf() {
  return '<div class="steps"><h3>Keep it up to date</h3><ol><li>Open your site address + /admin.html (like yourname.pages.dev/admin.html). Your live site loads in.</li><li>Change words, photos, prices or pages, same as here.</li><li>Download again, then in Cloudflare: your project, Create deployment, pick the new zip.</li></ol><p class="help">Your live site only changes when you upload. Small changes take about a minute.</p></div>' +
    '<details class="fine grow"><summary>Grow your site with AI (new features)</summary>' +
    '<p class="help">Want something this editor does not do, like a member dashboard, a quiz, a waitlist with a database or a custom app screen? An AI coding helper can build it right into your site files. We suggest <b>Claude Code</b>. It reads a file called CLAUDE.md on its own, and your download already includes one written for your site, so it works like your own small web team from the first message.</p>' +
    '<ol class="help"><li>Unzip your download into a folder on your computer.</li><li>Open <a href="https://code.claude.com/docs" target="_blank" rel="noopener">Claude Code ↗</a> in that folder (desktop app or terminal). It needs a Claude account.</li><li>Paste the starting prompt below. Pick one feature at a time.</li><li>When it is done, upload the folder to Cloudflare again.</li></ol>' +
    '<div class="f"><label for="sp">Starting prompt</label><textarea id="sp" rows="4" readonly>' + esc(startPrompt()) + '</textarea></div><button type="button" class="sm wide" data-act="copyprompt">Copy starting prompt</button><p class="help" id="cpmsg"></p>' +
    '<p class="help"><b>Good habits:</b> keep a copy before big changes (Site Backup File below, or a private GitHub repo). Ask it to explain anything in plain words. If it wants a new paid service, it should tell you the cost first.</p></details>';
}
function pPublish() {
  var cs = checks(), bad = cs.filter(function (x) { return !x.ok; }).length;
  return '<h2>Publish</h2><ol class="roadmap" aria-label="How publishing works"><li><b>1</b>Download file</li><li><b>2</b>Drop onto Cloudflare (free)</li><li><b>3</b>Your link is live</li></ol><div class="ch golinks"><a class="sm" href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noopener">Open Cloudflare (Free Hosting) ↗</a><a class="sm" href="https://dashboard.stripe.com/register" target="_blank" rel="noopener">Open Stripe (Get Paid) ↗</a><button type="button" class="sm" data-act="pane" data-v="tools">Your tools</button></div><ul class="checks">' + cs.map(function (x) { return '<li class="' + (x.ok ? 'ok' : 'bad') + '"><span>' + (x.ok ? '✓' : '!') + '</span>' + x.t + (x.ok ? '' : ' <button type="button" class="sm" data-act="fix" data-v="' + x.go.p + '"' + (x.go.i != null ? ' data-i="' + x.go.i + '"' : '') + (x.go.j != null ? ' data-j="' + x.go.j + '"' : '') + (x.go.f ? ' data-f="' + x.go.f + '"' : '') + '>Fix</button>') + '</li>'; }).join('') + '</ul>' +
    (bad ? '<p class="help">You can still download. These just make it better.</p>' : '') +
    '<button type="button" class="big" data-act="zip">Download Starter Kit (.zip)</button><p class="help" id="zipmsg"></p>' +
    '<p class="help"><b>Ready to use now.</b> Your layout, look and pages work the moment you upload it. Add real photos and videos later from your own domain.</p>' +
    '<button type="button" class="sm wide" data-act="code">View and add code</button>' +
    '<button type="button" class="sm wide" data-act="admintest" aria-expanded="' + adminOpen + '">' + (adminOpen ? 'Close the Admin test' : 'Test your Admin') + '</button>' + (adminOpen ? adminTest() : '') +
    '<div class="steps"><h3>Then put it online. Free.</h3><ol><li><a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noopener">Make a free Cloudflare account ↗</a></li><li>Workers and Pages, Create, Pages, Upload assets. Pick the zip. Deploy.</li><li>You get a free link like yourname.pages.dev. Done.</li><li>Optional: your own domain (about $11 a year), and Stripe buy links if you sell.</li></ol></div>' +
    '<details class="fine"><summary>Selling with Stripe</summary><ol class="help"><li><a href="https://dashboard.stripe.com/register" target="_blank" rel="noopener">Make a Stripe account ↗</a> and add your bank.</li><li><a href="https://dashboard.stripe.com/payment-links/create" target="_blank" rel="noopener">Payment Links, New ↗</a>. Add the product and price.</li><li>Turn on collecting the shipping address and add shipping rates.</li><li>Copy the link and paste it in the item\'s Buy link.</li></ol><p class="help">Stripe charges 2.9% + 30&cent; per US card and emails you and the buyer on every sale.</p></details>' +
    growf() +
    '<h3>Share your look</h3><p class="help">A link with your colors, type, menu, motion and page layout. Never your words, photos, prices or email. Nothing is stored anywhere, it all rides in the link. Whoever opens it starts their own site from your look, and their footer credits you.</p><button type="button" class="sm wide" data-act="remix">Copy my remix link</button><p class="help" id="remixMsg"></p>' +
    '<h3>Site Backup File</h3><div class="ch"><button type="button" class="sm" data-act="backup">Save Site Backup File</button><label class="sm up">Open backup<input type="file" accept=".json,application/json" data-restore="1"></label><button type="button" class="sm" data-act="live">Load live site</button><button type="button" class="sm danger" data-act="reset">Start over</button></div>';
}

function draw(fromPick) {
  if (!fromPick) post({ type: 'mark', mark: markFor() });
  var P = { add: pAdd, look: pLook, pages: pPages, info: pInfo, publish: pPublish, tools: pTools };
  $('#pane').innerHTML = P[pane]();
  $$('.st-tabs button').forEach(function (b) { var on = b.dataset.p === pane || (pane === 'add' && b.dataset.p === 'pages'); b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
}

/* jump to one field: scroll it into view, focus it and flash it */
function focusSel(sel) {
  if (!sel) return;
  var el = $(sel); if (!el) return;
  var box = el.closest('.f,.lrow,.gt,label') || el;
  box.scrollIntoView({ block: 'center' });
  try { el.focus({ preventScroll: true }); } catch (e) {}
  box.classList.remove('hl'); void box.offsetWidth; box.classList.add('hl');
}
function customFace() {
  var cf = D.style.customFont, el = $('#fs-cf'); if (!el) { el = document.createElement('style'); el.id = 'fs-cf'; document.head.appendChild(el); }
  var fmt = { woff2: 'woff2', woff: 'woff', ttf: 'truetype' }[cf.key.split('.').pop()] || 'woff2';
  el.textContent = '@font-face{font-family:"FS Custom";src:url("' + URLS[cf.key] + '") format("' + fmt + '")}';
}
function fieldSel(path) { return '[data-b="' + path + '"],[data-up="' + path + '"],[data-many="' + path + '"],[data-sec="' + path + '"]'; }

/* ---------- images ---------- */
function shrink(file) {
  return new Promise(function (res, rej) {
    var u = URL.createObjectURL(file), im = new Image();
    im.onload = function () {
      var max = 1600, w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, max / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(function (b) { b ? res(b) : rej(new Error('Could not read photo')); }, 'image/jpeg', 0.82);
    };
    im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('Could not read photo')); };
    im.src = u;
  });
}
function addPhotos(files) {
  flash('Adding photos');
  return Promise.all(Array.prototype.map.call(files, function (f) {
    return shrink(f).then(function (b) { var k = 'images/' + rid() + '.jpg'; URLS[k] = URL.createObjectURL(b); return putImg(k, b).then(function () { return k; }); });
  }));
}

/* ---------- export ---------- */
var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u) { var c = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function makeZip(files) {
  var enc = new TextEncoder(), parts = [], cen = [], off = 0, d = new Date();
  var time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  files.forEach(function (f) {
    var name = enc.encode(f.name), data = f.data, crc = crc32(data);
    var h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
    h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    var c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    cen.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  });
  var size = cen.reduce(function (a, b) { return a + b.length; }, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob(parts.concat(cen, [new Uint8Array(e.buffer)]), { type: 'application/zip' });
}
function absUrl(p) { var d = String(D.domain || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); return d ? 'https://' + d + '/' + p : p; }
function indexHtml() {
  var title = esc(D.name || 'My site'), desc = esc(D.description || D.tagline || ''), share = D.shareImage || firstImage();
  var icon = D.logo ? esc(D.logo) : 'favicon.svg';
  return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<title>' + title + '</title>\n' +
    '<meta name="description" content="' + desc + '">\n<meta property="og:type" content="website">\n<meta property="og:title" content="' + title + '">\n<meta property="og:description" content="' + desc + '">\n' +
    (share ? '<meta property="og:image" content="' + esc(absUrl(share)) + '">\n<meta name="twitter:card" content="summary_large_image">\n' : '') +
    (D.domain ? '<link rel="canonical" href="' + esc(absUrl('')) + '">\n' : '') +
    '<meta name="theme-color" content="' + esc(D.style.bg) + '">\n<link rel="icon" href="' + icon + '">\n<link rel="apple-touch-icon" href="' + (D.logo ? esc(D.logo) : icon) + '">\n' +
    (D.enablePwa ? '<link rel="manifest" href="manifest.webmanifest">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="' + title + '">\n' : '') +
    '<link rel="stylesheet" href="kit/site.css">\n' + (D.customHead ? D.customHead + '\n' : '') + '</head>\n<body>\n' +
    '<div id="site"><noscript><div style="padding:24px;max-width:720px">' + noscriptHtml() + '<p>Turn on JavaScript to see the full site.</p></div></noscript></div>\n<script src="kit/site.js"></script>\n' + (D.customBody ? D.customBody + '\n' : '') + '</body>\n</html>\n';
}
function manifest() {
  var icon = D.logo ? { src: D.logo, sizes: '512x512', type: /\.png$/i.test(D.logo) ? 'image/png' : 'image/jpeg' } : { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' };
  return JSON.stringify({ name: D.name || 'My site', short_name: (D.name || 'Site').slice(0, 12), description: D.description || D.tagline || '', start_url: './', scope: './', display: 'standalone', background_color: D.style.bg, theme_color: D.style.accent, icons: [icon] }, null, 2);
}
var SW = "/* Offline cache for this site. Pages load from the network first, then fall back to the last copy. */\nvar C='site-v1';\nself.addEventListener('install',function(e){e.waitUntil(caches.open(C).then(function(c){return c.addAll(['./','index.html','site.json','kit/site.css','kit/site.js']).catch(function(){})}));self.skipWaiting()});\nself.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});\nself.addEventListener('fetch',function(e){if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(fetch(e.request).then(function(r){var k=r.clone();caches.open(C).then(function(c){c.put(e.request,k)});return r}).catch(function(){return caches.match(e.request).then(function(m){return m||caches.match('index.html')})}))});\n";
function firstImage() { var f = ''; D.tabs.some(function (t) { if (t.image) { f = t.image; return true; } return (t.items || []).some(function (x) { if (x.images && x.images[0]) { f = x.images[0]; return true; } return false; }); }); return f; }
function usedImages() {
  var s = {};
  function add(p) { if (p && /^(images|audio|video|fonts)\//.test(p)) s[p] = 1; }
  add(D.logo); add(D.shareImage);
  if (D.style.font === 'custom' && D.style.customFont) add(D.style.customFont.key);
  D.tabs.forEach(function (t) { add(t.image); add(t.video); (t.images || []).forEach(add); (t.links || []).forEach(function (l) { add(l.image); }); (t.items || []).forEach(function (x) { (x.images || []).forEach(add); add(x.audio); add(x.video); }); });
  return Object.keys(s);
}
var README = 'YOUR SITE\n=========\n\nThis folder is your whole website. You own it.\n\nindex.html     the site\nsite.json      everything you typed: pages, items, colors\nimages/        your photos\nadmin.html     the studio, to change things later\nkit/           the engine. You do not need to touch it.\n\nPUT IT ONLINE (Cloudflare, free hosting, $0)\n1. Make a free Cloudflare account.\n2. Workers and Pages > Create > Pages > Upload assets. Name it, then drop in this zip or folder. Deploy.\n   You get a free link right away, like yourname.pages.dev. That is all you need.\n3. Optional: your own domain. Buy one in Cloudflare (sold at cost, about $11 a year for .com), then Custom domains > Set up a domain > type it.\n\nSELL THINGS (Stripe)\n1. Make a Stripe account. Stripe is who pays you.\n2. Payment Links > New. Add the product and price. Turn on: collect shipping address, shipping rates.\n3. Copy the link and paste it into the item\'s Buy link in admin.html.\nStripe sends the receipt email. You see orders in Stripe and buy labels at USPS or Pirate Ship.\n\nCHANGE IT LATER\nGo to your site address + /admin.html (like yourname.pages.dev/admin.html). Edit. Download a new zip. Upload it again in Cloudflare (Create deployment).\nYour live site only changes when you upload.\n\nGROW IT\nCLAUDE.md is a briefing for Claude Code, an AI coding helper. Open Claude Code in this folder and it knows your site. Starting prompt and steps: admin.html, Publish, Grow your site with AI.\n';
var LICENSE = 'MIT License\n\nCopyright (c) ' + new Date().getFullYear() + ' NOCIV.CO From Scratch\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.\n';

var FONT_FILE = { 'FS Space Grotesk': ['space-grotesk-400.woff', 'space-grotesk-700.woff', 'spacegrotesk'], 'FS Archivo Black': ['archivo-black.woff', 'archivoblack'], 'FS DM Serif Display': ['dm-serif-display.woff', 'dmserifdisplay'], 'FS Syne': ['syne-800.woff', 'syne'], 'FS Instrument Serif': ['instrument-serif.woff', 'instrumentserif'], 'FS Rubik Mono One': ['rubik-mono-one.woff', 'rubikmonoone'], 'FS Bricolage': ['bricolage-grotesque-800.woff', 'bricolagegrotesque'], 'FS Special Elite': ['special-elite.woff', 'specialelite'], 'FS Permanent Marker': ['permanent-marker.woff', 'permanentmarker'], 'FS Inter Tight': ['inter-tight-800.woff', 'intertight'], 'FS Barlow Condensed': ['barlow-condensed-700.woff', 'barlowcondensed'], 'FS Tenor Sans': ['tenor-sans.woff', 'tenorsans'], 'FS Nunito': ['nunito-800.woff', 'nunito'], 'FS Fraunces': ['fraunces-700.woff', 'fraunces'], 'FS Roboto Slab': ['roboto-slab-800.woff', 'robotoslab'], 'FS IBM Plex Mono': ['ibm-plex-mono-600.woff', 'ibmplexmono'] };
// only the font the site uses goes in the zip, with its license
function fontFiles() {
  var f = D.style.font || 'clean', stack = FONT_H[f] || '';
  try { var sk = $('#pv').contentWindow.SiteKit; if (sk && sk.FONTS && sk.FONTS[f]) stack = sk.FONTS[f].join(','); } catch (e) {}
  var out = [], seen = {};
  (stack.match(/"FS [^"]+"/g) || []).forEach(function (q) {
    var e = FONT_FILE[q.slice(1, -1)]; if (!e || seen[q]) return; seen[q] = 1;
    e.slice(0, -1).forEach(function (w) { out.push(['kit/fonts/' + w, 'kit/fonts/' + w]); });
    out.push(['kit/fonts/LICENSE-' + e[e.length - 1] + '.txt', 'kit/fonts/LICENSE-' + e[e.length - 1] + '.txt']);
  });
  return out;
}
function faviconSvg() { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="' + esc(D.style.accent) + '"/><text x="50%" y="66%" text-anchor="middle" font-family="Arial" font-weight="700" font-size="38" fill="' + onColor(D.style.accent) + '">' + esc((D.name || 'S').charAt(0).toUpperCase()) + '</text></svg>'; }
function noscriptHtml() {
  var h = '<header><h1>' + esc(D.name || 'My site') + '</h1>' + (D.tagline ? '<p>' + esc(D.tagline) + '</p>' : '') + '</header><main>';
  vis().forEach(function (t) {
    h += '<section><h2>' + esc(t.name || '') + '</h2>';
    if (t.headline) h += '<p><strong>' + esc(t.headline) + '</strong></p>';
    if (t.intro) h += '<p>' + esc(t.intro) + '</p>';
    if (t.body) h += '<p>' + esc(String(t.body).replace(/^#\s+/gm, '')).replace(/\n\s*\n/g, '</p><p>') + '</p>';
    var xs = (t.items || []).filter(function (x) { return x.title; }).slice(0, 50);
    if (xs.length) h += '<ul>' + xs.map(function (x) { return '<li>' + (x.buy && /^https:\/\//i.test(x.buy) ? '<a href="' + esc(x.buy) + '">' + esc(x.title) + '</a>' : esc(x.title)) + (x.price ? ' ' + esc(x.price) : '') + (x.text ? ': ' + esc(String(x.text).split(/\n/)[0]) : '') + '</li>'; }).join('') + '</ul>';
    h += '</section>';
  });
  return h + '</main>' + (D.email ? '<footer><a href="mailto:' + esc(D.email) + '">' + esc(D.email) + '</a></footer>' : '');
}
function bytes(r) { return r.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
function fetchBytes(p) { return fetch(p, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(p + ' is missing'); return bytes(r); }); }
function buildZip() {
  var enc = new TextEncoder(), files = [], self = location.pathname.split('/').pop() || 'studio.html';
  var json = clone(D); delete json._touched; delete json._preset;
  try { localStorage.setItem(KEYBASE + ':livesent', hashOf(JSON.stringify(json))); } catch (e) {} /* so this phone knows its own upload when it sees it live */
  var html = indexHtml();
  files.push({ name: 'index.html', data: enc.encode(html) }, { name: '404.html', data: enc.encode(html) },
    { name: 'site.json', data: enc.encode(JSON.stringify(json, null, 2)) }, { name: 'README.txt', data: enc.encode(README) }, { name: 'CLAUDE.md', data: enc.encode(claudeMd()) },
    { name: 'LICENSE.txt', data: enc.encode(LICENSE) }, { name: 'robots.txt', data: enc.encode('User-agent: *\nDisallow: /admin.html\nDisallow: /preview.html\nDisallow: /CLAUDE.md\n') });
  files.push({ name: '_worker.js', data: enc.encode(WORKER) }); /* Pages Advanced Mode: runs from a drag-and-drop zip */
  if (!D.logo) files.push({ name: 'favicon.svg', data: enc.encode(faviconSvg()) });
  if (D.enablePwa) files.push({ name: 'manifest.webmanifest', data: enc.encode(manifest()) }, { name: 'sw.js', data: enc.encode(SW) });
  var kit = [['kit/site.js', 'kit/site.js'], ['kit/site.css', 'kit/site.css'], ['kit/studio.js', 'kit/studio.js'], ['kit/studio.css', 'kit/studio.css'], ['preview.html', 'preview.html'], ['admin.html', self]].concat(fontFiles());
  var jobs = kit.map(function (k) { return fetchBytes(k[1]).then(function (d) { files.push({ name: k[0], data: d }); }); });
  usedImages().forEach(function (p) {
    jobs.push(getBlob(p).then(function (b) { return b ? bytes(b) : fetchBytes(p); }).then(function (d) { files.push({ name: p, data: d }); }));
  });
  return Promise.all(jobs).then(function () { return makeZip(files); });
}
var WORKER = [
'// Cloudflare Pages Advanced Mode worker. Works with drag-and-drop .zip uploads.',
'// POST /api/create-payment-link  { title, price, currency }  ->  { url }',
'// GET  /api/health  ->  { ok, hasStripeKey }',
'// Add STRIPE_SECRET_KEY in Cloudflare: your project, Settings, Environment variables. Then upload again.',
'// Optional: SHIP_COUNTRIES (e.g. "US,CA,GB") and LINK_KEY (then send it as the X-Link-Key header).',
'export default {',
'  async fetch(request, env) {',
'    const u = new URL(request.url);',
'    const out = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });',
'    if (u.pathname === "/api/health" && request.method === "GET") return out({ ok: true, hasStripeKey: !!env.STRIPE_SECRET_KEY });',
'    if (u.pathname === "/api/create-payment-link") {',
'      if (request.method !== "POST") return out({ error: "Use POST." }, 405);',
'      if (!env.STRIPE_SECRET_KEY) return out({ error: "Add STRIPE_SECRET_KEY in Cloudflare: your project, Settings, Environment variables. Then upload your zip again.", needsKey: true }, 501);',
'      const origin = request.headers.get("Origin");',
'      if (origin && new URL(origin).host !== u.host) return out({ error: "Not allowed from another site." }, 403);',
'      if (env.LINK_KEY && request.headers.get("X-Link-Key") !== env.LINK_KEY) return out({ error: "Wrong link key." }, 401);',
'      let b; try { b = await request.json(); } catch (e) { return out({ error: "Send JSON." }, 400); }',
'      const title = String(b.title || "").trim().slice(0, 250), cents = Math.round(parseFloat(b.price) * 100), cur = String(b.currency || "USD").toLowerCase();',
'      if (!title || !(cents > 0)) return out({ error: "Add a name and a price first." }, 400);',
'      const stripe = async (path, form) => {',
'        const r = await fetch("https://api.stripe.com/v1/" + path, { method: "POST", headers: { Authorization: "Bearer " + env.STRIPE_SECRET_KEY, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form) });',
'        const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || "Stripe said no."); return j;',
'      };',
'      try {',
'        const product = await stripe("products", { name: title });',
'        const price = await stripe("prices", { product: product.id, unit_amount: String(cents), currency: cur });',
'        const form = { "line_items[0][price]": price.id, "line_items[0][quantity]": "1" };',
'        String(env.SHIP_COUNTRIES || "US").split(",").map(c => c.trim().toUpperCase()).filter(Boolean).forEach((c, i) => { form["shipping_address_collection[allowed_countries][" + i + "]"] = c; });',
'        const link = await stripe("payment_links", form);',
'        return out({ url: link.url });',
'      } catch (e) { return out({ error: e.message }, 502); }',
'    }',
'    return env.ASSETS.fetch(request);',
'  }',
'};',
''].join('\n');
function download(blob, name) {
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}


/* ---------- remix: look and layout only, carried in the link, stored nowhere ---------- */
var REMIX_URL = 'https://nociv.co/scratch/studio.html';
function b64e(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64d(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; return decodeURIComponent(escape(atob(str))); }
function remixPack() {
  return { v: 1, from: D.name || 'someone', base: D.base, style: clone(D.style),
    tabs: D.tabs.map(function (t) { return { type: t.type, name: t.name, icon: t.icon || '', hidden: !!t.hidden, n: (t.items || []).length }; }) };
}
function remixApply(r) {
  var d = PRESETS.blank();
  d.base = r.base || 'shop'; d.style = Object.assign(d.style, r.style || {});
  d.tabs = (r.tabs || []).filter(function (t) { return TYPES[t.type]; }).slice(0, 12).map(function (t) {
    var x = tab(t.type, String(t.name || '').slice(0, 24) || TYPES[t.type][0]);
    if (t.icon) x.icon = String(t.icon); if (t.hidden) x.hidden = true;
    var n = Math.min(+t.n || 0, 12);
    if (LISTY[t.type] || t.type === 'gallery') for (var i = 0; i < n; i++) x.items.push(t.type === 'log' ? lit('Entry ' + (i + 1), today(i)) : it('Item ' + (i + 1)));
    if (t.type === 'links') for (var j = 0; j < n; j++) x.items.push({ id: rid(), title: 'Link ' + (j + 1), buy: '', images: [] });
    if (t.type === 'home') { x.headline = 'Your name here'; x.button = ''; x.buttonTo = null; }
    return x;
  });
  if (!d.tabs.length) d.tabs = PRESETS.blank().tabs;
  d.remixFrom = String(r.from || 'someone').slice(0, 40);
  return d;
}

/* ---------- events ---------- */
var lookFam = null, fineOpen = false, fontCat = null, adminOpen = false, codeOpen = false;
function onAct(b) {
  var a = b.dataset.act, i = +b.dataset.i, j = +b.dataset.j, t = D.tabs[editTab];
  switch (a) {
    case 'style': D.style[b.dataset.k] = b.dataset.v; save(); break;
    case 'fam': lookFam = b.dataset.v; break;
    case 'look': var lv = b.dataset.v.split(':'); D._prevStyle = clone(D.style); D.style = Object.assign({}, D.style, lookStyle(LOOKS[lv[0]][+lv[1]][1])); save(); break;
    case 'shuffle': D._prevStyle = clone(D.style); D.style = shuffleStyle(D.style); save(); break;
    case 'lookundo': if (D._prevStyle) { D.style = D._prevStyle; delete D._prevStyle; save(); } break;
    case 'pal': var v = b.dataset.v.split(','); D.style.bg = v[0]; D.style.text = v[1]; D.style.accent = v[2]; save(); break;
    case 'demo': demoMotion(); return;
    case 'open': pvHash = null; editTab = i; editItem = null; pane = 'pages'; push(); break;
    case 'pick': pvHash = null; editTab = i; editItem = j; pane = 'pages'; push(); break;
    case 'close': pvHash = null; editTab = editItem = null; push(); break;
    case 'up': D.tabs.splice(i - 1, 0, D.tabs.splice(i, 1)[0]); save(); break;
    case 'down': D.tabs.splice(i + 1, 0, D.tabs.splice(i, 1)[0]); save(); break;
    case 'hide': D.tabs[i].hidden = !D.tabs[i].hidden; save(); break;
    case 'del': if (D.tabs.length < 2) { alert('Keep at least one page.'); return; } if (!confirm('Delete the page "' + D.tabs[i].name + '"?')) return; D.tabs.splice(i, 1); save(); break;
    case 'add': D.tabs.push(tab(b.dataset.v)); pvHash = null; editTab = D.tabs.length - 1; editItem = null; pane = 'pages'; save(); break;
    case 'icon': t.icon = b.dataset.v; save(); break;
    case 'item': pvHash = null; editItem = j; push(); break;
    case 'iclose': pvHash = null; editItem = null; push(); break;
    case 'iadd': t.items.push(t.type === 'log' ? lit('New entry', today()) : it(t.type === 'finds' ? 'New find' : t.type === 'tracks' ? 'New track' : 'New item')); editItem = t.items.length - 1; save(); break;
    case 'ladd': t.items.push({ id: rid(), title: '', buy: '', images: [] }); save(); break;
    case 'tadd': if (!D.tools) D.tools = {}; D.tools[b.dataset.v] = ''; if (b.dataset.v === 'mailchimp') { D.signup.on = true; } save(); break;
    case 'tdel': if (D.tools) delete D.tools[b.dataset.v]; save(); break;
    case 'sutitle': D.signup.title = b.dataset.t; D.signup.text = b.dataset.x; save(); break;
    case 'memmode': D.members.mode = b.dataset.v; if (D.members.mode === 'supabase' && typeof D.members.open !== 'boolean') D.members.open = true; save(); break;
    case 'copyprompt': var sp = $('#sp'), cm = $('#cpmsg'); (navigator.clipboard ? navigator.clipboard.writeText(sp.value) : Promise.reject()).then(function () { cm.textContent = 'Copied. Paste it into Claude Code.'; }).catch(function () { sp.select(); cm.textContent = 'Select the text above and copy it.'; }); return;
    case 'sadd': t.items.push(svc('New service', '30 min', '')); save(); break;
    case 'iup': t.items.splice(j - 1, 0, t.items.splice(j, 1)[0]); save(); break;
    case 'idel': if (!confirm('Delete "' + (t.items[j].title || 'this') + '"?')) return; t.items.splice(j, 1); editItem = null; save(); break;
    case 'pleft': var im = b.dataset.p ? get(b.dataset.p) : t.items[editItem].images, k = +b.dataset.k; im.splice(k - 1, 0, im.splice(k, 1)[0]); save(); break;
    case 'pdel': (b.dataset.p ? get(b.dataset.p) : t.items[editItem].images).splice(+b.dataset.k, 1); save(); break;
    case 'layout': D.style.layout = b.dataset.v === 'links' ? 'links' : (D.style.layout === 'links' ? 'grid' : D.style.layout || 'grid'); save(); break;
    case 'fcat': fontCat = b.dataset.v; break;
    case 'gmode': t.mode = b.dataset.v; save(); break;
    case 'lstyle': set(b.dataset.p + '.style', b.dataset.v); save(); break;
    case 'lnew': var la = get(b.dataset.p) || []; la.push({ id: rid(), title: '', url: '', sub: '', image: '', style: 'button' }); set(b.dataset.p, la); save(); break;
    case 'ldel': get(b.dataset.p).splice(+b.dataset.k, 1); save(); break;
    case 'tagadd': case 'tagnew':
      var tx = t.items[editItem], tg = a === 'tagnew' ? ($('#tagin').value || '').trim() : b.dataset.v;
      if (!tg) return; tx.tags = (tx.tags || []).filter(function (g) { return g !== tg; }).concat([tg]);
      if (a === 'tagnew' && D.cats && D.cats.indexOf(tg) < 0) D.cats.push(tg); save(); break;
    case 'tagdel': var ty = t.items[editItem]; ty.tags = (ty.tags || []).filter(function (g) { return g !== b.dataset.v; }); save(); break;
    case 'ful': t.items[editItem].ful = b.dataset.v; save(); break;
    case 'sell': var sx = t.items[editItem], old = SELL[sx.sell] ? SELL[sx.sell][1] : ''; if (!sx.cta || sx.cta === old || sx.cta === 'Buy') sx.cta = SELL[b.dataset.v][1]; sx.sell = b.dataset.v; save(); break;
    case 'genlink': genLink(t.items[editItem]); return;
    case 'qsec': var qv = b.dataset.v, qt = D.tabs.filter(function (x) { return x.type === qv; }), qvis = qt.filter(function (x) { return !x.hidden; });
      if (qvis.length) qvis.forEach(function (x) { x.hidden = true; }); else if (qt.length) qt[0].hidden = false;
      else { var qn = tab(qv, (QSEC.filter(function (q) { return q[0] === qv; })[0][1]).split(' / ')[0]); if (qv === 'grid' || qv === 'tracks') qn.items = [it(qv === 'tracks' ? 'New track' : 'New item')]; var ci = D.tabs.map(function (x) { return x.type; }).lastIndexOf('contact'); if (qv !== 'contact' && ci > -1) D.tabs.splice(ci, 0, qn); else D.tabs.push(qn); }
      save(); break;
    case 'isz': t.items[editItem].size = b.dataset.v; save(); break;
    case 'admintest': adminOpen = !adminOpen; break;
    case 'view': D[b.dataset.k] = b.dataset.v; save(); break;
    case 'fladd':
      var fk = b.dataset.v, ct = D.tabs.filter(function (x) { return x.type === 'contact' && !x.hidden; })[0], fe = { label: '', url: '' };
      if (fk === 'contact') fe = { label: 'Contact Us', url: ct ? '#/' + slugOf(D.tabs.indexOf(ct)) : (D.email ? 'mailto:' + D.email : '') };
      if (fk === 'careers') fe = { label: 'Careers', url: D.email ? 'mailto:' + D.email + '?subject=Careers' : '' };
      if (fk === 'privacy') {
        var pv = D.tabs.filter(function (x) { return x.name === 'Privacy'; })[0];
        if (!pv) { pv = tab('page', 'Privacy', { body: 'This site does not use accounts or tracking. If you email us, we only use your address to reply.\n\n# Payments\nCheckout runs on Stripe. We never see your card.', hidden: false }); D.tabs.push(pv); }
        fe = { label: 'Privacy', url: '#/' + slugOf(D.tabs.indexOf(pv)) };
      }
      D.footerLinks = (D.footerLinks || []).concat([fe]); save(); break;
    case 'jsonapply':
      var jm = $('#jsonmsg');
      try { var nj = JSON.parse($('#codejson').value); if (!nj || !Array.isArray(nj.tabs) || !nj.tabs.length || !nj.style) throw new Error('It needs "tabs" and "style".'); nj._preset = D._preset; D = migrate(nj); editTab = editItem = null; save(); codeOpen = true; }
      catch (x) { jm.textContent = 'Not applied: ' + (x.message || 'that is not valid JSON.'); jm.className = 'help warn'; return; }
      break;
    case 'copy': var ce = $('#' + b.dataset.v); (navigator.clipboard ? navigator.clipboard.writeText(ce.value) : Promise.reject()).then(function () { b.textContent = 'Copied'; }).catch(function () { ce.select(); }); return;
    case 'code': pane = 'info'; codeOpen = true; draw(); var cd = $('#code'); if (cd) cd.scrollIntoView({ block: 'start' }); return;
    case 'imgclear': set(b.dataset.p, ''); save(); break;
    case 'fix':
      pane = b.dataset.v; pvHash = null; var fi = b.dataset.i, fj = b.dataset.j, ff = b.dataset.f;
      editTab = fi != null ? +fi : null; editItem = fj != null ? +fj : null; push(); draw();
      $('.st-ed').scrollTop = 0; scrollTo(0, 0);
      if (ff) focusSel(ff === 'gal' ? '[data-gal="' + fi + '"]' : ff === 'iadd' || ff === 'ladd' ? '[data-act="' + ff + '"]' : fieldSel(editTab == null ? ff : 'tabs.' + editTab + (editItem != null ? '.items.' + editItem : '') + '.' + ff));
      return;
    case 'pane': pane = b.dataset.v; if (pane === 'pages') { editTab = editItem = null; pvHash = null; } break;
    case 'zip':
      var m = $('#zipmsg'); b.disabled = true; m.textContent = 'Packing your site...';
      buildZip().then(function (z) { download(z, slug(D.name || 'my-site') + '-site.zip'); m.textContent = 'Done. ' + (z.size / 1048576).toFixed(1) + ' MB. On iPhone: open Files → Downloads. Once live, bookmark yoursite.com/admin.html to edit anytime.'; })
        .catch(function (e) { m.textContent = 'Could not pack it: ' + e.message; }).then(function () { b.disabled = false; });
      return;
    case 'remix':
      var link = REMIX_URL + '#remix=' + b64e(JSON.stringify(remixPack())), msg = $('#remixMsg');
      if (navigator.share) { navigator.share({ title: 'Remix my look', url: link }).catch(function () {}); msg.textContent = 'Share sheet opened.'; return; }
      (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { msg.textContent = 'Copied. Text it to anyone.'; }).catch(function () { prompt('Copy this link:', link); });
      return;
    case 'backup': var c = clone(D); delete c._touched; download(new Blob([JSON.stringify(c, null, 2)], { type: 'application/json' }), 'site.json'); return;
    case 'live':
      fetch('site.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
        if (!confirm('Replace what is here with your live site?')) return; D = migrate(d); editTab = editItem = null; save(); draw();
      }).catch(function () { alert('No live site.json found here. This works from your own site\'s admin.html.'); });
      return;
    case 'reset': if (!confirm('Start this site over? This clears it on this phone.')) return; D = PRESETS[D._preset || 'blank'] ? PRESETS[D._preset || 'blank']() : PRESETS.blank(); D._preset = D._preset || 'blank'; editTab = editItem = null; pane = 'look'; save(); break;
  }
  draw();
}

/* Tablet (768px) and Wide (1280px) preview: render at the real width, scaled down to fit */
function fitDev() {
  var f = $('#pv'), fr = $('.st-frame'), dev = document.body.dataset.dev, w = dev === 'tablet' ? 768 : dev === 'wide' ? 1280 : 0;
  if (!f || !fr) return;
  var W = fr.clientWidth, H = fr.clientHeight;
  if (!w || W >= w) { f.style.width = f.style.height = f.style.transform = ''; return; }
  var k = W / w; f.style.width = w + 'px'; f.style.height = Math.round(H / k) + 'px'; f.style.transform = 'scale(' + k + ')'; f.style.transformOrigin = '0 0';
}
window.addEventListener('resize', function () { fitDev(); });
function bind() {
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (b && !b.disabled) { e.preventDefault(); onAct(b); return; }
    var p = e.target.closest('.st-tabs button'); if (p) { pane = p.dataset.p; if (pane === 'pages' && editTab != null) { editTab = editItem = null; pvHash = null; push(); } draw(); $('.st-ed').scrollTop = 0; }
    var md = e.target.closest('[data-mode]'); if (md) { mode = md.dataset.mode; $$('[data-mode]').forEach(function (x) { var on = x === md; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); post({ type: 'mode', pick: mode === 'pick' }); document.body.classList.toggle('viewing', mode !== 'pick'); }
    var d = e.target.closest('[data-dev]'); if (d) { $$('[data-dev]').forEach(function (x) { x.classList.toggle('on', x === d); }); document.body.dataset.dev = d.dataset.dev; fitDev(); }
    if (e.target.closest('#undo')) { travel(UNDO, REDO); return; }
    if (e.target.closest('#redo')) { travel(REDO, UNDO); return; }
    if (e.target.closest('#full')) { document.body.classList.toggle('full'); setTimeout(fitDev, 30); $('#full').textContent = document.body.classList.contains('full') ? 'Close' : 'Full view'; }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'tagin') { e.preventDefault(); var b = $('[data-act="tagnew"]'); if (b) onAct(b); } });
  document.addEventListener('toggle', function (e) { if (e.target.id === 'code') { codeOpen = e.target.open; return; } if (e.target.classList && e.target.classList.contains('fine')) fineOpen = e.target.open; }, true);
  document.addEventListener('input', function (e) {
    var el = e.target, p = el.dataset.b; if (!p) return;
    var v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.num) v = v === '' ? null : +v;
    set(p, v); save(true);
    var aj = $('#admjson'); if (aj) aj.textContent = 'site.json\n' + JSON.stringify({ name: D.name, tagline: D.tagline, tabs: D.tabs.length + ' pages' }, null, 2);
    if (el.type === 'color' && pane === 'look') { clearTimeout(bind.t); bind.t = setTimeout(draw, 250); }
  });
  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.type === 'checkbox' && el.dataset.b && (pane === 'pages' || el.dataset.b === 'signup.on')) draw();
    if (el.dataset.b === 'signup.code') draw();
    if (el.tagName === 'SELECT' && el.dataset.b) draw();
    if (el.dataset.actSelect === 'flpage' && el.value !== '') { var ft = D.tabs[+el.value]; D.footerLinks = (D.footerLinks || []).concat([{ label: ft.name, url: '#/' + slugOf(+el.value) }]); save(); draw(); return; }
    if (el.type !== 'file' || !el.files || !el.files.length) return;
    var files = el.files;
    if (el.dataset.restore) {
      var r = new FileReader();
      r.onload = function () { try { var d = JSON.parse(r.result); if (!d.tabs || !d.style) throw 0; D = migrate(d); editTab = editItem = null; save(); draw(); } catch (x) { alert('That file is not a site backup.'); } };
      r.readAsText(files[0]); return;
    }
    if (el.dataset.video) {
      var vf = files[0]; if (vf.size > 15 * 1048576) { alert('That video is ' + (vf.size / 1048576).toFixed(1) + ' MB. Keep uploads under 15 MB, or paste a YouTube or Vimeo link.'); return; }
      var vk = 'video/' + rid() + (/webm$/i.test(vf.type || vf.name) ? '.webm' : '.mp4');
      URLS[vk] = URL.createObjectURL(vf); putImg(vk, vf).then(function () { set(el.dataset.video, vk); save(); draw(); }); return;
    }
    if (el.dataset.font) {
      var ff = files[0], fx = (ff.name.match(/\.(woff2|woff|ttf)$/i) || [])[1];
      if (!fx) { alert('Pick a .woff2, .woff or .ttf font file.'); return; }
      if (ff.size > 3 * 1048576) { alert('That font is over 3 MB. Use a .woff2 version.'); return; }
      var fk = 'fonts/' + rid() + '.' + fx.toLowerCase();
      URLS[fk] = URL.createObjectURL(ff); putImg(fk, ff).then(function () { D.style.customFont = { key: fk, name: ff.name.replace(/\.[^.]+$/, '').slice(0, 24) }; D.style.font = 'custom'; save(); draw(); }); return;
    }
    if (el.dataset.audio) {
      var af = files[0]; if (af.size > 12 * 1048576) { alert('That sound is ' + (af.size / 1048576).toFixed(1) + ' MB. Keep previews under 12 MB.'); return; }
      var ext = (af.name.match(/\.(mp3|m4a|aac|wav)$/i) || [, 'mp3'])[1].toLowerCase(), ak = 'audio/' + rid() + '.' + ext;
      URLS[ak] = URL.createObjectURL(af); putImg(ak, af).then(function () { set(el.dataset.audio, ak); save(); draw(); }); return;
    }
    addPhotos(files).then(function (keys) {
      if (el.dataset.up) set(el.dataset.up, keys[0]);
      if (el.dataset.many) { var arr = get(el.dataset.many) || []; set(el.dataset.many, arr.concat(keys)); }
      if (el.dataset.gal) { var g = D.tabs[+el.dataset.gal]; keys.forEach(function (k) { var x = it(''); x.images = [k]; g.items.push(x); }); }
      save(); draw();
    }).catch(function (x) { alert(x.message); });
  });
}

/* ---------- start ---------- */
function boot() {
  idb().then(loadImgs).then(function () {
    // move a save from before per-kind saving into its own slot
    var legacy = readKey(KEYBASE);
    if (legacy && legacy.tabs) { var lk = keyFor(legacy._preset); if (!readKey(lk)) try { localStorage.setItem(lk, JSON.stringify(legacy)); localStorage.setItem(KEYBASE + ':last', legacy._preset || 'shop'); } catch (e) {} try { localStorage.removeItem(KEYBASE); } catch (e) {} }
    var rm = (location.hash.match(/remix=([A-Za-z0-9_-]+)/) || [])[1];
    if (rm) {
      history.replaceState(null, '', location.pathname + location.search);
      try {
        var pack = JSON.parse(b64d(rm)), nd = remixApply(pack), old = readKey(keyFor(nd._preset));
        if (old && old._touched) try { localStorage.setItem(KEYBASE + ':before-remix', JSON.stringify(old)); } catch (e) {}
        nd._touched = true; pane = 'pages'; try { localStorage.setItem(keyFor(nd._preset), JSON.stringify(nd)); } catch (e) {} KEY = keyFor(nd._preset); return nd;
      } catch (e) { alert('That remix link is broken or cut off.'); }
    }
    var want = (location.search.match(/base=(\w+)/) || [])[1];
    if (want && PRESETS[want]) {
      history.replaceState(null, '', location.pathname);
      var mine = readKey(keyFor(want)); KEY = keyFor(want);
      if (mine && mine.tabs) { pane = 'pages'; return mine; }
      var bp = PRESETS[want](); bp._preset = want; pane = 'look'; return bp;
    }
    var last = localStorage.getItem(KEYBASE + ':last'), saved = last ? readKey(keyFor(last)) : null;
    if (saved && saved.tabs) { pane = 'pages'; KEY = keyFor(last); return saved; }
    if (/studio\.html$/.test(location.pathname)) { var b0 = PRESETS[want] ? want : 'shop', p0 = PRESETS[b0](); p0._preset = b0; return p0; }
    return fetch('site.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { pane = 'pages'; return d; })
      .catch(function () { var p = PRESETS.shop(); p._preset = 'shop'; return p; });
  }).then(function (d) {
    D = migrate(d);
    SNAP = snapOf(); bind(); draw(); undoBtns(); setTimeout(sweep, 1500);
    var f = $('#pv'); f.addEventListener('load', function () { ready = true; push(); });
    try { if (f.contentWindow.SiteKit) ready = true; } catch (e) {}
    push();
  });
}
function norm(d) { var c = clone(d); delete c._touched; delete c._preset; return JSON.stringify(c); }
function hashOf(t) { var h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return t.length + ':' + h; }
// On your own site's admin page: if the live site was changed from another phone or computer since this one last saw it,
// offer to load it, so you never edit an old copy by accident.
function liveCheck() {
  if (/studio\.html$/.test(location.pathname)) return;
  fetch('site.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (live) {
    var t = JSON.stringify(live), k = KEYBASE + ':liveseen', h = hashOf(t), seen = null; try { seen = localStorage.getItem(k); } catch (e) {}
    var mark = function () { try { localStorage.setItem(k, h); } catch (e) {} };
    if (!D || !D._touched || norm(D) === t || seen === null) { mark(); return; } /* nothing edited here, or the two already match */
    var sent = null; try { sent = localStorage.getItem(KEYBASE + ':livesent'); } catch (e) {} if (sent === h) { mark(); return; } /* the live site is the zip this phone made */
    if (seen === h) return; /* live is as this phone last saw it: the difference is your own unsent edits */
    var bar = document.createElement('div'); bar.className = 'steps'; bar.style.margin = '10px 12px';
    bar.innerHTML = '<h3>Your live site changed somewhere else</h3><p class="help">This phone has an older copy with its own edits. Which one do you want to work on?</p><div class="ch"><button type="button" class="sm" data-lv="live">Use the live site</button><button type="button" class="sm" data-lv="mine">Keep this copy</button></div>';
    var pn = document.getElementById('pane'); if (!pn || !pn.parentNode) return; pn.parentNode.insertBefore(bar, pn);
    bar.addEventListener('click', function (e) { var b = e.target.closest('[data-lv]'); if (!b) return; if (b.getAttribute('data-lv') === 'live') { D = migrate(live); if (!D.shop) D.shop = clone(SHIP); if (!D.style) D.style = PRESETS.blank().style; editTab = editItem = null; save(); draw(); } mark(); bar.remove(); });
  }).catch(function () {});
}
boot();
setTimeout(liveCheck, 1500);
})();
