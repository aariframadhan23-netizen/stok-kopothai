'use strict';
/* ==========================================================
   Stok KO PO THAI — aplikasi stok dapur offline (PWA)
   Semua data tersimpan di HP (localStorage). Tidak butuh internet.
   ========================================================== */
const APP_VERSION = '1.0.1';
const KEY = 'kpt-stok-v1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const CATS = ['Protein & Frozen', 'Saus & Bumbu', 'Sayur & Rempah', 'Bahan Kering', 'Dessert & Minuman', 'Lainnya'];
const UNITS = ['PCS', 'PACK', 'GR', 'KG', 'LTR', 'BTL', 'BOTOL', 'IKAT', 'KOTAK'];
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAYS_S = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MON_L = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const CEK = { '': 'Belum dicek', 'Sesuai': 'Sesuai', 'Janggal/Rancu': 'Janggal/Rancu' };

/* ---------- utilitas tanggal & angka ---------- */
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());
const fdate = (s, long) => { const d = pd(s); return (long ? DAYS : DAYS_S)[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
const fshort = s => { const d = pd(s); return d.getDate() + ' ' + MON[d.getMonth()]; };
const rnd = x => Math.round(x * 1000) / 1000;
function num(v) {
  if (v == null) return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  v = String(v).trim().replace(/\s/g, '');
  if (!v) return 0;
  if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, '');
  const n = parseFloat(v);
  return isFinite(n) ? n : 0;
}
const fmt = n => (n == null || n === '') ? '' : rnd(+n).toLocaleString('id-ID', { maximumFractionDigits: 2 });
const fsign = n => (n > 0 ? '+' : '') + fmt(n);
const ival = n => (n == null || n === '' || +n === 0) ? '' : String(rnd(+n)).replace('.', ',');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- penyimpanan ---------- */
let S = null;
function guessCat(n) {
  n = n.toUpperCase();
  if (/BAKMIE|UDANG|BAKSO|BEEF|CHICKEN|TIGER|MINCED|TELUR|EGG|CAKWE|PANGSIT|POTATO/.test(n)) return 0;
  if (/DAUN|BAWANG|CABE|SEREH|KACANG|JERUK/.test(n)) return 2;
  if (/BERAS|TEPUNG|GULA|MICIN/.test(n)) return 3;
  if (/PUFF|MASCAR|LADY|SEA SALT|CHOCO|WHITE POWDER|MILLAC|THAITEA|SUSU/.test(n)) return 4;
  return 1;
}
function seedState() {
  const SD = window.SEED || { start: today(), items: [], open: [], days: {} };
  const s = { v: 1, name: 'KO PO THAI', start: SD.start || today(), items: [], open: {}, menus: [], days: {}, lastBackup: 0, seq: 0, created: Date.now() };
  const ids = SD.items.map(([n, u], k) => {
    const id = 'i' + (++s.seq);
    s.items.push({ id, name: n, unit: u, cat: guessCat(n), min: 0, active: true });
    s.open[id] = SD.open[k] || 0;
    return id;
  });
  const byName = Object.fromEntries(s.items.map(i => [i.name, i.id]));
  const mids = (window.MENU_SEED || []).map(([n, rec, chk]) => {
    const id = 'm' + (++s.seq);
    s.menus.push({ id, name: n, active: true, check: !!chk, recipe: rec.map(([nm, q]) => ({ item: byName[nm], qty: q })).filter(r => r.item) });
    return id;
  });
  for (const [d, v] of Object.entries(SD.days)) {
    const dy = { mv: {}, op: {}, sales: {}, cek: v.cek || '', note: v.note || '' };
    v.mv.forEach(([k, a, b, c, e]) => { dy.mv[ids[k]] = { in: a, use: b, ev: c, sp: e }; });
    v.sales.forEach(([j, q]) => { if (mids[j]) dy.sales[mids[j]] = q; });
    s.days[d] = dy;
  }
  // Di sheet, STOK pagi yang berbeda dari SISA kemarin = hasil hitung ulang. Di aplikasi dicatat sebagai hitung fisik akhir hari sebelumnya.
  for (const [d, v] of Object.entries(SD.days)) {
    if (!v.op.length) continue;
    const prevD = addDays(d, -1);
    const dy = s.days[prevD] || (s.days[prevD] = { mv: {}, op: {}, sales: {}, cek: '', note: '' });
    v.op.forEach(([k, q]) => { dy.op[ids[k]] = q; });
  }
  return s;
}
function load() {
  try { const t = localStorage.getItem(KEY); if (t) return JSON.parse(t); } catch (e) { console.error(e); }
  return null;
}
let saveTimer = null;
function save(now) {
  clearTimeout(saveTimer);
  const doit = () => {
    try {
      S.updated = Date.now();
      localStorage.setItem(KEY, JSON.stringify(S));
      flashSaved();
    } catch (e) { toast('Gagal menyimpan! Memori HP penuh? Segera backup.'); console.error(e); }
  };
  if (now) doit(); else saveTimer = setTimeout(doit, 350);
}
function flashSaved() { const el = $('#saved'); el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 1100); }

/* ---------- mesin hitung stok ----------
   Untuk setiap barang & tanggal:
   awal       = sisa kemarin
   sisa buku  = awal + masuk − pakai − event − rusak
   sisa       = hasil hitung fisik akhir hari (kalau ada), selain itu sisa buku
   koreksi    = hitung fisik − sisa buku                                   */
