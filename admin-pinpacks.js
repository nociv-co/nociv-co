/* NOCIV admin: Pin Packs.
   Settings live in app_settings: pin_pack_on, pin_pack_3_price, pin_pack_6_price, pin_ship_price.
   The shop reads them through the pin_pack_public view and the checkout function
   checks them again. SQL: backend/supabase-migration-pin-packs.sql */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('sec-pinpacks') || typeof supabaseClient === 'undefined') return;
  var KEYS = ['pin_pack_on', 'pin_pack_3_price', 'pin_pack_6_price', 'pin_ship_price'];
  var esc = function (s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; };
  function show(id, t) { var el = $(id); el.textContent = t || ''; el.style.display = t ? 'block' : 'none'; }
  var isPin = function (p) { return p.bundle_kind === 'pin' || /^pins?$/i.test(String(p.category || '').trim()); };

  async function load() {
    show('ppNote', ''); show('ppErr', '');
    var r = await supabaseClient.from('app_settings').select('key, value').in('key', KEYS);
    if (r.error) { show('ppErr', r.error.message); return; }
    var m = {}; (r.data || []).forEach(function (x) { m[x.key] = x.value; });
    if (!('pin_pack_on' in m)) show('ppErr', 'Run backend/supabase-migration-pin-packs.sql in Supabase first. Until then the shop shows single pins like before.');
    $('ppOn').checked = String(m.pin_pack_on || 'false').toLowerCase() === 'true';
    $('pp3').value = m.pin_pack_3_price || '5';
    $('pp6').value = m.pin_pack_6_price || '7';
    $('ppShip').value = m.pin_ship_price || '1.50';

    var pr = await supabaseClient.from('products').select('id, name, category, bundle_kind, status, inventory_count, image_url, shop').eq('shop', 'art').order('created_at', { ascending: false });
    var box = $('ppList');
    if (pr.error) { box.innerHTML = '<p class="field-hint">' + esc(pr.error.message) + '</p>'; return; }
    var pins = (pr.data || []).filter(isPin);
    if (!pins.length) { box.innerHTML = '<p class="field-hint">No pins yet. Add a product in Art with the Type Pins.</p>'; return; }
    box.innerHTML = pins.map(function (p) {
      var out = p.inventory_count !== null && p.inventory_count <= 0;
      var inPack = p.image_url && !out && (p.status === 'for_sale' || p.status === 'coming_soon');
      var why = !p.image_url ? 'no photo' : out ? 'out of stock' : !inPack ? 'status ' + p.status : '';
      return '<div style="display:flex;gap:10px;align-items:center;padding:6px 0;border-top:1px solid rgba(0,0,0,.1);' + (inPack ? '' : 'opacity:.5;') + '">' +
        (p.image_url ? '<img src="' + esc(p.image_url) + '" alt="" style="width:40px;height:40px;object-fit:cover;">' : '<div style="width:40px;height:40px;background:#ddd;"></div>') +
        '<div style="flex:1;"><b>' + esc(p.name) + '</b><br><span class="field-hint">' +
        (p.inventory_count === null ? 'stock not tracked' : p.inventory_count + ' in stock') + (inPack ? ', in the pack' : ', not in the pack (' + why + ')') + '</span></div></div>';
    }).join('');
  }

  $('ppSave').addEventListener('click', async function () {
    show('ppNote', ''); show('ppErr', '');
    var p3 = parseFloat($('pp3').value), p6 = parseFloat($('pp6').value), sh = parseFloat($('ppShip').value);
    if (!(p3 > 0) || !(p6 > 0)) { show('ppErr', 'Put a price for both packs.'); return; }
    if (!(sh >= 0)) { show('ppErr', 'Put the envelope shipping price (0 is fine).'); return; }
    var btn = this; btn.disabled = true;
    var r = await supabaseClient.from('app_settings').upsert([
      { key: 'pin_pack_on', value: $('ppOn').checked ? 'true' : 'false' },
      { key: 'pin_pack_3_price', value: String(p3) },
      { key: 'pin_pack_6_price', value: String(p6) },
      { key: 'pin_ship_price', value: sh.toFixed(2) }
    ], { onConflict: 'key' });
    btn.disabled = false;
    if (r.error) { show('ppErr', 'Did not save: ' + r.error.message); return; }
    show('ppNote', 'Saved. The shop uses these right away.');
  });

  $('sec-pinpacks').addEventListener('toggle', function () { if (this.open) load(); });
})();
