// App state, kept in localStorage so the app works offline and survives reloads.
// Sample data matches the design files. All of it is made up.

const KEY = 'sendme.v1';

// Placeholders from the handoff (README §5). Confirm these before launch.
export const CONFIG = {
  KWH_PER_USD: 5.63,        // made-up rate. Replace with ZESA's stepped tariff or the provider's units
  ZESA_FEE: 0,              // [FEE] on Review and pay. Airtime says "no fees", so keep the two in step
  METER_LENGTH: 12,         // sample meters are 12 digits. Check against real ZESA prepaid meters
  AIRTIME_AMOUNTS: [1, 2, 5, 10, 20],
  ZESA_AMOUNTS: [5, 10, 20, 30, 50],
  MIN_AMOUNT: 0.5,
  MAX_AMOUNT: 500,
};

export const METHODS = [
  { id: 'ecocash', initial: 'EC', name: 'EcoCash', mobile: true },
  { id: 'onemoney', initial: 'OM', name: 'OneMoney', mobile: true },
  { id: 'wallet', initial: 'SW', name: 'SendMe wallet' },
  { id: 'card', initial: 'VM', name: 'Bank card' },
];

const day = 86400000;
function ago(days, hh = 12, mm = 0) {
  const d = new Date(Date.now() - days * day);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
}

function seed() {
  return {
    signedIn: false,
    user: { name: 'Tendai', surname: 'Moyo', phone: '0772123412' },
    wallet: 24.5,
    hideBalance: false,
    payPhones: { ecocash: '0772123412', onemoney: '0712845889' },
    lastMethod: 'ecocash',
    seq: 1046,
    numbers: [
      { id: 'n1', name: 'My line', phone: '0772123412', you: true },
      { id: 'n2', name: 'Mum', phone: '0712845889' },
      { id: 'n3', name: 'Rudo', phone: '0778556210' },
      { id: 'n4', name: 'Baba', phone: '0773902114' },
    ],
    meters: [
      { id: 'm1', name: 'Home', meter: '371455200193' },
      { id: 'm2', name: "Gogo's house", meter: '041277835501' },
      { id: 'm3', name: 'Shop', meter: '370211894426' },
    ],
    history: [
      { id: 'SDM-2612-1046', type: 'zesa', meter: '371455200193', meterName: 'Home meter', owner: 'T. MOYO', amount: 20, kwh: 112.6, method: 'ecocash', token: '48210937556210483376', date: ago(0, 9, 12) },
      { id: 'SDM-2612-1045', type: 'airtime', phone: '0772123412', label: 'My line', amount: 5, method: 'ecocash', date: ago(0, 8, 40) },
      { id: 'SDM-2612-1031', type: 'airtime', phone: '0712845889', label: 'Mum', amount: 2, method: 'wallet', date: ago(1, 18, 5) },
      { id: 'SDM-2612-1019', type: 'zesa', meter: '041277835501', meterName: "Gogo's house", amount: 10, method: 'onemoney', refunded: true, date: ago(3, 14, 22) },
      { id: 'SDM-2612-1007', type: 'airtime', phone: '0778556210', label: 'Rudo', amount: 10, method: 'ecocash', date: ago(6, 11, 3) },
    ],
  };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...seed(), ...JSON.parse(raw) };
  } catch (e) { /* private mode or bad JSON: start fresh */ }
  return seed();
}

export function get() { return state; }
export function set(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  return state;
}
export function reset() {
  state = seed();
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
}

// In-memory draft for multi-step flows (not persisted)
export const draft = { airtime: null, zesa: null };

/* ---------- Formatting ---------- */
export const digits = (s) => String(s || '').replace(/\D/g, '');
export const money = (n) => '$' + Number(n).toFixed(2);
export const moneyShort = (n) => (Number.isInteger(n) ? '$' + n : money(n));

export function toLocal(phone) {
  let d = digits(phone);
  if (d.startsWith('263')) d = d.slice(3);
  if (d.length === 9 && d[0] === '7') d = '0' + d;
  return d;
}
// 0772 123 412
export function fmtPhone(p) {
  const d = toLocal(p);
  return [d.slice(0, 4), d.slice(4, 7), d.slice(7, 10)].filter(Boolean).join(' ');
}
// 77 212 3412 (after the +263 prefix)
export function fmtIntl(p) {
  let d = digits(p);
  if (d[0] === '0') d = d.slice(1);
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 9)].filter(Boolean).join(' ');
}
export function mask(p) {
  const d = toLocal(p);
  return d.length < 10 ? fmtPhone(d) : `${d.slice(0, 4)} *** ${d.slice(7)}`;
}
export function fmtMeter(m) {
  return digits(m).replace(/(\d{4})(?=\d)/g, '$1 ');
}
export function fmtToken(t) {
  return digits(t).match(/.{1,4}/g) || [];
}
export function network(p) {
  const d = toLocal(p);
  if (/^07[78]/.test(d)) return 'econet';
  if (/^071/.test(d)) return 'netone';
  return null;
}
export const netName = (n) => (n === 'netone' ? 'NetOne' : 'Econet');
export const validPhone = (p) => /^07[178]\d{7}$/.test(toLocal(p));
export const kwhFor = (amt) => Math.round(amt * CONFIG.KWH_PER_USD * 10) / 10;

export function methodDetail(id, s = state) {
  if (id === 'ecocash' || id === 'onemoney') return mask(s.payPhones[id]);
  if (id === 'wallet') return 'Balance ' + money(s.wallet);
  return 'Visa or Mastercard';
}
export function methodNote(id, s = state) {
  if (id === 'ecocash') return `We’ll send a prompt to ${mask(s.payPhones.ecocash)}. Enter your EcoCash PIN there to approve.`;
  if (id === 'onemoney') return `We’ll send a prompt to ${mask(s.payPhones.onemoney)}. Enter your OneMoney PIN there to approve.`;
  if (id === 'wallet') return 'Paid straight from your wallet. No PIN prompt needed.';
  return 'You’ll confirm with your bank on the next step.';
}
export const methodName = (id) => (METHODS.find((m) => m.id === id) || METHODS[0]).name;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function when(iso) {
  const d = new Date(iso);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today - new Date(d).setHours(0, 0, 0, 0)) / day);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
export function fullDate(iso) {
  const d = new Date(iso);
  const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${t}`;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function savedLabel(phone) {
  const n = state.numbers.find((x) => toLocal(x.phone) === toLocal(phone));
  return n ? n.name : null;
}
export function nextRef() {
  const s = set((st) => ({ seq: st.seq + 1 }));
  const d = new Date();
  return `SDM-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}-${s.seq}`;
}
export const uid = () => Math.random().toString(36).slice(2, 9);