let L = null;
function invalidate() { L = null; }
function dayRec(d, create) {
  let dy = S.days[d];
  if (!dy && create) dy = S.days[d] = { mv: {}, op: {}, sales: {}, cek: '', note: '' };
  return dy;
}
function ledger() {
  if (L) return L;
  const keys = Object.keys(S.days).sort();
  let end = today();
  if (keys.length && keys[keys.length - 1] > end) end = keys[keys.length - 1];
  if (cur && cur.date > end) end = cur.date;
  const dates = [];
  for (let d = S.start; d <= end; d = addDays(d, 1)) dates.push(d);
  const idx = {}; dates.forEach((d, i) => idx[d] = i);
  const by = {};
  for (const it of S.items) {
    let prev = +(S.open[it.id] || 0);
    const rows = new Array(dates.length);
    for (let i = 0; i < dates.length; i++) {
      const dy = S.days[dates[i]];
      const m = dy && dy.mv[it.id];
      const ph = dy && dy.op[it.id];
      const hasPh = ph != null && ph !== '';
      const r = { open: prev, ph: hasPh ? +ph : null,
        in: m ? +m.in || 0 : 0, use: m ? +m.use || 0 : 0, ev: m ? +m.ev || 0 : 0, sp: m ? +m.sp || 0 : 0 };
      r.book = rnd(r.open + r.in - r.use - r.ev - r.sp);
      r.close = hasPh ? +ph : r.book;
      r.adj = hasPh ? rnd(+ph - r.book) : 0;
      rows[i] = r; prev = r.close;
    }
    by[it.id] = rows;
  }
  L = { dates, idx, by };
  return L;
}
function R(id, d) {
  const l = ledger(); const i = l.idx[d];
  if (i == null || !l.by[id]) return { book: 0, ph: null, open: 0, adj: 0, in: 0, use: 0, ev: 0, sp: 0, close: 0 };
  return l.by[id][i];
}
function stockNow(id) { const t = today(); return R(id, t < S.start ? S.start : t).close; }
function avgUse(id) {
  const l = ledger(); let ti = l.idx[today()]; if (ti == null) ti = l.dates.length - 1;
  let s = 0, c = 0;
  for (let i = ti; i >= 0 && i > ti - 14; i--) {
    const dy = S.days[l.dates[i]];
    if (dy && Object.keys(dy.mv).length) { s += l.by[id][i].use; c++; }
  }
  return c ? s / c : 0;
}
function recentActivity(id) {
  const l = ledger(); const rows = l.by[id]; if (!rows) return false;
  for (let i = rows.length - 1; i >= 0 && i > rows.length - 31; i--) { const r = rows[i]; if (r.in || r.use || r.ev || r.sp) return true; }
  return false;
}
function status(it) {
  const st = stockNow(it.id), avg = avgUse(it.id);
  const days = avg > 0 ? st / avg : null;
  if (st < 0) return { k: 'minus', label: 'Minus', cls: 'b-red', st, avg, days };
  if (st <= 0) return (it.min > 0 || avg > 0 || recentActivity(it.id)) ? { k: 'habis', label: 'Habis', cls: 'b-red', st, avg, days } : { k: 'kosong', label: 'Kosong', cls: 'b-grey', st, avg, days };
  if ((it.min > 0 && st <= it.min) || (days != null && days < 2)) return { k: 'tipis', label: 'Menipis', cls: 'b-gold', st, avg, days };
  return { k: 'aman', label: 'Aman', cls: 'b-green', st, avg, days };
}
function need(d) {
  const dy = S.days[d]; const o = {};
  if (!dy) return o;
  for (const m of S.menus) {
    const q = +dy.sales[m.id] || 0; if (!q) continue;
    for (const r of m.recipe) o[r.item] = rnd((o[r.item] || 0) + q * r.qty);
  }
  return o;
}
function salesTotal(d) { const dy = S.days[d]; if (!dy) return 0; return Object.values(dy.sales).reduce((a, b) => a + (+b || 0), 0); }
function recipeItemIds() { const s = new Set(); S.menus.forEach(m => m.active && m.recipe.forEach(r => s.add(r.item))); return s; }
const itemById = id => S.items.find(i => i.id === id);
const activeItems = () => S.items.filter(i => i.active);
function hasHistory(id) {
  if (+S.open[id]) return true;
  return Object.values(S.days).some(dy => (dy.mv[id] && (dy.mv[id].in || dy.mv[id].use || dy.mv[id].ev || dy.mv[id].sp)) || dy.op[id] != null);
}
function dayIssues(d) {
  const out = []; const dy = S.days[d];
  for (const it of activeItems()) {
    const r = R(it.id, d);
    if (r.book < 0) out.push({ t: 'red', it, msg: `Sisa minus (${fmt(r.book)} ${it.unit}). Ada angka yang kurang dicatat?` });
    if (r.adj) out.push({ t: 'blue', it, msg: `Hitung fisik ${fmt(r.close)}, sisa di buku ${fmt(r.book)} → selisih ${fsign(r.adj)} ${it.unit}.` });
  }
  if (dy && salesTotal(d) > 0) {
    const nd = need(d);
    for (const id of Object.keys(nd)) {
      const it = itemById(id); if (!it) continue;
      const diff = rnd(R(id, d).use - nd[id]);
      if (Math.abs(diff) >= 0.01) out.push({ t: diff > 0 ? 'red' : 'gold', it, msg: diff > 0 ? `Pakai ${fmt(R(id, d).use)}, seharusnya ${fmt(nd[id])} dari penjualan → boros/minus ${fmt(diff)} ${it.unit}.` : `Pakai ${fmt(R(id, d).use)}, seharusnya ${fmt(nd[id])} dari penjualan → kurang dicatat / efisien ${fmt(-diff)} ${it.unit}.` });
    }
  }
  return out;
}

/* ---------- UI state ---------- */
let cur = { tab: 'stok', date: today(), mode: 'mv', q: '', cat: 'all', filled: false, more: null, rep: null, repSec: 'ring' };

function setTab(t) {
  cur.tab = t; cur.q = ''; cur.cat = 'all'; if (t !== 'more') cur.more = null;
  $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  render(); window.scrollTo(0, 0);
}
function render() {
  const v = $('#view');
  $('#bizname').textContent = S.name || 'KO PO THAI';
  ({ stok: vStok, input: vInput, jual: vJual, lap: vLap, more: vMore })[cur.tab](v);
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2300); }
function openSheet(title, html) { $('#sheetTitle').textContent = title; $('#sheetBody').innerHTML = html; $('#scrim').classList.add('on'); $('#sheet').classList.add('on'); }
function closeSheet() { $('#scrim').classList.remove('on'); $('#sheet').classList.remove('on'); }

const ICON_SEARCH = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
function dateBar() {
  return `<div class="datebar"><button class="ib" data-act="dprev" aria-label="Hari sebelumnya">‹</button>
  <label class="dlabel"><span>${fdate(cur.date, 1)}</span>${cur.date === today() ? '<em>Hari ini</em>' : ''}<input type="date" id="dpick" value="${cur.date}" min="${S.start}"></label>
  <button class="ib" data-act="dnext" aria-label="Hari berikutnya">›</button></div>`;
}
function catChips(extra = '') {
  const c = cur.cat;
  return `<div class="chips"><button class="chip ${c === 'all' ? 'on' : ''}" data-cat="all">Semua</button>${extra}${CATS.map((n, i) => S.items.some(it => it.cat === i && it.active) ? `<button class="chip ${c === String(i) ? 'on' : ''}" data-cat="${i}">${n}</button>` : '').join('')}</div>`;
}
function searchBox(ph) { return `<div class="search">${ICON_SEARCH}<input class="f" id="q" type="search" placeholder="${ph}" value="${esc(cur.q)}" autocomplete="off"></div>`; }
function filterItems(list) {
  const q = cur.q.trim().toUpperCase();
  return list.filter(it => (!q || it.name.toUpperCase().includes(q)) && (cur.cat === 'all' || cur.cat === 'tipis' || String(it.cat) === cur.cat));
}

/* ================= TAB: STOK ================= */
function vStok(v) {
  const items = activeItems();
  const sts = new Map(items.map(it => [it.id, status(it)]));
  const nTipis = items.filter(it => sts.get(it.id).k === 'tipis').length;
  const nHabis = items.filter(it => ['habis', 'minus'].includes(sts.get(it.id).k)).length;
  const t = today(); const dy = S.days[t];
  const nToday = dy ? Object.keys(dy.mv).length : 0;
  const cek = dy ? (dy.cek || '') : '';
  const daysSinceBackup = S.lastBackup ? Math.floor((Date.now() - S.lastBackup) / 864e5) : null;
  let list = filterItems(items);
  if (cur.cat === 'tipis') list = list.filter(it => ['tipis', 'habis', 'minus'].includes(sts.get(it.id).k));
  v.innerHTML = `
  <h2>Stok hari ini</h2><p class="sub">${fdate(t, 1)} · ${items.length} barang</p>
  ${Object.keys(S.days).length ? '' : `<div class="banner red"><div class="grow"><b>Belum ada data stok.</b> Masukkan file backup data awal, atau hitung stok sekarang lewat Catat → Hitung Fisik.</div></div>
  <div class="row" style="margin-top:8px"><button class="btn pri grow" data-act="restore">Pulihkan dari file</button><button class="btn grow" data-act="goFisik">Hitung Fisik</button></div>`}
  ${Object.keys(S.days).length && (daysSinceBackup == null || daysSinceBackup >= 7) ? `<div class="banner"><div class="grow">${daysSinceBackup == null ? 'Data hanya tersimpan di HP ini. <b>Buat backup</b> supaya aman kalau HP hilang/rusak.' : `Backup terakhir ${daysSinceBackup} hari lalu. Yuk backup lagi.`}</div><button class="btn sm pri" data-act="backup">Backup</button></div>` : ''}
  <div class="stats">
    <button class="stat ${nHabis ? 'warn' : ''}" data-act="ftipis"><b>${nHabis}</b><span>Habis / minus</span></button>
    <button class="stat ${nTipis ? 'gold' : ''}" data-act="ftipis"><b>${nTipis}</b><span>Stok menipis</span></button>
    <button class="stat" data-act="go" data-to="input"><b>${nToday}</b><span>Barang dicatat hari ini</span></button>
    <button class="stat" data-act="go" data-to="input"><b style="font-size:16px;padding:4px 0 3px">${CEK[cek]}</b><span>Status cek hari ini</span></button>
  </div>
  ${searchBox('Cari barang…')}
  ${catChips(`<button class="chip ${cur.cat === 'tipis' ? 'on' : ''}" data-cat="tipis">⚠ Perlu belanja</button>`)}
  <div class="list" id="stokList">${list.length ? list.map(it => {
    const s = sts.get(it.id); const r = R(it.id, t < S.start ? S.start : t);
    const todayTxt = (r.in || r.use || r.ev || r.sp) ? `Hari ini: ${r.in ? '+' + fmt(r.in) + ' ' : ''}${(r.use + r.ev + r.sp) ? '−' + fmt(r.use + r.ev + r.sp) : ''}` : CATS[it.cat];
    const est = s.days != null && s.st > 0 ? ` · ±${s.days < 1 ? '<1' : Math.floor(s.days)} hari lagi` : '';
    return `<div class="li" data-act="item" data-id="${it.id}"><div class="grow"><div class="nm">${esc(it.name)}</div><div class="meta">${todayTxt}${est}</div></div>
      <div class="qty"><b class="${s.st < 0 ? 'neg' : ''}">${fmt(s.st)}</b><small>${esc(it.unit || '-')}</small> ${s.k !== 'aman' ? `<span class="badge ${s.cls}">${s.label}</span>` : ''}</div></div>`;
  }).join('') : '<div class="empty">Tidak ada barang yang cocok.</div>'}</div>
  <p class="small muted" style="margin:10px 2px">“± hari lagi” = perkiraan dari rata-rata pemakaian 14 hari terakhir. Atur batas minimum tiap barang lewat tombol barangnya.</p>`;
}

