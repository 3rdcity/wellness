import { icon } from './icons.js';

export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const device = () => document.getElementById('device');

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function vibrate(ms = 8) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ }
}

function closeEl(el, after) {
  el.classList.add('closing');
  const done = () => { el.remove(); after && after(); };
  if (reduced()) return done();
  el.addEventListener('animationend', done, { once: true });
  setTimeout(done, 450);
}

/* ---------- Toast ---------- */
let toastEl = null;
let toastTimer = null;
export function toast(msg, { error = false, ms = 2600 } = {}) {
  if (toastEl) { toastEl.remove(); clearTimeout(toastTimer); }
  toastEl = h(`<div class="toast${error ? ' error' : ''}" role="status" aria-live="polite">${icon(error ? 'alert' : 'info', 20)}<span></span></div>`);
  toastEl.querySelector('span').textContent = msg;
  device().appendChild(toastEl);
  const el = toastEl;
  toastTimer = setTimeout(() => closeEl(el), ms);
  el.addEventListener('click', () => closeEl(el));
  if (error) vibrate([20, 40, 20]);
}

/* ---------- Bottom sheet ---------- */
export function sheet(innerHTML, { label = 'Sheet', onMount } = {}) {
  const scrim = h('<div class="scrim"></div>');
  const el = h(`<div class="sheet" role="dialog" aria-modal="true" aria-label="${label}"><div class="grabber"></div>${innerHTML}</div>`);
  const prevFocus = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    closeEl(scrim);
    closeEl(el, () => prevFocus && prevFocus.focus && prevFocus.focus());
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  scrim.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  // Drag the grabber down to dismiss
  let startY = null;
  el.addEventListener('touchstart', (e) => { if (el.scrollTop <= 0) startY = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (startY == null) return;
    const dy = Math.max(0, e.touches[0].clientY - startY);
    el.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (startY == null) return;
    const dy = e.changedTouches[0].clientY - startY;
    startY = null;
    if (dy > 90) { el.style.transform = ''; close(); } else {
      el.style.transition = 'transform .35s cubic-bezier(.34,1.56,.64,1)';
      el.style.transform = '';
      setTimeout(() => (el.style.transition = ''), 360);
    }
  });
  device().append(scrim, el);
  onMount && onMount(el, close);
  const first = el.querySelector('input, button:not([disabled])');
  if (first) setTimeout(() => first.focus({ preventScroll: true }), 350);
  return { el, close };
}

/* ---------- Payment in progress ---------- */
export function processing({ title, body, iconName = 'phone' }) {
  const el = h(`<div class="processing" role="alertdialog" aria-live="assertive" aria-busy="true">
    <div class="proc-orb"><div class="proc-core">${icon(iconName, 40)}</div></div>
    <h2></h2><p></p>
    <div class="dots" aria-hidden="true"><i></i><i></i><i></i></div>
  </div>`);
  el.querySelector('h2').textContent = title;
  el.querySelector('p').innerHTML = body;
  device().appendChild(el);
  return { close: () => closeEl(el) };
}

/* ---------- Confetti ---------- */
export function confetti(count = 46) {
  if (reduced()) return;
  const colors = ['#C9EC4B', '#143A24', '#E3EBCB', '#C9EC4B', '#2E6B3F'];
  const box = h('<div class="confetti" aria-hidden="true"></div>');
  for (let i = 0; i < count; i++) {
    const a = (Math.random() * Math.PI) - Math.PI; // upwards fan
    const dist = 140 + Math.random() * 220;
    const p = document.createElement('i');
    if (Math.random() > 0.6) p.className = 'round';
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--x', `${Math.cos(a) * dist}px`);
    p.style.setProperty('--y', `${Math.sin(a) * dist * 0.6 + 380 + Math.random() * 200}px`);
    p.style.setProperty('--rot', `${(Math.random() - 0.5) * 900}deg`);
    p.style.setProperty('--d', `${Math.random() * 180}ms`);
    box.appendChild(p);
  }
  device().appendChild(box);
  setTimeout(() => box.remove(), 2200);
}

/* ---------- Ripple on tap ---------- */
export function attachRipples(root) {
  root.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.btn, .tile, .token-btn');
    if (!b || b.disabled || reduced()) return;
    const r = b.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2.2;
    const s = document.createElement('span');
    s.className = 'ripple';
    s.style.width = s.style.height = size + 'px';
    s.style.left = e.clientX - r.left - size / 2 + 'px';
    s.style.top = e.clientY - r.top - size / 2 + 'px';
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
    b.style.overflow = 'hidden';
    b.appendChild(s);
    setTimeout(() => s.remove(), 650);
  });
}

/* ---------- Number tween ---------- */
const tweens = new WeakMap();
export function tween(el, to, fmt, { from, ms = 700 } = {}) {
  if (!el) return;
  const start = from != null ? from : (tweens.get(el) ?? to);
  tweens.set(el, to);
  if (reduced() || start === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const ease = (t) => 1 - Math.pow(1 - t, 4);
  const step = (now) => {
    if (tweens.get(el) !== to) return; // a newer tween took over
    const t = Math.min(1, (now - t0) / ms);
    el.textContent = fmt(start + (to - start) * ease(t));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function bump(el) {
  if (!el) return;
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}

export function shake(el) {
  if (!el) return;
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
  vibrate([15, 30, 15]);
}

/* ---------- Segmented control ---------- */
export function setSeg(seg, idx) {
  seg.style.setProperty('--idx', idx);
  $$('button', seg).forEach((b, i) => b.setAttribute('aria-pressed', String(i === idx)));
}

/* Give children of a container staggered rise animations */
export function stagger(root, sel = '.rise') {
  $$(sel, root).forEach((el, i) => el.style.setProperty('--i', i));
}
