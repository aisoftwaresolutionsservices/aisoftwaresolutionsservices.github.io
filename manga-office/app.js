/* =====================================================================
   MANGA OFFICE — office records web app                       v1.0
   Works offline first: every record is kept on the phone (IndexedDB),
   new and changed records wait in an "outbox" and are sent to the
   Manga Rooot sheet when there is internet. The sheet's Apps Script
   (DataApi.gs) checks and saves them.
   PARTS
   1. Settings, small helpers          6. Dashboard (Office today)
   2. Phone storage (IndexedDB)        7. Lists
   3. Table definitions                8. Record page
   4. Sign-in (PIN)                    9. Forms + saving
   5. Sync with the sheet             10. Router + start
   ===================================================================== */
(function () {
'use strict';

/* ---------- 1. Settings and helpers ---------- */
const CFG = window.MANGA_CONFIG || {};
const DEMO = typeof window.MANGA_DEMO === 'function';      // page opened with ?demo=1 (made-up records only)
const TOKEN_KEY = DEMO ? 'mo_demo_token' : 'mo_token';
const API = CFG.API_URL;
const $app = document.getElementById('app');
const $bar = document.getElementById('bar');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = x => { const n = Number(String(x == null ? '' : x).replace(/[^0-9.\-]/g, '')); return isNaN(n) ? 0 : n; };
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmtDate = s => { if (!s) return ''; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (!m) return s;
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
const daysTo = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]), t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((d - t) / 864e5); };
const addMonths = (s, n) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m || !(n > 0)) return '';
  const d = new Date(+m[1], +m[2] - 1 + Number(n), +m[3]); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const yes = v => v === true || /^(true|yes|y)$/i.test(String(v));
const newId = prefix => { const a = new Uint8Array(4); crypto.getRandomValues(a);
  const h = Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); return prefix ? prefix + h.toUpperCase() : h; };
