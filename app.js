'use strict';
/* ==========================================================
   Stok KO PO THAI — aplikasi stok dapur untuk tim
   • Data bersama: tersinkron lewat Google Sheet (Apps Script)
   • Tetap jalan tanpa internet: perubahan disimpan di HP dan
     dikirim otomatis begitu ada sinyal.
   ========================================================== */
const APP_VERSION = '3.3.0';
const API = window.KPT_API || '';
const KEY = 'kpt-stok-v2', META = 'kpt-meta-v2';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const CATS = ['Protein & Frozen', 'Saus & Bumbu', 'Sayur & Rempah', 'Bahan Kering', 'Dessert & Minuman', 'Lainnya'];
const UNITS = ['PCS', 'PACK', 'GR', 'KG', 'LTR', 'BTL', 'BOTOL', 'IKAT', 'KOTAK'];
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAYS_S = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const CEK = { '': 'Belum dicek', 'Sesuai': 'Sesuai', 'Janggal/Rancu': 'Janggal' };
const FLD = { in: 'Masuk', use: 'Keluar', ev: 'Event', sp: 'Rusak', aw: 'Stok awal' };

/* ---------- utilitas ---------- */
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());
const fdate = (s, long) => { const d = pd(s); return (long ? DAYS : DAYS_S)[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
const fshort = s => { const d = pd(s); return d.getDate() + ' ' + MON[d.getMonth()]; };
const ftime = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0'); };
const fwhen = t => { const d = new Date(t); const s = iso(d); return (s === today() ? 'Hari ini' : s === addDays(today(), -1) ? 'Kemarin' : fshort(s)) + ' ' + ftime(t); };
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
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- data lokal ---------- */
let S = null, M = null;
const emptyState = () => ({ v: 2, name: 'KO PO THAI', start: today(), cfgStart: null, items: [], open: {}, menus: [], days: {}, alias: {} });
const emptyMeta = () => ({ cursor: 0, pending: {}, ts: {}, user: '', tok: '', me: null, dev: uid('d'), lastSync: 0, err: '', log: [], by: {} });
function load() {
  try { S = JSON.parse(localStorage.getItem(KEY)) || emptyState(); } catch (e) { S = emptyState(); }
  try { M = Object.assign(emptyMeta(), JSON.parse(localStorage.getItem(META)) || {}); } catch (e) { M = emptyMeta(); }
  if (!S.alias) S.alias = {};
  if (!M.by) M.by = {};
}
/* ---------- akun & peran ----------
   admin (Owner/Admin): semua menu · staff (Karyawan): hanya Catat hari ini & kemarin.
   Aturan sebenarnya dijaga server; app hanya menyesuaikan tampilan. */
const isStaff = () => !!(API && M.me && M.me.role === 'staff');
const ROLE = { admin: 'Owner/Admin', staff: 'Karyawan' };
function applyRole() { document.body.classList.toggle('staff', isStaff()); }
// Hapus data tim di HP ini (dipakai saat ganti akun/peran, atau ada isian yang ditolak server).
function resetData() { S = emptyState(); M.cursor = 0; M.ts = {}; M.log = []; M.by = {}; invalidate(); }
const BY_KEEP = /^(mv|op|note|done|cek|rev):/;
let saveTimer = null, wiped = false;
function save(now) {
  clearTimeout(saveTimer);
  if (wiped) return; // sudah keluar: jangan tulis ulang data lama
  const doit = () => {
    try { localStorage.setItem(KEY, JSON.stringify(S)); localStorage.setItem(META, JSON.stringify(M)); }
    catch (e) { toast('Memori HP penuh, data gagal disimpan.'); console.error(e); }
  };
  if (now) doit(); else saveTimer = setTimeout(doit, 300);
}
function dayRec(d, create) {
  let dy = S.days[d];
  if (!dy && create) dy = S.days[d] = { mv: {}, op: {}, sales: {}, cek: '', note: '', snote: '', done: {} };
  return dy;
}
function fixStart() {
  const ks = Object.keys(S.days).sort();
  S.start = S.cfgStart || ks[0] || today();
}

/* ---------- operasi data (setiap perubahan = 1 kunci) ----------
   item:ID  menu:ID  open:ID  mv:TGL:ID:in|use|ev|sp  op:TGL:ID
   sale:TGL:MENU  cek:TGL  note:TGL  snote:TGL  cfg:name|start      */
function applyOp(k, v) {
  const p = String(k).split(':'), t = p[0];
  if (t === 'item' || t === 'menu') {
    const arr = t === 'item' ? S.items : S.menus; const id = p[1];
    const i = arr.findIndex(x => x.id === id);
    if (v == null) { if (i >= 0) arr.splice(i, 1); }
    else { const o = Object.assign({}, v, { id }); if (i >= 0) arr[i] = o; else arr.push(o); }
  } else if (t === 'open') { if (v == null) delete S.open[p[1]]; else S.open[p[1]] = +v || 0; }
  else if (t === 'mv') {
    const dy = dayRec(p[1], true); const id = p[2], f = p[3];
    (dy.ck || (dy.ck = {}))[id] = 1;
    const m = dy.mv[id] || (dy.mv[id] = { in: 0, use: 0, ev: 0, sp: 0 });
    m[f] = +v || 0;
    if (!m.in && !m.use && !m.ev && !m.sp) delete dy.mv[id];
  } else if (t === 'op') { const dy = dayRec(p[1], true); if (v == null || v === '') delete dy.op[p[2]]; else dy.op[p[2]] = +v; }
  else if (t === 'sale') { const dy = dayRec(p[1], true); if (+v) dy.sales[p[2]] = +v; else delete dy.sales[p[2]]; }
  else if (t === 'cek') dayRec(p[1], true).cek = v || '';
  else if (t === 'note') dayRec(p[1], true).note = v || '';
  else if (t === 'snote') dayRec(p[1], true).snote = v || '';
  else if (t === 'done') { const dy = dayRec(p[1], true); dy.done = dy.done || {}; if (v) dy.done[p[2]] = v; else delete dy.done[p[2]]; }
  else if (t === 'rev') { const dy = dayRec(p[1], true); dy.rev = dy.rev || {}; if (v) dy.rev[p[2]] = v; else delete dy.rev[p[2]]; }
  else if (t === 'alias') { const k = p.slice(1).join(':'); if (v) S.alias[k] = v; else delete S.alias[k]; }
  else if (t === 'cfg') { if (p[1] === 'name') S.name = v || 'KO PO THAI'; if (p[1] === 'start') S.cfgStart = v || null; }
}
function setMany(list) {
  const t = Date.now();
  for (const [k, v0] of list) {
    const v = v0 === undefined ? null : v0;
    M.ts[k] = t; applyOp(k, v);
    M.pending[k] = { k, v, t, by: M.user, d: M.dev };
    if (BY_KEEP.test(k)) M.by[k] = [M.user, t];
  }
  fixStart(); invalidate(); save(); setNet(); scheduleSync(1500);
}
const set = (k, v) => setMany([[k, v]]);
const itemVal = it => ({ name: it.name, unit: it.unit, cat: +it.cat || 0, min: +it.min || 0, active: it.active !== false });
const menuVal = m => Object.assign({ name: m.name, active: m.active !== false, check: !!m.check, recipe: m.recipe }, m.add ? { add: true } : {});

/* ---------- sinkronisasi ---------- */
let syncing = false, syncTimer = null;
function scheduleSync(ms) { clearTimeout(syncTimer); syncTimer = setTimeout(sync, ms); }
async function api(body) {
  const r = await fetch(API, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const WHY = { izin: 'tidak punya izin', tanggal: 'hanya boleh mengisi hari ini & kemarin', kunci: 'tanggal sudah dicek & dikunci owner', selesai: 'laporan tanggal itu sudah ditandai selesai (ajukan revisi ke owner)', nilai: 'angka tidak valid' };
// Panggilan server dengan token akun. Sesi tidak berlaku → kembali ke layar masuk.
async function call(action, extra) {
  const res = await api(Object.assign({ action, tok: M.tok }, extra || {}));
  if (!res.ok && (res.err === 'auth' || res.err === 'pin')) sessionEnded();
  return res;
}
function sessionEnded() {
  if (!M.tok) return;
  M.tok = ''; save(true);
  showLogin('Sesi kamu sudah berakhir (PIN diganti atau akun dinonaktifkan). Masuk lagi dengan PIN terbaru.');
}
function setMe(me) {
  const prev = M.me; M.me = me; M.user = me.name;
  applyRole();
  if (prev && prev.role !== me.role) { resetData(); if (isStaff() && !['input', 'more'].includes(cur.tab)) cur.tab = 'input'; return true; }
  return false;
}
async function sync(opts = {}) {
  if (syncing || !API || !M.tok) return false;
  if (!navigator.onLine) { setNet(); return false; }
  syncing = true; setNet();
  let changed = false, ok = false;
  try {
    for (let guard = 0; guard < 30; guard++) {
      const ops = Object.values(M.pending);
      const res = await api({ action: 'sync', tok: M.tok, since: M.cursor, ops });
      if (!res.ok) {
        if (res.err === 'auth' || res.err === 'pin') sessionEnded();
        throw new Error(res.err || 'gagal');
      }
      for (const o of ops) { const c = M.pending[o.k]; if (c && c.t === o.t) delete M.pending[o.k]; }
      let redo = res.me ? setMe(res.me) : false;
      if (res.rej && res.rej.length) {
        // Isian ditolak server: data di HP dimuat ulang supaya sama persis dengan server.
        const w = [...new Set(res.rej.map(r => WHY[r.why] || r.why))].join(', ');
        toast(`${res.rej.length} isian ditolak: ${w}.`);
        resetData(); redo = true;
      }
      if (redo) { changed = true; continue; }
      for (const o of res.ops) {
        if (BY_KEEP.test(o.k)) M.by[o.k] = [o.by, o.t];
        M.log.push({ k: o.k, v: o.v, t: o.t, by: o.by });
        if ((M.ts[o.k] || 0) > o.t) continue;
        M.ts[o.k] = o.t; applyOp(o.k, o.v); changed = true;
      }
      if (M.log.length > 400) M.log = M.log.slice(-400);
      M.cursor = res.rev;
      if (opts.progress) opts.progress(M.cursor);
      if (!res.more && !Object.keys(M.pending).length) break;
    }
    M.lastSync = Date.now(); M.err = ''; ok = true;
  } catch (e) { M.err = String(e.message || e); console.warn('sync', e); }
  finally {
    syncing = false;
    if (changed) { fixStart(); invalidate(); softRender(); }
    save(true); setNet();
    if (Object.keys(M.pending).length) scheduleSync(ok ? 1500 : 20000);
  }
  return ok;
}
function setNet() {
  const p = $('#netpill'); if (!p) return;
  const n = Object.keys(M.pending).length;
  let cls = 'ok', txt;
  if (!API) { cls = 'warn'; txt = 'Mode lokal'; }
  else if (syncing) { cls = 'busy'; txt = 'Menyinkronkan…'; }
  else if (!navigator.onLine) { cls = 'warn'; txt = n ? `Offline · ${n} antre` : 'Offline'; }
  else if (M.err) { cls = 'err'; txt = n ? `${n} belum terkirim` : 'Gagal sinkron'; }
  else if (n) { cls = 'busy'; txt = `${n} belum terkirim`; }
  else txt = M.lastSync ? 'Tersinkron ' + ftime(M.lastSync) : 'Belum sinkron';
  p.className = 'netpill ' + cls; p.innerHTML = `<i></i>${txt}`;
  if (cur && cur.tab === 'input' && isStaff()) renderStDone();
}

/* ---------- mesin hitung stok ----------
   awal = sisa kemarin · sisa buku = awal + masuk − keluar − rusak − event
   sisa = hitung fisik akhir hari (kalau ada) · koreksi = fisik − sisa buku */
let L = null;
const invalidate = () => { L = null; };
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
      const r = { open: prev, ph: hasPh ? +ph : null, in: m ? +m.in || 0 : 0, use: m ? +m.use || 0 : 0, ev: m ? +m.ev || 0 : 0, sp: m ? +m.sp || 0 : 0 };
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
const ZERO = { book: 0, ph: null, open: 0, adj: 0, in: 0, use: 0, ev: 0, sp: 0, close: 0 };
function R(id, d) { const l = ledger(); const i = l.idx[d]; return (i == null || !l.by[id]) ? ZERO : l.by[id][i]; }
const stockNow = id => R(id, today() < S.start ? S.start : today()).close;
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
  const rows = ledger().by[id]; if (!rows) return false;
  for (let i = rows.length - 1; i >= 0 && i > rows.length - 31; i--) { const r = rows[i]; if (r.in || r.use || r.ev || r.sp) return true; }
  return false;
}
function status(it) {
  const st = stockNow(it.id), avg = avgUse(it.id);
  const days = avg > 0 ? st / avg : null;
  if (st < 0) return { k: 'minus', label: 'Minus', cls: 'b-red', st, avg, days };
  if (st <= 0) return (it.min > 0 || avg > 0 || recentActivity(it.id)) ? { k: 'habis', label: 'Habis', cls: 'b-red', st, avg, days } : { k: 'kosong', label: 'Kosong', cls: 'b-grey', st, avg, days };
  if ((it.min > 0 && st <= it.min) || (days != null && days < 2)) return { k: 'tipis', label: 'Menipis', cls: 'b-gold', st, avg, days };
  return { k: 'aman', label: 'Aman', cls: 'b-ok', st, avg, days };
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
// Porsi utama (sama seperti total BON KASIR). Menu additional dihitung terpisah.
const isAdd = id => { const m = menuById(id); return !!(m && m.add); };
const salesTotal = d => { const dy = S.days[d]; return dy ? Object.entries(dy.sales).reduce((a, [k, q]) => a + (isAdd(k) ? 0 : +q || 0), 0) : 0; };
const addTotal = d => { const dy = S.days[d]; return dy ? Object.entries(dy.sales).reduce((a, [k, q]) => a + (isAdd(k) ? +q || 0 : 0), 0) : 0; };
function recipeItemIds() { const s = new Set(); S.menus.forEach(m => m.active !== false && m.recipe.forEach(r => s.add(r.item))); return s; }
const itemById = id => S.items.find(i => i.id === id);
const menuById = id => S.menus.find(m => m.id === id);
const activeItems = () => S.items.filter(i => i.active !== false);
function hasHistory(id) {
  if (+S.open[id]) return true;
  return Object.values(S.days).some(dy => dy.mv[id] || dy.op[id] != null);
}
function dayIssues(d) {
  const out = []; const dy = S.days[d];
  for (const it of activeItems()) {
    const r = R(it.id, d);
    if (r.book < 0) out.push({ t: 'red', it, msg: `Sisa minus (${fmt(r.book)} ${it.unit}). Ada barang masuk yang belum dicatat?` });
    if (r.adj) out.push({ t: 'blue', it, msg: `Hitung fisik ${fmt(r.close)}, sisa di buku ${fmt(r.book)} → selisih ${fsign(r.adj)} ${it.unit}.` });
  }
  if (dy && salesTotal(d) > 0) {
    const nd = need(d);
    for (const id of Object.keys(nd)) {
      const it = itemById(id); if (!it) continue;
      // Selisih = seharusnya − keluar. Plus = kelebihan (keluar lebih sedikit), minus = boros.
      const u = R(id, d).use, sel = rnd(nd[id] - u);
      if (Math.abs(sel) >= 0.01) out.push({ t: sel < 0 ? 'red' : 'gold', it, msg: sel < 0 ? `Keluar ${fmt(u)}, seharusnya ${fmt(nd[id])} → selisih ${fsign(sel)} ${it.unit} (boros).` : `Keluar ${fmt(u)}, seharusnya ${fmt(nd[id])} → selisih ${fsign(sel)} ${it.unit} (kelebihan, keluar lebih sedikit dari seharusnya).` });
    }
  }
  return out;
}

/* ---------- UI ---------- */
let cur = { tab: 'stok', date: today(), mode: 'mv', q: '', cat: 'all', filled: false, more: null, rep: null, repSec: 'ring' };
let pendingRender = false;
function setTab(t) {
  if (isStaff() && !['input', 'more'].includes(t)) t = 'input';
  cur.tab = t; cur.q = ''; cur.cat = 'all'; if (t !== 'more') cur.more = null;
  $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  render(); window.scrollTo(0, 0);
}
function render() {
  pendingRender = false;
  $('#bizname').textContent = S.name || 'KO PO THAI';
  if (isStaff() && !['input', 'more'].includes(cur.tab)) cur.tab = 'input';
  ({ stok: vStok, input: isStaff() ? vInputStaff : vInput, jual: vJual, lap: vLap, more: vMore })[cur.tab]($('#view'));
}
function softRender() {
  const a = document.activeElement;
  if ($('#sheet').classList.contains('on') || (a && a.matches('input,textarea,select') && a.closest('#view'))) pendingRender = true;
  else render();
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2400); }
function openSheet(title, html) { $('#sheetTitle').textContent = title; $('#sheetBody').innerHTML = html; $('#scrim').classList.add('on'); $('#sheet').classList.add('on'); }
function closeSheet() { $('#scrim').classList.remove('on'); $('#sheet').classList.remove('on'); if (pendingRender) setTimeout(render, 260); }

const ICON_SEARCH = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
function dateBar() {
  return `<div class="datebar"><button class="ib" data-act="dprev" aria-label="Hari sebelumnya">‹</button>
  <label class="dlabel"><span>${fdate(cur.date, 1)}</span>${cur.date === today() ? '<em>Hari ini</em>' : ''}<input type="date" id="dpick" value="${cur.date}" min="${S.start}"></label>
  <button class="ib" data-act="dnext" aria-label="Hari berikutnya">›</button></div>`;
}
function catChips(extra = '') {
  const c = cur.cat;
  return `<div class="chips"><button class="chip ${c === 'all' ? 'on' : ''}" data-cat="all">Semua</button>${extra}${CATS.map((n, i) => S.items.some(it => +it.cat === i && it.active !== false) ? `<button class="chip ${c === String(i) ? 'on' : ''}" data-cat="${i}">${n}</button>` : '').join('')}</div>`;
}
const searchBox = ph => `<div class="search">${ICON_SEARCH}<input class="f" id="q" type="search" placeholder="${ph}" value="${esc(cur.q)}" autocomplete="off"></div>`;
function filterItems(list) {
  const q = cur.q.trim().toUpperCase();
  return list.filter(it => (!q || it.name.toUpperCase().includes(q)) && (cur.cat === 'all' || cur.cat === 'tipis' || String(it.cat) === cur.cat));
}
const emptyData = () => `<div class="card empty"><b>Belum ada data.</b><br>${M.tok ? 'Menunggu data dari server… pastikan HP tersambung internet, lalu ketuk status sinkron di kanan atas.' : ''}</div>`;

/* ================= STOK ================= */
function vStok(v) {
  const items = activeItems();
  if (!items.length) { v.innerHTML = `<div class="pagehead"><h2>Stok Dapur</h2></div>${emptyData()}`; return; }
  const sts = new Map(items.map(it => [it.id, status(it)]));
  const low = items.filter(it => ['tipis', 'habis', 'minus'].includes(sts.get(it.id).k));
  const nHabis = items.filter(it => ['habis', 'minus'].includes(sts.get(it.id).k)).length;
  const t = today(); const dy = S.days[t];
  const nToday = dy ? Object.keys(dy.mv).length : 0;
  const cek = dy ? (dy.cek || '') : '';
  let list = filterItems(items);
  if (cur.cat === 'tipis') list = list.filter(it => low.includes(it));
  v.innerHTML = `
  <div class="pagehead"><div><p class="eyebrow">${fdate(t, 1)}</p><h2>Stok Dapur</h2></div><span class="muted small">${items.length} barang</span></div>
  <button class="hero" data-act="ftipis">
    <div class="hero-top"><span class="hero-k">Perlu belanja</span><span class="hero-s">${nHabis} habis · ${low.length - nHabis} menipis</span></div>
    <b>${low.length}</b>
    <div class="hero-list">${low.slice(0, 4).map(it => `<span>${esc(it.name)}</span>`).join('') || '<span>Semua stok aman</span>'}${low.length > 4 ? `<span>+${low.length - 4} lainnya</span>` : ''}</div>
  </button>
  <div class="stats">
    <button class="stat" data-act="go" data-to="input"><b>${nToday}</b><span>Barang dicatat hari ini</span></button>
    <button class="stat" data-act="go" data-to="input"><b class="sm ${cek === 'Sesuai' ? 'okc' : cek ? 'redc' : ''}">${CEK[cek]}</b><span>Status cek hari ini</span></button>
  </div>
  ${searchBox('Cari barang…')}
  ${catChips(`<button class="chip ${cur.cat === 'tipis' ? 'on' : ''}" data-cat="tipis">Perlu belanja</button>`)}
  <div class="list" id="stokList">${list.length ? list.map(it => {
    const s = sts.get(it.id); const r = R(it.id, t < S.start ? S.start : t);
    const out = r.use + r.ev + r.sp;
    const todayTxt = (r.in || out) ? `Hari ini ${r.in ? '+' + fmt(r.in) : ''}${r.in && out ? ' · ' : ''}${out ? '−' + fmt(out) : ''}` : CATS[it.cat] || '';
    const est = s.days != null && s.st > 0 ? `±${s.days < 1 ? '<1' : Math.floor(s.days)} hari` : '';
    const pct = s.days == null ? (s.st > 0 ? 100 : 0) : Math.max(4, Math.min(100, s.days / 10 * 100));
    return `<div class="li" data-act="item" data-id="${it.id}"><span class="dot ${s.k}"></span><div class="grow"><div class="nm">${esc(it.name)}</div><div class="meta">${todayTxt}${est ? ' · ' + est : ''}</div>
      <div class="bar"><i class="${s.k}" style="width:${s.k === 'kosong' ? 0 : pct}%"></i></div></div>
      <div class="qty"><b class="${s.st < 0 ? 'neg' : ''}">${fmt(s.st)}</b><small>${esc(it.unit || '-')}</small>${['aman', 'kosong'].includes(s.k) ? '' : `<span class="badge ${s.cls}">${s.label}</span>`}</div></div>`;
  }).join('') : '<div class="empty">Tidak ada barang yang cocok.</div>'}</div>
  <p class="foot">“± hari” = perkiraan dari rata-rata pemakaian 14 hari. Batas minimum bisa diatur per barang.</p>`;
}
function itemSheet(id) {
  const it = itemById(id); if (!it) return;
  const s = status(it); const l = ledger();
  const ti = l.idx[cur.tab === 'input' ? cur.date : today()] ?? l.dates.length - 1;
  const rows = []; for (let i = ti; i >= 0 && i > ti - 14; i--) rows.push([l.dates[i], l.by[id][i]]);
  openSheet(it.name, `
    <div class="row"><div class="grow"><div class="eyebrow">Stok sekarang</div><div class="bignum ${s.st < 0 ? 'neg' : ''}">${fmt(s.st)} <span>${esc(it.unit)}</span></div></div>
    <div class="right"><span class="badge ${s.cls}">${s.label}</span><div class="small muted" style="margin-top:6px">Rata² keluar ${fmt(s.avg)}/hari</div></div></div>
    <h3>Catat cepat · ${fshort(today())}</h3>
    <div class="seg" id="qtype"><button class="on" data-q="in">Masuk</button><button data-q="use">Keluar</button><button data-q="sp">Rusak</button><button data-q="ev">Event</button></div>
    <div class="row"><input class="f" id="qnum" inputmode="decimal" placeholder="Jumlah (${esc(it.unit)})"><button class="btn pri" data-act="quick" data-id="${id}">Tambah</button></div>
    <h3>Riwayat 14 hari</h3>
    <div class="tbl-wrap"><table class="t"><thead><tr><th>Tanggal</th><th>Awal</th><th>Masuk</th><th>Keluar</th><th>Rusak/Ev</th><th>Sisa</th></tr></thead><tbody>
    ${rows.map(([d, r]) => `<tr><td>${DAYS_S[pd(d).getDay()]} ${fshort(d)}</td><td>${fmt(r.open)}</td><td class="${r.in ? 'pos' : 'z'}">${r.in ? '+' + fmt(r.in) : '–'}</td><td class="${r.use ? '' : 'z'}">${r.use ? '−' + fmt(r.use) : '–'}</td><td class="${(r.ev + r.sp) ? 'neg' : 'z'}">${(r.ev + r.sp) ? '−' + fmt(r.ev + r.sp) : '–'}</td><td>${r.adj ? `<span class="badge b-blue">${fsign(r.adj)}</span> ` : ''}<b class="${r.close < 0 ? 'neg' : ''}">${fmt(r.close)}</b></td></tr>`).join('')}
    </tbody></table></div>${rows.some(([, r]) => r.adj) ? '<p class="small muted">Angka biru = koreksi dari hitung fisik.</p>' : ''}
    <h3>Pengaturan barang</h3>${itemForm(it)}`);
}
function itemForm(it) {
  const isNew = !it; it = it || { name: '', unit: 'PCS', cat: 0, min: 0, active: true };
  return `<div id="itemForm" data-id="${isNew ? '' : it.id}">
    <label class="fl">Nama barang</label><input class="f" name="name" value="${esc(it.name)}" placeholder="mis. DAUN KEMANGI">
    <div class="row"><div class="grow"><label class="fl">Satuan</label><input class="f" name="unit" list="units" value="${esc(it.unit)}"></div>
    <div class="grow"><label class="fl">Batas minimum</label><input class="f" name="min" inputmode="decimal" value="${ival(it.min)}" placeholder="0 = otomatis"></div></div>
    <datalist id="units">${UNITS.map(u => `<option value="${u}">`).join('')}</datalist>
    <label class="fl">Kategori</label><select class="f" name="cat">${CATS.map((c, i) => `<option value="${i}" ${+it.cat === i ? 'selected' : ''}>${c}</option>`).join('')}</select>
    ${isNew ? `<label class="fl">Stok saat ini (opsional)</label><input class="f" name="start" inputmode="decimal" placeholder="0">` : ''}
    <div class="btns"><button class="btn pri block" data-act="saveItem">${isNew ? 'Tambah barang' : 'Simpan perubahan'}</button>
      ${isNew ? '' : (hasHistory(it.id) ? `<button class="btn ghost block" data-act="toggleItem" data-id="${it.id}">${it.active !== false ? 'Sembunyikan (tidak dipakai lagi)' : 'Tampilkan lagi'}</button>` : `<button class="btn danger block" data-act="delItem" data-id="${it.id}">Hapus barang</button>`)}
    </div></div>`;
}

/* ================= CATAT ================= */
/* Stok awal hari ini = sisa akhir kemarin. Mengubahnya = mencatat hitung fisik akhir kemarin
   (atau stok pembukaan kalau ini hari pertama). Dikosongkan = kembali ke hitungan otomatis. */
function awalFixed(id, d) {
  if (d <= S.start) return S.open[id] != null && S.open[id] !== 0;
  const py = S.days[addDays(d, -1)]; return !!(py && py.op[id] != null);
}
function setAwal(id, d, raw) {
  const empty = String(raw).trim() === '', v = num(raw);
  if (d <= S.start) { set(`open:${id}`, empty ? 0 : v); return; }
  const prev = addDays(d, -1), py = S.days[prev], has = !!(py && py.op[id] != null);
  const book = R(id, prev).book;
  if (empty || Math.abs(v - book) < 1e-9) { if (has) set(`op:${prev}:${id}`, null); }
  else set(`op:${prev}:${id}`, v);
}
function vInput(v) {
  if (!S.items.length) { v.innerHTML = `<div class="pagehead"><h2>Catat</h2></div>${emptyData()}`; return; }
  const dy = dayRec(cur.date) || { cek: '', note: '' };
  v.innerHTML = `
  ${dateBar()}
  ${revCard()}
  <div class="seg"><button data-mode="mv" class="${cur.mode === 'mv' ? 'on' : ''}">Masuk & Keluar</button><button data-mode="op" class="${cur.mode === 'op' ? 'on' : ''}">Hitung Fisik</button></div>
  ${cur.mode === 'mv' && SCAN_BUKU ? `<button class="btn gold block scanbtn" data-act="buku"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>Isi dari foto buku stok</button>` : ''}
  <p class="hint">${cur.mode === 'mv' ? 'Isi angka dari buku dapur. <b>Stok awal</b> otomatis dari sisa kemarin (boleh diubah kalau beda). <b>Sisa</b> langsung terhitung & terkirim ke tim.' : 'Isi hasil hitung barang di akhir hari (sisa nyata). Kosongkan kalau tidak dihitung.'}</p>
  ${searchBox('Cari barang…')}
  ${catChips(`<button class="chip ${cur.filled ? 'on' : ''}" data-act="filled">Yang terisi</button>`)}
  <div class="stack" id="inList"></div>
  <h3>Pemeriksaan otomatis</h3>
  <div class="card" id="issues"></div>
  <h3>Status cek & catatan</h3>
  <div class="card">
    ${doneLine(cur.date)}
    <p class="small muted" style="margin:0 0 6px">Tanggal terkunci untuk karyawan begitu diberi status <b>Sesuai</b>/<b>Janggal</b> atau ditandai selesai oleh karyawan. Owner tetap bisa mengubah semuanya.</p>
    ${API && dayLock(cur.date) ? '<button class="btn sm" style="margin-bottom:8px" data-act="unlockDay">Buka lagi untuk karyawan</button>' : ''}
    <div class="seg" id="cekSeg" style="margin-top:0">${Object.entries(CEK).map(([k, n]) => `<button data-cek="${k}" class="${(dy.cek || '') === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <textarea class="f" id="dayNote" rows="4" placeholder="Catatan: event, barang rusak, salah tulis di buku, dll.">${esc(dy.note || '')}</textarea>
  </div>

  <div style="height:16px"></div>`;
  renderInList(); renderIssues();
}
function renderInList() {
  const box = $('#inList'); if (!box) return;
  if (isStaff()) return renderStaffList(box);
  const dy = dayRec(cur.date);
  let list = filterItems(activeItems());
  if (cur.filled) list = list.filter(it => dy && (cur.mode === 'mv' ? dy.mv[it.id] : dy.op[it.id] != null));
  if (!list.length) { box.innerHTML = '<div class="card empty">Tidak ada barang.</div>'; return; }
  box.innerHTML = list.map(it => {
    const r = R(it.id, cur.date);
    if (cur.mode === 'mv') {
      const m = (dy && dy.mv[it.id]) || {};
      const f = (k, lb) => `<label class="${k}"><span>${lb}</span><input data-f="${k}" inputmode="decimal" enterkeyhint="next" value="${ival(m[k])}" placeholder="0"></label>`;
      const awFix = awalFixed(it.id, cur.date);
      return `<div class="card it ${dy && dy.mv[it.id] ? 'filled' : ''}" data-id="${it.id}"><div class="it-h"><div class="nm">${esc(it.name)}<small>${esc(it.unit)}</small>${whoTag(cur.date, it.id)}</div>
        <div class="flow"><span class="sisa">Sisa <b class="${r.book < 0 ? 'neg' : ''}">${fmt(r.book)}</b></span></div></div>
        <div class="g5"><label class="aw ${awFix ? 'fix' : ''}"><span>Stok awal</span><input data-f="aw" inputmode="decimal" enterkeyhint="next" value="${String(rnd(r.open)).replace('.', ',')}"></label>${f('in', 'Masuk')}${f('use', 'Keluar')}${f('sp', 'Rusak')}${f('ev', 'Event')}</div></div>`;
    }
    const ph = dy && dy.op[it.id] != null ? dy.op[it.id] : '';
    return `<div class="card it ${ph !== '' ? 'filled' : ''}" data-id="${it.id}"><div class="it-h"><div class="nm">${esc(it.name)}<small>${esc(it.unit)}</small>${whoTag(cur.date, it.id, 'op')}</div></div>
      <div class="op"><div class="bx">Sisa buku<b>${fmt(r.book)}</b></div>
      <label><span class="lb">Hitung fisik</span><input data-f="ph" inputmode="decimal" enterkeyhint="next" value="${ph === '' ? '' : String(ph).replace('.', ',')}" placeholder="–"></label>
      <div class="bx right">Selisih<b class="sel ${r.adj > 0 ? 'pos' : r.adj < 0 ? 'neg' : ''}">${ph === '' ? '–' : fsign(r.adj)}</b></div></div></div>`;
  }).join('');
}
function whoFilled(d, id, only) {
  let best = null;
  const ks = only === 'op' ? [`op:${d}:${id}`] : ['in', 'use', 'ev', 'sp'].map(f => `mv:${d}:${id}:${f}`);
  for (const k of ks) { const b = M.by[k]; if (b && (!best || b[1] > best[1])) best = b; }
  return best;
}
const whoTag = (d, id, only) => { const b = API && whoFilled(d, id, only); return b ? `<em class="who">✎ ${esc(b[0])} ${ftime(b[1])}</em>` : ''; };
function doneLine(d) {
  const dy = dayRec(d); const ds = dy && dy.done ? Object.entries(dy.done) : [];
  if (!ds.length) return '';
  const { todo, of } = ckList(d);
  return `<div class="banner ok" style="margin:0 0 10px;display:block">✓ Laporan ditandai selesai oleh ${ds.map(([u, t]) => `<b>${esc((M.by[`done:${d}:${u}`] || [u])[0])}</b> ${ftime(t)}`).join(', ')} · ${of - todo.length}/${of} barang dicek</div>`;
}
function updateCard(card) {
  const id = card.dataset.id; const r = R(id, cur.date); const dy = dayRec(cur.date);
  if (card.classList.contains('st')) {
    const ck = isCk(cur.date, id); card.classList.toggle('filled', ck); card.classList.toggle('todo', !ck);
    const b = card.querySelector('.sisa b'); b.textContent = fmt(r.book); b.classList.toggle('neg', r.book < 0);
    card.querySelector('.stf').innerHTML = stFoot(id, cur.date); renderProg();
    return;
  }
  if (cur.mode === 'mv') {
    const b = card.querySelector('.sisa b'); b.textContent = fmt(r.book); b.classList.toggle('neg', r.book < 0);
    card.classList.toggle('filled', !!(dy && dy.mv[id]));
    const aw = card.querySelector('label.aw'); if (aw) aw.classList.toggle('fix', awalFixed(id, cur.date));
  } else {
    const has = dy && dy.op[id] != null; const b = card.querySelector('.sel');
    b.textContent = has ? fsign(r.adj) : '–'; b.className = 'sel ' + (r.adj > 0 ? 'pos' : r.adj < 0 ? 'neg' : '');
    card.classList.toggle('filled', !!has);
  }
}
function renderIssues() {
  const box = $('#issues'); if (!box) return;
  const iss = dayIssues(cur.date);
  box.innerHTML = (iss.length ? iss.map(x => `<div class="issue"><span class="badge ${x.t === 'red' ? 'b-red' : x.t === 'gold' ? 'b-gold' : 'b-blue'}">${x.t === 'red' ? '!' : x.t === 'gold' ? '?' : 'i'}</span><div><b>${esc(x.it.name)}</b> — ${x.msg}</div></div>`).join('')
    : `<div class="issue"><span class="badge b-ok">✓</span><div>Tidak ada yang janggal.</div></div>`)
    + (salesTotal(cur.date) ? '' : `<div class="issue"><span class="badge b-grey">i</span><div>Penjualan tanggal ini belum diisi, jadi pemakaian belum bisa dicocokkan. <button class="btn sm" data-act="go" data-to="jual">Isi penjualan</button></div></div>`);
}
let issueTimer = null;
function onMvInput(inp) {
  const card = inp.closest('.it'); const id = card.dataset.id; const f = inp.dataset.f;
  if (f === 'ph') set(`op:${cur.date}:${id}`, inp.value.trim() === '' ? null : num(inp.value));
  else if (f === 'aw') setAwal(id, cur.date, inp.value);
  else set(`mv:${cur.date}:${id}:${f}`, num(inp.value));
  updateCard(card);
  clearTimeout(issueTimer); issueTimer = setTimeout(() => { renderIssues(); renderStDone(); }, 400);
}

/* ================= PENJUALAN ================= */
function vJual(v) {
  const dy = dayRec(cur.date);
  const menus = S.menus.filter(m => m.active !== false), mains = menus.filter(m => !m.add), adds = menus.filter(m => m.add);
  const saleRow = m => { const q = dy ? +dy.sales[m.id] || 0 : 0; return `<div class="mi" data-mid="${m.id}"><div class="grow"><div class="nm">${esc(m.name)}</div><div class="meta">${m.recipe.length ? m.recipe.map(r => `${fmt(r.qty)} ${esc((itemById(r.item) || {}).name || '?')}`).join(' · ') : 'tanpa resep bahan'}</div></div>
    <div class="stepper"><button data-act="sdec">−</button><input data-s="1" inputmode="numeric" value="${q || ''}" placeholder="0"><button data-act="sinc">+</button></div></div>`; };
  v.innerHTML = `
  ${dateBar()}
  <div class="bigtotal"><b id="stotal">${fmt(salesTotal(cur.date))}</b><span>porsi terjual (bon kasir)</span></div>
  <button class="btn gold block scanbtn" data-act="scan"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>Isi dari foto struk</button>
  <div class="list">${mains.length ? mains.map(saleRow).join('') : '<div class="empty">Belum ada menu.</div>'}</div>
  <h3>Additional <span class="h3n" id="atotal">${addTotal(cur.date) ? fmt(addTotal(cur.date)) + ' pesanan' : ''}</span></h3>
  <p class="hint">Telur, bakso ikan, udang, nasi, ice cube, dll. Tetap dihitung walau di struk tidak masuk kategori additional.</p>
  <div class="list">${adds.length ? adds.map(saleRow).join('') : '<div class="empty">Belum ada menu additional. Tandai di Lainnya → Menu & resep.</div>'}</div>
  <h3>Catatan penjualan</h3>
  <textarea class="f" id="saleNote" rows="3" placeholder="Tidak dihitung sebagai porsi, mis. Black Tea Review 5 pcs (gratis), Affogato 1 pcs">${esc((dy && dy.snote) || '')}</textarea>
  <h3>Pemakaian bahan: seharusnya vs dicatat</h3>
  <p class="hint">Seharusnya = penjualan × resep. Dicatat = kolom <b>Keluar</b> di menu Catat. Selisih = seharusnya − dicatat: <b>minus = boros</b>, <b>plus = kelebihan</b>.</p>
  <div id="cmp"></div>
  <div style="margin-top:12px"><button class="btn sm" data-act="go" data-to="more" data-more="resep">Atur resep per menu</button></div>
  <div style="height:16px"></div>`;
  renderCmp();
}
function renderCmp() {
  const box = $('#cmp'); if (!box) return;
  const nd = need(cur.date);
  const ids = [...new Set([...Object.keys(nd), ...[...recipeItemIds()].filter(id => R(id, cur.date).use)])];
  if (!salesTotal(cur.date)) { box.innerHTML = '<div class="card empty">Isi jumlah penjualan di atas, kebutuhan bahan langsung terhitung.</div>'; return; }
  box.innerHTML = `<div class="tbl-wrap"><table class="t"><thead><tr><th>Bahan</th><th>Harus</th><th>Dicatat</th><th>Selisih</th></tr></thead><tbody>
  ${ids.map(id => { const it = itemById(id); if (!it) return ''; const n = nd[id] || 0, u = R(id, cur.date).use, d = rnd(u - n);
    return `<tr><td>${esc(it.name)}</td><td>${fmt(n)}</td><td>${fmt(u)}</td><td>${Math.abs(d) < 0.01 ? '<span class="badge b-ok">Pas</span>' : d > 0 ? `<span class="badge b-red">Boros ${fsign(-d)}</span>` : `<span class="badge b-gold">Kelebihan ${fsign(-d)}</span>`}</td></tr>`; }).join('')}
  </tbody></table></div>`;
}
function setSale(mid, q, row) {
  q = Math.max(0, Math.round(num(q)));
  set(`sale:${cur.date}:${mid}`, q);
  if (row) { const inp = row.querySelector('input'); if (document.activeElement !== inp) inp.value = q || ''; }
  $('#stotal').textContent = fmt(salesTotal(cur.date));
  const at = $('#atotal'); if (at) at.textContent = addTotal(cur.date) ? fmt(addTotal(cur.date)) + ' pesanan' : '';
  renderCmp();
}

/* ================= SCAN FOTO STRUK =================
   Foto laporan/struk kasir dibaca langsung di HP (Tesseract, gratis, tanpa kunci API).
   Setiap baris dicocokkan ke nama menu; angka yang kurang jelas diberi tanda "cek"
   beserta potongan fotonya supaya bisa dicocokkan cepat. */
const TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let tessWorker = null, tessLoading = null, scanProg = null, SCAN = null;
const SKIP_RX = /\b(SUB ?TOTAL|TOTAL|GRAND|PAJAK|TAX|PB ?1|SERVICE|SERVIS|DISKON|DISC|DISCOUNT|CASH|TUNAI|KEMBALI|KEMBALIAN|BAYAR|PAYMENT|QRIS|DEBIT|KREDIT|CARD|KASIR|CASHIER|TANGGAL|DATE|JAM|TIME|ORDER|MEJA|TABLE|STRUK|RECEIPT|TERIMA|THANK|QTY|HARGA|PRICE|JUMLAH|AMOUNT|ROUNDING|PEMBULATAN|TRANSAKSI|PELANGGAN)\b/;
function loadScript(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.appendChild(s); });
}
function getWorker() {
  if (tessWorker) return Promise.resolve(tessWorker);
  if (!tessLoading) tessLoading = (async () => {
    if (!window.Tesseract) await loadScript(TESS_URL);
    const w = await Tesseract.createWorker('eng', 1, { logger: m => scanProg && scanProg(m) });
    await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
    tessWorker = w; return w;
  })().catch(e => { tessLoading = null; throw e; });
  return tessLoading;
}
async function prepImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const w = img.naturalWidth, h = img.naturalHeight;
    const k = Math.min(4000 / Math.max(w, h), 2000 / w, Math.max(1, 1600 / w));
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, c.width, c.height);
    // abu-abu + perjelas kontras (kertas struk sering kusam / kena bayangan)
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data, hist = new Uint32Array(256), n = p.length / 4;
    for (let i = 0; i < p.length; i += 4) { const g = (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000 | 0; p[i] = g; hist[g]++; }
    let lo = 0, hi = 255, acc = 0;
    for (; lo < 254; lo++) { acc += hist[lo]; if (acc > n * 0.01) break; }
    acc = 0; for (; hi > lo + 1; hi--) { acc += hist[hi]; if (acc > n * 0.05) break; }
    const sc = 255 / Math.max(1, hi - lo);
    for (let i = 0; i < p.length; i += 4) { let v = (p[i] - lo) * sc; v = v < 0 ? 0 : v > 255 ? 255 : v; p[i] = p[i + 1] = p[i + 2] = v; }
    x.putImageData(d, 0, 0);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
function canvasThumb(c, w) { const t = document.createElement('canvas'); const k = w / c.width; t.width = w; t.height = Math.round(c.height * k); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.7); }
function cropLine(c, b) {
  const pad = 6, x0 = Math.max(0, b.x0 - pad), y0 = Math.max(0, b.y0 - pad), x1 = Math.min(c.width, b.x1 + pad), y1 = Math.min(c.height, b.y1 + pad);
  const w = x1 - x0, h = y1 - y0; if (w < 4 || h < 4) return '';
  const H = 48, k = Math.min(H / h, 640 / w); const t = document.createElement('canvas');
  t.width = Math.round(w * k); t.height = Math.round(h * k); t.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, t.width, t.height);
  return t.toDataURL('image/jpeg', 0.8);
}
const fixLetters = s => s.replace(/0/g, 'O').replace(/1|\|/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B');
const letters = s => String(s).toUpperCase().replace(/[^A-Z]/g, '');
const aliasKey = raw => letters(fixLetters(raw)).slice(0, 60);
function bigrams(s) { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const b = s.substr(i, 2); m.set(b, (m.get(b) || 0) + 1); } return m; }
function nameScore(a, b) { // a = teks struk, b = nama menu
  if (a.length < 2 || b.length < 2) return 0;
  const A = bigrams(a), B = bigrams(b); let inter = 0; for (const [k, v] of A) inter += Math.min(v, B.get(k) || 0);
  const na = a.length - 1, nb = b.length - 1;
  return 0.5 * (2 * inter / (na + nb)) + 0.5 * (inter / na);
}
function qtyTok(t) {
  let s = t.replace(/^[(\[]+|[)\]:;.,]+$/g, ''), x = false;
  if (s.length > 1 && /^[xX×]/.test(s)) { s = s.slice(1); x = true; }
  if (s.length > 1 && /[xX×]$/.test(s)) { s = s.slice(0, -1); x = true; }
  if (/^\d{1,3}$/.test(s)) return { n: +s, x, mapped: false };
  const m = s.replace(/[Oo]/g, '0').replace(/[Il|!]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2');
  if (/\d/.test(s) && /^\d{1,3}$/.test(m)) return { n: +m, x, mapped: true };
  return null;
}
const isPrice = t => /\d[.,]\d{3}/.test(t) || /^rp/i.test(t) || /\d{4,}/.test(t.replace(/[.,]/g, ''));
function findDate(text) {
  let s = null, m = text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2}|\d{2})\b/);
  if (m) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; s = `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`; }
  else if ((m = text.match(/\b(\d{1,2})\s+(JAN|FEB|MAR|APR|MEI|MAY|JUN|JUL|AGU|AUG|SEP|OKT|OCT|NOV|DES|DEC)[A-Z]*\.?\s+(20\d{2})\b/i))) {
    const mi = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'], en = { MAY: 4, AUG: 7, OCT: 9, DEC: 11 };
    const k = m[2].toUpperCase(); const mo = (en[k] ?? mi.indexOf(k)) + 1;
    s = `${m[3]}-${String(mo).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  }
  if (!s || iso(pd(s)) !== s) return null;
  return Math.abs(pd(s) - pd(today())) / 864e5 <= 62 ? s : null;
}
function contain(a, b) { // berapa bagian teks a ada di dalam b
  if (a.length < 2) return 0; const A = bigrams(a), B = bigrams(b); let inter = 0;
  for (const [k, v] of A) inter += Math.min(v, B.get(k) || 0); return inter / (a.length - 1);
}
function matchTargets() {
  const t = S.menus.map(m => ({ m, k: letters(m.name), off: m.active === false ? 0.05 : 0 })), fams = {};
  S.menus.forEach(m => { const mm = m.name.match(/^(.*?)\s*\((.+)\)\s*$/); if (mm && m.active !== false) (fams[letters(mm[1])] = fams[letters(mm[1])] || []).push({ m, v: letters(mm[2]) }); });
  Object.entries(fams).forEach(([k, vs]) => { if (vs.length > 1) t.push({ fam: vs, k, off: 0 }); });
  return t;
}
const QWORD = /^(Q[UV]AN\w*|QTY|JUMLAH)$/i, TWORD = /^(TOTAL|TOT)$/i;
function prepLine(ln) {
  const toks = (ln.words || []).map(w => ({ w, t: (w.text || '').trim() })).filter(o => o.t);
  if (!toks.length) return null;
  toks.forEach(o => { o.price = isPrice(o.t); o.q = o.price ? null : qtyTok(o.t); });
  // "Fish Ball 2 Pcs" / "Egg 1 Pcs": angka sebelum Pcs adalah bagian nama, bukan jumlah
  toks.forEach((o, i) => { if (o.q && toks[i + 1] && /^(pcs?|pc|biji|btr|butir)\)?$/i.test(toks[i + 1].t)) o.q = null; });
  let qPick = null;
  toks.forEach((o, i) => {
    if (/^[xX×@]$/.test(o.t)) { if (toks[i - 1] && toks[i - 1].q) toks[i - 1].q.x = true; o.q = null; }
    else if (/^@/.test(o.t) && toks[i - 1] && toks[i - 1].q) toks[i - 1].q.x = true;
    if (QWORD.test(o.t.replace(/[^A-Za-z]/g, ''))) { const nx = toks.slice(i + 1, i + 3).find(x => x.q); if (nx) qPick = nx; }
  });
  const nameToks = toks.filter(o => !o.price && !o.q && /[A-Za-z]/.test(o.t) && !/\d/.test(o.t) && !QWORD.test(o.t.replace(/[^A-Za-z]/g, '')) && !TWORD.test(o.t.replace(/[^A-Za-z]/g, '')));
  const nameRaw = nameToks.map(o => o.t).join(' ');
  const nm = letters(fixLetters(nameRaw)), cands = toks.filter(o => o.q);
  const text = (ln.text || '').trim().replace(/\s+/g, ' ');
  return { ln, toks, nm, nameRaw, name: nm.slice(0, 60), cands, pick: qPick || cands.find(o => o.q.x) || cands[0] || null, qRow: !!qPick, text, all: letters(fixLetters(text)), bbox: ln.bbox };
}
function bestTarget(L, targets) {
  const al = S.alias && S.alias[L.name] && menuById(S.alias[L.name]);
  if (al) return { t: { m: al }, s: 1, second: 0 };
  let best = null, second = 0;
  if (L.nm.length >= 4) for (const t of targets) {
    const sc = nameScore(L.nm, t.k) - t.off;
    if (!best || sc > best.s) { second = best ? best.s : 0; best = { t, s: sc }; } else if (sc > second) second = sc;
  }
  if (best) best.second = second;
  return best;
}
function pickVariant(fam, all) {
  let b = null, s2 = 0;
  for (const v of fam) { const c = contain(v.v, all); if (!b || c > b.c) { s2 = b ? b.c : 0; b = { v, c }; } else if (c > s2) s2 = c; }
  return b && b.c >= 0.75 && b.c - s2 >= 0.15 ? b.v : null;
}
// Angka yang kurang yakin dibaca ulang khusus sebagai angka. Kalau hasilnya sama & yakin, tidak perlu ditandai.
async function verifyNumbers(lines, worker) {
  const todo = lines.filter(L => L.pick && !L.pick.q.mapped && L.pick.w.confidence < 85 && L.pick.w.bbox).slice(0, 25);
  if (!todo.length) return;
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '8', tessedit_char_whitelist: '0123456789' });
    for (const L of todo) {
      const b = L.pick.w.bbox, h = b.y1 - b.y0, pad = Math.round(h * 0.5);
      const rect = { left: Math.max(0, b.x0 - pad), top: Math.max(0, b.y0 - pad), width: b.x1 - b.x0 + 2 * pad, height: h + 2 * pad };
      const { data } = await worker.recognize(SCAN_CANVAS, { rectangle: rect });
      const t = (data.text || '').replace(/\D/g, '');
      if (t && +t === L.pick.q.n && data.confidence >= 80) L.pick.w = Object.assign({}, L.pick.w, { confidence: 99 });
      else if (t && +t !== L.pick.q.n) L.pick.q.mapped = true; // dua bacaan berbeda → wajib dicek
    }
  } catch (e) { console.warn('verify', e); }
  finally { await worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' }); }
}
let SCAN_CANVAS = null;
/* Menu additional dikenali dari kata kunci di bagian mana pun struk (juga kalau tercatat
   sebagai pilihan/option menu lain). Black Tea Review & Affogato hanya masuk catatan. */