function itemSheet(id) {
  const it = itemById(id); const s = status(it); const l = ledger();
  const ti = l.idx[cur.tab === 'input' ? cur.date : today()] ?? l.dates.length - 1;
  const rows = []; for (let i = ti; i >= 0 && i > ti - 14; i--) rows.push([l.dates[i], l.by[id][i]]);
  openSheet(it.name, `
    <div class="row"><div class="grow"><div class="muted small">Stok sekarang</div><div style="font-size:30px;font-weight:800" class="${s.st < 0 ? 'neg' : ''}">${fmt(s.st)} <span style="font-size:15px;font-weight:600" class="muted">${esc(it.unit)}</span></div></div>
    <div class="right"><span class="badge ${s.cls}">${s.label}</span><div class="small muted" style="margin-top:4px">Rata² pakai ${fmt(s.avg)}/hari</div></div></div>
    <h3>Catat cepat (${fshort(today())})</h3>
    <div class="seg" id="qtype"><button class="on" data-q="in">Masuk</button><button data-q="use">Pakai</button><button data-q="ev">Event</button><button data-q="sp">Rusak</button></div>
    <div class="row"><input class="f" id="qnum" inputmode="decimal" placeholder="Jumlah (${esc(it.unit)})"><button class="btn pri" data-act="quick" data-id="${id}">Tambah</button></div>
    <p class="small muted">Angka ditambahkan ke catatan hari ini.</p>
    <h3>Riwayat 14 hari</h3>
    <div class="tbl-wrap"><table class="t"><thead><tr><th>Tanggal</th><th>Awal</th><th>Masuk</th><th>Keluar</th><th>Sisa</th></tr></thead><tbody>
    ${rows.map(([d, r]) => `<tr><td>${DAYS_S[pd(d).getDay()]} ${fshort(d)}</td><td>${fmt(r.open)}</td><td class="${r.in ? 'pos' : 'z'}">${r.in ? '+' + fmt(r.in) : '–'}</td><td class="${(r.use + r.ev + r.sp) ? '' : 'z'}">${(r.use + r.ev + r.sp) ? '−' + fmt(r.use + r.ev + r.sp) : '–'}</td><td>${r.adj ? `<span class="badge b-blue" title="Koreksi hitung fisik">${fsign(r.adj)}</span> ` : ''}<b class="${r.close < 0 ? 'neg' : ''}">${fmt(r.close)}</b></td></tr>`).join('')}
    </tbody></table></div>${rows.some(([, r]) => r.adj) ? '<p class="small muted">Angka biru = koreksi dari hitung fisik (sisa nyata − sisa buku).</p>' : ''}
    <h3>Pengaturan barang</h3>
    ${itemForm(it)}
  `);
}
function itemForm(it) {
  const isNew = !it; it = it || { name: '', unit: 'PCS', cat: 0, min: 0, active: true };
  return `<div id="itemForm" data-id="${isNew ? '' : it.id}">
    <label class="fl">Nama barang</label><input class="f" name="name" value="${esc(it.name)}" placeholder="mis. DAUN KEMANGI">
    <div class="row"><div class="grow"><label class="fl">Satuan</label><input class="f" name="unit" list="units" value="${esc(it.unit)}"></div>
    <div class="grow"><label class="fl">Batas minimum</label><input class="f" name="min" inputmode="decimal" value="${ival(it.min)}" placeholder="0 = otomatis"></div></div>
    <datalist id="units">${UNITS.map(u => `<option value="${u}">`).join('')}</datalist>
    <label class="fl">Kategori</label><select class="f" name="cat">${CATS.map((c, i) => `<option value="${i}" ${+it.cat === i ? 'selected' : ''}>${c}</option>`).join('')}</select>
    ${isNew ? `<label class="fl">Stok awal hari ini (opsional)</label><input class="f" name="start" inputmode="decimal" placeholder="0">` : ''}
    <div style="display:grid;gap:8px;margin-top:14px">
      <button class="btn pri block" data-act="saveItem">${isNew ? 'Tambah barang' : 'Simpan perubahan'}</button>
      ${isNew ? '' : (hasHistory(it.id) ? `<button class="btn danger block" data-act="toggleItem" data-id="${it.id}">${it.active ? 'Sembunyikan (tidak dipakai lagi)' : 'Tampilkan lagi'}</button>` : `<button class="btn danger block" data-act="delItem" data-id="${it.id}">Hapus barang</button>`)}
    </div></div>`;
}

