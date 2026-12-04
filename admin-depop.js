/* NOCIV admin: Depop.
   Paste a Depop listing link, Fill From Depop reads it (edge function depop-preview),
   Add To Shop puts it in the Clothing shop with a Buy on Depop button.
   Sold sets stock to 0 so the card says Sold. Needs supabase.js and the
   SQL in backend/supabase-migration-depop.sql (adds depop_url, depop_size). */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('sec-depop') || typeof supabaseClient === 'undefined') return;
  var FN = 'https://vscombrgcdtrfndqyugb.supabase.co/functions/v1/depop-preview';
  var DEPOP_RE = /^https:\/\/(www\.)?depop\.com\//i;
  var photoUrl = '';
  var esc = function (s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; };

  function show(id, text) { var el = $(id); el.textContent = text || ''; el.style.display = text ? 'block' : 'none'; }
  function clearMsgs() { ['dpFillNote', 'dpFillErr', 'dpSaveNote', 'dpSaveErr'].forEach(function (i) { show(i, ''); }); }
  async function auth() {
    try { var s = (await supabaseClient.auth.getSession()).data.session; return s ? { Authorization: 'Bearer ' + s.access_token } : {}; } catch (e) { return {}; }
  }
  function setPhoto(url) {
    photoUrl = url || '';
    var img = $('dpPhotoPrev');
    if (photoUrl) { img.src = photoUrl; img.style.display = 'block'; } else { img.removeAttribute('src'); img.style.display = 'none'; }
  }
  function missingSql(err) {
    return err && /depop_url|depop_size|column/i.test(err.message || '') ? 'Run backend/supabase-migration-depop.sql in Supabase first, then try again.' : null;
  }

  // ---- Fill From Depop ----
  $('dpFill').addEventListener('click', async function () {
    clearMsgs();
    var url = $('dpUrl').value.trim();
    if (!/^https:\/\/((www\.)?depop\.com|depop\.app\.link)\//i.test(url)) { show('dpFillErr', 'Paste a Depop link first. In the Depop app: Share, then Copy Link.'); return; }
    var btn = this; btn.disabled = true; btn.textContent = 'Reading...';
    try {
      var res = await fetch(FN, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, await auth()), body: JSON.stringify({ url: url }) });
      var r = await res.json();
      if (r.name) $('dpName').value = r.name;
      if (r.price) $('dpPrice').value = Number(r.price).toFixed(2);
      if (r.size) $('dpSize').value = r.size;
      if (r.description && !$('dpDesc').value) $('dpDesc').value = r.description;
      if (r.image_url) setPhoto(r.image_url);
      if (r.depop_url) $('dpUrl').value = r.depop_url;
      if (r.ok) show('dpFillNote', r.note || 'Filled in. Check it, then Add To Shop.');
      else show('dpFillErr', r.error || 'Depop did not share the details. Type them in below.');
    } catch (e) {
      show('dpFillErr', 'Could not reach the Depop reader. Type the fields in below.');
    }
    btn.disabled = false; btn.textContent = 'Fill From Depop';
  });

  // ---- Own photo ----
  $('dpPhoto').addEventListener('change', async function () {
    var f = this.files && this.files[0]; if (!f) return;
    clearMsgs(); show('dpSaveNote', 'Uploading photo...');
    try {
      var blob = await shrink(f, 1600);
      var name = 'depop-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.jpg';
      var up = await supabaseClient.storage.from('product-images').upload(name, blob, { contentType: 'image/jpeg' });
      if (up.error) throw up.error;
      setPhoto(supabaseClient.storage.from('product-images').getPublicUrl(name).data.publicUrl);
      show('dpSaveNote', 'Photo ready.');
    } catch (e) { show('dpSaveNote', ''); show('dpSaveErr', 'Photo upload failed: ' + (e.message || e)); }
  });
  function shrink(file, max) {
    return new Promise(function (res, rej) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        c.toBlob(function (b) { b ? res(b) : rej(new Error('Could not read that photo')); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(u); rej(new Error('Could not read that photo')); };
      img.src = u;
    });
  }

  // ---- Add To Shop ----
  $('dpSave').addEventListener('click', async function () {
    clearMsgs();
    var url = $('dpUrl').value.trim(), name = $('dpName').value.trim(), price = parseFloat($('dpPrice').value);
    if (!DEPOP_RE.test(url)) { show('dpSaveErr', 'The link needs to be a depop.com link. Tap Fill From Depop and it gets swapped in, or open the listing in a browser and copy that address.'); return; }
    if (!name) { show('dpSaveErr', 'Add a name.'); return; }
    if (!(price > 0)) { show('dpSaveErr', 'Add the price.'); return; }
    if (!photoUrl) { show('dpSaveErr', 'Add a photo (Fill From Depop or pick a file).'); return; }
    var btn = this; btn.disabled = true;
    var row = {
      name: name, price: price, category: $('dpCategory').value.trim() || 'Tee',
      description: $('dpDesc').value.trim() || null, image_url: photoUrl,
      shop: 'clothing', status: 'for_sale', fulfillment_type: 'in_house', inventory_count: 1,
      depop_url: url, depop_size: $('dpSize').value.trim().toUpperCase() || null
    };
    var r = await supabaseClient.from('products').insert(row);
    btn.disabled = false;
    if (r.error) { show('dpSaveErr', missingSql(r.error) || ('Did not save: ' + r.error.message)); return; }
    show('dpSaveNote', 'Added. It is live in the Clothing shop.');
    ['dpUrl', 'dpName', 'dpPrice', 'dpSize', 'dpDesc'].forEach(function (i) { $(i).value = ''; });
    $('dpPhoto').value = ''; setPhoto('');
    loadList();
  });

  // ---- List: Sold, Back up, Remove ----
  async function loadList() {
    var box = $('dpList');
    var r = await supabaseClient.from('products').select('id, name, price, image_url, depop_url, depop_size, inventory_count').not('depop_url', 'is', null).order('created_at', { ascending: false });
    if (r.error) { box.innerHTML = '<p class="field-hint">' + esc(missingSql(r.error) || r.error.message) + '</p>'; return; }
    if (!r.data.length) { box.innerHTML = '<p class="field-hint">Nothing yet. Add your first Depop piece above.</p>'; return; }
    box.innerHTML = r.data.map(function (p) {
      var sold = p.inventory_count !== null && p.inventory_count <= 0;
      return '<div style="display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid rgba(0,0,0,.1);' + (sold ? 'opacity:.55;' : '') + '">' +
        (p.image_url ? '<img src="' + esc(p.image_url) + '" alt="" style="width:52px;height:52px;object-fit:cover;flex:0 0 auto;">' : '') +
        '<div style="flex:1;min-width:0;"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(p.name) + '</b>' +
        '<span class="field-hint">$' + Number(p.price || 0).toFixed(2) + (p.depop_size ? ', size ' + esc(p.depop_size) : '') + (sold ? ', SOLD' : '') + '</span> ' +
        '<a href="' + esc(p.depop_url) + '" target="_blank" rel="noopener" style="font-size:.72rem;">open</a></div>' +
        '<button type="button" class="admin-submit" data-act="' + (sold ? 'up' : 'sold') + '" data-id="' + esc(p.id) + '" style="margin:0;width:auto;padding:8px 10px;">' + (sold ? 'Back up' : 'Sold') + '</button>' +
        '<button type="button" class="admin-submit" data-act="del" data-id="' + esc(p.id) + '" style="margin:0;width:auto;padding:8px 10px;background:#888;">Remove</button></div>';
    }).join('');
  }
  $('dpList').addEventListener('click', async function (e) {
    var b = e.target.closest('button[data-act]'); if (!b) return;
    var id = b.dataset.id, act = b.dataset.act, r;
    if (act === 'del' && !window.confirm('Take this off the site? It stays on Depop.')) return;
    b.disabled = true;
    if (act === 'sold') r = await supabaseClient.from('products').update({ inventory_count: 0 }).eq('id', id);
    else if (act === 'up') r = await supabaseClient.from('products').update({ inventory_count: 1 }).eq('id', id);
    else r = await supabaseClient.from('products').delete().eq('id', id);
    if (r.error) { b.disabled = false; alert('Did not work: ' + r.error.message); return; }
    loadList();
  });

  // Load the list once the section is opened (the admin login has happened by then).
  $('sec-depop').addEventListener('toggle', function () { if (this.open) loadList(); });
})();
