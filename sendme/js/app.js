import * as screens from './screens.js';
import * as S from './store.js';
import { icon } from './icons.js';
import { $, $$, attachRipples, reduced, vibrate } from './ui.js';

const ROUTES = {
  welcome: screens.welcome,
  signin: screens.signin,
  otp: screens.otp,
  home: screens.home,
  airtime: screens.airtime,
  'airtime-done': screens.airtimeDone,
  zesa: screens.zesa,
  'zesa-review': screens.review,
  token: screens.token,
  history: screens.history,
  saved: screens.saved,
};
const PUBLIC = new Set(['welcome', 'signin', 'otp']);

const TITLES = {
  welcome: 'SendMe', signin: 'Sign in', otp: 'Verify code', home: 'Home', airtime: 'Buy airtime',
  'airtime-done': 'Airtime sent', zesa: 'Buy ZESA tokens', 'zesa-review': 'Review and pay',
  token: 'Token ready', history: 'History', saved: 'Saved',
};

const host = document.getElementById('screens');
const tabbar = document.getElementById('tabbar');
let current = null; // { name, el, cleanup, def }

function parse() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const [name, id] = path.split('/');
  const q = Object.fromEntries(new URLSearchParams(query));
  return { name: name || '', id: id ? decodeURIComponent(id) : '', q };
}

function direction(from, to) {
  if (!from) return 'up';
  if (from.def.tab && to.tab) return 'tab';
  if (PUBLIC.has(from.name) && !PUBLIC.has(to.name)) return 'up';
  if (to.depth > from.def.depth) return 'fwd';
  if (to.depth < from.def.depth) return 'back';
  return 'tab';
}

function render(force = false) {
  const r = parse();
  const s = S.get();
  let name = r.name;
  if (!ROUTES[name]) name = s.signedIn ? 'home' : 'welcome';
  if (!s.signedIn && !PUBLIC.has(name)) name = 'welcome';
  if (s.signedIn && PUBLIC.has(name)) name = 'home';
  const def = ROUTES[name];
  const redirect = def.guard && def.guard(r);
  if (redirect) { location.replace(redirect); return; }
  if (name !== r.name) { history.replaceState(null, '', '#/' + name); }
  if (!force && current && current.key === location.hash) return;

  const dir = force ? 'tab' : direction(current, def);
  const el = document.createElement('section');
  el.className = 'screen' + (def.tab ? ' has-tabbar' : '');
  el.setAttribute('aria-label', TITLES[name]);
  el.innerHTML = def.render(r);
  const prev = current;

  host.appendChild(el);
  current = { name, def, el, key: location.hash, cleanup: def.mount && def.mount(el, r) };
  document.title = name === 'welcome' ? 'SendMe · Airtime and ZESA' : `${TITLES[name]} · SendMe`;

  if (prev) {
    prev.cleanup && prev.cleanup();
    const old = prev.el;
    if (reduced()) old.remove();
    else {
      old.classList.add('out-' + dir);
      old.addEventListener('animationend', (e) => { if (e.target === old) old.remove(); });
      setTimeout(() => old.remove(), 700);
    }
  }
  if (!reduced()) el.classList.add('in-' + dir);
  el.addEventListener('animationend', (e) => { if (e.target === el) el.className = el.className.replace(/\bin-\w+/, ''); });

  // Move focus to the new screen's heading for screen readers
  const heading = el.querySelector('h1');
  if (heading && prev) { heading.setAttribute('tabindex', '-1'); heading.focus({ preventScroll: true }); }

  updateTabbar(def.tab);
}

/* ---------- Tab bar with a sliding lime circle ---------- */
function buildTabbar() {
  tabbar.innerHTML = `
    <span class="tab-ind" aria-hidden="true"></span>
    <a class="tab" href="#/home" data-tab="home" aria-label="Home">${icon('home', 22)}</a>
    <a class="tab" href="#/history" data-tab="history" aria-label="History">${icon('clock', 22)}</a>
    <a class="tab" href="#/saved" data-tab="saved" aria-label="Saved numbers and meters">${icon('bookmark', 22)}</a>
    <button class="tab" data-tab="profile" aria-label="Profile">${icon('user', 22)}</button>`;
  tabbar.addEventListener('click', (e) => {
    const t = e.target.closest('.tab');
    if (!t) return;
    vibrate(6);
    if (t.dataset.tab === 'profile') screens.openProfile();
  });
}
let lastTab = null;
function updateTabbar(tab) {
  tabbar.classList.toggle('hidden', !tab);
  tabbar.setAttribute('aria-hidden', String(!tab));
  $$('.tab', tabbar).forEach((t) => {
    if (tab) t.removeAttribute('tabindex'); else t.setAttribute('tabindex', '-1');
    if (t.dataset.tab === tab) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  if (!tab) return;
  const active = $(`[data-tab="${tab}"]`, tabbar);
  const ind = $('.tab-ind', tabbar);
  const place = () => { ind.style.transform = `translateX(${active.offsetLeft}px)`; };
  if (lastTab && lastTab !== tab && !reduced()) {
    ind.classList.remove('squish'); void ind.offsetWidth; ind.classList.add('squish');
  }
  if (!lastTab) { ind.style.transition = 'none'; place(); void ind.offsetWidth; ind.style.transition = ''; } else place();
  lastTab = tab;
}
window.addEventListener('resize', () => { if (lastTab) updateTabbar(lastTab); });

/* ---------- Boot ---------- */
buildTabbar();
attachRipples(document.getElementById('device'));
// Once an entrance animation has played, drop the class so it can't replay
host.addEventListener('animationend', (e) => {
  if (['rise', 'pop-in'].includes(e.animationName)) e.target.classList.remove('rise', 'pop-in');
});
window.addEventListener('hashchange', () => render());
window.addEventListener('sendme:refresh', () => render(true));
render();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