/* ================= TAB: CATAT (INPUT HARIAN) ================= */
function vInput(v) {
  const dy = dayRec(cur.date) || { cek: '', note: '' };
  v.innerHTML = `
  ${dateBar()}
  <div class="seg"><button data-mode="mv" class="${cur.mode === 'mv' ? 'on' : ''}">Masuk & Keluar</button><button data-mode="op" class="${cur.mode === 'op' ? 'on' : ''}">Hitung Fisik</button></div>
  <p class="sub" style="margin:0 2px 4px">${cur.mode === 'mv' ? 'Isi angka dari buku dapur. <b>Sisa</b> langsung terhitung & tersimpan otomatis.' : 'Isi hasil hitung barang di akhir hari (sisa nyata). Aplikasi membandingkan dengan sisa di buku. Kosongkan kalau tidak dihitung.'}</p>
  ${searchBox('Cari barang…')}
  ${catChips(`<button class="chip ${cur.filled ? 'on' : ''}" data-act="filled">✓ Yang terisi</button>`)}
  <div class="stack" id="inList"></div>
  <h3>Pemeriksaan otomatis</h3>
  <div class="card" id="issues"></div>
  <h3>Status cek & catatan hari ini</h3>
  <div class="card">
    <div class="seg" id="cekSeg" style="margin-top:0">${Object.entries(CEK).map(([k, n]) => `<button data-cek="${k}" class="${(dy.cek || '') === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <textarea class="f" id="dayNote" rows="4" placeholder="Catatan: event, barang rusak, salah tulis di buku, dll.">${esc(dy.note || '')}</textarea>
  </div>
  <div style="height:16px"></div>`;
  renderInList(); renderIssues();
}
function renderInList() {
  const box = $('#inList'); if (!box) return;
  const dy = dayRec(cur.date);
  let list = filterItems(activeItems());
  if (cur.filled) list = list.filter(it => dy && (cur.mode === 'mv' ? dy.mv[it.id] : dy.op[it.id] != null));
  if (!list.length) { box.innerHTML = '<div class="card empty">Tidak ada barang.</div>'; return; }
  box.innerHTML = list.map(it => {
    const r = R(it.id, cur.date);
    if (cur.mode === 'mv') {
      const m = (dy && dy.mv[it.id]) || {};
      const f = (k, lb) => `<label class="${k}"><span>${lb}</span><input data-f="${k}" inputmode="decimal" enterkeyhint="next" value="${ival(m[k])}" placeholder="0"></label>`;
      return `<div class="card it ${dy && dy.mv[it.id] ? 'filled' : ''}" data-id="${it.id}"><div class="it-h"><div class="nm">${esc(it.name)}<small>${esc(it.unit)}</small></div>
        <div class="flow">Awal <b>${fmt(r.open)}</b> → <span class="sisa">Sisa <b class="${r.book < 0 ? 'neg' : ''}">${fmt(r.book)}</b></span></div></div>
        <div class="g4">${f('in', 'Masuk')}${f('use', 'Pakai')}${f('ev', 'Event')}${f('sp', 'Rusak')}</div></div>`;
    }
    const ph = dy && dy.op[it.id] != null ? dy.op[it.id] : '';
    return `<div class="card it ${ph !== '' ? 'filled' : ''}" data-id="${it.id}"><div class="it-h"><div class="nm">${esc(it.name)}<small>${esc(it.unit)}</small></div></div>
      <div class="op"><div class="bx">Sisa buku<b class="bk">${fmt(r.book)}</b></div>
      <label><span class="lb">Hitung fisik</span><input data-f="ph" inputmode="decimal" enterkeyhint="next" value="${ph === '' ? '' : String(ph).replace('.', ',')}" placeholder="–"></label>
      <div class="bx right">Selisih<b class="sel ${r.adj > 0 ? 'pos' : r.adj < 0 ? 'neg' : ''}">${ph === '' ? '–' : fsign(r.adj)}</b></div></div></div>`;
  }).join('');
}
function updateCard(card) {
  const id = card.dataset.id; const r = R(id, cur.date); const dy = dayRec(cur.date);
  if (cur.mode === 'mv') {
    const b = card.querySelector('.sisa b'); b.textContent = fmt(r.book); b.classList.toggle('neg', r.book < 0);
    card.classList.toggle('filled', !!(dy && dy.mv[id]));
  } else {
    const has = dy && dy.op[id] != null; const b = card.querySelector('.sel');
    b.textContent = has ? fsign(r.adj) : '–'; b.className = 'sel ' + (r.adj > 0 ? 'pos' : r.adj < 0 ? 'neg' : '');
    card.classList.toggle('filled', !!has);
  }
}
function renderIssues() {
  const box = $('#issues'); if (!box) return;
  const iss = dayIssues(cur.date);
  const st = salesTotal(cur.date);
  box.innerHTML = (iss.length ? iss.map(x => `<div class="issue"><span class="badge ${x.t === 'red' ? 'b-red' : x.t === 'gold' ? 'b-gold' : 'b-blue'}">${x.t === 'red' ? '!' : x.t === 'gold' ? '?' : 'i'}</span><div><b>${esc(x.it.name)}</b> — ${x.msg}</div></div>`).join('')
    : `<div class="issue"><span class="badge b-green">✓</span><div>Tidak ada yang janggal.</div></div>`)
    + (st ? '' : `<div class="issue"><span class="badge b-grey">i</span><div>Penjualan (bon kasir) tanggal ini belum diisi, jadi pemakaian belum bisa dicocokkan. <button class="btn sm" data-act="go" data-to="jual">Isi penjualan</button></div></div>`);
}
let issueTimer = null;
function onMvInput(inp) {
  const card = inp.closest('.it'); const id = card.dataset.id; const f = inp.dataset.f; const val = num(inp.value);
  const dy = dayRec(cur.date, true);
  if (f === 'ph') {
    if (inp.value.trim() === '') delete dy.op[id]; else dy.op[id] = val;
  } else {
    const m = dy.mv[id] || (dy.mv[id] = { in: 0, use: 0, ev: 0, sp: 0 });
    m[f] = val;
    if (!m.in && !m.use && !m.ev && !m.sp) delete dy.mv[id];
  }
  invalidate(); updateCard(card); save();
  clearTimeout(issueTimer); issueTimer = setTimeout(renderIssues, 400);
}

/* ================= TAB: PENJUALAN ================= */
function vJual(v) {
  const dy = dayRec(cur.date);
  const menus = S.menus.filter(m => m.active);
  v.innerHTML = `
  ${dateBar()}
  <div class="bigtotal"><b id="stotal">${fmt(salesTotal(cur.date))}</b><span class="muted">porsi terjual (bon kasir)</span></div>
  <div class="list">${menus.map(m => { const q = dy ? +dy.sales[m.id] || 0 : 0; return `<div class="mi" data-mid="${m.id}"><div class="grow"><div style="font-weight:650;font-size:14px">${esc(m.name)}</div><div class="small muted">${m.recipe.length ? m.recipe.map(r => `${fmt(r.qty)} ${esc((itemById(r.item) || {}).name || '?')}`).join(' · ') : 'tanpa resep bahan'}</div></div>
    <div class="stepper"><button data-act="sdec">−</button><input data-s="1" inputmode="numeric" value="${q || ''}" placeholder="0"><button data-act="sinc">+</button></div></div>`; }).join('')}</div>
  <h3>Pemakaian bahan: seharusnya vs tercatat</h3>
  <p class="sub">Seharusnya = penjualan × resep. Tercatat = kolom <b>Pakai</b> di menu Catat.</p>
  <div id="cmp"></div>
  <div style="margin-top:10px"><button class="btn sm" data-act="go" data-to="more" data-more="resep">Atur resep per menu</button></div>
  <div style="height:16px"></div>`;
  renderCmp();
}
function renderCmp() {
  const box = $('#cmp'); if (!box) return;
  const nd = need(cur.date);
  const ids = [...new Set([...Object.keys(nd), ...[...recipeItemIds()].filter(id => R(id, cur.date).use)])];
  if (!salesTotal(cur.date)) { box.innerHTML = '<div class="card empty">Isi jumlah penjualan di atas, nanti kebutuhan bahan langsung terhitung.</div>'; return; }
  box.innerHTML = `<div class="tbl-wrap"><table class="t"><thead><tr><th>Bahan</th><th>Harus</th><th>Dicatat</th><th>Selisih</th></tr></thead><tbody>
  ${ids.map(id => { const it = itemById(id); if (!it) return ''; const n = nd[id] || 0, u = R(id, cur.date).use, d = rnd(u - n);
    return `<tr><td>${esc(it.name)}</td><td>${fmt(n)}</td><td>${fmt(u)}</td><td>${Math.abs(d) < 0.01 ? '<span class="badge b-green">Pas</span>' : d > 0 ? `<span class="badge b-red">Boros +${fmt(d)}</span>` : `<span class="badge b-gold">Kurang ${fmt(-d)}</span>`}</td></tr>`; }).join('')}
  </tbody></table></div>`;
}
function setSale(mid, q, row) {
  const dy = dayRec(cur.date, true); q = Math.max(0, Math.round(num(q)));
  if (q) dy.sales[mid] = q; else delete dy.sales[mid];
  if (row) { const inp = row.querySelector('input'); if (document.activeElement !== inp) inp.value = q || ''; }
  $('#stotal').textContent = fmt(salesTotal(cur.date));
  invalidate(); save(); renderCmp();
}

/* ================= TAB: LAPORAN ================= */
function monthRange(off) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + off); const a = iso(d); d.setMonth(d.getMonth() + 1); d.setDate(0); return [a, iso(d)]; }
function clampRange(a, b) {
  const l = ledger(); const last = l.dates[l.dates.length - 1];
  if (a < S.start) a = S.start; if (b > last) b = last; if (b < a) b = a; return [a, b];
}
function vLap(v) {
  if (!cur.rep) { const [a, b] = monthRange(0); cur.rep = { from: a, to: b, p: 'bulan' }; }
  let [a, b] = clampRange(cur.rep.from, cur.rep.to);
  const P = [['hari', 'Hari ini'], ['7', '7 hari'], ['bulan', 'Bulan ini'], ['lalu', 'Bulan lalu']];
  v.innerHTML = `
  <h2>Laporan</h2>
  <div class="chips">${P.map(([k, n]) => `<button class="chip ${cur.rep.p === k ? 'on' : ''}" data-preset="${k}">${n}</button>`).join('')}</div>
  <div class="row"><input class="f" type="date" id="rFrom" value="${a}" min="${S.start}"><span class="muted">s/d</span><input class="f" type="date" id="rTo" value="${b}" min="${S.start}"></div>
  <div class="seg"><button data-sec="ring" class="${cur.repSec === 'ring' ? 'on' : ''}">Stok</button><button data-sec="kontrol" class="${cur.repSec === 'kontrol' ? 'on' : ''}">Kontrol</button><button data-sec="jual" class="${cur.repSec === 'jual' ? 'on' : ''}">Penjualan</button><button data-sec="cek" class="${cur.repSec === 'cek' ? 'on' : ''}">Catatan</button></div>
  <div id="repBody"></div>
  <h3>Kirim / pindahkan data</h3>
  <div class="card stack">
    <button class="btn block" data-act="csv">⬇︎ Unduh tabel ini (Excel/CSV)</button>
    <button class="btn block" data-act="share">Bagikan ringkasan (WhatsApp)</button>
    <div><label class="fl">Salin ke Google Sheet “UPDATE STOK” untuk tanggal:</label>
    <div class="row"><input class="f" type="date" id="gsDate" value="${b}" min="${S.start}"><button class="btn pri" data-act="gsheet">Salin</button></div>
    <p class="small muted" style="margin:6px 0 0">Isinya kolom STOK, MASUK, KELUAR, SISA sesuai urutan barang di sheet. Tempel (paste) di sel STOK baris pertama tanggal itu. KELUAR = pakai + event + rusak.</p></div>
  </div><div style="height:16px"></div>`;
  renderRep(a, b);
}
let repCSV = null;
function datesIn(a, b) { const l = ledger(); return l.dates.filter(d => d >= a && d <= b); }
function renderRep(a, b) {
  const box = $('#repBody'); const ds = datesIn(a, b); const l = ledger();
  const sec = cur.repSec;
  if (sec === 'ring') {
    const rows = activeItems().map(it => {
      const rs = ds.map(d => l.by[it.id][l.idx[d]]);
      const o = { it, awal: rs[0].open, adj: 0, in: 0, use: 0, ev: 0, sp: 0, akhir: rs[rs.length - 1].close };
      rs.forEach(r => { o.adj += r.adj; o.in += r.in; o.use += r.use; o.ev += r.ev; o.sp += r.sp; });
      return o;
    });
    const H = ['Barang', 'Satuan', 'Awal', 'Masuk', 'Pakai', 'Event', 'Rusak', 'Koreksi fisik', 'Akhir'];
    repCSV = { name: `stok_${a}_${b}`, rows: [H, ...rows.map(o => [o.it.name, o.it.unit, rnd(o.awal), rnd(o.in), rnd(o.use), rnd(o.ev), rnd(o.sp), rnd(o.adj), rnd(o.akhir)])] };
    const c = (n, cls = '') => `<td class="${n ? cls : 'z'}">${n ? fmt(n) : '–'}</td>`;
    box.innerHTML = `<p class="sub">${fdate(a)} – ${fdate(b)} · ${ds.length} hari</p><div class="tbl-wrap"><table class="t"><thead><tr><th>Barang</th><th>Awal</th><th>Masuk</th><th>Pakai</th><th>Event</th><th>Rusak</th><th>Koreksi</th><th>Akhir</th></tr></thead><tbody>
      ${rows.map(o => `<tr><td>${esc(o.it.name)}</td><td>${fmt(o.awal)}</td>${c(o.in, 'pos')}${c(o.use)}${c(o.ev)}${c(o.sp, 'neg')}<td class="${o.adj ? (o.adj > 0 ? 'pos' : 'neg') : 'z'}">${o.adj ? fsign(o.adj) : '–'}</td><td><b class="${o.akhir < 0 ? 'neg' : ''}">${fmt(o.akhir)}</b></td></tr>`).join('')}
      </tbody></table></div><p class="small muted">Koreksi = selisih hasil hitung fisik dengan stok buku. Akhir = Awal + Masuk − Pakai − Event − Rusak ± Koreksi.</p>`;
  } else if (sec === 'kontrol') {
    const ids = [...recipeItemIds()];
    const per = {}; ds.forEach(d => { per[d] = need(d); });
    const sold = ds.filter(d => salesTotal(d) > 0);
    const rows = ids.map(id => { const it = itemById(id); let n = 0, u = 0; const dd = {};
      sold.forEach(d => { const nn = per[d][id] || 0, uu = R(id, d).use; n += nn; u += uu; dd[d] = rnd(uu - nn); });
      return { it, n: rnd(n), u: rnd(u), d: rnd(u - n), dd }; }).filter(o => o.it && o.it.active);
    repCSV = { name: `kontrol_pemakaian_${a}_${b}`, rows: [['Bahan', 'Satuan', 'Seharusnya (dari penjualan)', 'Tercatat (pakai)', 'Selisih', ...sold.map(d => d)], ...rows.map(o => [o.it.name, o.it.unit, o.n, o.u, o.d, ...sold.map(d => o.dd[d])])] };
    box.innerHTML = sold.length ? `<p class="sub">Dihitung dari ${sold.length} hari yang penjualannya sudah diisi. <b class="neg">Merah</b> = pemakaian lebih banyak dari seharusnya (minus stok). <b style="color:#8a6a0c">Kuning</b> = lebih sedikit (efisien / lupa dicatat).</p>
      <div class="tbl-wrap"><table class="t"><thead><tr><th>Bahan</th><th>Harus</th><th>Dicatat</th><th>Selisih</th></tr></thead><tbody>
      ${rows.map(o => `<tr><td>${esc(o.it.name)}</td><td>${fmt(o.n)}</td><td>${fmt(o.u)}</td><td>${Math.abs(o.d) < 0.01 ? '<span class="badge b-green">Pas</span>' : `<span class="badge ${o.d > 0 ? 'b-red' : 'b-gold'}">${fsign(o.d)}</span>`}</td></tr>`).join('')}</tbody></table></div>
      <h3>Selisih per hari</h3><div class="tbl-wrap"><table class="t"><thead><tr><th>Bahan</th>${sold.map(d => `<th>${fshort(d)}</th>`).join('')}</tr></thead><tbody>
      ${rows.map(o => `<tr><td>${esc(o.it.name)}</td>${sold.map(d => { const x = o.dd[d]; return `<td class="${Math.abs(x) < 0.01 ? 'z' : x > 0 ? 'neg' : ''}" ${x < -0.009 ? 'style="color:#8a6a0c"' : ''}>${Math.abs(x) < 0.01 ? '–' : fsign(x)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`
      : '<div class="card empty">Belum ada data penjualan di rentang ini. Isi dulu di tab Penjualan.</div>';
  } else if (sec === 'jual') {
    const menus = S.menus;
    const tot = {}; menus.forEach(m => tot[m.id] = 0);
    ds.forEach(d => { const dy = S.days[d]; if (dy) for (const [k, q] of Object.entries(dy.sales)) tot[k] = (tot[k] || 0) + (+q || 0); });
    const all = Object.values(tot).reduce((x, y) => x + y, 0);
    const rows = menus.filter(m => tot[m.id] || m.active).sort((x, y) => tot[y.id] - tot[x.id]);
    repCSV = { name: `penjualan_${a}_${b}`, rows: [['Tanggal', ...menus.map(m => m.name), 'Total'], ...ds.map(d => { const dy = S.days[d] || { sales: {} }; return [d, ...menus.map(m => +dy.sales[m.id] || 0), salesTotal(d)]; })] };
    box.innerHTML = `<div class="bigtotal"><b>${fmt(all)}</b><span class="muted">porsi · ${fdate(a)} – ${fdate(b)}</span></div>
      <div class="tbl-wrap"><table class="t"><thead><tr><th>Menu</th><th>Porsi</th><th>%</th></tr></thead><tbody>
      ${rows.map(m => `<tr><td>${esc(m.name)}</td><td>${fmt(tot[m.id])}</td><td>${all ? Math.round(tot[m.id] / all * 100) + '%' : '–'}</td></tr>`).join('')}</tbody></table></div>
      <h3>Per hari</h3><div class="tbl-wrap"><table class="t"><thead><tr><th>Tanggal</th><th>Porsi</th></tr></thead><tbody>${ds.map(d => `<tr><td>${fdate(d)}</td><td class="${salesTotal(d) ? '' : 'z'}">${salesTotal(d) ? fmt(salesTotal(d)) : 'belum diisi'}</td></tr>`).join('')}</tbody></table></div>`;
  } else {
    repCSV = { name: `catatan_${a}_${b}`, rows: [['Tanggal', 'Status cek', 'Catatan'], ...ds.map(d => { const dy = S.days[d] || {}; return [d, CEK[dy.cek || ''], dy.note || '']; })] };
    box.innerHTML = `<div class="stack">${ds.slice().reverse().map(d => { const dy = S.days[d] || {}; const c = dy.cek || '';
      return `<div class="card"><div class="row"><b class="grow">${fdate(d, 1)}</b><span class="badge ${c === 'Sesuai' ? 'b-green' : c ? 'b-red' : 'b-grey'}">${CEK[c]}</span></div>${dy.note ? `<div class="note-box">${esc(dy.note)}</div>` : ''}</div>`; }).join('')}</div>`;
  }
}
function csvText(rows) { return rows.map(r => r.map(v => { v = v == null ? '' : String(v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n'); }
function download(name, text, type) {
  const blob = new Blob([text], { type }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { } ta.remove(); return ok;
  }
}
function summaryText(d) {
  const items = activeItems(); const lines = [`*Laporan Stok ${S.name}*`, fdate(d, 1), ''];
  const low = items.map(it => [it, status(it)]).filter(([, s]) => ['tipis', 'habis', 'minus'].includes(s.k));
  lines.push(`*Perlu belanja – stok saat ini (${low.length}):*`); low.forEach(([it, s]) => lines.push(`- ${it.name}: ${fmt(s.st)} ${it.unit} (${s.label})`)); if (!low.length) lines.push('- tidak ada');
  const ins = items.map(it => [it, R(it.id, d)]).filter(([, r]) => r.in);
  lines.push('', `*Barang masuk:*`); ins.forEach(([it, r]) => lines.push(`- ${it.name}: +${fmt(r.in)} ${it.unit}`)); if (!ins.length) lines.push('- tidak ada');
  const sp = items.map(it => [it, R(it.id, d)]).filter(([, r]) => r.sp || r.ev);
  if (sp.length) { lines.push('', '*Event / rusak:*'); sp.forEach(([it, r]) => lines.push(`- ${it.name}: ${[r.ev ? 'event ' + fmt(r.ev) : '', r.sp ? 'rusak ' + fmt(r.sp) : ''].filter(Boolean).join(', ')} ${it.unit}`)); }
  const iss = dayIssues(d).filter(x => x.t !== 'blue');
  if (iss.length) { lines.push('', '*Perlu dicek:*'); iss.forEach(x => lines.push(`- ${x.it.name}: ${x.msg}`)); }
  lines.push('', `Penjualan: ${fmt(salesTotal(d))} porsi · Status cek: ${CEK[(S.days[d] || {}).cek || '']}`);
  return lines.join('\n');
}

/* ================= TAB: LAINNYA ================= */
const IC = {
  box: '<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/></svg>',
  chef: '<svg viewBox="0 0 24 24"><path d="M6 14h12v6H6z"/><path d="M6 14a4 4 0 1 1 2-7.5A4 4 0 0 1 16 6.5 4 4 0 1 1 18 14"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/></svg>'
};
function vMore(v) {
  const m = cur.more;
  if (m === 'barang') return vBarang(v);
  if (m === 'resep') return vResep(v);
  if (m === 'backup') return vBackup(v);
  if (m === 'pasang') return vPasang(v);
  if (m === 'atur') return vAtur(v);
  const nav = (k, ic, t, s) => `<div class="nav-li" data-act="more" data-more="${k}"><div class="ic">${IC[ic]}</div><div><b>${t}</b><small>${s}</small></div><span class="chev">›</span></div>`;
  v.innerHTML = `<h2>Lainnya</h2><p class="sub">Pengaturan sistem stok</p>
  <div class="list">
    ${nav('barang', 'box', 'Daftar barang', `${activeItems().length} barang aktif · tambah, ubah, batas minimum`)}
    ${nav('resep', 'chef', 'Menu & resep', `${S.menus.filter(m => m.active).length} menu · pemakaian bahan per porsi`)}
    ${nav('backup', 'save', 'Backup & pindah HP', S.lastBackup ? 'Terakhir ' + fdate(iso(new Date(S.lastBackup))) : 'Belum pernah backup')}
    ${nav('pasang', 'phone', 'Pasang di layar HP', 'Supaya bisa dibuka tanpa internet')}
    ${nav('atur', 'gear', 'Pengaturan', 'Nama usaha, reset data')}
  </div>
  <p class="small muted" style="margin:14px 2px">Versi ${APP_VERSION} · Semua data tersimpan di HP ini, tidak dikirim ke mana pun.</p>`;
}
const backBtn = () => `<button class="back" data-act="more" data-more="">‹ Lainnya</button>`;
function vBarang(v) {
  let list = filterItems(S.items);
  v.innerHTML = `${backBtn()}<h2>Daftar barang</h2><p class="sub">Urutan mengikuti sheet UPDATE STOK.</p>
  <button class="btn pri block" data-act="newItem">+ Tambah barang baru</button>
  ${searchBox('Cari barang…')}${catChips()}
  <div class="list">${list.map(it => `<div class="li" data-act="editItem" data-id="${it.id}"><div class="grow"><div class="nm" style="${it.active ? '' : 'opacity:.5'}">${esc(it.name)}</div><div class="meta">${esc(it.unit || '-')} · ${CATS[it.cat]}${it.min ? ' · min ' + fmt(it.min) : ''}${it.active ? '' : ' · disembunyikan'}</div></div><span class="chev">›</span></div>`).join('') || '<div class="empty">Kosong</div>'}</div><div style="height:16px"></div>`;
}
function vResep(v) {
  v.innerHTML = `${backBtn()}<h2>Menu & resep</h2><p class="sub">Isi berapa bahan yang terpakai untuk <b>1 porsi</b>. Ini dipakai untuk mencocokkan penjualan dengan pemakaian dapur.</p>
  <button class="btn pri block" data-act="newMenu">+ Tambah menu</button>
  <div class="list" style="margin-top:10px">${S.menus.map(m => `<div class="li" data-act="editMenu" data-id="${m.id}"><div class="grow"><div class="nm" style="${m.active ? '' : 'opacity:.5'}">${esc(m.name)} ${m.check ? '<span class="badge b-gold">perlu dicek</span>' : ''}</div><div class="meta">${m.recipe.length ? m.recipe.map(r => `${fmt(r.qty)} ${esc((itemById(r.item) || {}).name || '?')}`).join(' · ') : 'Belum ada bahan'}${m.active ? '' : ' · disembunyikan'}</div></div><span class="chev">›</span></div>`).join('')}</div>
  <p class="small muted" style="margin:10px 2px">Resep awal diisi dari pola di sheet (mis. 1 porsi Ko/Po Yum = 1 bakmi, 2 udang, 3 bakso ikan, ½ telur). Yang bertanda “perlu dicek” masih perkiraan.</p><div style="height:16px"></div>`;
}
function menuSheet(m) {
  const isNew = !m; m = m || { id: '', name: '', active: true, recipe: [] };
  const opts = sel => S.items.filter(i => i.active || i.id === sel).map(i => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(i.name)} (${esc(i.unit)})</option>`).join('');
  const recRow = r => `<div class="rec"><select class="f" data-r="item"><option value="">– pilih bahan –</option>${opts(r.item)}</select><input class="f" data-r="qty" inputmode="decimal" value="${ival(r.qty)}" placeholder="Jml"><button class="ib" style="width:36px;height:42px;font-size:18px" data-act="delRec">×</button></div>`;
  openSheet(isNew ? 'Menu baru' : m.name, `<div id="menuForm" data-id="${m.id}">
    <label class="fl">Nama menu</label><input class="f" name="name" value="${esc(m.name)}">
    <label class="fl">Bahan per 1 porsi</label><div id="recs">${m.recipe.map(recRow).join('')}</div>
    <template id="recTpl">${recRow({ item: '', qty: '' })}</template>
    <button class="btn sm" style="margin-top:8px" data-act="addRec">+ Tambah bahan</button>
    ${isNew ? '' : `<label class="row" style="margin-top:14px;gap:8px"><input type="checkbox" name="active" ${m.active ? 'checked' : ''}> Tampilkan di daftar penjualan</label>`}
    <div style="display:grid;gap:8px;margin-top:14px"><button class="btn pri block" data-act="saveMenu">Simpan</button>
    ${isNew ? '' : `<button class="btn danger block" data-act="delMenu" data-id="${m.id}">Hapus menu</button>`}</div></div>`);
}
function vBackup(v) {
  const size = new Blob([localStorage.getItem(KEY) || '']).size;
  v.innerHTML = `${backBtn()}<h2>Backup & pindah HP</h2>
  <div class="card stack">
    <div class="kv"><span>Backup terakhir</span><b>${S.lastBackup ? fdate(iso(new Date(S.lastBackup))) : 'Belum pernah'}</b></div>
    <div class="kv"><span>Ukuran data</span><b>${fmt(size / 1024)} KB</b></div>
    <div class="kv"><span>Penyimpanan permanen</span><b id="persist">…</b></div>
  </div>
  <h3>Simpan cadangan</h3>
  <p class="sub">File backup (.json) tersimpan di folder Download HP. Kirim ke WhatsApp/Drive sendiri supaya aman.</p>
  <button class="btn pri block" data-act="backup">⬇︎ Unduh file backup</button>
  <h3>Pulihkan / pindah ke HP lain</h3>
  <p class="sub">Buka aplikasi ini di HP baru → pilih file backup. <b>Data di HP ini akan diganti</b> dengan isi file.</p>
  <button class="btn block" data-act="restore">⬆︎ Pilih file backup…</button><div style="height:16px"></div>`;
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => { const el = $('#persist'); if (el) el.textContent = p ? 'Aktif ✓' : 'Belum (pasang di layar HP)'; });
  else $('#persist').textContent = 'Tidak didukung';
}
let deferredPrompt = null;
function vPasang(v) {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  v.innerHTML = `${backBtn()}<h2>Pasang di layar HP</h2>
  ${standalone ? '<div class="banner" style="background:var(--green-soft);border-color:#C9D7BD">✓ Aplikasi sudah terpasang & berjalan sebagai aplikasi.</div>' : ''}
  ${deferredPrompt ? '<button class="btn pri block" style="margin-top:12px" data-act="install">Pasang sekarang</button>' : ''}
  <h3>Android (Chrome)</h3><div class="card small">1. Buka link aplikasi ini di <b>Chrome</b> (cukup sekali, perlu internet).<br>2. Ketuk menu <b>⋮</b> kanan atas → <b>Tambahkan ke layar utama</b> / <b>Instal aplikasi</b>.<br>3. Ikon “Stok KPT” muncul di layar HP. Setelah itu aplikasi bisa dibuka <b>tanpa data & tanpa WiFi</b>.</div>
  <h3>iPhone (Safari)</h3><div class="card small">1. Buka link di <b>Safari</b>.<br>2. Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas) → <b>Tambahkan ke Layar Utama</b>.<br>3. Buka dari ikon di layar utama.</div>
  <h3>Penting</h3><div class="card small">• Data tersimpan di HP masing-masing. Kalau 2 orang memakai 2 HP, datanya terpisah.<br>• Jangan hapus data situs/cache Chrome untuk aplikasi ini.<br>• Backup seminggu sekali lewat menu <b>Backup & pindah HP</b>.</div><div style="height:16px"></div>`;
}
function vAtur(v) {
  v.innerHTML = `${backBtn()}<h2>Pengaturan</h2>
  <div class="card"><label class="fl" style="margin-top:0">Nama usaha</label><div class="row"><input class="f" id="bizName" value="${esc(S.name)}"><button class="btn pri" data-act="saveBiz">Simpan</button></div>
  <label class="fl">Pencatatan dimulai</label><div class="muted">${fdate(S.start, 1)}</div></div>
  <h3>Zona bahaya</h3>
  <div class="card"><p class="small muted" style="margin-top:0">Menghapus semua catatan di HP ini dan kembali ke daftar barang & menu awal (stok kosong). Backup dulu sebelum melakukan ini.</p>
  <button class="btn danger block" data-act="reset">Hapus semua data</button></div><div style="height:16px"></div>`;
}

/* ---------- backup / restore ---------- */
function doBackup() {
  S.lastBackup = Date.now(); save(true);
  download(`backup-stok-kopothai-${today()}.json`, JSON.stringify(S), 'application/json');
  toast('File backup diunduh. Simpan/kirim ke tempat aman.'); render();
}
function doRestore(file) {
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const d = JSON.parse(fr.result);
      if (!d || !Array.isArray(d.items) || typeof d.days !== 'object' || !d.start) throw new Error('format');
      const n = Object.keys(d.days).length;
      if (!confirm(`File berisi ${d.items.length} barang dan ${n} hari catatan.\nGanti semua data di HP ini dengan isi file?`)) return;
      S = d; invalidate(); save(true); toast('Data berhasil dipulihkan'); render();
    } catch (e) { alert('File tidak bisa dibaca. Pastikan ini file backup dari aplikasi Stok KO PO THAI.'); }
  };
  fr.readAsText(file);
}