function toast(msg, ms) { const t = document.getElementById('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms || 2600); }
const telLink = p => 'tel:' + String(p || '').replace(/[^0-9+]/g, '');
const waLink = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '234' + d.slice(1); return 'https://wa.me/' + d; };

/* ---------- 2. Phone storage (IndexedDB, one key/value store) ---------- */
const store = (() => {
  let opening;
  const open = () => opening || (opening = new Promise((res, rej) => {
    const r = indexedDB.open(DEMO ? 'manga-office-demo' : 'manga-office', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = (mode, fn) => open().then(db => new Promise((res, rej) => {
    const t = db.transaction('kv', mode), s = t.objectStore('kv'), q = fn(s);
    t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error);
  }));
  return {
    get: k => tx('readonly', s => s.get(k)),
    set: (k, v) => tx('readwrite', s => s.put(v, k)),
    del: k => tx('readwrite', s => s.delete(k))
  };
})();

/* ---------- 3. Table definitions (same rules as DataApi.gs) ----------
   type: text long number money bool date enum phone email photo ref:<Table> state lga
   req = required. sec = section heading before the field. */
const ENUM = {
  PropertyType: ['House', 'Flat', 'Plot', 'Shop', 'Farm', 'Incomplete Building'],
  ListingPurpose: ['For Rent', 'For Sale'],
  Status: ['Available', 'Rented', 'Sold', 'Under Development', 'Under Contract'],
  AcquisitionSource: ['Direct Listing', 'Subdivided from Land Development'],
  Role: ['Agent', 'Manager', 'Accountant', 'Admin'],
  PaymentSchedule: ['Annual', 'Bi-Annual', 'Quarterly'],
  SignedStatus: ['Draft', 'Printed', 'Signed', 'Filed']
};
const ICON = {
  home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  person: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>',
  team: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="9" r="3"/><circle cx="17" cy="9" r="3"/><path d="M2 20c0-3 3-5 6-5s6 2 6 5M13 16c1-.7 2.4-1 4-1 3 0 5 2 5 5"/></svg>',
  map: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  key: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="7.5" cy="15.5" r="4.5"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/></svg>',
  eye: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  doc: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h8M9 17h8"/></svg>'
};

const TABLES = {
  Properties: {
    name: 'Properties', one: 'property', icon: 'home', phase: 1, key: 'PropertyID', prefix: 'P-',
    fields: [
      { f: 'Title', l: 'Title (shows on the website)', t: 'text', req: 1, sec: 'Property' },
      { f: 'PropertyType', l: 'Property type', t: 'enum', req: 1, def: 'House' },
      { f: 'ListingPurpose', l: 'For rent or for sale', t: 'enum', req: 1, def: 'For Rent' },
      { f: 'Status', l: 'Status', t: 'enum', req: 1, def: 'Available' },
      { f: 'State', l: 'State', t: 'state', def: 'Kano' },
      { f: 'LGA', l: 'Local Govt Area', t: 'lga' },
      { f: 'Location', l: 'Location / area', t: 'text', hint: 'For example Sharada Phase 2' },
      { f: 'SizeOrRooms', l: 'Size or rooms', t: 'text', hint: 'For example 3 bedrooms, 50 x 100 ft' },
      { f: 'Price', l: 'Price (₦)', t: 'money', sec: 'Price and photo' },
      { f: 'PriceOnRequest', l: 'Hide the price (price on request)', t: 'bool' },
      { f: 'Photos', l: 'Photo', t: 'photo' },
      { f: 'ShowOnWebsite', l: 'Show on the website', t: 'bool', sec: 'Website' },
      { f: 'Featured', l: 'Featured on the home page', t: 'bool' },
      { f: 'Description', l: 'Description', t: 'long' },
      { f: 'OwnerID', l: 'Owner', t: 'ref:Owners', sec: 'Office' },
      { f: 'AgentInCharge', l: 'Agent in charge', t: 'ref:Staff' },
      { f: 'AcquisitionSource', l: 'How we got it', t: 'enum', def: 'Direct Listing' },
      { f: 'DateListed', l: 'Date listed', t: 'date', def: today },
      { f: 'Notes', l: 'Office notes (not on website)', t: 'long' }
    ],
    title: r => r.Title || ((r.PropertyType || 'Property') + ' at ' + (r.Location || '')),
    sub: r => [r.Location, r.LGA].filter(Boolean).join(', ') + (r.ListingPurpose ? ' · ' + r.ListingPurpose : ''),
    photo: r => r.Photos,
    search: r => [r.PropertyID, r.Title, r.Location, r.LGA, r.PropertyType, r.Status, r.ListingPurpose].join(' '),
    chips: { field: 'Status', list: ENUM.Status }
  },
  Owners: {
    name: 'Owners', one: 'owner', icon: 'person', phase: 1, key: 'OwnerID', prefix: 'O-',
    fields: [
      { f: 'FullName', l: 'Full name', t: 'text', req: 1 },
      { f: 'Phone', l: 'Phone', t: 'phone' },
      { f: 'Address', l: 'Address', t: 'long' },
      { f: 'IsRepresentative', l: "Representative (not the real owner)", t: 'bool' },
      { f: 'Photo', l: 'Photo', t: 'photo' },
      { f: 'IDDocument', l: 'ID document (photo)', t: 'photo' }
    ],
    title: r => r.FullName, sub: r => [r.Phone, r.Address].filter(Boolean).join(' · '), photo: r => r.Photo,
    search: r => [r.OwnerID, r.FullName, r.Phone, r.Address].join(' ')
  },
  Staff: {
    name: 'Staff', one: 'staff member', icon: 'team', phase: 1, key: 'StaffID', prefix: '',
    fields: [
      { f: 'FullName', l: 'Full name', t: 'text', req: 1 },
      { f: 'Phone', l: 'Phone', t: 'phone' },
      { f: 'Email', l: 'Email', t: 'email', req: 1 },
      { f: 'Role', l: 'Role', t: 'enum', req: 1, def: 'Agent' },
      { f: 'Active', l: 'Active', t: 'bool', def: true }
    ],
    title: r => r.FullName, sub: r => [r.Role, r.Phone].filter(Boolean).join(' · ') + (yes(r.Active) ? '' : ' · not active'),
    search: r => [r.FullName, r.Phone, r.Email, r.Role].join(' '),
    chips: { field: 'Role', list: ENUM.Role }
  },
  StateLGA: {
    name: 'Local Govt Areas', one: 'local govt area', icon: 'map', phase: 1, key: 'SLID', prefix: '#',
    fields: [
      { f: 'State', l: 'State', t: 'text', req: 1, def: 'Kano' },
      { f: 'Local Govt Area', l: 'Local Govt Area', t: 'text', req: 1 }
    ],
    title: r => r['Local Govt Area'], sub: r => r.State, search: r => r.State + ' ' + r['Local Govt Area'],
    addOnly: true
  },
  Tenants: {
    name: 'Tenants', one: 'tenant', icon: 'key', phase: 2, key: 'TenantID', prefix: 'T-',
    fields: [
      { f: 'FullName', l: 'Full name', t: 'text', req: 1, sec: 'Tenant' },
      { f: 'Phone', l: 'Phone', t: 'phone' },
      { f: 'PreviousAddress', l: 'Previous address', t: 'long' },
      { f: 'Photo', l: 'Photo', t: 'photo' },
      { f: 'IDDocument', l: 'ID document (photo)', t: 'photo' },
      { f: 'PropertyID', l: 'Property rented', t: 'ref:Properties', only: p => p.ListingPurpose === 'For Rent', sec: 'Lease' },
      { f: 'LeaseStartDate', l: 'Lease start', t: 'date' },
      { f: 'LeaseEndDate', l: 'Lease end', t: 'date' }
    ],
    title: r => r.FullName, sub: r => [r.Phone, propName(r.PropertyID)].filter(Boolean).join(' · '), photo: r => r.Photo,
    search: r => [r.TenantID, r.FullName, r.Phone, propName(r.PropertyID)].join(' ')
  },
  Witnesses: {
    name: 'Witnesses', one: 'witness', icon: 'eye', phase: 2, key: 'WitnessID', prefix: 'W-',
    fields: [
      { f: 'FullName', l: 'Full name', t: 'text', req: 1 },
      { f: 'Phone', l: 'Phone', t: 'phone' },
      { f: 'Photo', l: 'Photo', t: 'photo' }
    ],
    title: r => r.FullName, sub: r => r.Phone, photo: r => r.Photo, search: r => [r.WitnessID, r.FullName, r.Phone].join(' ')
  },
  RentalAgreements: {
    name: 'Rental agreements', one: 'rental agreement', icon: 'doc', phase: 2, key: 'AgreementID', prefix: 'RA-',
    fields: [
      { f: 'PropertyID', l: 'Property', t: 'ref:Properties', req: 1, sec: 'People',
        only: (p, cur) => p.PropertyID === cur || (p.ListingPurpose === 'For Rent' && p.Status === 'Available'),
        hint: 'Only houses that are available for rent' },
      { f: 'TenantID', l: 'Tenant', t: 'ref:Tenants', req: 1 },
      { f: 'OwnerID', l: 'Owner (landlord)', t: 'ref:Owners', hint: "Fills from the property's owner" },
      { f: 'TenantWitnessID', l: "Tenant's witness", t: 'ref:Witnesses' },
      { f: 'LandlordWitnessID', l: "Landlord's witness", t: 'ref:Witnesses' },
      { f: 'RentAmount', l: 'Rent (₦)', t: 'money', req: 1, sec: 'Money and dates', hint: "Fills from the property's price" },
      { f: 'AgencyFee', l: 'Agency fee (₦)', t: 'money' },
      { f: 'DocumentationFee', l: 'Documentation fee (₦)', t: 'money' },
      { f: 'PaymentSchedule', l: 'Payment schedule', t: 'enum', def: 'Annual' },
      { f: 'AgreementDate', l: 'Agreement date', t: 'date', def: today },
      { f: 'StartDate', l: 'Start date', t: 'date', req: 1 },
      { f: 'TermMonths', l: 'Term (months)', t: 'number', req: 1, def: 12 },
      { f: 'SignedStatus', l: 'Signed status', t: 'enum', def: 'Draft', sec: 'Paper' }
    ],
    show: ['TotalDue', 'EndDate', 'AmountPaid', 'Balance', 'GeneratedPDF'],
    title: r => propName(r.PropertyID) || r.PropertyID,
    sub: r => [nameOf('Tenants', r.TenantID), r.StartDate ? fmtDate(r.StartDate) + ' – ' + fmtDate(r.EndDate) : ''].filter(Boolean).join(' · '),
    search: r => [r.AgreementID, propName(r.PropertyID), nameOf('Tenants', r.TenantID), r.SignedStatus].join(' '),
    chips: { field: '_state', list: ['Active', 'Expiring', 'Owing', 'Draft', 'Ended'] }
  }
};
const ORDER = ['Properties', 'Owners', 'Staff', 'StateLGA', 'Tenants', 'Witnesses', 'RentalAgreements'];
const LABEL = { OwnerID: 'Owner', AgentInCharge: 'Agent in charge', PropertyID: 'Property', TenantID: 'Tenant',
  TenantWitnessID: "Tenant's witness", LandlordWitnessID: "Landlord's witness", TotalDue: 'Total due', EndDate: 'End date',
  AmountPaid: 'Amount paid', Balance: 'Balance', GeneratedPDF: 'Agreement PDF', LastUpdated: 'Last changed', LGA_State: 'LGA, State' };

/* ---------- state ---------- */
const S = {
  data: null,          // last pull from the sheet + local changes
  outbox: [],          // saves waiting to go to the sheet
  token: sessionStorage.getItem(TOKEN_KEY) || '',
  user: null,          // {id,name,role}
  pin: '',             // kept in memory only, to sign in again after a long offline time
  syncing: false, lastSync: '', lastError: ''
};
const rows = t => (S.data && S.data.tables && S.data.tables[t]) || [];
const find = (t, id) => rows(t).find(r => String(r[TABLES[t].key]) === String(id));
const nameOf = (t, id) => { if (!id) return ''; const r = find(t, id); return r ? TABLES[t].title(r) : id; };
const propName = id => { if (!id) return ''; const r = find('Properties', id); return r ? TABLES.Properties.title(r) : id; };
const money = n => (S.data && S.data.settings && S.data.settings.CurrencySymbol || '₦') + Math.round(num(n)).toLocaleString('en-NG');
const seesMoney = () => S.user && S.user.role !== 'Staff';

/* ---------- 4. Sign-in (PIN) ----------
   Online: the sheet checks the PIN (same PINs as the office screen) and gives a
   6-hour token. A salted, slow hash of the PIN is kept on this phone so the same
   person can open the saved records later with no internet. */
async function pinHash(pin, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 150000, hash: 'SHA-256' }, k, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
}

function showLogin(msg) {
  $bar.hidden = true;
  $app.innerHTML = `<div class="login card">
    <img src="img/manga-logo.png" width="84" height="84" alt="">
    <h1>Office records</h1>
    <p class="muted">Enter your office PIN</p>${DEMO ? '<p class="note">Demo: made-up records only. Any 4-digit PIN works, for example 1234.</p>' : ''}
    <input id="pin" class="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" aria-label="PIN">
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}
      <button type="button" data-k="del">⌫</button><button type="button" data-k="0">0</button><button type="button" class="go" data-k="go">Sign in</button></div>
    <p id="lmsg" class="${msg ? 'note bad' : 'muted'}">${esc(msg || '')}</p></div>`;
  const pin = document.getElementById('pin');
  pin.focus();
  $app.querySelector('.keys').onclick = e => {
    const k = e.target.dataset.k; if (!k) return;
    if (k === 'del') pin.value = pin.value.slice(0, -1);
    else if (k === 'go') doLogin(pin.value);
    else if (pin.value.length < 6) pin.value += k;
  };
  pin.onkeydown = e => { if (e.key === 'Enter') doLogin(pin.value); };
}

async function doLogin(pin) {
  pin = String(pin || '').replace(/\D/g, '');
  const say = (m, bad) => { const p = document.getElementById('lmsg'); if (p) { p.className = bad ? 'note bad' : 'muted'; p.textContent = m; } };
  if (pin.length < 4) return say('Enter your 4 to 6 digit PIN.', true);
  say('Checking…');
  if (navigator.onLine) {
    try {
      const r = await api({ action: 'login', pin });
      if (!r.ok) return say(r.error || 'Wrong PIN.', true);
      S.token = r.token; S.user = r.user; S.pin = pin;
      sessionStorage.setItem(TOKEN_KEY, r.token);
      const salt = newId('');
      await store.set('auth', { user: r.user, salt, hash: await pinHash(pin, salt) });
      await syncNow(true);
      return route();
    } catch (e) {
      if (!(await store.get('data'))) return say('Could not reach the office system. Check the internet and try again.', true);
    }
  }
  // offline (or the system could not be reached): open the saved copy with this phone's PIN check
  const a = await store.get('auth');
  if (!a) return say('The first sign-in on this phone needs internet.', true);
  if ((await pinHash(pin, a.salt)) !== a.hash) return say('Wrong PIN for the saved copy on this phone.', true);
  S.user = a.user; S.pin = pin; S.token = '';
  toast('Working offline. Your changes will be sent later.');
  route();
}

async function signOut() {
  if (S.outbox.length && !confirm(S.outbox.length + ' change(s) have not reached the office yet. Sign out anyway? They stay on this phone.')) return;
  S.token = ''; S.user = null; S.pin = ''; sessionStorage.removeItem(TOKEN_KEY);
  showLogin();
}

/* ---------- 5. Sync with the sheet ---------- */
async function api(body) {
  if (DEMO) return window.MANGA_DEMO(Object.assign({ type: 'data' }, body));
  if (!API) throw new Error('No API link in config.js');
  const res = await fetch(API, { method: 'POST', body: JSON.stringify(Object.assign({ type: 'data' }, body)) });  // text/plain: no CORS preflight
  if (!res.ok) throw new Error('The office system answered ' + res.status);
  const txt = await res.text();
  let out;
  try { out = JSON.parse(txt); } catch (e) { throw new Error('The office system is not updated yet (no data answer).'); }
  // before DataApi.gs is added, doPost treats this as a website enquiry and asks for a name
  if (out && out.ok === false && /enter your name/i.test(out.error || '')) throw new Error('The office system is not updated yet. Add the DataApi file and deploy a new version.');
  return out;
}

async function saveLocal() { await store.set('data', S.data); await store.set('outbox', S.outbox); }

/** Puts a waiting save into the local copy so lists show it at once. */
function applyOp(op) {
  if (!S.data) S.data = { tables: {} };
  const def = TABLES[op.table], list = S.data.tables[op.table] || (S.data.tables[op.table] = []);
  let r = list.find(x => String(x[def.key]) === String(op.id));
  if (!r) { r = {}; r[def.key] = op.id; list.unshift(r); }
  Object.keys(op.row).forEach(k => { r[k] = op.row[k]; });
  computeLocal(op.table, r);
  r._pending = true; r._error = op.error || '';
}

/** Same worked-out columns as the sheet script, so the phone shows them before sync. */
function computeLocal(table, r) {
  if (table === 'Properties') r.LGA_State = [r.LGA, r.State].filter(Boolean).join(', ');
  if (table === 'RentalAgreements') {
    r.TotalDue = num(r.RentAmount) + num(r.AgencyFee) + num(r.DocumentationFee);
    if (r.AmountPaid === undefined || r.AmountPaid === '') r.AmountPaid = 0;
    r.Balance = r.TotalDue - num(r.AmountPaid);
    r.EndDate = addMonths(r.StartDate, num(r.TermMonths)) || r.EndDate || '';
  }
}

function setBar() {
  if (!S.user) { $bar.hidden = true; return; }
  $bar.hidden = false;
  const n = S.outbox.length, errs = S.outbox.filter(o => o.error).length;
  let cls = '', txt;
  if (S.syncing) { cls = 'wait'; txt = 'Sending and updating…'; }
  else if (errs) { cls = 'err'; txt = errs + ' change(s) need fixing'; }
  else if (!navigator.onLine) { cls = 'off'; txt = 'Offline' + (n ? ' · ' + n + ' change(s) waiting' : ' · saved copy'); }
  else if (n) { cls = 'wait'; txt = n + ' change(s) waiting to send'; }
  else txt = 'All saved' + (S.lastSync ? ' · updated ' + S.lastSync : '');
  $bar.className = 'bar ' + cls;
  $bar.innerHTML = `<span class="dot"></span><span class="grow">${DEMO ? '<b>DEMO</b> (made-up records) · ' : ''}${esc(txt)} · ${esc(S.user.name)} (${esc(S.user.role)})</span>
    <button type="button" id="syncBtn">Sync</button><button type="button" id="outBtn">Sign out</button>`;
  document.getElementById('syncBtn').onclick = () => syncNow(true);
  document.getElementById('outBtn').onclick = signOut;
}

/** Sends waiting saves (a few at a time, pictures make them big), then takes the fresh copy. */
async function syncNow(loud) {
  if (S.syncing || !S.user) return;
  if (!navigator.onLine) { if (loud) toast('No internet. Your changes are safe on this phone.'); setBar(); return; }
  S.syncing = true; setBar();
  try {
    if (!S.token) {
      if (!S.pin) throw new Error('relogin');
      const r = await api({ action: 'login', pin: S.pin });
      if (!r.ok) throw new Error(r.error || 'relogin');
      S.token = r.token; sessionStorage.setItem(TOKEN_KEY, r.token);
    }
    let res, relog = 0;
    for (;;) {
      const batch = [], size = () => JSON.stringify(batch).length;
      for (const op of S.outbox) { if (batch.length && (batch.length >= 10 || size() + JSON.stringify(op).length > 2500000)) break; batch.push(op); }
      res = await api({ action: batch.length ? 'sync' : 'pull', token: S.token, ops: batch });
      if (!res.ok) {
        if (res.relogin && S.pin && relog < 1) {              // 6-hour session ended: sign in again with the PIN in memory
          relog++; S.token = ''; sessionStorage.removeItem(TOKEN_KEY);
          const r = await api({ action: 'login', pin: S.pin });
          if (r.ok) { S.token = r.token; sessionStorage.setItem(TOKEN_KEY, r.token); continue; }
        }
        if (res.relogin) throw new Error('relogin');
        throw new Error(res.error || 'Could not update.');
      }
      (res.results || []).forEach(x => {
        const op = S.outbox.find(o => o.opId === x.opId); if (!op) return;
        if (x.ok || /already in the list/i.test(x.error || '')) S.outbox = S.outbox.filter(o => o !== op);
        else op.error = x.error;
      });
      if (!batch.length) break;                               // that was a plain pull
      if (batch.every(b => S.outbox.includes(b))) break;      // nothing went through: stop and show the errors
      if (!S.outbox.some(o => !o.error)) break;               // all sent (or only errors left)
    }
    S.data = { tables: res.tables, lga: res.lga, enums: res.enums, settings: res.settings, enquiries: res.enquiries, time: res.time };
    S.user = res.me || S.user;
    S.outbox.forEach(applyOp);                              // keep showing what has not gone yet
    S.lastSync = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    await saveLocal();
    if (loud) toast(S.outbox.length ? 'Updated. Some changes need fixing.' : 'All saved and up to date.');
  } catch (e) {
    if (e.message === 'relogin') { S.syncing = false; S.user = null; S.token = ''; sessionStorage.removeItem(TOKEN_KEY);
      toast('Please sign in again to send your changes.'); return showLogin('Your session ended. Your changes are safe on this phone.'); }
    S.lastError = e.message;
    if (loud) toast('Could not update: ' + e.message, 4000);
  } finally { S.syncing = false; setBar(); }
  if (!document.querySelector('form')) route();             // refresh the page, unless they are typing
}

/* ---------- 6. Dashboard (Office today) ---------- */
function agrState(a) {
  const d = daysTo(a.EndDate), alert = (S.data.settings && S.data.settings.ExpiryAlertDays) || 60;
  if (d !== null && d < 0) return 'Ended';
  if (d !== null && d <= alert) return 'Expiring';
  if (a.SignedStatus === 'Draft') return 'Draft';
  return 'Active';
}

function viewHome() {
  const P = rows('Properties'), A = rows('RentalAgreements'), E = (S.data && S.data.enquiries) || [];
  const c = st => P.filter(p => p.Status === st).length;
  const avR = P.filter(p => p.Status === 'Available' && p.ListingPurpose === 'For Rent').length;
  const avS = P.filter(p => p.Status === 'Available' && p.ListingPurpose === 'For Sale').length;
  const exp = A.filter(a => agrState(a) === 'Expiring').sort((x, y) => (x.EndDate || '').localeCompare(y.EndDate || ''));
  const owing = A.filter(a => num(a.Balance) > 0);
  const newEnq = E.filter(q => q.status === 'New');
  const k = (n, l, href, cls) => `<a class="kpi ${cls || ''}" href="${href}"><b>${n}</b><span>${l}</span></a>`;
  const tile = t => { const d = TABLES[t]; return `<a class="tile" href="#/list/${t}"><span class="ic">${ICON[d.icon]}</span>${esc(d.name)}<small>${t === 'StateLGA' ? (S.data.lga || []).length : rows(t).length} records</small></a>`; };
  $app.innerHTML = `
    <h1>Office today</h1>
    <div class="grid kpis">
      ${k(avR, 'For rent, available', '#/list/Properties?Status=Available')}
      ${k(avS, 'For sale, available', '#/list/Properties?Status=Available')}
      ${k(c('Rented'), 'Rented', '#/list/Properties?Status=Rented')}
      ${k(c('Sold'), 'Sold', '#/list/Properties?Status=Sold')}
      ${k(c('Under Development') + c('Under Contract'), 'Under development / contract', '#/list/Properties?Status=Under Development')}
      ${k(P.filter(p => yes(p.ShowOnWebsite)).length, 'On the website', '#/list/Properties')}
      ${k(exp.length, 'Agreements ending soon', '#/list/RentalAgreements?_state=Expiring', exp.length ? 'bad' : '')}
      ${k(newEnq.length, 'New website enquiries', '#/enquiries', newEnq.length ? 'gold' : '')}
    </div>
    ${seesMoney() ? `<h2>Rent money</h2><div class="grid kpis">
      ${k(money(A.reduce((t, a) => t + num(a.TotalDue), 0)), 'Total due', '#/list/RentalAgreements')}
      ${k(money(A.reduce((t, a) => t + num(a.AmountPaid), 0)), 'Paid', '#/list/RentalAgreements')}
      ${k(money(owing.reduce((t, a) => t + num(a.Balance), 0)), 'Still owed (' + owing.length + ')', '#/list/RentalAgreements?_state=Owing', owing.length ? 'bad' : '')}
    </div>` : ''}
    <div class="phase">Phase 1 · Properties and people</div>
    <div class="grid tiles">${['Properties', 'Owners', 'Staff', 'StateLGA'].map(tile).join('')}</div>
    <div class="phase">Phase 2 · Renting</div>
    <div class="grid tiles">${['Tenants', 'Witnesses', 'RentalAgreements'].map(tile).join('')}
      <a class="tile" href="#/enquiries"><span class="ic">${ICON.eye}</span>Website enquiries<small>${E.length} latest</small></a></div>
    ${exp.length ? `<h2>Ending soon</h2><div class="list">${exp.slice(0, 5).map(itemHtml.bind(null, 'RentalAgreements')).join('')}</div>` : ''}
    ${newEnq.length ? `<h2>New enquiries</h2><div class="list">${newEnq.slice(0, 5).map(enqHtml).join('')}</div>` : ''}
    <h2>Recently changed properties</h2>
    <div class="list">${P.slice().sort((x, y) => String(y.LastUpdated || '').localeCompare(String(x.LastUpdated || ''))).slice(0, 5).map(itemHtml.bind(null, 'Properties')).join('') || '<p class="empty">No properties yet.</p>'}</div>`;
  loadThumbs();
}

function enqHtml(q) {
  return `<div class="item"><div class="th">${esc((q.name || '?').charAt(0))}</div><div class="tx"><b>${esc(q.name)}</b>
    <span>${esc(q.interest || '')} · ${esc(q.date || '')}</span><span>${esc(q.message || '')}</span></div>
    <div class="end"><a class="btn small light" href="${telLink(q.phone)}">Call</a></div></div>`;
}
function viewEnquiries() {
  const E = (S.data && S.data.enquiries) || [];
  $app.innerHTML = `<a class="back" href="#/">‹ Office today</a><h1>Website enquiries</h1>
    <p class="muted">The latest ${E.length}. Change their status on the office screen.</p>
    <div class="list">${E.map(q => enqHtml(q).replace('</b>', '</b><span class="badge ' + (q.status === 'New' ? 'wait' : '') + '">' + esc(q.status) + '</span>')).join('') || '<p class="empty">No enquiries yet.</p>'}</div>`;
}

/* ---------- 7. Lists ---------- */
function itemHtml(t, r) {
  const d = TABLES[t], id = r[d.key], ph = d.photo ? d.photo(r) : '';
  let end = '';
  if (t === 'Properties') end = `<span class="badge ${esc(r.Status)}">${esc(r.Status)}</span><br>${yes(r.PriceOnRequest) ? 'Price on request' : (r.Price ? money(r.Price) : '')}`;
  if (t === 'RentalAgreements') { const s = agrState(r); end = `<span class="badge ${s === 'Active' ? 'ok' : s === 'Draft' ? 'wait' : 'bad'}">${s}</span>${seesMoney() && num(r.Balance) > 0 ? '<br>owes ' + money(r.Balance) : ''}`; }
  if (r._pending) end += `<br><span class="badge ${r._error ? 'bad' : 'wait'}">${r._error ? 'Needs fixing' : 'Waiting to send'}</span>`;
  const initials = esc(String(d.title(r) || '?').trim().charAt(0).toUpperCase());
  return `<a class="item" href="#/view/${t}/${encodeURIComponent(id)}"><div class="th" ${ph ? `data-ph="${esc(ph)}"` : ''}>${ph ? '' : (d.photo ? initials : ICON[d.icon])}</div>
    <div class="tx"><b>${esc(d.title(r))}</b><span>${esc(d.sub(r))}</span></div><div class="end">${end}</div></a>`;
}

function viewList(t, q) {
  const d = TABLES[t];
  if (t === 'StateLGA') return viewLga(q);
  const chip = q.get(d.chips ? d.chips.field : '') || '';
  const all = rows(t);
  const draw = () => {
    const s = (document.getElementById('q').value || '').toLowerCase();
    let list = all.filter(r => !s || d.search(r).toLowerCase().includes(s));
    if (chip) list = list.filter(r => d.chips.field === '_state' ? (chip === 'Owing' ? num(r.Balance) > 0 : agrState(r) === chip) : r[d.chips.field] === chip);
    document.getElementById('res').innerHTML = list.map(r => itemHtml(t, r)).join('') ||
      `<p class="empty">${all.length ? 'Nothing matches.' : 'No ' + esc(d.name.toLowerCase()) + ' yet. Tap + to add.'}</p>`;
    document.getElementById('cnt').textContent = list.length + ' of ' + all.length;
    loadThumbs();
  };
  $app.innerHTML = `<a class="back" href="#/">‹ Office today</a>
    <div class="row between"><h1>${esc(d.name)}</h1><span id="cnt" class="muted"></span></div>
    <div class="tools"><input id="q" class="search" type="search" placeholder="Search ${esc(d.name.toLowerCase())}…" value="${esc(q.get('q') || '')}"></div>
    ${d.chips ? `<div class="chips"><a class="chip ${chip ? '' : 'on'}" href="#/list/${t}">All</a>${d.chips.list.map(c =>
      `<a class="chip ${c === chip ? 'on' : ''}" href="#/list/${t}?${d.chips.field}=${encodeURIComponent(c)}">${esc(c)}</a>`).join('')}</div>` : ''}
    <div id="res" class="list"></div>
    <a class="fab" href="#/new/${t}" aria-label="Add ${esc(d.one)}">+</a>`;
  document.getElementById('q').oninput = draw;
  draw();
}

function viewLga(q) {
  const L = (S.data && S.data.lga) || [], local = rows('StateLGA');
  const states = Array.from(new Set(L.map(x => x[1]))).sort();
  const st = q.get('state') || 'Kano';
  const draw = () => {
    const s = (document.getElementById('q').value || '').toLowerCase();
    const list = L.filter(x => (!st || x[1] === st) && (!s || (x[1] + ' ' + x[2]).toLowerCase().includes(s)));
    const waiting = local.filter(r => r._pending).map(r => `<div class="item"><div class="th">${ICON.map}</div><div class="tx"><b>${esc(r['Local Govt Area'])}</b><span>${esc(r.State)}</span></div>
      <div class="end"><span class="badge ${r._error ? 'bad' : 'wait'}">${r._error ? esc(r._error) : 'Waiting to send'}</span></div></div>`).join('');
    document.getElementById('res').innerHTML = waiting + (list.map(x => `<div class="item"><div class="th">${esc(x[0])}</div><div class="tx"><b>${esc(x[2])}</b><span>${esc(x[1])}</span></div></div>`).join('') || '<p class="empty">Nothing matches.</p>');
    document.getElementById('cnt').textContent = list.length + ' LGAs';
  };
  $app.innerHTML = `<a class="back" href="#/">‹ Office today</a>
    <div class="row between"><h1>Local Govt Areas</h1><span id="cnt" class="muted"></span></div>
    <div class="tools"><select id="st" class="search">${['', ...states].map(x => `<option value="${esc(x)}" ${x === st ? 'selected' : ''}>${x ? esc(x) : 'All states'}</option>`).join('')}</select>
    <input id="q" class="search" type="search" placeholder="Search LGA…"></div>
    <p class="muted">This list fills the State and LGA choices in the property form. Add an LGA only if it is missing.</p>
    <div id="res" class="list"></div><a class="fab" href="#/new/StateLGA" aria-label="Add LGA">+</a>`;
  document.getElementById('q').oninput = draw;
  document.getElementById('st').onchange = e => { location.hash = '#/list/StateLGA?state=' + encodeURIComponent(e.target.value); };
  draw();
}

/** Pictures: links show at once; private sheet pictures are asked for once, then kept on the phone. */
async function photoSrc(path, size) {
  if (!path) return '';
  if (/^(https?:|data:)/.test(path)) return path;
  const key = 'ph:' + (size || 't') + ':' + path, hit = await store.get(key);
  if (hit) return hit;
  if (!navigator.onLine || !S.token) return '';
  try {
    const r = await api({ action: 'photo', token: S.token, path, size: size === 'f' ? 'full' : 'thumb' });
    const src = r.ok ? (r.data || r.url) : '';
    if (src) await store.set(key, src);
    return src;
  } catch (e) { return ''; }
}
function loadThumbs(root, size) {
  (root || $app).querySelectorAll('[data-ph]').forEach(async el => {
    const src = await photoSrc(el.dataset.ph, size);
    if (src) { el.style.backgroundImage = `url("${src.replace(/"/g, '%22')}")`; el.textContent = ''; }
  });
}

/* ---------- 8. Record page ---------- */
function showVal(t, f, v) {
  const fd = TABLES[t].fields.find(x => x.f === f), type = fd ? fd.t : '';
  if (v === '' || v === null || v === undefined) return '<span class="muted">—</span>';
  if (type === 'bool' || typeof v === 'boolean') return yes(v) ? 'Yes' : 'No';
  if (type === 'date' || /Date$/.test(f)) return esc(fmtDate(v));
  if (type === 'money' || ['TotalDue', 'AmountPaid', 'Balance'].includes(f)) return esc(money(v));
  if (type === 'phone') return `<a href="${telLink(v)}">${esc(v)}</a>`;
  if (type.indexOf('ref:') === 0) { const rt = type.slice(4); return find(rt, v) ? `<a href="#/view/${rt}/${encodeURIComponent(v)}">${esc(nameOf(rt, v))}</a>` : esc(v); }
  if (f === 'GeneratedPDF' && /^https:\/\//.test(v)) return `<a href="${esc(v)}" target="_blank" rel="noopener">Open PDF</a>`;
  return esc(v).replace(/\n/g, '<br>');
}

function viewRecord(t, id) {
  const d = TABLES[t], r = find(t, id);
  if (!r) { $app.innerHTML = `<a class="back" href="#/list/${t}">‹ ${esc(d.name)}</a><p class="empty">This record is not on this phone. Tap Sync.</p>`; return; }
  const pics = d.fields.filter(x => x.t === 'photo' && r[x.f]);
  const phone = d.fields.find(x => x.t === 'phone' && r[x.f]);
  const op = S.outbox.find(o => o.table === t && String(o.id) === String(id));
  const related = relatedHtml(t, r);
  const shown = d.fields.filter(x => x.t !== 'photo').map(x => x.f).concat((d.show || []).filter(f => f !== 'AmountPaid' && f !== 'Balance' || seesMoney()));
  if (t === 'Properties') shown.push('LastUpdated');
  $app.innerHTML = `<a class="back" href="#/list/${t}">‹ ${esc(d.name)}</a>
    ${t === 'Properties' && pics.length ? `<div class="hero" data-ph="${esc(r.Photos)}" style="height:220px;background:var(--pl) center/cover no-repeat"></div>` : ''}
    <div class="row between"><h1>${esc(d.title(r))}</h1>${t === 'Properties' ? `<span class="badge ${esc(r.Status)}">${esc(r.Status)}</span>` : ''}</div>
    ${op && op.error ? `<div class="note bad"><b>Not saved in the office yet:</b> ${esc(op.error)}<br>Tap Edit to fix it, or <a href="#" id="drop">cancel this change</a>.</div>` :
      r._pending ? '<div class="note">Saved on this phone. It will go to the office at the next sync.</div>' : ''}
    ${phone ? `<div class="callrow"><a class="btn small" href="${telLink(r[phone.f])}">Call</a><a class="btn small light" href="${waLink(r[phone.f])}" target="_blank" rel="noopener">WhatsApp</a></div>` : ''}
    ${t !== 'Properties' && pics.length ? `<div class="pics">${pics.map(x => `<figure><div class="pv" data-ph="${esc(r[x.f])}"></div>${esc(x.l)}</figure>`).join('')}</div>` : ''}
    <div class="card"><dl class="dl"><dt>ID</dt><dd>${esc(id)}</dd>${shown.map(f => {
      const fd = d.fields.find(x => x.f === f); return `<dt>${esc(fd ? fd.l : (LABEL[f] || f))}</dt><dd>${showVal(t, f, r[f])}</dd>`; }).join('')}</dl></div>
    ${related}
    ${d.addOnly ? '' : `<div class="actions"><a class="btn" href="#/edit/${t}/${encodeURIComponent(id)}">Edit</a>
      ${t === 'Properties' ? `<a class="btn light" href="#/new/RentalAgreements?PropertyID=${encodeURIComponent(id)}">New agreement</a>` : ''}
      ${t === 'Tenants' ? `<a class="btn light" href="#/new/RentalAgreements?TenantID=${encodeURIComponent(id)}">New agreement</a>` : ''}</div>`}`;
  loadThumbs($app, 'f');
  const drop = document.getElementById('drop');
  if (drop) drop.onclick = async e => { e.preventDefault(); if (!confirm('Cancel this change on this phone?')) return;
    S.outbox = S.outbox.filter(o => o !== op); await saveLocal(); toast('Change cancelled.'); syncNow(false); location.hash = '#/list/' + t; };
}

function relatedHtml(t, r) {
  const sec = (title, tt, list) => list.length ? `<h2>${esc(title)}</h2><div class="list">${list.map(x => itemHtml(tt, x)).join('')}</div>` : '';
  if (t === 'Owners') return sec('Their properties', 'Properties', rows('Properties').filter(p => p.OwnerID === r.OwnerID)) +
    sec('Agreements as landlord', 'RentalAgreements', rows('RentalAgreements').filter(a => a.OwnerID === r.OwnerID));
  if (t === 'Properties') return sec('Rental agreements', 'RentalAgreements', rows('RentalAgreements').filter(a => a.PropertyID === r.PropertyID)) +
    sec('Tenants', 'Tenants', rows('Tenants').filter(x => x.PropertyID === r.PropertyID));
  if (t === 'Tenants') return sec('Rental agreements', 'RentalAgreements', rows('RentalAgreements').filter(a => a.TenantID === r.TenantID));
  if (t === 'Witnesses') return sec('Witness in', 'RentalAgreements', rows('RentalAgreements').filter(a => a.TenantWitnessID === r.WitnessID || a.LandlordWitnessID === r.WitnessID));
  if (t === 'Staff') return sec('Properties in their care', 'Properties', rows('Properties').filter(p => p.AgentInCharge === r.StaffID));
  return '';
}

/* ---------- 9. Forms and saving ---------- */
function fieldHtml(t, fd, v, r) {
  const id = 'f_' + fd.f.replace(/\W/g, '_'), req = fd.req ? ' <i>*</i>' : '';
  const lab = `<label for="${id}">${esc(fd.l)}${req}</label>`, hint = fd.hint ? `<div class="hint">${esc(fd.hint)}</div>` : '';
  const val = v == null ? '' : v;
  const sel = (opts, cur, blank) => `<select id="${id}" name="${esc(fd.f)}">${blank ? '<option value="">— choose —</option>' : ''}${opts.map(o =>
    `<option value="${esc(o[0])}" ${String(o[0]) === String(cur) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
  let inp;
  switch (fd.t) {
    case 'long': inp = `<textarea id="${id}" name="${esc(fd.f)}">${esc(val)}</textarea>`; break;
    case 'bool': return `<div class="f"><label class="sw"><input type="checkbox" id="${id}" name="${esc(fd.f)}" ${yes(val) ? 'checked' : ''}> ${esc(fd.l)}</label>${hint}</div>`;
    case 'money': case 'number': inp = `<input type="number" inputmode="decimal" min="0" step="any" id="${id}" name="${esc(fd.f)}" value="${esc(val)}">`; break;
    case 'date': inp = `<input type="date" id="${id}" name="${esc(fd.f)}" value="${esc(val)}">`; break;
    case 'phone': inp = `<input type="tel" inputmode="tel" id="${id}" name="${esc(fd.f)}" value="${esc(val)}" placeholder="0803 000 0000">`; break;
    case 'email': inp = `<input type="email" id="${id}" name="${esc(fd.f)}" value="${esc(val)}">`; break;
    case 'enum': { const list = ENUM[fd.f].slice(); if (val && !list.includes(val)) list.unshift(val);
      inp = sel(list.map(x => [x, x]), val, !fd.req); break; }
    case 'state': { const states = Array.from(new Set(((S.data && S.data.lga) || []).map(x => x[1]))).sort();
      if (val && !states.includes(val)) states.unshift(val); inp = sel(states.map(x => [x, x]), val, true); break; }
    case 'lga': inp = sel(lgaOpts(r.State, val), val, true); break;
    case 'photo': return `<div class="f">${lab}<div class="photo"><div class="pv" id="${id}_pv" ${val ? `data-ph="${esc(val)}"` : ''}></div>
      <div><label class="btn small light" style="display:inline-flex">Take or choose photo<input type="file" accept="image/*" id="${id}" data-photo="${esc(fd.f)}" hidden></label>
      ${val ? `<br><br><button type="button" class="btn small bad" data-clear="${esc(fd.f)}">Remove photo</button>` : ''}</div></div>${hint}</div>`;
    default:
      if (fd.t.indexOf('ref:') === 0) {
        const rt = fd.t.slice(4), dd = TABLES[rt];
        const list = rows(rt).filter(x => !fd.only || fd.only(x, val)).map(x => [x[dd.key], dd.title(x) + (rt === 'Staff' && !yes(x.Active) ? ' (not active)' : '')]);
        if (val && !list.some(o => String(o[0]) === String(val))) list.unshift([val, nameOf(rt, val)]);
        list.sort((a, b) => String(a[1]).localeCompare(String(b[1])));
        inp = sel(list, val, true) + `<div class="hint"><a href="#/new/${rt}">+ Add a new ${esc(dd.one)}</a> (then come back)</div>`;
      } else inp = `<input type="text" id="${id}" name="${esc(fd.f)}" value="${esc(val)}" autocomplete="off">`;
  }
  return `<div class="f" data-f="${esc(fd.f)}">${lab}${inp}${hint}<div class="msg"></div></div>`;
}
const lgaOpts = (state, cur) => {
  const list = ((S.data && S.data.lga) || []).filter(x => x[1] === state).map(x => [x[2], x[2]]).sort((a, b) => a[1].localeCompare(b[1]));
  if (cur && !list.some(o => o[0] === cur)) list.unshift([cur, cur]);
  return list;
};

function viewForm(t, id, q) {
  const d = TABLES[t], isNew = !id;
  if (!isNew && d.addOnly) return viewRecord(t, id);
  const r = isNew ? {} : Object.assign({}, find(t, id));
  if (!isNew && !find(t, id)) { $app.innerHTML = '<p class="empty">Record not found on this phone.</p>'; return; }
  if (isNew) d.fields.forEach(fd => { if (fd.def !== undefined) r[fd.f] = typeof fd.def === 'function' ? fd.def() : fd.def; if (q.get(fd.f)) r[fd.f] = q.get(fd.f); });
  if (isNew && t === 'RentalAgreements' && r.PropertyID) fillFromProperty(r, r.PropertyID);
  const photos = {};                       // new pictures picked in this form: field -> data URL ('' = removed)
  $app.innerHTML = `<a class="back" href="${isNew ? '#/list/' + t : '#/view/' + t + '/' + encodeURIComponent(id)}">‹ Back</a>
    <h1>${isNew ? 'New ' + esc(d.one) : 'Edit ' + esc(d.title(r))}</h1>
    <form id="frm" class="card" novalidate>${d.fields.map(fd => (fd.sec ? `<div class="sec">${esc(fd.sec)}</div>` : '') + fieldHtml(t, fd, r[fd.f], r)).join('')}
      ${t === 'RentalAgreements' ? '<div class="sum" id="sum"></div>' : ''}
      <div class="actions"><button class="btn" type="submit">${isNew ? 'Save' : 'Save changes'}</button><a class="btn line" href="${isNew ? '#/list/' + t : '#/view/' + t + '/' + encodeURIComponent(id)}">Cancel</a></div>
    </form>`;
  const frm = document.getElementById('frm');
  const el = f => frm.querySelector(`[name="${CSS.escape(f)}"]`);
  loadThumbs(frm);

  // State -> LGA list
  if (el('State') && el('LGA')) el('State').onchange = () => {
    el('LGA').innerHTML = '<option value="">— choose —</option>' + lgaOpts(el('State').value, '').map(o => `<option>${esc(o[0])}</option>`).join('');
  };
  // Agreement: property fills owner, rent and fees; totals follow
  if (t === 'RentalAgreements') {
    const sum = () => {
      const x = readForm(frm, d, r, photos); computeLocal(t, x);
      document.getElementById('sum').innerHTML = `<div><span>Rent</span><span>${money(x.RentAmount)}</span></div><div><span>Agency fee</span><span>${money(x.AgencyFee)}</span></div>
        <div><span>Documentation fee</span><span>${money(x.DocumentationFee)}</span></div><div class="tot"><span>Total due</span><span>${money(x.TotalDue)}</span></div>
        <div><span>End date</span><span>${x.EndDate ? esc(fmtDate(x.EndDate)) : '—'}</span></div>${!isNew && seesMoney() ? `<div><span>Paid so far</span><span>${money(r.AmountPaid)}</span></div>` : ''}`;
    };
    el('PropertyID').onchange = () => { const x = {}; fillFromProperty(x, el('PropertyID').value);
      ['OwnerID', 'RentAmount', 'AgencyFee', 'DocumentationFee'].forEach(f => { if (x[f] !== undefined && el(f)) el(f).value = x[f]; }); sum(); };
    el('RentAmount').oninput = () => { el('AgencyFee').value = Math.round(num(el('RentAmount').value) * pct() / 100); sum(); };
    frm.addEventListener('input', sum); sum();
  }
  // pictures: shrink on the phone before saving (smaller to send on slow internet)
  frm.querySelectorAll('[data-photo]').forEach(inp => inp.onchange = async () => {
    const file = inp.files && inp.files[0]; if (!file) return;
    try { const url = await shrink(file); photos[inp.dataset.photo] = url;
      document.getElementById(inp.id + '_pv').style.backgroundImage = `url("${url}")`; }
    catch (e) { toast('Could not read that picture.'); }
  });
  frm.querySelectorAll('[data-clear]').forEach(b => b.onclick = () => { photos[b.dataset.clear] = '';
    const pv = b.closest('.photo').querySelector('.pv'); pv.style.backgroundImage = 'none'; b.remove(); });

  frm.onsubmit = async e => {
    e.preventDefault();
    const x = readForm(frm, d, r, photos);
    if (!checkForm(frm, t, d, x, isNew ? '' : id)) { toast('Please fix the marked fields.'); return; }
    const recId = isNew ? (d.prefix === '#' ? 'NEW-' + newId('') : newId(d.prefix)) : id;
    const changed = {};
    d.fields.forEach(fd => {
      const nv = x[fd.f], ov = isNew ? undefined : r[fd.f];
      if (fd.t === 'photo') { if (fd.f in photos) changed[fd.f] = photos[fd.f]; else if (isNew && nv) changed[fd.f] = nv; return; }
      if (isNew ? (nv !== '' && nv !== undefined) || fd.t === 'bool' : String(nv) !== String(ov == null ? '' : ov)) changed[fd.f] = nv;
    });
    if (!isNew && !Object.keys(changed).length) { location.hash = '#/view/' + t + '/' + encodeURIComponent(id); return; }
    // one waiting save per record: merge into it if it has not gone yet
    let op = S.outbox.find(o => o.table === t && String(o.id) === String(recId));
    if (op) { Object.assign(op.row, changed); op.error = ''; }
    else { op = { opId: newId('op-'), table: t, id: recId, isNew, row: changed, at: new Date().toISOString() }; S.outbox.push(op); }
    applyOp(op);
    if (t === 'RentalAgreements' && isNew) { const p = find('Properties', x.PropertyID); if (p) { p.Status = 'Rented'; } }
    await saveLocal();
    toast(navigator.onLine ? 'Saved. Sending to the office…' : 'Saved on this phone. It will be sent when you are online.');
    location.hash = d.prefix === '#' ? '#/list/StateLGA?state=' + encodeURIComponent(x.State) : '#/view/' + t + '/' + encodeURIComponent(recId);
    syncNow(false);
  };
}

const pct = () => (S.data && S.data.settings && S.data.settings.AgencyFeePct) || 10;
function fillFromProperty(x, pid) {
  const p = find('Properties', pid); if (!p) return;
  if (p.OwnerID) x.OwnerID = p.OwnerID;
  if (p.Price) { x.RentAmount = num(p.Price); x.AgencyFee = Math.round(num(p.Price) * pct() / 100); }
  x.DocumentationFee = (S.data.settings && S.data.settings.DocumentationFee) || 0;
}

function readForm(frm, d, r, photos) {
  const x = Object.assign({}, r);
  d.fields.forEach(fd => {
    if (fd.t === 'photo') { if (fd.f in photos) x[fd.f] = photos[fd.f]; return; }
    const el = frm.querySelector(`[name="${CSS.escape(fd.f)}"]`); if (!el) return;
    if (fd.t === 'bool') x[fd.f] = el.checked;
    else if (fd.t === 'phone') x[fd.f] = el.value.replace(/[^0-9+]/g, '');     // clean, callable: 08030000000
    else if (fd.t === 'email') x[fd.f] = el.value.trim().toLowerCase();
    else x[fd.f] = el.value.trim();
  });
  return x;
}

function checkForm(frm, t, d, x, id) {
  let ok = true;
  frm.querySelectorAll('.f').forEach(f => { f.classList.remove('err'); const m = f.querySelector('.msg'); if (m) m.textContent = ''; });
  const bad = (f, msg) => { ok = false; const box = frm.querySelector(`.f[data-f="${CSS.escape(f)}"]`);
    if (box) { box.classList.add('err'); const m = box.querySelector('.msg'); if (m) m.textContent = msg; } };
  d.fields.forEach(fd => {
    const v = x[fd.f];
    if (fd.req && (v === '' || v == null)) bad(fd.f, 'Required.');
    if (fd.t === 'phone' && v && (v.replace(/\D/g, '').length < 7 || v.length > 16)) bad(fd.f, 'Not a valid phone number.');
    if (fd.t === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) bad(fd.f, 'Not a valid email.');
    if ((fd.t === 'money' || fd.t === 'number') && v !== '' && v != null && isNaN(Number(v))) bad(fd.f, 'Numbers only.');
  });
  if (t === 'Staff' && x.Email && rows('Staff').some(s => String(s.Email).toLowerCase() === x.Email && String(s.StaffID) !== String(id))) bad('Email', 'Another staff member uses this email.');
  if (t === 'StateLGA' && (S.data.lga || []).some(l => l[1].toLowerCase() === String(x.State).toLowerCase() && l[2].toLowerCase() === String(x['Local Govt Area']).toLowerCase())) bad('Local Govt Area', 'Already in the list.');
  if (t === 'RentalAgreements' && x.TenantWitnessID && x.TenantWitnessID === x.LandlordWitnessID) bad('LandlordWitnessID', "Must be different from the tenant's witness.");
  if (t === 'RentalAgreements' && x.TermMonths !== '' && !(num(x.TermMonths) > 0)) bad('TermMonths', 'More than 0.');
  if (!ok) { const first = frm.querySelector('.f.err'); if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  return ok;
}

/** Shrinks a photo to at most 1280 px wide/high, JPEG, under about 600 KB. */
function shrink(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      let w = img.naturalWidth, h = img.naturalHeight; const max = 1280;
      if (w > max || h > max) { const k = max / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      let q = 0.8, out = c.toDataURL('image/jpeg', q);
      while (out.length > 800000 && q > 0.35) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      res(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    img.src = url;
  });
}

/* ---------- 10. Router and start ---------- */
function route() {
  if (!S.user) return showLogin();
  setBar();
  if (!S.data) { $app.innerHTML = '<p class="empty">No saved copy yet. Connect to the internet and tap Sync.</p>'; return; }
  const h = location.hash.replace(/^#\/?/, ''), [path, qs] = h.split('?'), parts = path.split('/').map(decodeURIComponent), q = new URLSearchParams(qs || '');
  window.scrollTo(0, 0);
  if (parts[0] === 'list' && TABLES[parts[1]]) return viewList(parts[1], q);
  if (parts[0] === 'view' && TABLES[parts[1]]) return viewRecord(parts[1], parts[2]);
  if (parts[0] === 'edit' && TABLES[parts[1]]) return viewForm(parts[1], parts[2], q);
  if (parts[0] === 'new' && TABLES[parts[1]]) return viewForm(parts[1], '', q);
  if (parts[0] === 'enquiries') return viewEnquiries();
  return viewHome();
}

window.addEventListener('hashchange', route);
window.addEventListener('online', () => syncNow(false));
window.addEventListener('offline', setBar);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user) syncNow(false); });

(async function start() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  try { S.data = (await store.get('data')) || null; S.outbox = (await store.get('outbox')) || []; } catch (e) { S.data = null; }
  if (S.token) {                         // same tab still open within the 6-hour session
    const a = await store.get('auth'); if (a) S.user = a.user;
  }
  route();
  if (S.user) syncNow(false);
  setInterval(() => { if (S.user && S.outbox.length) syncNow(false); }, 60000);
})();

// for testing in the browser console only
window.MangaOffice = { S, TABLES, computeLocal, addMonths };
})();