const ADDS = [
  { menu: /EGG|TELUR/, strong: /TELUR|(EXTRA|ADD|TAMBAH\w*)EGG|EGG(EXTRA|TAMBAH\w*)|^EGGS?(PCS?)?$/, weak: /EGG/ },
  { menu: /FISHBALL|BAKSO/, strong: /FISHBALL|BAKSO/ },
  { menu: /SHRIMP|UDANG|PRAWN/, strong: /SHRIMP|UDANG|PRAWN/ },
  { menu: /RICE|NASI/, strong: /(^|[^P])RICE|NASI/ },
  { menu: /ICECUBE|ESBATU/, strong: /ICECUBE|ESBATU/ }
];
const NOTE_KW = /REVIEW|AFFOGATO/, OPT_NOISE = /HALFCOOKED|FULLYCOOKED|COOKED|MATANG|LEVEL|SPICY|PEDAS|SUGAR|GULA|TEMPERATURE|NOODLETYPE/;
const ADD_CAT = /^(ADDITIONAL|ADDON|EXTRA|TAMBAHAN|TOPPING)/, OTHER_CAT = /^(NOODLETYPE|ICELEVEL|SUGARLEVEL|SUGAR|TEMPERATURE|SPICYLEVEL|SPICY|EGGHALF|EGGFULLY|OPTIONCATEGORY)/;
function addTargets() {
  return ADDS.map(a => Object.assign({ m: S.menus.find(m => m.add && m.active !== false && a.menu.test(letters(m.name))) }, a)).filter(x => x.m);
}
function addHit(L, ats, inAdd) { // inAdd = baris ada di kategori "Additional"
  const n = L.nm.replace(ADD_CAT, ''); if (!n) return null;
  return ats.find(x => x.strong.test(n)) || (inAdd ? ats.find(x => x.weak && x.weak.test(n)) : null) || null;
}
const noteText = (L, q) => `${L.nameRaw.replace(/\s+/g, ' ').trim()} ${q} pcs`;
async function parseOCR(data, canvas, worker) {
  const targets = matchTargets(), ats = addTargets(), mainT = targets.filter(t => !(t.m && t.m.add));
  const isMain = L => { const b = bestTarget(L, mainT); return !!(b && b.s >= 0.8 && !(b.t.m && b.t.m.add)); };
  const rows = new Map(), un = [], notes = [];
  const union = (a, b) => (!a ? b : !b ? a : { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
  const add = (m, qty, flag, bbox, text, name) => {
    let r = rows.get(m.id);
    if (!r) rows.set(m.id, r = { m, qty: null, flag: false, bbox: null, texts: [], names: [], ord: rows.size });
    if (qty != null) r.qty = (r.qty || 0) + qty;
    r.texts.push(text); if (name) r.names.push(name);
    if (flag) { r.flag = true; r.bbox = union(r.bbox, bbox); }
  };
  const numUnsure = (L, p) => p.w.confidence < 75 || p.q.mapped || (!L.qRow && L.cands.length > 1 && !p.q.x);
  const nameUnsure = b => b.s < 0.8 || (b.s < 0.999 && b.second >= b.s - 0.02);
  const isSkip = L => SKIP_RX.test(' ' + fixLetters(L.text).toUpperCase().replace(/[^A-Z ]/g, ' ') + ' ');
  const lines = (data.lines || []).map(prepLine).filter(Boolean);
  SCAN_CANVAS = canvas; if (worker) await verifyNumbers(lines, worker); SCAN_CANVAS = null;
  const tableMode = lines.filter(L => L.qRow).length >= 2;

  if (tableMode) {
    // Laporan "All Items": baris menu = "Nama  Quantity  N  Total"; baris di bawahnya = pilihan/varian
    let started = !lines.some(L => L.all === 'ALLITEMS'), parent = null, inAdd = false;
    const closeParent = () => {
      if (!parent) return; const P = parent; parent = null;
      const sum = [...P.got.values()].reduce((a, g) => a + g.q, 0);
      if (!P.got.size) { add(P.fam[0].m, P.total, true, P.bbox, P.text, null); return; }
      for (const [mid, g] of P.got) add(menuById(mid), g.q, P.flag || g.flag || sum !== P.total, union(P.bbox, g.bbox), P.text + ' · ' + g.text, null);
    };
    for (const L of lines) {
      if (!started) { if (L.all === 'ALLITEMS') started = true; continue; }
      if (L.all.startsWith('ALLITEMOPTION')) break;
      if (L.qRow) {
        closeParent(); inAdd = false;
        if (NOTE_KW.test(L.nm)) { notes.push(noteText(L, L.pick.q.n)); continue; }
        // menu tambahan yang dijual sebagai item sendiri, mis. "Egg 1 Pcs", "Rice", "Ice Cube"
        const a = !isMain(L) && addHit(L, ats, false);
        if (a) { add(a.m, L.pick.q.n, numUnsure(L, L.pick), L.bbox, L.text, L.name); continue; }
        const b = bestTarget(L, targets);
        if (!b || b.s < 0.6) { if (L.nm.length >= 3 && un.length < 10) un.push({ qty: L.pick.q.n, text: L.text, name: L.name, bbox: L.bbox }); continue; }
        const fl = numUnsure(L, L.pick) || nameUnsure(b);
        if (b.t.fam) parent = { fam: b.t.fam, total: L.pick.q.n, flag: fl, bbox: L.bbox, text: L.text, got: new Map() };
        else add(b.t.m, L.pick.q.n, fl, L.bbox, L.text, L.name);
      } else if (L.pick && (ADD_CAT.test(L.nm) || (inAdd && !OTHER_CAT.test(L.nm)) || (!OPT_NOISE.test(L.nm) && (NOTE_KW.test(L.nm) || addHit(L, ats, false))))) {
        // pilihan "Additional" di dalam menu lain (mis. Po Yum Noodle → Additional: Fish Ball 2 Pcs)
        if (ADD_CAT.test(L.nm)) inAdd = true;
        const a = addHit(L, ats, true);
        if (NOTE_KW.test(L.nm)) notes.push(noteText(L, L.pick.q.n));
        else if (a) add(a.m, L.pick.q.n, numUnsure(L, L.pick), L.bbox, L.text, null);
        else if (un.length < 10) un.push({ qty: L.pick.q.n, text: L.text, name: L.name, bbox: L.bbox });
      } else if (parent && L.pick) {
        if (OTHER_CAT.test(L.nm)) inAdd = false;
        const v = pickVariant(parent.fam, L.all); if (!v) continue;
        const g = parent.got.get(v.m.id) || { q: 0, flag: false, bbox: null, text: L.text };
        g.q += L.pick.q.n; g.flag = g.flag || numUnsure(L, L.pick); g.bbox = union(g.bbox, L.bbox); parent.got.set(v.m.id, g);
      }
    }
    closeParent();
  } else {
    // Struk biasa: satu baris = nama menu + jumlah (atau jumlah di baris berikutnya)
    let pending = null;
    const flushPending = () => { if (pending) { add(pending.m, null, true, pending.bbox, pending.text, pending.name); pending = null; } };
    for (const L of lines) {
      if (NOTE_KW.test(L.nm)) { flushPending(); notes.push(noteText(L, L.pick ? L.pick.q.n : 1)); continue; }
      const a = !OPT_NOISE.test(L.nm) && !isMain(L) && addHit(L, ats, ADD_CAT.test(L.nm));
      if (a && L.pick) { flushPending(); add(a.m, L.pick.q.n, numUnsure(L, L.pick), L.bbox, L.text, L.name); continue; }
      const b = bestTarget(L, targets), skip = isSkip(L);
      const strong = b && b.s >= 0.6 && !(skip && b.s < 0.85);
      let m = null, viaFam = false;
      if (strong) { if (b.t.fam) { const v = pickVariant(b.t.fam, L.all); m = v ? v.m : b.t.fam[0].m; viaFam = !v; } else m = b.t.m; }
      if (strong) {
        flushPending();
        if (!L.pick) { pending = { m, bbox: L.bbox, text: L.text, name: viaFam ? null : L.name }; continue; }
        add(m, L.pick.q.n, viaFam || nameUnsure(b) || numUnsure(L, L.pick), L.bbox, L.text, viaFam ? null : L.name);
      } else if (pending && L.pick && L.nm.length < 4) {
        const p = pending; pending = null;
        add(p.m, L.pick.q.n, L.pick.w.confidence < 75 || L.pick.q.mapped, union(p.bbox, L.bbox), p.text + ' · ' + L.text, p.name);
      } else {
        flushPending();
        if (L.pick && L.nm.length >= 3 && !skip && un.length < 10) un.push({ qty: L.pick.q.n, text: L.text, name: L.name, bbox: L.bbox });
      }
    }
    flushPending();
  }
  const list = [...rows.values()].sort((a, b) => a.ord - b.ord);
  list.forEach(r => { if (r.flag && r.bbox) r.crop = cropLine(canvas, r.bbox); });
  un.forEach(u => { u.crop = cropLine(canvas, u.bbox); });
  return { rows: list, un, notes, date: findDate(data.text || '') };
}
async function runScan(file) {
  const date = cur.date;
  openSheet('Scan foto struk', `<div class="sc-head"><div class="sc-thumb sk"></div><div class="grow"><b id="scStat">Menyiapkan foto…</b>
    <div class="bar wide"><i id="scBar" style="width:4%"></i></div><p class="small muted" id="scSub">Pertama kali perlu ±10–20 detik untuk mengunduh pemindai.</p></div></div>`);
  const stat = t => { const e = $('#scStat'); if (e) e.textContent = t; };
  const bar = p => { const e = $('#scBar'); if (e) e.style.width = Math.round(p) + '%'; };
  try {
    const canvas = await prepImage(file);
    const thumb = canvasThumb(canvas, 240);
    const sk = $('#sheetBody .sc-thumb'); if (sk) sk.outerHTML = `<img class="sc-thumb" src="${thumb}">`;
    scanProg = m => {
      if (m.status === 'recognizing text') { stat(`Membaca foto… ${Math.round(m.progress * 100)}%`); bar(25 + m.progress * 75); const s = $('#scSub'); if (s) s.textContent = ''; }
      else if (/load|initiali/i.test(m.status)) { stat('Menyiapkan pemindai…'); bar(5 + (m.progress || 0) * 20); }
    };
    const w = await getWorker();
    stat('Membaca foto…'); bar(25);
    const { data } = await w.recognize(canvas);
    stat('Memeriksa angka…'); bar(97);
    const res = await parseOCR(data, canvas, w);
    SCAN = Object.assign(res, { target: date, thumb, canvas, mode: 'set' });
    if (!$('#sheet').classList.contains('on')) return; // dibatalkan
    scanReview();
  } catch (e) {
    console.warn('scan', e);
    stat(navigator.onLine ? 'Foto gagal dibaca.' : 'Scan foto perlu internet.');
    const s = $('#scSub'); if (s) s.textContent = navigator.onLine ? 'Coba foto ulang: struk lurus, terang, tidak terpotong.' : 'Sambungkan internet lalu coba lagi. Angka tetap bisa diisi manual.';
  } finally { scanProg = null; }
}
function menuOpts(sel, blank) {
  const act = S.menus.filter(m => m.active !== false || m.id === sel);
  return (blank ? `<option value="">${blank}</option>` : '') + act.map(m => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
}
function scanReview() {
  const R0 = SCAN, dy = S.days[R0.target] || { sales: {} };
  const nFlag = R0.rows.filter(r => r.flag).length;
  const row = (r, i) => { const prev = +dy.sales[r.m.id] || 0;
    return `<div class="sc-row ${r.flag ? 'warn' : ''}" data-i="${i}"><div class="grow"><select class="msel" data-sc="m">${menuOpts(r.m.id)}</select>
      <div class="meta">${r.flag ? '<span class="badge b-gold">cek</span>' : ''}${prev ? `sebelumnya ${fmt(prev)}` : ''}</div>
      ${r.flag && r.crop ? `<img class="crop" src="${r.crop}" alt="">` : ''}</div>
      <input class="sc-q" data-sc="q" inputmode="numeric" value="${r.qty ?? ''}" placeholder="?"></div>`; };
  const unRow = (u, i) => `<div class="sc-row" data-u="${i}"><div class="grow"><select class="msel" data-sc="m">${menuOpts('', 'Abaikan baris ini')}</select>
      ${u.crop ? `<img class="crop" src="${u.crop}" alt="">` : `<div class="meta">${esc(u.text)}</div>`}</div>
      <input class="sc-q" data-sc="q" inputmode="numeric" value="${u.qty ?? ''}" placeholder="?"></div>`;
  openSheet('Hasil scan struk', `
    <div class="sc-head"><img class="sc-thumb" src="${R0.thumb}" data-act="scZoom" alt="Foto struk"><div class="grow">
      <b>${R0.rows.length ? `${R0.rows.length} menu terbaca` : 'Tidak ada menu yang terbaca'}</b>
      <div class="meta">${R0.rows.length ? (nFlag ? `<span class="badge b-gold">${nFlag} perlu dicek</span> ` : '<span class="badge b-ok">Semua jelas</span> ') : ''}untuk ${fdate(R0.target, 1)}</div></div></div>
    ${R0.date && R0.date !== R0.target ? `<div class="banner"><div class="grow">Tanggal di struk: <b>${fdate(R0.date)}</b></div><button class="btn sm" data-act="scDate">Pakai tanggal ini</button></div>` : ''}
    ${R0.rows.length ? `<div class="seg" id="scMode"><button class="${R0.mode === 'set' ? 'on' : ''}" data-scm="set">Ganti angka</button><button class="${R0.mode === 'add' ? 'on' : ''}" data-scm="add">Tambahkan ke yang ada</button></div>
    <div class="list" id="scRows">${R0.rows.map(row).join('')}</div>` : '<div class="card empty" style="margin-top:12px">Coba foto ulang: struk lurus, terang, dan tidak terpotong. Atau isi angka manual.</div>'}
    ${R0.notes.length ? `<h3>Masuk catatan penjualan</h3><p class="small muted" style="margin:0 0 6px">Tidak dihitung sebagai porsi. Boleh diubah.</p><textarea class="f" id="scNote" rows="${Math.min(5, R0.notes.length + 1)}">${esc(R0.notes.map(n => '- ' + n).join('\n'))}</textarea>` : ''}
    ${R0.un.length ? `<details class="sc-un" ${R0.rows.length ? '' : 'open'}><summary>${R0.un.length} baris tidak dikenali</summary><div class="list">${R0.un.map(unRow).join('')}</div></details>` : ''}
    <div class="btns"><button class="btn gold block" data-act="scSave">Simpan ke penjualan</button></div>
    ${nFlag ? '<p class="small muted" style="margin:10px 0 0">Tanda <span class="badge b-gold">cek</span> = angka/nama kurang jelas di foto. Cocokkan dengan potongan foto, lalu betulkan kalau perlu.</p>' : ''}`);
}
function scanSave() {
  const R0 = SCAN; if (!R0) return;
  const tot = {}, aliasOps = [];
  $$('#sheetBody .sc-row').forEach(row => {
    const mid = row.querySelector('[data-sc=m]').value, qv = row.querySelector('[data-sc=q]').value.trim();
    if (!mid || qv === '') return;
    tot[mid] = (tot[mid] || 0) + Math.max(0, Math.round(num(qv)));
    const src = row.dataset.i != null ? R0.rows[+row.dataset.i] : R0.un[+row.dataset.u];
    if (src.m ? src.m.id !== mid : true) (src.names || [src.name]).forEach(n => { if (n && n.length >= 3) aliasOps.push([`alias:${n}`, mid]); });
  });
  const dy = S.days[R0.target];
  const ops = Object.entries(tot).map(([mid, q]) => [`sale:${R0.target}:${mid}`, R0.mode === 'add' ? (dy ? +dy.sales[mid] || 0 : 0) + q : q]);
  const nt = $('#scNote') ? $('#scNote').value.trim() : '';
  if (nt) { const old = ((dy && dy.snote) || '').trim(); if (!old.includes(nt)) ops.push([`snote:${R0.target}`, old ? old + '\n' + nt : nt]); }
  if (!ops.length) { toast('Belum ada angka untuk disimpan'); return; }
  setMany([...ops, ...aliasOps]);
  cur.date = R0.target; SCAN = null; closeSheet(); render();
  toast(`${Object.keys(tot).length} menu tersimpan untuk ${fshort(cur.date)}${nt ? ' + catatan' : ''}`);
}

/* ================= SCAN FOTO BUKU STOK (Catat) =================
   Tulisan tangan dibaca AI (Claude) lewat server tim; kunci API hanya ada di server.
   Biasanya 2 foto (2 lembar). Angka/nama yang kurang jelas ditandai "cek" + catatannya. */
let BUKU = null;
const SCAN_BUKU = false; // ditunda atas permintaan owner; aktifkan setelah kunci AI dipasang di server
async function bukuImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const k = Math.min(1, 1568 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const full = c.toDataURL('image/jpeg', 0.85);
    return { b64: full.split(',')[1], full, thumb: canvasThumb(c, 160) };
  } finally { URL.revokeObjectURL(url); }
}
function bukuStart() {
  if (!API || !M.tok) { toast('Scan buku hanya bisa di mode tim (perlu server).'); return; }
  BUKU = { date: cur.date, photos: [] }; bukuPick();
}
function bukuPick() {
  const B0 = BUKU;
  openSheet('Foto buku stok', `<p class="hint" style="margin-top:0">Foto tiap lembar buku untuk <b>${fdate(B0.date, 1)}</b>. Biasanya 2 foto. Pastikan tabel lurus, terang, dan tidak terpotong.</p>
    <div class="bk-photos">${B0.photos.map((p, i) => `<div class="bk-ph"><img src="${p.thumb}" alt="Foto ${i + 1}"><button class="ib" data-act="bkDel" data-i="${i}" aria-label="Hapus foto">×</button></div>`).join('')}
    ${B0.photos.length < 4 ? `<button class="bk-add" data-act="bkAdd"><b>+</b><span>${B0.photos.length ? 'Tambah lembar' : 'Ambil / pilih foto'}</span></button>` : ''}</div>
    <div class="btns"><button class="btn gold block" data-act="bkRun" ${B0.photos.length ? '' : 'disabled'}>Baca ${B0.photos.length || ''} foto</button></div>
    <p class="small muted" style="margin:10px 0 0">Foto dikirim ke server tim lalu dibaca AI (±30–90 detik). Hasilnya dicek dulu sebelum disimpan.</p>`);
}
async function bukuAdd(files) {
  for (const f of [...files].slice(0, 4 - BUKU.photos.length)) { try { BUKU.photos.push(await bukuImage(f)); } catch (e) { toast('Foto tidak bisa dibuka'); } }
  bukuPick();
}
async function bukuRun() {
  const B0 = BUKU; if (!B0 || !B0.photos.length) return;
  if (!navigator.onLine) { toast('Scan buku perlu internet.'); return; }
  openSheet('Membaca buku stok', `<div class="sc-head"><img class="sc-thumb" src="${B0.photos[0].thumb}" alt=""><div class="grow"><b id="bkStat">Mengirim ${B0.photos.length} foto…</b>
    <div class="bar wide"><i id="bkBar" style="width:6%"></i></div><p class="small muted" id="bkSub">Biasanya 30–90 detik. Jangan tutup aplikasi.</p></div></div>`);
  const t0 = Date.now(), tick = setInterval(() => { const e = $('#bkBar'); if (!e) return; const s = (Date.now() - t0) / 1000; e.style.width = Math.min(94, 6 + s * 1.2) + '%'; const st = $('#bkStat'); if (st && s > 4) st.textContent = 'AI sedang membaca tulisan…'; }, 500);
  try {
    const items = S.items.filter(i => i.active !== false).map(i => ({ id: i.id, name: i.name, unit: i.unit }));
    const res = await call('scanbuku', { date: B0.date, images: B0.photos.map(p => p.b64), items });
    clearInterval(tick);
    if (!$('#sheet').classList.contains('on')) return;
    if (!res.ok) {
      const pe = (res.pages || []).map(p => p.err).filter(Boolean)[0];
      const why = res.err === 'nokey' ? 'Kunci AI belum dipasang di server oleh owner.' : res.err === 'action' ? 'Server tim belum diperbarui untuk scan buku.' : res.err === 'pin' ? 'Kode akses salah.' : pe ? 'AI gagal membaca: ' + pe : 'Gagal membaca foto.';
      $('#bkStat').textContent = why; $('#bkSub').textContent = 'Coba lagi, atau isi angka manual.'; return;
    }
    B0.res = bukuMerge(res.pages); bukuReview();
  } catch (e) {
    clearInterval(tick); console.warn('buku', e);
    const st = $('#bkStat'); if (st) st.textContent = 'Gagal terhubung ke server.'; const sb = $('#bkSub'); if (sb) sb.textContent = 'Periksa internet lalu coba lagi.';
  }
}
const nz = v => (v == null || v === '' ? null : +v);
function bukuMerge(pages) {
  const by = new Map(), loose = [], notes = [], dates = [];
  pages.forEach((pg, pi) => {
    if (!pg.ok) { notes.push(`Foto ${pi + 1} gagal dibaca (${pg.err}).`); return; }
    if (pg.date) dates.push(pg.date);
    if (pg.notes && pg.notes.trim()) notes.push(pg.notes.trim());
    (pg.rows || []).forEach(r => {
      const row = { id: itemById(r.item_id) ? r.item_id : null, wn: r.written_name || '', stock: nz(r.stock), in: nz(r.in), out: nz(r.out), sp: nz(r.spoil), bal: nz(r.balance), remark: (r.remark || '').trim(), unclear: r.unclear || [], why: (r.unclear_note || '').trim() };
      if (!row.id) { if ([row.stock, row.in, row.out, row.sp, row.bal].some(v => v != null)) loose.push(row); return; }
      const ex = by.get(row.id);
      if (!ex) { by.set(row.id, row); return; }
      // barang muncul di 2 foto: gabungkan, tandai kalau angkanya beda
      for (const f of ['stock', 'in', 'out', 'sp', 'bal']) {
        if (ex[f] == null) ex[f] = row[f];
        else if (row[f] != null && row[f] !== ex[f]) { ex.unclear.push(f === 'sp' ? 'spoil' : f === 'bal' ? 'balance' : f); ex.why = [ex.why, `foto lain: ${row[f]}`].filter(Boolean).join('; '); }
      }
    });
  });
  return { rows: [...by.values()], loose, notes, date: dates[0] || null };
}
function bukuRowInfo(r, d) {
  const open = R(r.id, d).open, flags = new Set(r.unclear);
  const calc = r.stock != null ? rnd(r.stock + (r.in || 0) - (r.out || 0) - (r.sp || 0)) : null;
  const msgs = [];
  if (r.why) msgs.push(r.why);
  if (r.stock != null && Math.abs(r.stock - open) > 1e-9) msgs.push(`stok awal di app ${fmt(open)}`);
  if (calc != null && r.bal != null && Math.abs(calc - r.bal) > 1e-9) { flags.add('balance'); msgs.push(`hitungan buku ${fmt(r.stock)}+${fmt(r.in || 0)}−${fmt(r.out || 0)}−${fmt(r.sp || 0)}=${fmt(calc)}, tertulis ${fmt(r.bal)}`); }
  return { open, calc, flags, msgs, warn: r.unclear.length > 0 || flags.has('balance') };
}
function bukuReview() {
  const B0 = BUKU, R1 = B0.res, d = B0.date;
  const show = [], same = [];
  R1.rows.forEach(r => { const inf = bukuRowInfo(r, d); const moves = r.in || r.out || r.sp; ((moves || inf.warn || (r.stock != null && Math.abs(r.stock - inf.open) > 1e-9) || r.remark) ? show : same).push(r); });
  show.sort((a, b) => S.items.findIndex(i => i.id === a.id) - S.items.findIndex(i => i.id === b.id));
  const nWarn = show.filter(r => bukuRowInfo(r, d).warn).length;
  const f = (r, k, lb, cls, fl) => `<label class="${cls} ${fl ? 'bad' : ''}"><span>${lb}</span><input data-b="${k}" inputmode="decimal" value="${r[k] == null ? '' : String(r[k]).replace('.', ',')}" placeholder="0"></label>`;
  const card = (r, i) => { const inf = bukuRowInfo(r, d); const it = itemById(r.id);
    return `<div class="card it bk-row ${inf.warn ? 'warn' : ''}" data-bi="${i}"><div class="it-h"><div class="nm">${esc(it.name)}<small>${esc(it.unit)}</small></div>${inf.warn ? '<span class="badge b-gold">cek</span>' : ''}</div>
      ${inf.msgs.length || r.remark ? `<div class="bk-why">${[...inf.msgs.map(esc), r.remark ? `Remarks: <b>${esc(r.remark)}</b>` : ''].filter(Boolean).join(' · ')}</div>` : ''}
      <div class="g5">${f(r, 'stock', 'Stok awal', 'aw', inf.flags.has('stock'))}${f(r, 'in', 'Masuk', 'in', inf.flags.has('in'))}${f(r, 'out', 'Keluar', 'use', inf.flags.has('out'))}${f(r, 'sp', 'Rusak', 'sp', inf.flags.has('spoil'))}${f(r, 'bal', 'Sisa buku', 'ev', inf.flags.has('balance'))}</div></div>`; };
  const auto = [];
  show.forEach(r => { const inf = bukuRowInfo(r, d); if (inf.warn) auto.push(`- ${itemById(r.id).name}: ${inf.msgs.join('; ') || 'kurang jelas'}`); if (r.remark) auto.push(`- ${itemById(r.id).name}: ${r.remark}`); });
  R1.loose.forEach(r => auto.push(`- Baris "${r.wn}" tidak cocok dengan barang mana pun (stok ${r.stock ?? '-'}, masuk ${r.in ?? '-'}, keluar ${r.out ?? '-'}, sisa ${r.bal ?? '-'})`));
  R1.notes.forEach(n => auto.push('- ' + n));
  B0.show = show;
  openSheet('Hasil scan buku stok', `
    <div class="sc-head"><div class="bk-mini">${B0.photos.map(p => `<img class="sc-thumb" src="${p.thumb}" alt="">`).join('')}</div><div class="grow">
      <b>${R1.rows.length} barang terbaca</b>
      <div class="meta">${nWarn ? `<span class="badge b-gold">${nWarn} perlu dicek</span> ` : '<span class="badge b-ok">Semua jelas</span> '}untuk ${fdate(d, 1)}</div></div></div>
    ${R1.date && R1.date !== d ? `<div class="banner"><div class="grow">Tanggal di foto: <b>${fdate(R1.date)}</b>. Hasil tetap disimpan ke ${fdate(d)}. Ganti tanggal di atas layar Catat kalau salah.</div></div>` : ''}
    <label class="row" style="gap:8px;margin:12px 0 4px"><input type="checkbox" id="bkAwal" checked> Stok awal ikut buku kalau beda dengan app</label>
    <div class="stack" style="margin-top:8px">${show.map(card).join('') || '<div class="card empty">Tidak ada angka keluar/masuk di foto.</div>'}</div>
    ${same.length ? `<p class="small muted" style="margin:10px 2px 0">${same.length} barang lain tanpa perubahan (stok awal sama dengan app).</p>` : ''}
    <h3>Catatan dari scan</h3>
    <textarea class="f" id="bkNote" rows="${Math.min(8, auto.length + 1)}" placeholder="Tidak ada catatan">${esc(auto.join('\n'))}</textarea>
    <p class="small muted" style="margin:6px 0 0">Ditambahkan ke catatan hari ini. Tanda <span class="badge b-gold">cek</span> = tulisan kurang jelas atau hitungan buku tidak cocok; cocokkan dengan buku lalu betulkan angkanya.</p>
    <div class="btns"><button class="btn gold block" data-act="bkSave">Simpan ke Catat</button></div>`);
}
function bukuSave() {
  const B0 = BUKU; if (!B0 || !B0.show) return;
  const d = B0.date, ops = [], followAwal = $('#bkAwal').checked;
  const prev = addDays(d, -1);
  $$('#sheetBody .bk-row').forEach(el => {
    const r = B0.show[+el.dataset.bi]; const v = k => { const x = el.querySelector(`[data-b=${k}]`).value.trim(); return x === '' ? null : num(x); };
    const st = v('stock'), inn = v('in') || 0, out = v('out') || 0, sp = v('sp') || 0;
    ops.push([`mv:${d}:${r.id}:in`, inn], [`mv:${d}:${r.id}:use`, out], [`mv:${d}:${r.id}:sp`, sp]);
    if (followAwal && st != null) {
      if (d <= S.start) ops.push([`open:${r.id}`, st]);
      else if (Math.abs(st - R(r.id, prev).book) > 1e-9) ops.push([`op:${prev}:${r.id}`, st]);
      else if (S.days[prev] && S.days[prev].op[r.id] != null && Math.abs(st - S.days[prev].op[r.id]) > 1e-9) ops.push([`op:${prev}:${r.id}`, null]);
    }
  });
  const nt = $('#bkNote').value.trim(), dy = S.days[d];
  if (nt) { const old = ((dy && dy.note) || '').trim(); const add = 'Catatan scan buku:\n' + nt; if (!old.includes(nt)) ops.push([`note:${d}`, old ? old + '\n\n' + add : add]); }
  if (!ops.length) { toast('Tidak ada yang disimpan'); return; }
  setMany(ops); BUKU = null; cur.date = d; closeSheet(); render();
  toast(`${B0.show.length} barang tersimpan dari foto buku`);
}

/* ================= LAPORAN ================= */
function monthRange(off) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + off); const a = iso(d); d.setMonth(d.getMonth() + 1); d.setDate(0); return [a, iso(d)]; }
function clampRange(a, b) { const l = ledger(); const last = l.dates[l.dates.length - 1] || today(); if (a < S.start) a = S.start; if (b > last) b = last; if (b < a) b = a; return [a, b]; }
function vLap(v) {
  if (!cur.rep) { const [a, b] = monthRange(0); cur.rep = { from: a, to: b, p: 'bulan' }; }
  const [a, b] = clampRange(cur.rep.from, cur.rep.to);
  const P = [['hari', 'Hari ini'], ['mg', 'Minggu ini'], ['mgl', 'Minggu lalu'], ['7', '7 hari'], ['bulan', 'Bulan ini'], ['lalu', 'Bulan lalu']];
  const SEC = [['ring', 'Stok'], ['kontrol', 'Kontrol'], ['jual', 'Penjualan'], ['akt', 'Aktivitas']].concat(API ? [['staf', 'Karyawan']] : []);
  if (cur.repSec === 'staf') {
    v.innerHTML = `<div class="pagehead"><div><p class="eyebrow">Ringkasan & kontrol</p><h2>Laporan</h2></div></div>
    <div class="seg">${SEC.map(([k, n]) => `<button data-sec="${k}" class="${cur.repSec === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${dateBar()}<div id="repBody" style="margin-top:12px"></div><div style="height:16px"></div>`;
    renderStaf($('#repBody')); return;
  }
  v.innerHTML = `
  <div class="pagehead"><div><p class="eyebrow">Ringkasan & kontrol</p><h2>Laporan</h2></div></div>
  <div class="seg">${SEC.map(([k, n]) => `<button data-sec="${k}" class="${cur.repSec === k ? 'on' : ''}">${n}</button>`).join('')}</div>
  ${cur.repSec === 'akt' ? '' : `<div class="chips">${P.map(([k, n]) => `<button class="chip ${cur.rep.p === k ? 'on' : ''}" data-preset="${k}">${n}</button>`).join('')}</div>
  <div class="row"><input class="f" type="date" id="rFrom" value="${a}" min="${S.start}"><span class="muted">s/d</span><input class="f" type="date" id="rTo" value="${b}" min="${S.start}"></div>`}
  <div id="repBody" style="margin-top:12px"></div>
  ${cur.repSec === 'akt' ? '' : `<h3>Ekspor & bagikan</h3>
  <div class="card stack">
    <button class="btn block" data-act="csv">Unduh tabel ini (Excel / CSV)</button>
    <button class="btn block" data-act="share">Bagikan laporan ke WhatsApp</button>
    <p class="small muted" style="margin:-4px 0 0">Isi: selisih/minus (boros), efisien/hemat, event/test food, dan NOTE (spoil/rusak + catatan). Pilih 1 tanggal untuk laporan harian, atau Minggu ini / Minggu lalu untuk laporan mingguan.</p>
    <div><label class="fl">Salin ke Google Sheet “UPDATE STOK” untuk tanggal</label>
    <div class="row"><input class="f" type="date" id="gsDate" value="${b}" min="${S.start}"><button class="btn pri" data-act="gsheet">Salin</button></div>
    <p class="small muted" style="margin:6px 0 0">Berisi STOK, MASUK, KELUAR, SISA sesuai urutan barang. Tempel di sel STOK baris pertama tanggal itu.</p></div>
  </div>`}<div style="height:16px"></div>`;
  renderRep(a, b);
}
let repCSV = null;
const datesIn = (a, b) => ledger().dates.filter(d => d >= a && d <= b);
function describe(o) {
  const p = String(o.k).split(':'), t = p[0];
  const iname = id => esc((itemById(id) || {}).name || 'barang');
  if (t === 'mv') return `<b>${iname(p[2])}</b> · ${FLD[p[3]]} ${fmt(o.v)} <span class="muted">(${fshort(p[1])})</span>`;
  if (t === 'op') return `<b>${iname(p[2])}</b> · Hitung fisik ${o.v == null ? 'dihapus' : fmt(o.v)} <span class="muted">(${fshort(p[1])})</span>`;
  if (t === 'sale') return `<b>${esc((menuById(p[2]) || {}).name || 'menu')}</b> · terjual ${fmt(o.v)} <span class="muted">(${fshort(p[1])})</span>`;
  if (t === 'cek') return `Status cek ${fshort(p[1])}: <b>${CEK[o.v || ''] || esc(o.v)}</b>`;
  if (t === 'note') return `Catatan ${fshort(p[1])} diubah`;
  if (t === 'snote') return `Catatan penjualan ${fshort(p[1])} diubah`;
  if (t === 'rev') return o.v ? `Revisi ${fshort(p[1])}: ${revText(o.v)} <span class="badge ${REVST[o.v.st] ? REVST[o.v.st][1] : 'b-grey'}">${REVST[o.v.st] ? REVST[o.v.st][0] : ''}</span>` : 'Permintaan revisi dihapus';
  if (t === 'done') return o.v ? `Menandai laporan ${fshort(p[1])} <b>selesai</b>` : `Membatalkan tanda selesai ${fshort(p[1])}`;
  if (t === 'item') return o.v ? `Barang <b>${esc(o.v.name)}</b> disimpan` : 'Barang dihapus';
  if (t === 'menu') return o.v ? `Menu <b>${esc(o.v.name)}</b> disimpan` : 'Menu dihapus';
  if (t === 'open') return `Stok awal <b>${iname(p[1])}</b> = ${fmt(o.v)}`;
  if (t === 'cfg') return `Pengaturan ${esc(p[1])} diubah`;
  if (t === 'alias') return o.v ? `Nama di struk “${esc(p[1])}” = <b>${esc((menuById(o.v) || {}).name || 'menu')}</b>` : 'Nama struk dilupakan';
  return esc(o.k);
}
function renderRep(a, b) {
  const box = $('#repBody'); const ds = datesIn(a, b); const l = ledger();
  const sec = cur.repSec;
  if (sec === 'akt') {
    const log = M.log.slice().reverse().slice(0, 200);
    repCSV = null;
    box.innerHTML = `<p class="hint">Perubahan terbaru dari semua anggota tim.</p>
      <div class="list">${log.length ? log.map(o => `<div class="act"><div class="av">${esc((o.by || '?').slice(0, 1).toUpperCase())}</div><div class="grow"><div>${describe(o)}</div><div class="meta">${esc(o.by || 'Tanpa nama')} · ${fwhen(o.t)}</div></div></div>`).join('') : '<div class="empty">Belum ada aktivitas.</div>'}</div>`;
    return;
  }
  if (!S.items.length) { box.innerHTML = emptyData(); return; }
  if (sec === 'ring') {
    const rows = activeItems().map(it => {
      const rs = ds.map(d => l.by[it.id][l.idx[d]]);
      const o = { it, awal: rs[0] ? rs[0].open : 0, adj: 0, in: 0, use: 0, ev: 0, sp: 0, akhir: rs.length ? rs[rs.length - 1].close : 0 };
      rs.forEach(r => { o.adj += r.adj; o.in += r.in; o.use += r.use; o.ev += r.ev; o.sp += r.sp; });
      return o;
    });
    repCSV = { name: `stok_${a}_${b}`, rows: [['Barang', 'Satuan', 'Awal', 'Masuk', 'Keluar', 'Rusak', 'Event', 'Koreksi fisik', 'Akhir'], ...rows.map(o => [o.it.name, o.it.unit, rnd(o.awal), rnd(o.in), rnd(o.use), rnd(o.sp), rnd(o.ev), rnd(o.adj), rnd(o.akhir)])] };
    const c = (n, cls = '') => `<td class="${n ? cls : 'z'}">${n ? fmt(n) : '–'}</td>`;
    box.innerHTML = `<p class="hint">${fdate(a)} – ${fdate(b)} · ${ds.length} hari</p><div class="tbl-wrap"><table class="t"><thead><tr><th>Barang</th><th>Awal</th><th>Masuk</th><th>Keluar</th><th>Rusak</th><th>Event</th><th>Koreksi</th><th>Akhir</th></tr></thead><tbody>
      ${rows.map(o => `<tr><td>${esc(o.it.name)}</td><td>${fmt(o.awal)}</td>${c(o.in, 'pos')}${c(o.use)}${c(o.sp, 'neg')}${c(o.ev)}<td class="${o.adj ? (o.adj > 0 ? 'pos' : 'neg') : 'z'}">${o.adj ? fsign(o.adj) : '–'}</td><td><b class="${o.akhir < 0 ? 'neg' : ''}">${fmt(o.akhir)}</b></td></tr>`).join('')}
      </tbody></table></div><p class="small muted">Akhir = Awal + Masuk − Keluar − Rusak − Event ± Koreksi hitung fisik.</p>`;
  } else if (sec === 'kontrol') {
    const ids = [...recipeItemIds()];
    const per = {}; ds.forEach(d => { per[d] = need(d); });
    const sold = ds.filter(d => salesTotal(d) > 0);
    const rows = ids.map(id => { const it = itemById(id); let n = 0, u = 0; const dd = {};
      sold.forEach(d => { const nn = per[d][id] || 0, uu = R(id, d).use; n += nn; u += uu; dd[d] = rnd(nn - uu); });
      return { it, n: rnd(n), u: rnd(u), d: rnd(n - u), dd }; }).filter(o => o.it && o.it.active !== false);
    repCSV = { name: `kontrol_pemakaian_${a}_${b}`, rows: [['Bahan', 'Satuan', 'Seharusnya', 'Dicatat', 'Selisih', ...sold], ...rows.map(o => [o.it.name, o.it.unit, o.n, o.u, o.d, ...sold.map(d => o.dd[d])])] };
    box.innerHTML = sold.length ? `<p class="hint">Dari ${sold.length} hari yang penjualannya sudah diisi. Selisih = seharusnya − dicatat. <b class="neg">Merah (−)</b> = boros, keluar lebih banyak dari seharusnya. <b class="goldc">Kuning (+)</b> = kelebihan, keluar lebih sedikit dari seharusnya.</p>
      <div class="tbl-wrap"><table class="t"><thead><tr><th>Bahan</th><th>Harus</th><th>Dicatat</th><th>Selisih</th></tr></thead><tbody>
      ${rows.map(o => `<tr><td>${esc(o.it.name)}</td><td>${fmt(o.n)}</td><td>${fmt(o.u)}</td><td>${Math.abs(o.d) < 0.01 ? '<span class="badge b-ok">Pas</span>' : `<span class="badge ${o.d < 0 ? 'b-red' : 'b-gold'}">${o.d < 0 ? 'Boros' : 'Kelebihan'} ${fsign(o.d)}</span>`}</td></tr>`).join('')}</tbody></table></div>
      <h3>Selisih per hari</h3><div class="tbl-wrap"><table class="t"><thead><tr><th>Bahan</th>${sold.map(d => `<th>${fshort(d)}</th>`).join('')}</tr></thead><tbody>
      ${rows.map(o => `<tr><td>${esc(o.it.name)}</td>${sold.map(d => { const x = o.dd[d]; return `<td class="${Math.abs(x) < 0.01 ? 'z' : x < 0 ? 'neg' : 'goldc'}">${Math.abs(x) < 0.01 ? '–' : fsign(x)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`
      : '<div class="card empty">Belum ada data penjualan di rentang ini.</div>';
  } else {
    const menus = S.menus; const tot = {}; menus.forEach(m => tot[m.id] = 0);
    ds.forEach(d => { const dy = S.days[d]; if (dy) for (const [k, q] of Object.entries(dy.sales)) tot[k] = (tot[k] || 0) + (+q || 0); });
    const all = menus.reduce((x, m) => x + (m.add ? 0 : tot[m.id] || 0), 0), allAdd = menus.reduce((x, m) => x + (m.add ? tot[m.id] || 0 : 0), 0);
    const rows = menus.filter(m => tot[m.id] || m.active !== false).sort((x, y) => (!!x.add - !!y.add) || tot[y.id] - tot[x.id]);
    const max = Math.max(1, ...rows.map(m => tot[m.id]));
    repCSV = { name: `penjualan_${a}_${b}`, rows: [['Tanggal', ...menus.map(m => m.name + (m.add ? ' (additional)' : '')), 'Total porsi', 'Total additional', 'Catatan penjualan'], ...ds.map(d => { const dy = S.days[d] || { sales: {} }; return [d, ...menus.map(m => +dy.sales[m.id] || 0), salesTotal(d), addTotal(d), dy.snote || '']; })] };
    box.innerHTML = `<div class="bigtotal"><b>${fmt(all)}</b><span>porsi${allAdd ? ` + ${fmt(allAdd)} additional` : ''} · ${fdate(a)} – ${fdate(b)}</span></div>
      <div class="list">${rows.map(m => `<div class="mi"><div class="grow"><div class="nm">${esc(m.name)}${m.add ? ' <span class="badge b-grey">additional</span>' : ''}</div><div class="bar"><i class="aman" style="width:${tot[m.id] / max * 100}%"></i></div></div><div class="qty"><b>${fmt(tot[m.id])}</b><small>${all && !m.add ? Math.round(tot[m.id] / all * 100) + '%' : ''}</small></div></div>`).join('')}</div>`;
  }
}
const csvText = rows => rows.map(r => r.map(v => { v = v == null ? '' : String(v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');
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
/* ---------- laporan WhatsApp (format laporan manual owner) ----------
   Per tanggal hanya selisih resep: Selisih/Minus (boros) dan Efisien/Hemat (kelebihan), plus Event/Test Food.
   NOTE berisi spoil/rusak dan catatan tanggal itu. 1 tanggal = laporan harian, lebih = laporan mingguan.
   Tabel lengkap tetap lewat Unduh tabel (Excel / CSV). */
const BULAN = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
const wnum = n => String(rnd(Math.abs(n))).replace('.', ',');
const wunit = it => { const u = String(it.unit || '').trim().toUpperCase(); return /^(GR|GRAM|G)$/.test(u) ? 'gr' : u === 'ML' ? 'ml' : /^(KG|LTR|LITER|L)$/.test(u) ? ' ' + u.toLowerCase() : ''; };
const wname = s => String(s).split(' / ').pop().toLowerCase().replace(/(^|[\s(\/-])([a-z])/g, (m, p, c) => p + c.toUpperCase()); // "EGG / TELUR" → "Telur"
function waDay(d) {
  const L = [], sold = salesTotal(d) > 0;
  if (sold) {
    const nd = need(d);
    const rows = [...recipeItemIds()].map(id => [itemById(id), rnd((nd[id] || 0) - R(id, d).use)]).filter(([it, x]) => it && it.active !== false && Math.abs(x) >= 0.01);
    rows.filter(([, x]) => x < 0).forEach(([it, x]) => L.push(`- Selisih/Minus ${wname(it.name)} -${wnum(x)}${wunit(it)}`));
    rows.filter(([, x]) => x > 0).forEach(([it, x]) => L.push(`- Efisien/Hemat ${wname(it.name)} +${wnum(x)}${wunit(it)}`));
  } else L.push('- Penjualan belum diisi');
  const ev = activeItems().map(it => [it, R(it.id, d).ev]).filter(([, x]) => x);
  if (ev.length) { L.push('*Event/Test Food*'); ev.forEach(([it, x]) => L.push(`- ${wname(it.name)} ${wnum(x)}${wunit(it)}`)); }
  if (sold && !L.length) L.push('- Pas, tidak ada selisih');
  return L;
}
function waNote(d) {
  const sp = activeItems().map(it => [it, R(it.id, d).sp]).filter(([, x]) => x).map(([it, x]) => `Spoil/Rusak ${wname(it.name)} ${wnum(x)}${wunit(it)}`);
  const n = ((S.days[d] || {}).note || '').trim();
  return sp.concat(n ? [n] : []);
}
function waReport(a, b) {
  const da = pd(a), db = pd(b), ds = [];
  for (let d = a; d <= b; d = addDays(d, 1)) ds.push(d);
  if (a === b) {
    const nt = waNote(a);
    return [`*LAPORAN UPDATE STOCK TANGGAL ${da.getDate()} ${BULAN[da.getMonth()]}*`, '', ...waDay(a), '', nt.length ? 'NOTE:\n' + nt.map(x => '- ' + x).join('\n') : 'NOTE: -'].join('\n');
  }
  const same = da.getMonth() === db.getMonth() && da.getFullYear() === db.getFullYear();
  const head = same ? `${da.getDate()} - ${db.getDate()} ${BULAN[db.getMonth()]} ${db.getFullYear()}` : `${da.getDate()} ${BULAN[da.getMonth()]} - ${db.getDate()} ${BULAN[db.getMonth()]} ${db.getFullYear()}`;
  const L = [`*LAPORAN UPDATE STOCK MINGGUAN TANGGAL ${head}*`, ''];
  const tg = d => `Tgl ${pd(d).getDate()}${same ? '' : ' ' + MON[pd(d).getMonth()]}`;
  ds.forEach(d => { L.push(`${tg(d)} :`, ...waDay(d), ''); });
  const notes = ds.map(d => [d, waNote(d)]).filter(([, n]) => n.length);
  L.push(notes.length ? 'NOTE :\n' + notes.map(([d, n]) => `${tg(d)}:\n` + n.map(x => '- ' + x.replace(/\n+/g, '\n  ')).join('\n')).join('\n\n') : 'NOTE :-');
  return L.join('\n');
}
/* blok mingguan seperti laporan manual: 1–7, 8–14, 15–21, 22–28, 29–akhir bulan */
function weekBlock(d, off) {
  const x = pd(d); let k = Math.min(4, Math.floor((x.getDate() - 1) / 7)) + off, y = x.getFullYear(), m = x.getMonth();
  while (k < 0) { m--; if (m < 0) { m = 11; y--; } k += 5; }
  const a = new Date(y, m, k * 7 + 1), last = new Date(y, m + 1, 0).getDate();
  const b = new Date(y, m, k === 4 ? last : k * 7 + 7);
  return [iso(a), iso(b)];
}

/* ================= LAINNYA ================= */
const IC = {
  box: '<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/></svg>',
  chef: '<svg viewBox="0 0 24 24"><path d="M6 14h12v6H6z"/><path d="M6 14a4 4 0 1 1 2-7.5A4 4 0 0 1 16 6.5 4 4 0 1 1 18 14"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/></svg>',
  users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/></svg>',
  sync: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.6-4.5M4 13a8 8 0 0 0 14.6 4.5"/><path d="M5 3v4h4M19 21v-4h-4"/></svg>'
};
function vMore(v) {
  const m = cur.more;
  if (m === 'pasang') return vPasang(v);
  if (isStaff()) return vMoreStaff(v);
  if (m === 'users') return vUsers(v);
  if (m === 'barang') return vBarang(v);
  if (m === 'resep') return vResep(v);
  if (m === 'backup') return vBackup(v);
  if (m === 'pasang') return vPasang(v);
  const nav = (k, ic, t, s) => `<div class="nav-li" data-act="more" data-more="${k}"><div class="ic">${IC[ic]}</div><div class="grow"><b>${t}</b><small>${s}</small></div><span class="chev">›</span></div>`;
  const n = Object.keys(M.pending).length;
  v.innerHTML = `<div class="pagehead"><div><p class="eyebrow">Pengaturan</p><h2>Lainnya</h2></div></div>
  <div class="card profile"><div class="av lg">${esc((M.user || '?').slice(0, 1).toUpperCase())}</div><div class="grow"><b>${esc(M.user || 'Belum masuk')}</b><small>${M.me ? ROLE[M.me.role] + ' · ' : ''}${API ? (M.lastSync ? 'Sinkron terakhir ' + fwhen(M.lastSync) : 'Belum pernah sinkron') : 'Mode lokal (tanpa server)'}${n ? ` · ${n} perubahan menunggu` : ''}</small></div>
    <button class="btn sm" data-act="syncNow">${IC.sync}Sinkron</button></div>
  <div class="list" style="margin-top:12px">
    ${nav('barang', 'box', 'Daftar barang', `${activeItems().length} barang aktif · tambah, ubah, batas minimum`)}
    ${nav('resep', 'chef', 'Menu & resep', `${S.menus.filter(m => m.active !== false).length} menu · bahan per porsi`)}
    ${API ? nav('users', 'users', 'Pengguna & akses', 'Akun karyawan, PIN pribadi, peran') : ''}
    ${nav('pasang', 'phone', 'Bagikan ke tim & pasang di HP', 'Link aplikasi, cara install')}
    ${nav('backup', 'save', 'Backup & impor', 'Simpan salinan data ke file')}
  </div>
  <h3>Akun di HP ini</h3>
  <div class="card stack">
    ${API ? '<button class="btn block" data-act="myPin">Ganti PIN saya</button>' : `<div class="row"><input class="f" id="userName" value="${esc(M.user)}" placeholder="Nama kamu"><button class="btn" data-act="saveUser">Ganti nama</button></div>`}
    <button class="btn ghost block" data-act="logout">Keluar dari HP ini</button>
  </div>
  <p class="foot">Versi ${APP_VERSION} · ${esc(S.name)}</p>`;
}
const backBtn = () => `<button class="back" data-act="more" data-more="">‹ Lainnya</button>`;
function vBarang(v) {
  const list = filterItems(S.items);
  v.innerHTML = `${backBtn()}<div class="pagehead"><h2>Daftar barang</h2></div>
  <button class="btn pri block" data-act="newItem">+ Tambah barang baru</button>
  ${searchBox('Cari barang…')}${catChips()}
  <div class="list">${list.map(it => `<div class="li" data-act="editItem" data-id="${it.id}"><div class="grow"><div class="nm" style="${it.active !== false ? '' : 'opacity:.45'}">${esc(it.name)}</div><div class="meta">${esc(it.unit || '-')} · ${CATS[it.cat] || ''}${it.min ? ' · min ' + fmt(it.min) : ''}${it.active !== false ? '' : ' · disembunyikan'}</div></div><span class="chev">›</span></div>`).join('') || '<div class="empty">Kosong</div>'}</div><div style="height:16px"></div>`;
}
function vResep(v) {
  v.innerHTML = `${backBtn()}<div class="pagehead"><h2>Menu & resep</h2></div><p class="hint">Isi bahan yang terpakai untuk <b>1 porsi</b>. Dipakai untuk mencocokkan penjualan dengan pemakaian dapur.</p>
  <button class="btn pri block" data-act="newMenu">+ Tambah menu</button>
  <div class="list" style="margin-top:12px">${S.menus.map(m => `<div class="li" data-act="editMenu" data-id="${m.id}"><div class="grow"><div class="nm" style="${m.active !== false ? '' : 'opacity:.45'}">${esc(m.name)} ${m.add ? '<span class="badge b-grey">additional</span>' : ''}${m.check ? '<span class="badge b-gold">perlu dicek</span>' : ''}</div><div class="meta">${m.recipe.length ? m.recipe.map(r => `${fmt(r.qty)} ${esc((itemById(r.item) || {}).name || '?')}`).join(' · ') : 'Belum ada bahan'}${m.active !== false ? '' : ' · disembunyikan'}</div></div><span class="chev">›</span></div>`).join('')}</div><div style="height:16px"></div>`;
}
function menuSheet(m) {
  const isNew = !m; m = m || { id: '', name: '', active: true, recipe: [] };
  const opts = sel => S.items.filter(i => i.active !== false || i.id === sel).map(i => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(i.name)} (${esc(i.unit)})</option>`).join('');
  const recRow = r => `<div class="rec"><select class="f" data-r="item"><option value="">– pilih bahan –</option>${opts(r.item)}</select><input class="f" data-r="qty" inputmode="decimal" value="${ival(r.qty)}" placeholder="Jml"><button class="ib" data-act="delRec">×</button></div>`;
  openSheet(isNew ? 'Menu baru' : m.name, `<div id="menuForm" data-id="${m.id}">
    <label class="fl">Nama menu</label><input class="f" name="name" value="${esc(m.name)}">
    <label class="fl">Bahan per 1 porsi</label><div id="recs">${m.recipe.map(recRow).join('')}</div>
    <template id="recTpl">${recRow({ item: '', qty: '' })}</template>
    <button class="btn sm" style="margin-top:8px" data-act="addRec">+ Tambah bahan</button>
    <label class="row" style="margin-top:14px;gap:8px"><input type="checkbox" name="add" ${m.add ? 'checked' : ''}> Menu additional (tambahan, tidak masuk total porsi)</label>
    ${isNew ? '' : `<label class="row" style="margin-top:8px;gap:8px"><input type="checkbox" name="active" ${m.active !== false ? 'checked' : ''}> Tampilkan di daftar penjualan</label>`}
    <div class="btns"><button class="btn pri block" data-act="saveMenu">Simpan</button>
    ${isNew ? '' : `<button class="btn danger block" data-act="delMenu" data-id="${m.id}">Hapus menu</button>`}</div></div>`);
}
function vBackup(v) {
  v.innerHTML = `${backBtn()}<div class="pagehead"><h2>Backup & impor</h2></div>
  <div class="card stack"><p class="hint" style="margin:0">Data tim tersimpan di Google Sheet milik owner, jadi aman walau HP hilang. Backup ini salinan tambahan.</p>
  <button class="btn pri block" data-act="backup">Unduh file backup (.json)</button></div>
  <h3>Impor file backup</h3>
  <div class="card stack"><p class="hint" style="margin:0">Memasukkan isi file backup ke data tim. Angka di file akan <b>menimpa</b> angka yang sama di data tim.</p>
  <button class="btn ghost block" data-act="restore">Pilih file backup…</button></div><div style="height:16px"></div>`;
}
let deferredPrompt = null;
function vPasang(v) {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const link = location.origin + location.pathname;
  v.innerHTML = `${backBtn()}<div class="pagehead"><h2>Bagikan & pasang</h2></div>
  <div class="card stack"><div class="eyebrow">Link aplikasi</div><div class="linkbox">${esc(link)}</div>
  <div class="row"><button class="btn grow" data-act="copyLink">Salin link</button><button class="btn pri grow" data-act="shareLink">Bagikan ke tim</button></div>
  <p class="small muted" style="margin:0">Anggota tim membuka link ini, lalu masuk dengan nama & PIN pribadi masing-masing (dibuat owner/admin di <b>Pengguna & akses</b>).</p></div>
  ${standalone ? '<div class="banner ok">✓ Aplikasi sudah terpasang di perangkat ini.</div>' : ''}
  ${deferredPrompt ? '<button class="btn pri block" style="margin-top:12px" data-act="install">Pasang di perangkat ini</button>' : ''}
  <h3>Android (Chrome)</h3><div class="card small">Buka link di <b>Chrome</b> → menu <b>⋮</b> → <b>Instal aplikasi</b> / <b>Tambahkan ke layar utama</b>.</div>
  <h3>iPhone (Safari)</h3><div class="card small">Buka link di <b>Safari</b> → tombol <b>Bagikan</b> → <b>Tambahkan ke Layar Utama</b>.</div>
  <h3>Laptop / komputer</h3><div class="card small">Buka link di Chrome atau Edge. Bisa dipasang lewat ikon install di kolom alamat.</div>
  <h3>Tanpa internet</h3><div class="card small">Setelah dibuka sekali, aplikasi tetap bisa dipakai tanpa sinyal. Catatan disimpan di HP dan otomatis terkirim ke tim begitu ada internet (lihat status di kanan atas).</div><div style="height:16px"></div>`;
}

/* ---------- login (akun pribadi: nama + PIN) ---------- */
function showLogin(msg) {
  const el = $('#login');
  el.innerHTML = `<div class="login-card">
    <svg class="logo lg" viewBox="0 0 966 547" role="img" aria-label="KO PO THAI"><use href="#kpt-logo"/></svg>
    <h1>Stok Dapur</h1>
    <p class="muted">Masuk dengan nama & PIN pribadi kamu.</p>
    ${msg ? `<div class="banner red">${esc(msg)}</div>` : ''}
    <label class="fl">Nama</label><input class="f" id="lgName" value="${esc(M.user)}" placeholder="mis. Rommy" autocomplete="username" autocapitalize="words">
    <label class="fl">PIN pribadi</label><input class="f" id="lgPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" placeholder="6 angka" autocomplete="current-password">
    <button class="btn gold block" id="lgBtn" data-act="login">Masuk</button>
    <p class="small muted" id="lgMsg"></p>
    <p class="small muted">Belum punya PIN? Minta ke owner/admin. Jangan pinjamkan PIN: semua isian tercatat atas nama kamu.</p></div>`;
  el.classList.add('on');
}
async function doLogin() {
  const name = $('#lgName').value.trim(), pin = $('#lgPin').value.trim(), msg = $('#lgMsg'), btn = $('#lgBtn');
  if (!name) { msg.textContent = 'Isi nama kamu dulu.'; return; }
  if (!pin) { msg.textContent = 'Isi PIN kamu.'; return; }
  if (!navigator.onLine) { msg.textContent = 'Untuk masuk, perangkat perlu internet.'; return; }
  btn.disabled = true; btn.textContent = 'Memeriksa…';
  const fail = t => { msg.textContent = t; btn.disabled = false; btn.textContent = 'Masuk'; };
  try {
    const res = await api({ action: 'login', name, pin });
    if (!res.ok) {
      return fail(res.err === 'wait' ? 'Terlalu banyak percobaan salah. Tunggu 15 menit, lalu coba lagi.'
        : res.err === 'login' ? 'Nama atau PIN salah.' + (res.left != null && res.left <= 2 ? ` Sisa ${res.left} kali percobaan.` : '')
        : res.err === 'pin' ? 'Server belum diperbarui ke sistem akun pribadi. Hubungi admin.' : 'Gagal masuk. Coba lagi.');
    }
    // Akun lain dari sebelumnya → data di HP ini dihapus dulu (karyawan tidak boleh mewarisi data owner).
    if (!M.me || M.me.id !== res.me.id) { if (M.me) M.pending = {}; resetData(); }
    delete M.pin; M.tok = res.tok; M.me = res.me; M.dataV = DATA_V; M.user = res.me.name; save(true); applyRole();
    btn.textContent = 'Mengunduh data…';
    const total = res.rev;
    await sync({ progress: c => { msg.textContent = `Mengunduh data… ${Math.min(100, Math.round(c / Math.max(1, total) * 100))}%`; } });
    $('#login').classList.remove('on'); setTab(isStaff() ? 'input' : cur.tab); toast(`Selamat datang, ${res.me.name}`);
  } catch (e) { fail('Gagal terhubung. Coba lagi.'); }
}

/* ---------- backup / impor ---------- */
function stateToOps(d) {
  const ops = [];
  (d.items || []).forEach(it => ops.push([`item:${it.id}`, itemVal(it)]));
  Object.entries(d.open || {}).forEach(([id, q]) => ops.push([`open:${id}`, +q || 0]));
  (d.menus || []).forEach(m => ops.push([`menu:${m.id}`, menuVal(m)]));
  for (const [dt, dy] of Object.entries(d.days || {})) {
    for (const [id, m] of Object.entries(dy.mv || {})) for (const f of ['in', 'use', 'ev', 'sp']) if (+m[f]) ops.push([`mv:${dt}:${id}:${f}`, +m[f]]);
    for (const [id, q] of Object.entries(dy.op || {})) ops.push([`op:${dt}:${id}`, +q]);
    for (const [mid, q] of Object.entries(dy.sales || {})) if (+q) ops.push([`sale:${dt}:${mid}`, +q]);
    if (dy.cek) ops.push([`cek:${dt}`, dy.cek]);
    if (dy.note) ops.push([`note:${dt}`, dy.note]);
    if (dy.snote) ops.push([`snote:${dt}`, dy.snote]);
  }
  if (d.name) ops.push(['cfg:name', d.name]);
  if (d.start) ops.push(['cfg:start', d.start]);
  return ops;
}
function doBackup() { download(`backup-stok-kopothai-${today()}.json`, JSON.stringify(S), 'application/json'); toast('File backup diunduh'); }
function doRestore(file) {
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const d = JSON.parse(fr.result);
      if (!d || !Array.isArray(d.items) || typeof d.days !== 'object') throw new Error('format');
      const ops = stateToOps(d);
      if (!confirm(`File berisi ${d.items.length} barang dan ${Object.keys(d.days).length} hari catatan (${ops.length} angka).\nMasukkan ke data tim?`)) return;
      setMany(ops); render(); toast('Data diimpor, sedang dikirim ke tim…');
    } catch (e) { alert('File tidak bisa dibaca. Pastikan ini file backup dari aplikasi Stok KO PO THAI.'); }
  };
  fr.readAsText(file);
}

/* ================= KARYAWAN: CATAT CEPAT =================
   Hanya hari ini & kemarin. Tidak menampilkan stok buku / sisa supaya hitung fisik jujur
   (dibandingkan otomatis di monitoring owner). */
function vInputStaff(v) {
  const t = today(), y = addDays(t, -1);
  if (cur.date !== t && cur.date !== y) cur.date = t;
  cur.mode = 'mv';
  if (!S.items.length) { v.innerHTML = `<div class="pagehead"><h2>Catat</h2></div>${emptyData()}`; return; }
  const d = cur.date, dy = dayRec(d) || { cek: '', note: '' }, lk = dayLock(d), locked = !!lk;
  v.innerHTML = `
  <div class="pagehead"><div><p class="eyebrow">Laporan dapur</p><h2>Halo, ${esc(M.user)}</h2></div></div>
  <div class="seg st-day">${[[t, 'Hari ini'], [y, 'Kemarin']].map(([x, n]) => `<button data-sday="${x}" class="${d === x ? 'on' : ''}">${n}<small>${fdate(x)}</small></button>`).join('')}</div>
  ${locked ? `<div class="banner red" style="margin-top:0;flex-wrap:wrap">🔒 ${lk.cek ? `Tanggal ini sudah dicek owner (${esc(CEK[lk.cek] || lk.cek)}).` : `Laporan sudah ditandai selesai oleh ${lk.done.map(([n, t]) => `${esc(n)} jam ${ftime(t)}`).join(', ')}.`} Isian tidak bisa diubah lagi. Ada yang salah? <button class="btn sm" data-act="rvOpen">Ajukan revisi</button></div>` : ''}
  <p class="hint">Cek <b>setiap barang</b>: isi yang <b>masuk</b> (datang/belanja), <b>keluar</b> (dipakai), <b>rusak</b>, atau untuk <b>event</b>. Kalau tidak ada perubahan atau stok habis, ketuk <b>✓ Tidak ada</b>. <b>Awal</b> dan <b>Sisa</b> terhitung otomatis.</p>
  ${searchBox('Cari barang…')}
  <div class="card prog" id="stProg"></div>
  ${catChips()}
  <div class="stack" id="inList"></div>
  <h3>Catatan untuk owner</h3>
  <div class="card"><textarea class="f" id="dayNote" rows="3" ${locked ? 'disabled' : ''} placeholder="mis. barang rusak, ada event, barang datang telat…">${esc(dy.note || '')}</textarea></div>
  <div class="card st-done" id="stDone" style="margin-top:12px"></div>
  <div style="height:16px"></div>`;
  renderInList(); renderStDone();
}
function renderStaffList(box) {
  const d = cur.date, dy = dayRec(d), lk = !!dayLock(d);
  let list = filterItems(activeItems());
  if (cur.todo) list = list.filter(it => !isCk(d, it.id));
  renderProg();
  if (!list.length) { box.innerHTML = cur.todo ? '<div class="card empty okc"><b>✓ Semua barang sudah dicek.</b></div>' : '<div class="card empty">Tidak ada barang.</div>'; return; }
  box.innerHTML = list.map(it => {
    const by = whoFilled(d, it.id), r = R(it.id, d), m = (dy && dy.mv[it.id]) || {}, ck = isCk(d, it.id);
    const other = by && by[0] !== M.user ? `<em class="who">✎ ${esc(by[0])}</em>` : '';
    const f = (k, lb) => `<label class="${k}"><span>${lb}</span><input data-f="${k}" inputmode="decimal" enterkeyhint="next" value="${ival(m[k])}" placeholder="0" ${lk ? 'disabled' : ''}></label>`;
    return `<div class="card it st ${ck ? 'filled' : 'todo'}" data-id="${it.id}"><div class="it-h"><div class="nm">${esc(it.name)}<small>${esc(it.unit)}</small>${r.open <= 0 ? '<span class="badge b-grey">Habis</span>' : ''}${other}</div>
      <div class="flow"><span class="sisa">Sisa <b class="${r.book < 0 ? 'neg' : ''}">${fmt(r.book)}</b></span></div></div>
      <div class="g5 stg"><label class="aw"><span>Awal</span><input value="${String(rnd(r.open)).replace('.', ',')}" readonly tabindex="-1" aria-label="Awal (otomatis)"></label>${f('in', 'Masuk')}${f('use', 'Keluar')}${f('sp', 'Rusak')}${f('ev', 'Event')}</div>
      <div class="stf">${stFoot(it.id, d)}</div></div>`;
  }).join('');
}
/* ---------- cek kelengkapan isian karyawan ----------
   Barang dianggap sudah dicek kalau ada isian apa pun hari itu (termasuk 0 lewat tombol "Tidak ada").
   Angka yang jauh dari biasanya (median 14 hari terakhir) diberi peringatan supaya salah ketik ketahuan. */
const isCk = (d, id) => { const dy = S.days[d]; return !!(dy && ((dy.ck && dy.ck[id]) || dy.mv[id])); };
function ckList(d) { const its = activeItems(); return { todo: its.filter(it => !isCk(d, it.id)), of: its.length }; }
function oddVal(id, d, f) {
  const dy = S.days[d], v = dy && dy.mv[id] ? +dy.mv[id][f] || 0 : 0; if (!v) return null;
  const xs = [];
  for (let i = 1; i <= 14; i++) { const p = S.days[addDays(d, -i)]; const x = p && p.mv[id] ? +p.mv[id][f] || 0 : 0; if (x > 0) xs.push(x); }
  if (xs.length < 3) return null;
  xs.sort((a, b) => a - b); const med = xs[Math.floor(xs.length / 2)];
  if (v >= med * 3 && v - med >= 5) return { v, med, hi: true };
  if (f === 'use' && med >= 8 && v * 4 <= med) return { v, med, hi: false };
  return null;
}
function stWarns(id, d) {
  const r = R(id, d), w = [];
  if (r.book < 0) w.push('Sisa minus. Ada barang masuk yang belum dicatat, atau Keluar salah ketik?');
  for (const f of ['in', 'use', 'sp', 'ev']) { const o = oddVal(id, d, f); if (o) w.push(`${FLD[f]} ${fmt(o.v)} jauh ${o.hi ? 'lebih besar' : 'lebih kecil'} dari biasanya (sekitar ${fmt(o.med)}). Sudah benar?`); }
  return w;
}
function stFoot(id, d) {
  const w = stWarns(id, d), lk = !!dayLock(d), habis = R(id, d).open <= 0;
  return `${w.map(x => `<div class="stw">⚠️ ${x}</div>`).join('')}${isCk(d, id) ? '<span class="ckok">✓ Sudah dicek</span>'
    : lk ? '<span class="cktodo">Belum dicek</span>' : `<button class="btn sm ckbtn" data-act="nil">✓ ${habis ? 'Tetap habis, tidak ada yang masuk' : 'Tidak ada masuk/keluar'}</button>`}`;
}
function renderProg() {
  const box = $('#stProg'); if (!box) return;
  const d = cur.date, { todo, of } = ckList(d), n = of - todo.length;
  box.innerHTML = `<div class="prog-h"><b>${n} dari ${of} barang sudah dicek</b>${todo.length ? `<button class="chip ${cur.todo ? 'on' : ''}" data-act="todo">Belum dicek (${todo.length})</button>` : '<span class="okc small"><b>✓ Lengkap</b></span>'}</div>
    <div class="bar"><i style="width:${of ? Math.round(n / of * 100) : 0}%"></i></div>`;
}
function doneSheet() {
  const d = cur.date, { todo } = ckList(d);
  const odd = activeItems().map(it => [it, stWarns(it.id, d)]).filter(([, w]) => w.length);
  openSheet('Tandai selesai · ' + fdate(d), `<div class="stack">
    ${todo.length ? `<div class="banner red" style="margin:0;display:block"><b>${todo.length} barang belum dicek:</b><div class="small" style="margin-top:4px">${todo.map(it => esc(it.name)).join(', ')}</div></div>` : '<div class="banner ok" style="margin:0">✓ Semua barang sudah dicek.</div>'}
    ${odd.length ? `<div class="banner" style="margin:0;display:block"><b>Cek lagi angka ini:</b>${odd.map(([it, w]) => `<div class="small" style="margin-top:4px"><b>${esc(it.name)}</b>: ${w.join(' ')}</div>`).join('')}</div>` : ''}
    ${todo.length || odd.length ? '<button class="btn gold block" data-act="stBack">Kembali & periksa</button>' : ''}
    ${todo.length ? `<button class="btn block" data-act="stNil">Semua ${todo.length} barang itu memang tidak ada masuk/keluar, tandai selesai</button>` : `<button class="btn ${odd.length ? '' : 'gold'} block" data-act="stOk">${odd.length ? 'Angkanya sudah benar, tandai selesai' : 'Tandai selesai'}</button>`}
    <p class="small muted" style="margin:0">Setelah ditandai selesai, isian tanggal ini tidak bisa diubah lagi oleh karyawan. Kalau nanti ada yang salah, ajukan revisi ke owner.</p></div>`);
}
function markDone(d, nil) {
  if (nil && nil.length) setMany(nil.map(it => [`mv:${d}:${it.id}:in`, 0]));
  set(`done:${d}:${M.me.id}`, Date.now()); scheduleSync(200); closeSheet(); render();
  toast('Laporan ditandai selesai. Terima kasih!');
}
/* ---------- kunci tanggal & permintaan revisi ----------
   Tanggal terkunci untuk karyawan kalau owner sudah memberi status cek atau ada yang menandai selesai.
   Setelah itu karyawan hanya bisa mengajukan revisi (rev:TGL:IDAKUN-xxx); owner menerapkan atau menolak. */
function dayLock(d) {
  const dy = S.days[d]; if (!dy) return null;
  const done = Object.entries(dy.done || {}).map(([u, t]) => [(M.by[`done:${d}:${u}`] || [u])[0], t]);
  return dy.cek || done.length ? { cek: dy.cek, done } : null;
}
const FLDX = { in: 'Masuk', use: 'Keluar', sp: 'Rusak', ev: 'Event', ph: 'Hitung sisa' };
const REVST = { wait: ['menunggu', 'b-gold'], ok: ['diterima', 'b-ok'], no: ['ditolak', 'b-red'] };
function revText(r) {
  const nm = r.item ? esc((itemById(r.item) || {}).name || r.item) : '';
  return (nm ? `<b>${nm}</b> · ${FLDX[r.f] || ''} ${fval(r.old)} → <b>${fval(r.v)}</b> ` : '') + `<span class="muted">“${esc(r.note || '')}”</span>`;
}
const revCur = (d, it, f) => { const dy = S.days[d]; if (!dy) return null; if (f === 'ph') return dy.op[it] != null ? dy.op[it] : null; return dy.mv[it] ? +dy.mv[it][f] || 0 : 0; };
function renderStDone() {
  const box = $('#stDone'); if (!box || !M.me || !isStaff()) return;
  const d = cur.date, dy = dayRec(d), lk = dayLock(d);
  const { todo, of } = ckList(d);
  const myDone = dy && dy.done && dy.done[M.me.id], n = Object.keys(M.pending).length;
  const mine = dy && dy.rev ? Object.entries(dy.rev).filter(([k]) => k.startsWith(M.me.id + '-')).sort() : [];
  box.innerHTML = `<b>Isian kamu · ${fdate(d)}</b><div class="small muted">${of - todo.length} dari ${of} barang sudah dicek</div>
  <div class="small ${n ? 'goldc' : 'okc'}" style="margin:8px 0">${n ? `⏳ ${n} isian menunggu internet. Jangan keluar dari aplikasi dulu.` : '✓ Semua isian sudah terkirim ke server.'}</div>
  ${lk ? `${myDone ? `<div class="banner ok" style="margin:0 0 8px">✓ Kamu menandai laporan selesai jam ${ftime(myDone)}.</div>` : ''}<button class="btn block" data-act="rvOpen">Ajukan revisi ke owner</button>`
    : '<button class="btn gold block" data-act="stDone">Selesai — laporan sudah lengkap</button><p class="small muted" style="margin:6px 0 0">Setelah ditandai selesai, isian tanggal ini terkunci. Perubahan berikutnya lewat permintaan revisi ke owner.</p>'}
  ${mine.length ? `<div style="margin-top:12px"><b class="small">Permintaan revisi kamu</b>${mine.map(([, r]) => `<div class="issue"><span class="badge ${(REVST[r.st] || REVST.wait)[1]}">${(REVST[r.st] || REVST.wait)[0]}</span><div>${revText(r)}</div></div>`).join('')}</div>` : ''}`;
}
function revSheet() {
  const d = cur.date;
  openSheet('Ajukan revisi · ' + fdate(d), `<div class="stack">
    <p class="small muted" style="margin:0">Owner akan menerima atau menolak permintaan ini. Kamu bisa lihat statusnya di bawah halaman Catat.</p>
    <div><label class="fl">Barang</label><select class="f" id="rvItem"><option value="">– Lainnya (tulis di alasan) –</option>${activeItems().map(i => `<option value="${i.id}">${esc(i.name)} (${esc(i.unit)})</option>`).join('')}</select></div>
    <div id="rvFWrap"><label class="fl">Kolom</label><select class="f" id="rvF">${Object.entries(FLDX).filter(([k]) => k !== 'ph' || !isStaff()).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>
    <div class="small muted" id="rvNow"></div>
    <div id="rvVWrap"><label class="fl">Angka yang benar</label><input class="f" id="rvV" inputmode="decimal" placeholder="mis. 20"></div>
    <div><label class="fl">Alasan</label><textarea class="f" id="rvNote" rows="2" maxlength="300" placeholder="mis. salah ketik, seharusnya 20"></textarea></div>
    <p class="small muted" id="rvMsg" style="margin:0"></p>
    <button class="btn pri block" data-act="rvSend">Kirim ke owner</button></div>`);
  updRvNow();
}
function updRvNow() {
  const it = $('#rvItem').value, f = $('#rvF').value, box = $('#rvNow');
  $('#rvFWrap').style.display = $('#rvVWrap').style.display = it ? '' : 'none';
  if (!it) { box.textContent = 'Pilih barangnya, atau tulis revisinya di kolom alasan.'; return; }
  const v = revCur(cur.date, it, f); box.textContent = `Isian sekarang: ${v == null ? 'kosong' : fmt(v)}`;
}
function revSend() {
  const d = cur.date, it = $('#rvItem').value, f = $('#rvF').value, raw = $('#rvV').value.trim(), note = $('#rvNote').value.trim(), msg = $('#rvMsg');
  if (it && raw === '') { msg.textContent = 'Isi angka yang benar.'; return; }
  if (it && num(raw) < 0) { msg.textContent = 'Angka tidak boleh minus.'; return; }
  if (!note) { msg.textContent = 'Tulis alasannya.'; return; }
  const val = { item: it, f: it ? f : '', v: it ? num(raw) : null, old: it ? revCur(d, it, f) : null, note, st: 'wait' };
  set(`rev:${d}:${M.me.id}-${Date.now().toString(36)}`, val); scheduleSync(200);
  closeSheet(); toast('Permintaan revisi terkirim ke owner'); render();
}
function revPending() {
  const out = [];
  for (const [d, dy] of Object.entries(S.days)) for (const [id, r] of Object.entries(dy.rev || {}))
    if (r && r.st === 'wait') out.push({ d, id, r, who: (M.by[`rev:${d}:${id}`] || ['?'])[0] });
  return out.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
}
function revCard() {
  if (!API) return '';
  const L = revPending(); if (!L.length) return '';
  return `<div class="card rev-card"><b>📝 Permintaan revisi dari karyawan (${L.length})</b>${L.map(x => {
    const can = x.r.item && x.r.f && x.r.v != null;
    return `<div class="issue"><span class="badge b-gold">?</span><div class="grow"><b>${esc(x.who)}</b> · ${fshort(x.d)} · ${revText(x.r)}
      <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">${can ? `<button class="btn sm pri" data-act="rvOk" data-d="${x.d}" data-id="${x.id}">Terapkan</button>` : `<button class="btn sm pri" data-act="rvDone" data-d="${x.d}" data-id="${x.id}">Sudah ditangani</button>`}
      <button class="btn sm" data-act="rvNo" data-d="${x.d}" data-id="${x.id}">Tolak</button>${x.d !== cur.date ? `<button class="btn sm ghost" data-act="rvGo" data-d="${x.d}">Buka ${fshort(x.d)}</button>` : ''}</div></div></div>`;
  }).join('')}</div>`;
}
function revDecide(d, id, act) {
  const dy = S.days[d], r = dy && dy.rev && dy.rev[id]; if (!r) return;
  const ops = [];
  if (act === 'rvOk') ops.push([r.f === 'ph' ? `op:${d}:${r.item}` : `mv:${d}:${r.item}:${r.f}`, r.v]);
  ops.push([`rev:${d}:${id}`, Object.assign({}, r, { st: act === 'rvNo' ? 'no' : 'ok', rby: M.user, rt: Date.now() })]);
  setMany(ops); toast(act === 'rvOk' ? 'Revisi diterapkan' : act === 'rvNo' ? 'Revisi ditolak' : 'Ditandai sudah ditangani'); render();
}

function vMoreStaff(v) {
  const n = Object.keys(M.pending).length;
  v.innerHTML = `<div class="pagehead"><div><p class="eyebrow">Akun</p><h2>Lainnya</h2></div></div>
  <div class="card profile"><div class="av lg">${esc((M.user || '?').slice(0, 1).toUpperCase())}</div><div class="grow"><b>${esc(M.user)}</b><small>Karyawan · ${M.lastSync ? 'sinkron ' + fwhen(M.lastSync) : 'belum sinkron'}${n ? ` · ${n} menunggu` : ''}</small></div>
    <button class="btn sm" data-act="syncNow">${IC.sync}Sinkron</button></div>
  <div class="list" style="margin-top:12px"><div class="nav-li" data-act="more" data-more="pasang"><div class="ic">${IC.phone}</div><div class="grow"><b>Pasang di HP</b><small>Cara install aplikasi</small></div><span class="chev">›</span></div></div>
  <h3>Akun</h3>
  <div class="card stack"><button class="btn block" data-act="myPin">Ganti PIN saya</button><button class="btn ghost block" data-act="logout">Keluar / ganti orang</button></div>
  <p class="hint">Kamu masuk sebagai <b>Karyawan</b>: bisa mengisi Catat untuk hari ini & kemarin. Tanggal yang sudah dicek owner terkunci. Semua isian tercatat atas nama kamu, jadi selalu keluar kalau HP dipakai bergantian.</p>
  <p class="foot">Versi ${APP_VERSION} · ${esc(S.name)}</p>`;
}

/* ================= PIN SAYA ================= */
function myPinSheet() {
  openSheet('Ganti PIN saya', `<div class="stack">
    <div><label class="fl">PIN lama</label><input class="f" id="pOld" type="password" inputmode="numeric" maxlength="8" autocomplete="current-password"></div>
    <div><label class="fl">PIN baru (6 angka)</label><input class="f" id="pNew" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></div>
    <div><label class="fl">Ulangi PIN baru</label><input class="f" id="pNew2" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></div>
    <p class="small muted" id="pMsg" style="margin:0"></p>
    <button class="btn pri block" data-act="savePin">Simpan PIN baru</button></div>`);
}
async function savePin() {
  const o = $('#pOld').value.trim(), a = $('#pNew').value.trim(), b = $('#pNew2').value.trim(), msg = $('#pMsg');
  if (!/^\d{6}$/.test(a)) { msg.textContent = 'PIN baru harus 6 angka.'; return; }
  if (a !== b) { msg.textContent = 'Ulangan PIN baru tidak sama.'; return; }
  if (/^(\d)\1{5}$/.test(a) || '0123456789'.includes(a) || '9876543210'.includes(a)) { msg.textContent = 'PIN terlalu mudah ditebak. Pilih angka lain.'; return; }
  if (!navigator.onLine) { msg.textContent = 'Ganti PIN perlu internet.'; return; }
  msg.textContent = 'Menyimpan…';
  try {
    const res = await call('mypin', { old: o, pin: a });
    if (!res.ok) { msg.textContent = res.err === 'login' ? 'PIN lama salah.' : 'Gagal menyimpan. Coba lagi.'; return; }
    M.tok = res.tok; save(true); closeSheet(); toast('PIN sudah diganti.');
  } catch (e) { msg.textContent = 'Gagal terhubung. Coba lagi.'; }
}

/* ================= PENGGUNA & AKSES (admin) ================= */
let USERS = null;
const UERR = { dupe: 'Nama sudah dipakai orang lain.', nama: 'Isi nama dulu.', lastadmin: 'Harus ada minimal 1 Owner/Admin yang aktif.', nf: 'Akun tidak ditemukan.', role: 'Hanya Owner/Admin yang boleh.', net: 'tidak ada koneksi' };
const fago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 2 ? 'baru saja' : m < 60 ? m + ' menit lalu' : Math.round(m / 60) + ' jam lalu'; };
async function loadUsers() {
  if (USERS && USERS.loading) return;
  const prev = USERS ? USERS.list : [];
  USERS = { list: prev, loading: true };
  try { const res = await call('users'); USERS = res.ok ? { list: res.users, at: Date.now() } : { list: prev, err: res.err }; }
  catch (e) { USERS = { list: prev, err: 'net' }; }
  if (cur.tab === 'more' && cur.more === 'users') { if ($('#sheet').classList.contains('on')) pendingRender = true; else render(); }
}
function vUsers(v) {
  if (!USERS) loadUsers();
  const L = USERS ? USERS.list : [];
  const row = u => `<div class="li" data-act="uEdit" data-id="${u.id}"><div class="av">${esc(u.name.slice(0, 1).toUpperCase())}</div><div class="grow"><div class="nm" style="${u.active ? '' : 'opacity:.45'}">${esc(u.name)}${M.me && u.id === M.me.id ? ' <small class="muted">(kamu)</small>' : ''}</div><div class="meta">${u.active ? (u.seen ? 'Aktif ' + fago(u.seen) : 'Tidak aktif dalam 6 jam terakhir') : 'Nonaktif · tidak bisa masuk'}</div></div><span class="badge ${u.role === 'admin' ? 'b-gold' : 'b-grey'}">${ROLE[u.role]}</span><span class="chev">›</span></div>`;
  const ad = L.filter(u => u.role === 'admin'), st = L.filter(u => u.role !== 'admin');
  v.innerHTML = `${backBtn()}<div class="pagehead"><h2>Pengguna & akses</h2></div>
  <button class="btn pri block" data-act="uNew">+ Tambah orang</button>
  ${USERS && USERS.err ? `<div class="banner red">Gagal memuat daftar (${esc(UERR[USERS.err] || USERS.err)}). <button class="btn sm" data-act="uReload">Coba lagi</button></div>` : ''}
  ${(!USERS || USERS.loading) && !L.length ? '<div class="card empty" style="margin-top:12px">Memuat…</div>' : ''}
  ${st.length ? `<h3>Karyawan</h3><div class="list">${st.map(row).join('')}</div>` : ''}
  ${ad.length ? `<h3>Owner / Admin</h3><div class="list">${ad.map(row).join('')}</div>` : ''}
  <h3>Hak akses</h3>
  <div class="card small stack">
    <div><b>Karyawan</b>: hanya menu <b>Catat</b> (masuk, keluar, rusak, event, catatan) untuk <b>hari ini & kemarin</b>. Awal & Sisa terhitung otomatis. Tidak melihat penjualan maupun resep. Hitung fisik hanya oleh owner. Begitu laporan ditandai selesai atau diberi status cek, tanggal itu terkunci; perubahan lewat <b>Ajukan revisi</b> yang diterima/ditolak owner.</div>
    <div><b>Owner/Admin</b>: semua menu, termasuk penjualan, resep, laporan, monitoring karyawan, dan kelola akun.</div>
    <div class="muted">Aturan ini dijaga server, jadi tidak bisa diakali dari HP. Setiap isian tercatat atas nama akun pengisinya. Percobaan mengubah yang tidak diizinkan masuk tab DITOLAK di Google Sheet.</div>
  </div><div style="height:16px"></div>`;
}
function userSheet(u) {
  const isNew = !u, self = !!(u && M.me && u.id === M.me.id), role = u ? u.role : 'staff';
  openSheet(isNew ? 'Tambah orang' : u.name, `<div id="uForm" data-id="${u ? u.id : ''}" class="stack">
    <div><label class="fl">Nama (dipakai untuk masuk)</label><input class="f" name="name" value="${esc(u ? u.name : '')}" placeholder="mis. Andi" autocapitalize="words"></div>
    ${self ? '' : `<div><label class="fl">Peran</label><div class="seg" id="uRole" style="margin:0"><button data-urole="staff" class="${role === 'staff' ? 'on' : ''}">Karyawan</button><button data-urole="admin" class="${role === 'admin' ? 'on' : ''}">Owner/Admin</button></div></div>`}
    <p class="small muted" id="uMsg" style="margin:0"></p>
    <button class="btn pri block" data-act="uSave">${isNew ? 'Buat akun & PIN' : 'Simpan'}</button>
    ${isNew || self ? '' : `<button class="btn block" data-act="uPin" data-id="${u.id}">Buat PIN baru</button>
    <button class="btn ${u.active ? 'danger' : ''} block" data-act="uActive" data-id="${u.id}">${u.active ? 'Nonaktifkan akun' : 'Aktifkan lagi'}</button>`}
    ${self ? '<p class="small muted" style="margin:0">Untuk mengganti PIN kamu sendiri, pakai <b>Ganti PIN saya</b> di menu Lainnya.</p>' : ''}
  </div>`);
}
async function saveUser() {
  const f = $('#uForm'), id = f.dataset.id, name = f.querySelector('[name=name]').value.trim(), msg = $('#uMsg');
  const rb = $('#uRole .on'), role = rb ? rb.dataset.urole : undefined;
  if (!name) { msg.textContent = UERR.nama; return; }
  msg.textContent = 'Menyimpan…';
  try {
    const res = id ? await call('userupd', { id, name, role }) : await call('useradd', { name, role });
    if (!res.ok) { msg.textContent = UERR[res.err] || 'Gagal: ' + res.err; return; }
    if (M.me && res.user.id === M.me.id) { M.me.name = res.user.name; M.user = res.user.name; save(true); }
    USERS = null; loadUsers();
    if (res.pin) pinShow(res.user.name, res.pin); else { closeSheet(); toast('Tersimpan'); }
  } catch (e) { msg.textContent = 'Gagal terhubung. Coba lagi.'; }
}
function pinShow(name, pin) {
  openSheet('PIN untuk ' + name, `<div class="stack"><div class="pinbig">${esc(pin)}</div>
  <p class="small" style="margin:0">Berikan PIN ini langsung ke <b>${esc(name)}</b>. Setelah ditutup, PIN <b>tidak bisa dilihat lagi</b> (tapi bisa dibuatkan PIN baru). ${esc(name)} bisa mengganti PIN sendiri di menu Lainnya.</p>
  <button class="btn block" data-act="copyPin" data-name="${esc(name)}" data-pin="${esc(pin)}">Kirim / salin info masuk</button>
  <button class="btn pri block" data-act="close">Selesai</button></div>`);
}
async function resetUserPin(id) {
  const u = (USERS && USERS.list || []).find(x => x.id === id); if (!u) return;
  if (!confirm(`Buat PIN baru untuk ${u.name}? PIN lama langsung tidak berlaku dan ${u.name} keluar dari semua HP.`)) return;
  try {
    const res = await call('userpin', { id });
    if (!res.ok) { toast(UERR[res.err] || 'Gagal'); return; }
    pinShow(u.name, res.pin);
  } catch (e) { toast('Gagal terhubung'); }
}
async function toggleUser(id) {
  const u = (USERS && USERS.list || []).find(x => x.id === id); if (!u) return;
  const act = !u.active;
  if (!act && !confirm(`Nonaktifkan ${u.name}? ${u.name} langsung keluar dari semua HP dan tidak bisa masuk lagi. Isian lamanya tetap tersimpan.`)) return;
  try {
    const res = await call('userupd', { id, active: act });
    if (!res.ok) { toast(UERR[res.err] || 'Gagal'); return; }
    USERS = null; closeSheet(); toast(act ? 'Akun diaktifkan lagi' : 'Akun dinonaktifkan'); render();
  } catch (e) { toast('Gagal terhubung'); }
}

/* ================= MONITORING KARYAWAN (Laporan → Karyawan) =================
   Data pengisian diambil langsung dari server (nama pengisi diisi server, tidak bisa dipalsukan). */
let AUD = null;
async function loadAudit(from, to) {
  AUD = { from, to, loading: true };
  try {
    const res = await call('audit', { from, to });
    AUD = res.ok ? { from, to, rows: res.rows, rej: res.rej, users: res.users, at: Date.now() } : { from, to, err: res.err };
  } catch (e) { AUD = { from, to, err: 'net' }; }
  if (cur.tab === 'lap' && cur.repSec === 'staf') softRender();
}
const jparse = x => { try { return JSON.parse(x); } catch (e) { return x; } };
const fval = v => v == null || v === '' ? 'kosong' : typeof v === 'number' ? fmt(v) : `“${esc(String(v).slice(0, 40))}”`;
function auditDay(day, A) {
  const users = A.users || [];
  const pk = r => r.u || (users.find(u => u.name === r.by) || {}).id || 'n:' + r.by;
  const P = {};
  const person = r => {
    const k = pk(r);
    if (!P[k]) { const u = users.find(x => x.id === k); P[k] = { k, name: u ? u.name : r.by, role: u ? u.role : '', n: 0, mv: new Set(), op: new Set(), first: 0, last: 0, edits: [], late: 0, rej: [], done: 0, rec: { ok: 0, tot: 0, bad: [] }, ph: { ok: 0, tot: 0, bad: [] } }; }
    return P[k];
  };
  const rows = A.rows.filter(r => r.k.split(':')[1] === day).sort((a, b) => a.at - b.at || a.t - b.t);
  const lastW = {};
  for (const r of rows) {
    const p = person(r), q = r.k.split(':'), t = q[0], prev = lastW[r.k];
    lastW[r.k] = { p, v: r.v, at: r.at };
    if (t === 'done') continue; // dihitung dari status terakhir di bawah (owner bisa membuka lagi)
    if (t === 'rev') { if (r.v && r.v.st === 'wait' && !prev) p.revs = (p.revs || 0) + 1; continue; }
    if (t === 'cek' || t === 'sale' || t === 'snote') continue;
    p.n++; if (!p.first) p.first = r.at; p.last = r.at;
    if (t === 'mv') p.mv.add(q[2]); else if (t === 'op') p.op.add(q[2]);
    // "Diubah" = nilai berbeda dari isian sebelumnya, oleh orang lain atau lebih dari 5 menit kemudian
    // (mengetik angka pelan-pelan tidak dihitung).
    if (prev && JSON.stringify(prev.v ?? null) !== JSON.stringify(r.v ?? null) && (prev.p !== p || r.at - prev.at > 300000))
      p.edits.push({ r, from: prev.v, by0: prev.p.name, other: prev.p !== p });
    if (iso(new Date(r.at)) > day) p.late++;
  }
  for (const [k, w] of Object.entries(lastW)) {
    const q = k.split(':'); if (q[0] !== 'done' || !w.v) continue;
    const u = users.find(x => x.id === q[2]); person({ u: q[2], by: u ? u.name : q[2] }).done = w.at;
  }
  (A.rej || []).forEach(r => { if (iso(new Date(r.at)) === day) person(r).rej.push(r); }); // menurut hari percobaan
  const sold = salesTotal(day) > 0, missing = [];
  if (sold) {
    const nd = need(day);
    for (const id of Object.keys(nd)) {
      if (!itemById(id) || !(nd[id] > 0)) continue;
      const w = lastW[`mv:${day}:${id}:use`];
      if (!w) { missing.push(id); continue; }
      const u = R(id, day).use, sel = rnd(nd[id] - u);
      w.p.rec.tot++;
      if (Math.abs(sel) < 0.01) w.p.rec.ok++; else w.p.rec.bad.push({ id, n: nd[id], u, sel });
    }
  }
  for (const [k, w] of Object.entries(lastW)) {
    const q = k.split(':');
    if (q[0] !== 'op' || w.v == null || !itemById(q[2])) continue;
    const r = R(q[2], day);
    w.p.ph.tot++;
    if (Math.abs(r.adj) < 0.01) w.p.ph.ok++; else w.p.ph.bad.push({ id: q[2], ph: r.close, book: r.book, adj: r.adj });
  }
  const people = Object.values(P).filter(p => p.n || p.rej.length || p.done || p.revs)
    .sort((a, b) => (a.role === 'staff' ? 0 : 1) - (b.role === 'staff' ? 0 : 1) || b.n - a.n);
  return { people, missing, sold, rows };
}
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const scoreBadge = (o, label) => !o.tot ? `<span class="badge b-grey">${label} –</span>`
  : `<span class="badge ${pct(o.ok, o.tot) >= 90 ? 'b-ok' : pct(o.ok, o.tot) >= 70 ? 'b-gold' : 'b-red'}">${label} ${o.ok}/${o.tot}</span>`;
function personCard(p) {
  const iname = id => esc((itemById(id) || {}).name || id);
  const det = [];
  p.rec.bad.forEach(b => det.push(`<div class="issue"><span class="badge ${b.sel < 0 ? 'b-red' : 'b-gold'}">${b.sel < 0 ? '!' : '?'}</span><div><b>${iname(b.id)}</b> — keluar ${fmt(b.u)}, seharusnya ${fmt(b.n)} → ${b.sel < 0 ? 'Boros' : 'Kelebihan'} ${fsign(b.sel)}</div></div>`));
  p.ph.bad.forEach(b => det.push(`<div class="issue"><span class="badge b-blue">i</span><div><b>${iname(b.id)}</b> — sisa dihitung ${fmt(b.ph)}, sisa di buku ${fmt(b.book)} → selisih ${fsign(b.adj)}</div></div>`));
  p.edits.forEach(e => det.push(`<div class="issue"><span class="badge b-gold">✎</span><div>${ftime(e.r.at)} mengubah ${describe({ k: e.r.k, v: e.r.v })} <span class="muted">(sebelumnya ${fval(e.from)}${e.other ? ' oleh ' + esc(e.by0) : ''})</span></div></div>`));
  p.rej.forEach(r => det.push(`<div class="issue"><span class="badge b-red">✕</span><div>${ftime(r.at)} <b>ditolak</b>: ${describe({ k: r.k, v: jparse(r.v) })} — ${WHY[r.why] || esc(r.why)}</div></div>`));
  const others = p.edits.filter(e => e.other).length;
  const span = p.first ? ftime(p.first) + (ftime(p.last) !== ftime(p.first) ? '–' + ftime(p.last) : '') : '';
  return `<div class="card staf-card">
    <div class="profile"><div class="av">${esc(p.name.slice(0, 1).toUpperCase())}</div><div class="grow"><b>${esc(p.name)}</b><small>${ROLE[p.role] || 'Akun lama'}${span ? ' · isi ' + span : ''} · ${p.done ? 'selesai ' + ftime(p.done) : 'belum tandai selesai'}</small></div></div>
    <div class="bdg">
      <span class="badge b-grey">${p.mv.size} barang</span><span class="badge b-grey">${p.op.size} hitung sisa</span>
      ${scoreBadge(p.rec, 'Cocok resep')}${scoreBadge(p.ph, 'Fisik pas')}
      ${p.edits.length ? `<span class="badge b-gold">${p.edits.length} diubah${others ? ` (${others} milik orang lain)` : ''}</span>` : ''}
      ${p.late ? `<span class="badge b-grey">${p.late} diisi besoknya</span>` : ''}
      ${p.rej.length ? `<span class="badge b-red">${p.rej.length} ditolak</span>` : ''}
      ${p.revs ? `<span class="badge b-blue">${p.revs} minta revisi</span>` : ''}
    </div>
    ${det.length ? `<details class="det"><summary>Lihat detail (${det.length})</summary>${det.join('')}</details>` : '<div class="small okc" style="margin-top:8px">✓ Tidak ada yang janggal.</div>'}
  </div>`;
}
function renderStaf(box) {
  const d = cur.date, from = addDays(d, -6);
  if (!AUD || AUD.from !== from || AUD.to !== d) {
    if (!navigator.onLine) { box.innerHTML = '<div class="card empty">Monitoring karyawan perlu internet.</div>'; return; }
    loadAudit(from, d);
  }
  if (AUD.loading) { box.innerHTML = '<div class="card empty">Memuat data pengisian dari server…</div>'; return; }
  if (AUD.err) { box.innerHTML = `<div class="banner red">Gagal memuat (${esc(UERR[AUD.err] || AUD.err)}). <button class="btn sm" data-act="audReload">Coba lagi</button></div>`; return; }
  const days = []; for (let x = from; x <= d; x = addDays(x, 1)) days.push(x);
  const per = days.map(x => auditDay(x, AUD)), D = per[per.length - 1];
  const agg = {};
  per.forEach(r => r.people.forEach(p => {
    const a = agg[p.k] || (agg[p.k] = { name: p.name, role: p.role, days: 0, n: 0, ed: 0, rej: 0, ro: 0, rt: 0, po: 0, pt: 0, done: 0 });
    if (p.n) a.days++; a.n += p.n; a.ed += p.edits.length; a.rej += p.rej.length;
    a.ro += p.rec.ok; a.rt += p.rec.tot; a.po += p.ph.ok; a.pt += p.ph.tot; if (p.done) a.done++;
  }));
  const A = Object.values(agg).sort((a, b) => (a.role === 'staff' ? 0 : 1) - (b.role === 'staff' ? 0 : 1) || b.n - a.n);
  const cell = (o, t) => t ? `<b class="${pct(o, t) >= 90 ? 'okc' : pct(o, t) >= 70 ? 'goldc' : 'neg'}">${pct(o, t)}%</b> <small class="muted">${o}/${t}</small>` : '–';
  const cek = (dayRec(d) || {}).cek;
  box.innerHTML = `
  <p class="hint" style="margin-top:0">Siapa yang mengisi Catat, kapan, dan apakah isiannya benar. <b>Cocok resep</b>: keluar yang dicatat sama dengan hitungan penjualan × resep. <b>Fisik pas</b>: hitung sisa sama dengan sisa di buku. Nama pengisi dicatat server dari akun yang masuk.</p>
  ${D.sold ? '' : '<div class="banner" style="margin-top:0">Penjualan tanggal ini belum diisi, jadi kecocokan dengan resep belum bisa dihitung.</div>'}
  ${cek ? `<div class="banner ok">🔒 Sudah dicek (${esc(CEK[cek] || cek)}): isian karyawan terkunci.</div>` : `<div class="banner">Belum dicek. Beri status di menu Catat untuk mengunci isian karyawan. <button class="btn sm" data-act="go" data-to="input">Buka Catat</button></div>`}
  <div class="stack" style="margin-top:12px">${D.people.length ? D.people.map(personCard).join('') : '<div class="card empty">Belum ada yang mengisi Catat untuk tanggal ini.</div>'}</div>
  ${D.missing.length ? `<div class="card" style="margin-top:12px"><b>Terjual tapi keluarnya belum dicatat siapa pun</b><div class="small muted" style="margin-top:4px">${D.missing.map(id => esc(itemById(id).name)).join(', ')}</div></div>` : ''}
  <h3>Ringkasan 7 hari · ${fshort(from)} – ${fshort(d)}</h3>
  <div class="tbl-wrap"><table class="t"><thead><tr><th>Nama</th><th>Hari isi</th><th>Selesai</th><th>Isian</th><th>Diubah</th><th>Ditolak</th><th>Cocok resep</th><th>Fisik pas</th></tr></thead><tbody>
  ${A.map(a => `<tr><td>${esc(a.name)}${a.role === 'staff' ? '' : ' <small class="muted">admin</small>'}</td><td>${a.days}/7</td><td>${a.done}</td><td>${a.n}</td><td>${a.ed}</td><td class="${a.rej ? 'neg' : ''}">${a.rej}</td><td>${cell(a.ro, a.rt)}</td><td>${cell(a.po, a.pt)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Belum ada data</td></tr>'}
  </tbody></table></div>
  <h3>Riwayat isian ${fshort(d)}</h3>
  <details class="card det"><summary>${D.rows.length} isian · ketuk untuk lihat</summary>${D.rows.slice().reverse().map(r => `<div class="issue"><span class="small muted" style="min-width:38px">${ftime(r.at)}</span><div><b>${esc(r.by)}</b> · ${describe(r)}</div></div>`).join('')}</details>
  <p class="small muted">Diambil dari server ${fwhen(AUD.at)} · <button class="btn sm" data-act="audReload">Muat ulang</button></p>`;
}

/* ---------- event ---------- */
document.addEventListener('click', async e => {
  const tb = e.target.closest('.tabs button'); if (tb) { setTab(tb.dataset.tab); return; }
  if (e.target.id === 'scrim') { closeSheet(); return; }
  if (e.target.closest('#netpill')) { if (!navigator.onLine) toast('Tidak ada internet. Catatan aman di HP dan akan terkirim otomatis.'); else { const ok = await sync(); toast(ok ? 'Data sudah terbaru' : 'Gagal sinkron, coba lagi nanti'); } return; }
  const chip = e.target.closest('[data-cat]'); if (chip) { cur.cat = chip.dataset.cat; render(); return; }
  const scm = e.target.closest('[data-scm]'); if (scm) { SCAN.mode = scm.dataset.scm; $$('#scMode button').forEach(b => b.classList.toggle('on', b === scm)); return; }
  const md = e.target.closest('[data-mode]'); if (md) { cur.mode = md.dataset.mode; cur.filled = false; render(); return; }
  const sd = e.target.closest('[data-sday]'); if (sd) { cur.date = sd.dataset.sday; invalidate(); render(); return; }
  const ur = e.target.closest('[data-urole]'); if (ur) { $$('#uRole button').forEach(b => b.classList.toggle('on', b === ur)); return; }
  const ck = e.target.closest('[data-cek]'); if (ck) { set(`cek:${cur.date}`, ck.dataset.cek); $$('#cekSeg button').forEach(b => b.classList.toggle('on', b === ck)); return; }
  const pr = e.target.closest('[data-preset]'); if (pr) {
    const p = pr.dataset.preset; let a, b;
    if (p === 'hari') a = b = today(); else if (p === '7') { b = today(); a = addDays(b, -6); } else if (p === 'mg') [a, b] = weekBlock(today(), 0); else if (p === 'mgl') [a, b] = weekBlock(today(), -1); else if (p === 'bulan') [a, b] = monthRange(0); else [a, b] = monthRange(-1);
    cur.rep = { from: a, to: b, p }; render(); return;
  }
  const sc = e.target.closest('[data-sec]'); if (sc) { cur.repSec = sc.dataset.sec; render(); return; }
  const qt = e.target.closest('#qtype button'); if (qt) { $$('#qtype button').forEach(b => b.classList.toggle('on', b === qt)); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  switch (act) {
    case 'login': doLogin(); break;
    case 'close': closeSheet(); break;
    case 'dprev': if (cur.date > S.start) { cur.date = addDays(cur.date, -1); invalidate(); render(); } break;
    case 'dnext': cur.date = addDays(cur.date, 1); invalidate(); render(); break;
    case 'go': setTab(el.dataset.to); if (el.dataset.more) { cur.more = el.dataset.more; render(); } break;
    case 'ftipis': cur.cat = 'tipis'; render(); { const l = $('#stokList'); if (l) l.scrollIntoView({ behavior: 'smooth', block: 'start' }); } break;
    case 'filled': cur.filled = !cur.filled; render(); break;
    case 'item': itemSheet(id); break;
    case 'quick': {
      const n = num($('#qnum').value); if (!n) { toast('Isi jumlahnya dulu'); return; }
      const k = $('#qtype .on').dataset.q; const t = today(); const dy = dayRec(t); const curv = dy && dy.mv[id] ? +dy.mv[id][k] || 0 : 0;
      set(`mv:${t}:${id}:${k}`, rnd(curv + n)); toast(`${FLD[k]} ${fmt(n)} dicatat`); itemSheet(id); pendingRender = true; break;
    }
    case 'newItem': openSheet('Barang baru', itemForm(null)); break;
    case 'editItem': openSheet(itemById(id).name, itemForm(itemById(id))); break;
    case 'saveItem': {
      const f = $('#itemForm'); const g = n => f.querySelector(`[name=${n}]`).value;
      const name = g('name').trim().toUpperCase(); if (!name) { toast('Nama barang wajib diisi'); return; }
      const eid = f.dataset.id;
      if (S.items.some(i => i.name === name && i.id !== eid)) { toast('Nama barang sudah ada'); return; }
      const val = { name, unit: g('unit').trim().toUpperCase(), cat: +g('cat'), min: num(g('min')), active: true };
      if (eid) { val.active = itemById(eid).active !== false; set(`item:${eid}`, val); }
      else {
        const nid = uid('i'); const ops = [[`item:${nid}`, val]];
        const st = f.querySelector('[name=start]').value.trim(); if (st !== '') ops.push([`op:${today() < S.start ? S.start : today()}:${nid}`, num(st)]);
        setMany(ops);
      }
      closeSheet(); toast('Barang disimpan'); render(); break;
    }
    case 'toggleItem': { const it = itemById(id); const wasHidden = it.active === false; set(`item:${id}`, Object.assign(itemVal(it), { active: wasHidden })); closeSheet(); toast(wasHidden ? 'Barang ditampilkan lagi' : 'Barang disembunyikan'); render(); break; }
    case 'delItem': if (confirm('Hapus barang ini?')) {
      const ops = [[`item:${id}`, null]];
      S.menus.forEach(m => { if (m.recipe.some(r => r.item === id)) ops.push([`menu:${m.id}`, menuVal(Object.assign({}, m, { recipe: m.recipe.filter(r => r.item !== id) }))]); });
      setMany(ops); closeSheet(); render();
    } break;
    case 'newMenu': menuSheet(null); break;
    case 'editMenu': menuSheet(menuById(id)); break;
    case 'addRec': $('#recs').insertAdjacentHTML('beforeend', $('#recTpl').innerHTML); break;
    case 'delRec': el.closest('.rec').remove(); break;
    case 'saveMenu': {
      const f = $('#menuForm'); const name = f.querySelector('[name=name]').value.trim(); if (!name) { toast('Nama menu wajib diisi'); return; }
      const recipe = $$('#recs .rec').map(r => ({ item: r.querySelector('[data-r=item]').value, qty: num(r.querySelector('[data-r=qty]').value) })).filter(r => r.item && r.qty > 0);
      const mid = f.dataset.id || uid('m'); const a2 = f.querySelector('[name=active]'), ad = f.querySelector('[name=add]').checked;
      set(`menu:${mid}`, Object.assign({ name, recipe, active: a2 ? a2.checked : true, check: false }, ad ? { add: true } : {}));
      closeSheet(); toast('Menu disimpan'); render(); break;
    }
    case 'delMenu': {
      const used = Object.values(S.days).some(dy => dy.sales[id]); const m = menuById(id);
      if (used) { if (confirm('Menu ini sudah punya data penjualan, jadi disembunyikan saja. Lanjut?')) { set(`menu:${id}`, Object.assign(menuVal(m), { active: false })); closeSheet(); render(); } }
      else if (confirm('Hapus menu ini?')) { set(`menu:${id}`, null); closeSheet(); render(); }
      break;
    }
    case 'more': cur.more = el.dataset.more || null; cur.q = ''; cur.cat = 'all'; render(); window.scrollTo(0, 0); break;
    case 'syncNow': { const ok = await sync(); toast(ok ? 'Data sudah terbaru' : navigator.onLine ? 'Gagal sinkron' : 'Tidak ada internet'); render(); break; }
    case 'saveUser': { const n = $('#userName').value.trim(); if (n) { M.user = n; save(true); toast('Nama disimpan'); render(); } break; }
    case 'logout': {
      if (Object.keys(M.pending).length && navigator.onLine) await sync();
      const n = Object.keys(M.pending).length;
      if (n && !confirm(`Masih ada ${n} isian yang belum terkirim (perlu internet). Kalau keluar sekarang, isian itu HILANG. Tetap keluar?`)) break;
      if (!n && !confirm('Keluar dari HP ini? Data di HP ini dihapus; data tim tetap aman di server.')) break;
      clearTimeout(saveTimer); wiped = true;
      const dev = M.dev; localStorage.removeItem(KEY); localStorage.setItem(META, JSON.stringify(Object.assign(emptyMeta(), { dev }))); location.reload(); break;
    }
    case 'myPin': myPinSheet(); break;
    case 'savePin': savePin(); break;
    case 'stDone': if (M.me) doneSheet(); break;
    case 'stOk': if (M.me && !dayLock(cur.date)) markDone(cur.date); break;
    case 'stNil': {
      const d = cur.date, { todo } = ckList(d); if (!M.me || dayLock(d)) break;
      if (!confirm(`Yakin ${todo.length} barang ini tidak ada masuk/keluar sama sekali hari ini?\n\n${todo.map(it => it.name).join(', ')}`)) break;
      markDone(d, todo); break;
    }
    case 'stBack': closeSheet(); cur.todo = ckList(cur.date).todo.length > 0; cur.cat = 'all'; cur.q = ''; render(); { const l = $('#stProg'); if (l) l.scrollIntoView({ behavior: 'smooth', block: 'start' }); } break;
    case 'todo': cur.todo = !cur.todo; render(); break;
    case 'nil': {
      const card = el.closest('.it'); if (!card || dayLock(cur.date)) break;
      set(`mv:${cur.date}:${card.dataset.id}:in`, 0); updateCard(card); renderStDone();
      if (cur.todo) setTimeout(() => { card.classList.add('gone'); setTimeout(renderInList, 220); }, 250);
      break;
    }
    case 'rvOpen': revSheet(); break;
    case 'rvSend': revSend(); break;
    case 'rvOk': case 'rvNo': case 'rvDone': revDecide(el.dataset.d, id, act); break;
    case 'rvGo': cur.date = el.dataset.d; invalidate(); render(); window.scrollTo(0, 0); break;
    case 'unlockDay': {
      const d = cur.date, dy = dayRec(d); if (!dy) break;
      if (!confirm(`Buka lagi ${fdate(d)} untuk karyawan? Status cek dikosongkan dan tanda selesai dihapus, jadi karyawan bisa mengubah isian lagi.`)) break;
      const ops = Object.keys(dy.done || {}).map(u => [`done:${d}:${u}`, null]); if (dy.cek) ops.push([`cek:${d}`, '']);
      setMany(ops); toast('Tanggal dibuka lagi untuk karyawan'); render(); break;
    }
    case 'uNew': userSheet(null); break;
    case 'uEdit': userSheet((USERS && USERS.list || []).find(u => u.id === id)); break;
    case 'uSave': saveUser(); break;
    case 'uPin': resetUserPin(id); break;
    case 'uActive': toggleUser(id); break;
    case 'uReload': USERS = null; render(); break;
    case 'copyPin': {
      const t = `Akun aplikasi Stok Dapur ${S.name}\nLink: ${location.origin + location.pathname}\nNama: ${el.dataset.name}\nPIN: ${el.dataset.pin}\n\nPIN ini rahasia, jangan dipinjamkan. Semua isian tercatat atas nama kamu.`;
      if (navigator.share) { try { await navigator.share({ text: t }); } catch (e2) { } } else if (await copyText(t)) toast('Pesan disalin');
      break;
    }
    case 'audReload': AUD = null; render(); break;
    case 'scan': if (!navigator.onLine && !tessWorker) { toast('Scan foto perlu internet. Angka tetap bisa diisi manual.'); break; } $('#fileScan').click(); break;
    case 'scSave': scanSave(); break;
    case 'buku': bukuStart(); break;
    case 'bkAdd': $('#fileBuku').click(); break;
    case 'bkDel': BUKU.photos.splice(+el.dataset.i, 1); bukuPick(); break;
    case 'bkRun': bukuRun(); break;
    case 'bkSave': bukuSave(); break;
    case 'scDate': if (SCAN && SCAN.date) {
      $$('#sheetBody .sc-row[data-i]').forEach(r => { const o = SCAN.rows[+r.dataset.i], q = r.querySelector('[data-sc=q]').value.trim(), m = menuById(r.querySelector('[data-sc=m]').value);
        o.qty = q === '' ? null : num(q); if (m && m !== o.m) { o.names = o.names.length ? o.names : []; o.m = m; } if (!r.classList.contains('warn')) o.flag = false; });
      SCAN.target = SCAN.date; scanReview();
    } break;
    case 'scZoom': el.classList.toggle('big'); el.closest('.sc-head').classList.toggle('big'); if (el.classList.contains('big') && SCAN && SCAN.canvas) el.src = SCAN.canvas.toDataURL('image/jpeg', 0.85); break;
    case 'doUpdate': save(true); el.disabled = true; el.textContent = 'Memuat…'; location.reload(); break;
    case 'hideUpd': $('#upd').classList.remove('on'); break;
    case 'backup': doBackup(); break;
    case 'restore': $('#fileRestore').click(); break;
    case 'install': if (deferredPrompt) { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; render(); } break;
    case 'copyLink': if (await copyText(location.origin + location.pathname)) toast('Link disalin'); break;
    case 'shareLink': {
      const t = `Aplikasi Stok Dapur ${S.name}\n${location.origin + location.pathname}\n\nBuka link, masuk pakai nama & PIN pribadi kamu (minta ke owner/admin).`;
      if (navigator.share) { try { await navigator.share({ text: t }); } catch (e2) { } } else if (await copyText(t)) toast('Pesan undangan disalin');
      break;
    }
    case 'sdec': case 'sinc': { const row = el.closest('.mi'); const inp = row.querySelector('input'); setSale(row.dataset.mid, num(inp.value) + (act === 'sinc' ? 1 : -1), row); break; }
    case 'csv': if (repCSV) { download(repCSV.name + '.csv', '﻿' + csvText(repCSV.rows), 'text/csv;charset=utf-8'); toast('File CSV diunduh'); } break;
    case 'share': {
      const [a, b] = cur.rep ? clampRange(cur.rep.from, cur.rep.to) : [today(), today()]; const t = waReport(a, b);
      if (navigator.share) { try { await navigator.share({ text: t }); } catch (e2) { } } else if (await copyText(t)) toast('Ringkasan disalin. Tempel di WhatsApp.');
      break;
    }
    case 'gsheet': {
      const d = $('#gsDate').value; if (!d || d < S.start) { toast('Pilih tanggal'); return; }
      const rows = S.items.map(it => { const r = R(it.id, d); return [r.open, r.in, rnd(r.use + r.ev + r.sp), r.book].map(x => String(rnd(x)).replace('.', ',')).join('\t'); });
      toast(await copyText(rows.join('\n')) ? `Data ${fshort(d)} disalin (${S.items.length} baris)` : 'Gagal menyalin');
      break;
    }
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { cur.q = t.value; const pos = t.selectionStart; if (cur.tab === 'input') renderInList(); else { render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); } return; }
  if (t.dataset.f) { onMvInput(t); return; }
  if (t.dataset.sc === 'q') { const r = t.closest('.sc-row'); if (r && r.classList.contains('warn')) { r.classList.remove('warn'); const b = r.querySelector('.badge'); if (b) b.remove(); } return; }
  if (t.dataset.s) { setSale(t.closest('.mi').dataset.mid, t.value, null); return; }
  if (t.id === 'dayNote') { clearTimeout(t._t); t._t = setTimeout(() => set(`note:${cur.date}`, t.value), 600); return; }
  if (t.id === 'saleNote') { clearTimeout(t._t); t._t = setTimeout(() => set(`snote:${cur.date}`, t.value), 600); return; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'dpick' && t.value) { cur.date = t.value < S.start ? S.start : t.value; invalidate(); render(); return; }
  if (t.id === 'rFrom' || t.id === 'rTo') { cur.rep = { from: $('#rFrom').value || S.start, to: $('#rTo').value || today(), p: '' }; render(); return; }
  if (t.id === 'fileScan' && t.files[0]) { const f = t.files[0]; t.value = ''; runScan(f); return; }
  if (t.id === 'fileBuku' && t.files.length) { const fs = [...t.files]; t.value = ''; if (BUKU) bukuAdd(fs); return; }
  if (t.id === 'fileRestore' && t.files[0]) { doRestore(t.files[0]); t.value = ''; }
  if (t.id === 'rvItem' || t.id === 'rvF') updRvNow();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input[data-f], input[data-s]')) {
    e.preventDefault();
    const all = $$('input[data-f], input[data-s]'); const i = all.indexOf(e.target);
    if (all[i + 1]) all[i + 1].focus(); else e.target.blur();
  }
  if (e.key === 'Enter' && e.target.matches('#lgPin, #lgName')) doLogin();
  if (e.key === 'Enter' && e.target.matches('#pNew2')) savePin();
});
document.addEventListener('focusin', e => { if (e.target.matches('input[data-f], input[data-s], #qnum')) setTimeout(() => e.target.select && e.target.select(), 0); });
document.addEventListener('focusout', () => { setTimeout(() => { const a = document.activeElement; if (pendingRender && !(a && a.matches('input,textarea,select')) && !$('#sheet').classList.contains('on')) render(); }, 150); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; });
window.addEventListener('pagehide', () => { if (saveTimer) save(true); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (saveTimer) save(true); } else sync(); });
window.addEventListener('online', () => { setNet(); sync(); });
window.addEventListener('offline', setNet);

/* ---------- mulai ---------- */
load(); fixStart(); applyRole();
// 3.1: HP karyawan sekarang menerima riwayat stok lengkap (untuk Awal & Sisa otomatis) → unduh ulang sekali.
const DATA_V = 3;
if (M.me && M.dataV !== DATA_V) { if (isStaff()) { resetData(); fixStart(); } M.dataV = DATA_V; save(true); }
if (cur.date < S.start) cur.date = S.start;
setTab(isStaff() ? 'input' : 'stok'); setNet();
if (API && !M.tok) showLogin(M.pin ? 'Aplikasi sekarang memakai akun pribadi: setiap orang masuk dengan nama & PIN sendiri. Minta PIN kamu ke owner/admin.' : '');
else if (API) sync();
setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 30000);
/* ---------- update otomatis ----------
   Versi baru diunduh diam-diam. Begitu siap, muncul "Versi baru tersedia" + tombol Perbarui. */
function showUpdate() { const u = $('#upd'); if (u) u.classList.add('on'); }
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadCtl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtl) showUpdate(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const check = () => { if (navigator.onLine) reg.update().catch(() => { }); };
    setInterval(() => { if (document.visibilityState === 'visible') check(); }, 30 * 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    window.addEventListener('online', check);
  }).catch(console.warn);
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