/* ---------- event handler ---------- */
document.addEventListener('click', async e => {
  const tb = e.target.closest('.tabs button'); if (tb) { setTab(tb.dataset.tab); return; }
  if (e.target.id === 'scrim') { closeSheet(); return; }
  const chip = e.target.closest('[data-cat]'); if (chip) { cur.cat = chip.dataset.cat; render(); return; }
  const md = e.target.closest('[data-mode]'); if (md) { cur.mode = md.dataset.mode; cur.filled = false; render(); return; }
  const ck = e.target.closest('[data-cek]'); if (ck) { const dy = dayRec(cur.date, true); dy.cek = ck.dataset.cek; $$('#cekSeg button').forEach(b => b.classList.toggle('on', b === ck)); save(); return; }
  const pr = e.target.closest('[data-preset]'); if (pr) {
    const p = pr.dataset.preset; let a, b;
    if (p === 'hari') a = b = today(); else if (p === '7') { b = today(); a = addDays(b, -6); } else if (p === 'bulan') [a, b] = monthRange(0); else [a, b] = monthRange(-1);
    cur.rep = { from: a, to: b, p }; render(); return;
  }
  const sc = e.target.closest('[data-sec]'); if (sc) { cur.repSec = sc.dataset.sec; render(); return; }
  const qt = e.target.closest('#qtype button'); if (qt) { $$('#qtype button').forEach(b => b.classList.toggle('on', b === qt)); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  switch (act) {
    case 'close': closeSheet(); break;
    case 'dprev': if (cur.date > S.start) { cur.date = addDays(cur.date, -1); invalidate(); render(); } break;
    case 'dnext': cur.date = addDays(cur.date, 1); invalidate(); render(); break;
    case 'go': if (el.dataset.more) cur.more = el.dataset.more; setTab(el.dataset.to); if (el.dataset.more) { cur.more = el.dataset.more; render(); } break;
    case 'ftipis': cur.cat = 'tipis'; render(); break;
    case 'goFisik': cur.mode = 'op'; setTab('input'); break;
    case 'filled': cur.filled = !cur.filled; render(); break;
    case 'item': itemSheet(id); break;
    case 'quick': {
      const n = num($('#qnum').value); if (!n) { toast('Isi jumlahnya dulu'); return; }
      const k = $('#qtype .on').dataset.q; const dy = dayRec(today(), true);
      const m = dy.mv[id] || (dy.mv[id] = { in: 0, use: 0, ev: 0, sp: 0 }); m[k] = rnd((+m[k] || 0) + n);
      invalidate(); save(true); toast(`${({ in: 'Masuk', use: 'Pakai', ev: 'Event', sp: 'Rusak' })[k]} ${fmt(n)} dicatat`); itemSheet(id); render(); break;
    }
    case 'newItem': openSheet('Barang baru', itemForm(null)); break;
    case 'editItem': openSheet(itemById(id).name, itemForm(itemById(id))); break;
    case 'saveItem': {
      const f = $('#itemForm'); const g = n => f.querySelector(`[name=${n}]`).value;
      const name = g('name').trim().toUpperCase(); if (!name) { toast('Nama barang wajib diisi'); return; }
      const eid = f.dataset.id;
      if (S.items.some(i => i.name === name && i.id !== eid)) { toast('Nama barang sudah ada'); return; }
      if (eid) { const it = itemById(eid); Object.assign(it, { name, unit: g('unit').trim().toUpperCase(), cat: +g('cat'), min: num(g('min')) }); }
      else {
        const nid = 'i' + (++S.seq); S.items.push({ id: nid, name, unit: g('unit').trim().toUpperCase(), cat: +g('cat'), min: num(g('min')), active: true }); S.open[nid] = 0;
        const st = f.querySelector('[name=start]').value.trim(); if (st !== '') { const t = today() < S.start ? S.start : today(); dayRec(t, true).op[nid] = num(st); }
      }
      invalidate(); save(true); closeSheet(); toast('Barang disimpan'); render(); break;
    }
    case 'toggleItem': { const it = itemById(id); it.active = !it.active; invalidate(); save(true); closeSheet(); toast(it.active ? 'Barang ditampilkan lagi' : 'Barang disembunyikan'); render(); break; }
    case 'delItem': if (confirm('Hapus barang ini?')) { S.items = S.items.filter(i => i.id !== id); delete S.open[id]; S.menus.forEach(m => m.recipe = m.recipe.filter(r => r.item !== id)); invalidate(); save(true); closeSheet(); render(); } break;
    case 'newMenu': menuSheet(null); break;
    case 'editMenu': menuSheet(S.menus.find(m => m.id === id)); break;
    case 'addRec': $('#recs').insertAdjacentHTML('beforeend', $('#recTpl').innerHTML); break;
    case 'delRec': el.closest('.rec').remove(); break;
    case 'saveMenu': {
      const f = $('#menuForm'); const name = f.querySelector('[name=name]').value.trim(); if (!name) { toast('Nama menu wajib diisi'); return; }
      const recipe = $$('#recs .rec').map(r => ({ item: r.querySelector('[data-r=item]').value, qty: num(r.querySelector('[data-r=qty]').value) })).filter(r => r.item && r.qty > 0);
      const mid = f.dataset.id; const act2 = f.querySelector('[name=active]');
      if (mid) Object.assign(S.menus.find(m => m.id === mid), { name, recipe, active: act2 ? act2.checked : true, check: false });
      else S.menus.push({ id: 'm' + (++S.seq), name, active: true, recipe });
      invalidate(); save(true); closeSheet(); toast('Menu disimpan'); render(); break;
    }
    case 'delMenu': {
      const used = Object.values(S.days).some(dy => dy.sales[id]);
      if (used) { if (confirm('Menu ini sudah punya data penjualan, jadi tidak dihapus tapi disembunyikan. Lanjut?')) { S.menus.find(m => m.id === id).active = false; save(true); closeSheet(); render(); } }
      else if (confirm('Hapus menu ini?')) { S.menus = S.menus.filter(m => m.id !== id); save(true); closeSheet(); render(); }
      break;
    }
    case 'more': cur.more = el.dataset.more || null; cur.q = ''; cur.cat = 'all'; render(); window.scrollTo(0, 0); break;
    case 'backup': doBackup(); break;
    case 'restore': $('#fileRestore').click(); break;
    case 'install': if (deferredPrompt) { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; render(); } break;
    case 'saveBiz': S.name = $('#bizName').value.trim() || 'KO PO THAI'; save(true); render(); toast('Disimpan'); break;
    case 'reset': if (prompt('Ketik HAPUS untuk menghapus semua data di HP ini') === 'HAPUS') { localStorage.removeItem(KEY); S = seedState(); invalidate(); save(true); cur.more = null; setTab('stok'); toast('Data direset'); } break;
    case 'sdec': case 'sinc': { const row = el.closest('.mi'); const inp = row.querySelector('input'); setSale(row.dataset.mid, num(inp.value) + (act === 'sinc' ? 1 : -1), row); break; }
    case 'csv': if (repCSV) { download(repCSV.name + '.csv', '﻿' + csvText(repCSV.rows), 'text/csv;charset=utf-8'); toast('File CSV diunduh (bisa dibuka di Excel / Google Sheet)'); } break;
    case 'share': {
      const d = cur.rep ? clampRange(cur.rep.from, cur.rep.to)[1] : today(); const t = summaryText(d);
      if (navigator.share) { try { await navigator.share({ text: t }); } catch (e2) { } }
      else if (await copyText(t)) toast('Ringkasan disalin. Tempel di WhatsApp.');
      break;
    }
    case 'gsheet': {
      const d = $('#gsDate').value; if (!d || d < S.start) { toast('Pilih tanggal'); return; }
      const rows = S.items.map(it => { const r = R(it.id, d); return [r.open, r.in, rnd(r.use + r.ev + r.sp), r.book].map(x => String(rnd(x)).replace('.', ',')).join('\t'); });
      if (await copyText(rows.join('\n'))) toast(`Data ${fshort(d)} disalin (${S.items.length} baris). Tempel di Google Sheet.`); else toast('Gagal menyalin');
      break;
    }
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { cur.q = t.value; const pos = t.selectionStart; if (cur.tab === 'input') renderInList(); else { render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); } return; }
  if (t.dataset.f) { onMvInput(t); return; }
  if (t.dataset.s) { setSale(t.closest('.mi').dataset.mid, t.value, null); return; }
  if (t.id === 'dayNote') { dayRec(cur.date, true).note = t.value; save(); return; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'dpick' && t.value) { cur.date = t.value < S.start ? S.start : t.value; invalidate(); render(); return; }
  if (t.id === 'rFrom' || t.id === 'rTo') { cur.rep = { from: $('#rFrom').value || S.start, to: $('#rTo').value || today(), p: '' }; render(); return; }
  if (t.id === 'fileRestore' && t.files[0]) { doRestore(t.files[0]); t.value = ''; }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input[data-f], input[data-s]')) {
    e.preventDefault();
    const all = $$('input[data-f], input[data-s]'); const i = all.indexOf(e.target);
    if (all[i + 1]) all[i + 1].focus(); else e.target.blur();
  }
});
document.addEventListener('focusin', e => { if (e.target.matches('input[data-f], input[data-s], #qnum')) setTimeout(() => e.target.select && e.target.select(), 0); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; });
window.addEventListener('pagehide', () => { if (saveTimer) save(true); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && saveTimer) save(true); });
function updateNet() { const p = $('#netpill'); p.innerHTML = navigator.onLine ? '<i></i>Bisa offline' : '<i style="background:#F2C14E"></i>Mode offline'; }
window.addEventListener('online', updateNet); window.addEventListener('offline', updateNet);

/* ---------- mulai ---------- */
S = load();
if (!S) { S = seedState(); save(true); }
if (cur.date < S.start) cur.date = S.start;
updateNet();
setTab('stok');
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(console.warn);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
