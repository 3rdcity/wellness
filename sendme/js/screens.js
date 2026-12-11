import { icon } from './icons.js';
import * as S from './store.js';
import * as api from './api.js';
import { $, $$, h, toast, sheet, processing, confetti, tween, bump, shake, setSeg, vibrate, reduced } from './ui.js';

const { CONFIG, esc, money, moneyShort, fmtPhone, fmtIntl, fmtMeter, mask, network, netName, validPhone, digits, toLocal } = S;
const go = (hash) => { location.hash = hash; };

/* ---------- Shared bits ---------- */
const topbar = (title, back) => `
  <div class="topbar rise">
    <a href="${back}" class="icon-btn back-btn" aria-label="Back">${icon('back')}</a>
    <h1>${title}</h1><span></span>
  </div>`;

const backOnly = (back) => `<a href="${back}" class="icon-btn back-btn rise" aria-label="Back" style="flex-shrink:0">${icon('back')}</a>`;

function btnLoading(btn, on) {
  btn.classList.toggle('is-loading', on);
  btn.disabled = on;
  let sp = btn.querySelector('.spinner');
  if (on && !sp) { sp = h('<span class="spinner" aria-hidden="true"></span>'); btn.appendChild(sp); }
  if (!on && sp) sp.remove();
}

function payCopy(method, amount) {
  const s = S.get();
  if (method === 'ecocash' || method === 'onemoney') {
    return {
      title: 'Check your phone',
      body: `We sent a prompt to <strong>${mask(s.payPhones[method])}</strong>. Enter your ${S.methodName(method)} PIN there to approve <strong>${money(amount)}</strong>.`,
      iconName: 'phone',
    };
  }
  if (method === 'wallet') return { title: 'Paying from your wallet', body: `Taking <strong>${money(amount)}</strong> from your SendMe wallet.`, iconName: 'zap' };
  return { title: 'Confirming with your bank', body: `Approve <strong>${money(amount)}</strong> with your bank when it asks.`, iconName: 'card' };
}

function methodListHTML(selected) {
  const s = S.get();
  return `<div role="radiogroup" aria-label="Payment method" class="methods">
    ${S.METHODS.map((m, i) => `
      <button role="radio" class="method rise" style="--i:${i + 4}" aria-checked="${m.id === selected}" data-method="${m.id}">
        <span class="method-icon">${m.initial}</span>
        <span class="row-text"><span class="row-title" style="font-weight:700">${m.name}</span><span class="row-sub">${esc(S.methodDetail(m.id, s))}</span></span>
        <span class="radio" aria-hidden="true"></span>
      </button>`).join('')}
  </div>
  <div class="method-note">${icon('phone', 18, { stroke: '#143A24' })}<span>${esc(S.methodNote(selected, s))}</span></div>`;
}

function wireMethodList(root, onPick) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-method]');
    if (!b) return;
    const id = b.dataset.method;
    $$('[data-method]', root).forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    const note = $('.method-note span', root);
    note.replaceWith(h(`<span>${esc(S.methodNote(id))}</span>`));
    vibrate();
    onPick(id);
  });
  // Arrow keys move between radios
  root.addEventListener('keydown', (e) => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const list = $$('[data-method]', root);
    const i = list.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const n = list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length];
    n.focus(); n.click();
  });
}

// Amount buttons + "Other". Returns a setter.
function amountGrid(grid, { amounts, value, onChange }) {
  let custom = !amounts.includes(value);
  const render = () => {
    grid.innerHTML = amounts.map((a, i) => `<button class="amt pop-in" style="--i:${i}" data-amt="${a}" aria-pressed="${!custom && a === value}">$${a}</button>`).join('')
      + (custom
        ? `<label class="amt-input">$<input inputmode="decimal" aria-label="Other amount" value="${value || ''}" placeholder="0"></label>`
        : '<button class="amt other pop-in" style="--i:5" data-other>Other</button>');
  };
  render();
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    vibrate();
    if (b.dataset.other != null) {
      custom = true;
      value = 0;
      $$('.amt', grid).forEach((x) => x.setAttribute('aria-pressed', 'false'));
      b.replaceWith(h(`<label class="amt-input">$<input inputmode="decimal" aria-label="Other amount" placeholder="0"></label>`));
      $('input', grid).focus();
      onChange(0);
      return;
    }
    value = Number(b.dataset.amt);
    $$('[data-amt]', grid).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (custom) { custom = false; $('.amt-input', grid).replaceWith(h('<button class="amt other" data-other>Other</button>')); }
    onChange(value);
  });
  grid.addEventListener('input', (e) => {
    if (!e.target.matches('input')) return;
    let v = e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').replace(/(\.\d{2})\d+/, '$1');
    if (v !== e.target.value) e.target.value = v;
    value = Number(v) || 0;
    onChange(value);
  });
}

const amountOk = (a) => a >= CONFIG.MIN_AMOUNT && a <= CONFIG.MAX_AMOUNT;

function successCheck() {
  return `<div class="check-ring"><div class="check-core">${icon('check', 44, { stroke: '#143A24', sw: 2.6 })}</div></div>`;
}

/* ======================================================================
   01 Welcome
   ====================================================================== */
export const welcome = {
  depth: 0,
  render: () => `
  <div class="screen-scroll wide-pad" style="padding:calc(28px + var(--safe-top)) 24px calc(28px + var(--safe-bottom))">
    <div class="brand rise"><div class="brand-mark">${icon('zap', 22)}</div><span class="brand-name">SendMe</span></div>
    <div class="hero" aria-hidden="true">
      <div class="hero-circle"></div>
      <div class="hero-token">
        <div class="hero-label">${icon('zap', 18)}<span>ZESA token</span></div>
        <div class="hero-digits"><span data-type>4821 0937 5562</span><span class="caret"></span></div>
      </div>
      <div class="hero-air">
        <div class="hero-label">${icon('phone', 18, { stroke: '#143A24' })}<span>Airtime</span></div>
        <div class="hero-amt" data-amt>$5.00</div>
      </div>
      <div class="hero-bolt">${icon('zap', 24, { stroke: '#143A24' })}</div>
      <div class="hero-dot"></div>
    </div>
    <h1 class="h-welcome rise" style="--i:3">Airtime and ZESA, sorted in seconds</h1>
    <p class="lede rise" style="--i:4;margin-top:14px">Top up Econet and NetOne, buy electricity tokens, and pay with EcoCash, OneMoney or card.</p>
    <div class="grow" style="min-height:24px"></div>
    <div class="btn-stack rise" style="--i:5">
      <a href="#/signin" class="btn btn-dark"><span class="btn-label">Get started</span></a>
      <a href="#/signin" class="btn btn-lime"><span class="btn-label">I already have an account</span></a>
    </div>
    <p class="small-note rise" style="--i:6">By continuing you agree to our <a href="#/welcome" data-soon="Terms">Terms</a> and <a href="#/welcome" data-soon="Privacy Policy">Privacy Policy</a></p>
  </div>`,
  mount(el) {
    const timers = [];
    if (!reduced()) {
      const t = $('[data-type]', el);
      const full = t.textContent;
      t.textContent = '';
      let i = 0;
      timers.push(setTimeout(function type() {
        t.textContent = full.slice(0, ++i);
        if (i < full.length) timers.push(setTimeout(type, full[i] === ' ' ? 140 : 70));
      }, 1000));
      const amt = $('[data-amt]', el);
      timers.push(setTimeout(() => tween(amt, 5, money, { from: 0, ms: 900 }), 1100));
      amt.textContent = '$0.00';
    }
    el.addEventListener('click', (e) => {
      const s = e.target.closest('[data-soon]');
      if (s) { e.preventDefault(); toast(`${s.dataset.soon} will be linked here before launch.`); }
    });
    return () => timers.forEach(clearTimeout);
  },
};

/* ======================================================================
   08 Sign in
   ====================================================================== */
export const signin = {
  depth: 1,
  render: () => {
    const p = S.draft.signinPhone || S.get().user.phone;
    return `
  <div class="screen-scroll">
    ${backOnly('#/welcome')}
    <div class="signin-mark">${icon('phone', 26)}</div>
    <h1 class="h-screen rise" style="--i:1;margin-top:20px">What's your number?</h1>
    <p class="lede rise" style="--i:2">We'll text you a 6-digit code. Use the line you pay with on EcoCash or OneMoney and checkout gets faster.</p>
    <label for="signin-phone" class="label rise" style="--i:3;margin-top:28px">Mobile number</label>
    <div class="field strong rise" style="--i:3">
      <span class="prefix">ZW +263 ${icon('chevDown', 14, { sw: 2.4 })}</span>
      <input id="signin-phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="77 123 4567" value="${esc(fmtIntl(p))}">
    </div>
    <div class="hint" data-hint aria-live="polite"></div>
    <div class="grow" style="min-height:24px"></div>
    <div class="btn-stack rise" style="--i:5">
      <button class="btn btn-dark" data-send><span class="btn-label">Send code</span></button>
      <button class="btn btn-lime" data-google><span class="btn-label">Continue with Google</span></button>
    </div>
    <p class="small-note rise" style="--i:6;font-size:13px;line-height:1.4">New to SendMe? Your account is set up when you verify your number.</p>
  </div>`;
  },
  mount(el) {
    const input = $('#signin-phone', el);
    const hint = $('[data-hint]', el);
    const send = $('[data-send]', el);
    let last = '';
    const update = () => {
      const d = digits(input.value).replace(/^0/, '').slice(0, 9);
      const f = fmtIntl(d);
      if (input.value !== f) input.value = f;
      const local = '0' + d;
      const net = network(local);
      const ok = validPhone(local);
      const key = ok ? net : d.length >= 3 && !net ? 'bad' : 'none';
      if (key !== last) {
        last = key;
        hint.className = 'hint' + (ok ? '' : ' muted');
        hint.innerHTML = ok ? `<span style="display:flex;gap:6px;align-items:center">${icon('check', 16, { sw: 2.4 })}${netName(net)} number</span>`
          : key === 'bad' ? '<span>Use an Econet (077, 078) or NetOne (071) number</span>' : '';
      }
      send.disabled = !ok;
      return ok ? local : null;
    };
    update();
    input.addEventListener('input', update);
    const submit = async () => {
      const local = update();
      if (!local) { shake($('.field', el)); return; }
      btnLoading(send, true);
      await api.sendCode(local);
      S.draft.signinPhone = local;
      go('#/otp');
    };
    send.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    $('[data-google]', el).addEventListener('click', () => toast('Google sign-in is coming soon. Use your number for now.'));
  },
};

/* ======================================================================
   09 Verify code
   ====================================================================== */
export const otp = {
  depth: 2,
  guard: () => (!S.draft.signinPhone ? '#/signin' : null),
  render: () => `
  <div class="screen-scroll">
    ${backOnly('#/signin')}
    <h1 class="h-screen rise" style="--i:1;margin-top:24px">Enter the code</h1>
    <p class="lede rise" style="--i:2">Sent by SMS to <strong>+263 ${esc(fmtIntl(S.draft.signinPhone))}</strong>. Wrong number? <a href="#/signin" style="font-weight:600">Change it</a></p>
    <input class="otp-hidden" data-hidden type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="6-digit code" tabindex="-1">
    <div class="otp rise" style="--i:3" role="group" aria-label="6-digit code">
      ${[0, 1, 2, 3, 4, 5].map((i) => `<span class="otp-box" style="--i:${i}"></span>`).join('')}
    </div>
    <div data-err aria-live="assertive"></div>
    <p class="resend rise" style="--i:4" data-resend></p>
    <div class="grow" style="min-height:16px"></div>
    <div class="keypad rise" style="--i:5">
      ${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'].map((k) =>
        k === '' ? '<span></span>'
          : k === 'back' ? `<button class="key back" data-key="back" aria-label="Delete">${icon('del', 26)}</button>`
            : `<button class="key" data-key="${k}">${k}</button>`).join('')}
    </div>
    <button class="btn btn-dark rise" style="--i:6;margin-top:14px;flex-shrink:0" data-verify disabled><span class="btn-label">Verify</span></button>
  </div>`,
  mount(el) {
    let code = '';
    let busy = false;
    const boxes = $$('.otp-box', el);
    const grid = $('.otp', el);
    const verifyBtn = $('[data-verify]', el);
    const err = $('[data-err]', el);
    const hidden = $('[data-hidden]', el);

    const draw = () => {
      boxes.forEach((b, i) => {
        const filled = i < code.length;
        b.classList.toggle('filled', filled);
        b.classList.toggle('active', i === code.length && !busy);
        const want = filled ? code[i] : '';
        if ((b.textContent || '') !== want) b.innerHTML = want ? `<span>${want}</span>` : '';
      });
      verifyBtn.disabled = code.length !== 6 || busy;
    };
    const verify = async () => {
      if (busy || code.length !== 6) return;
      busy = true; draw();
      btnLoading(verifyBtn, true);
      const res = await api.verifyCode(code);
      if (res.ok) {
        grid.classList.add('ok');
        vibrate([10, 30, 10]);
        S.set((s) => ({ signedIn: true, user: { ...s.user, phone: S.draft.signinPhone } }));
        setTimeout(() => go('#/home'), reduced() ? 0 : 750);
      } else {
        btnLoading(verifyBtn, false);
        grid.classList.add('error');
        shake(grid);
        err.innerHTML = '<p class="err-text">That code didn’t work. Check the SMS and try again.</p>';
        setTimeout(() => { grid.classList.remove('error'); code = ''; busy = false; draw(); }, 900);
      }
    };
    const press = (k) => {
      if (busy) return;
      err.innerHTML = '';
      if (k === 'back') code = code.slice(0, -1);
      else if (code.length < 6) code += k;
      vibrate(6);
      draw();
      if (code.length === 6) setTimeout(verify, 220);
    };
    el.addEventListener('click', (e) => {
      const k = e.target.closest('[data-key]');
      if (k) press(k.dataset.key);
      if (e.target.closest('[data-verify]')) verify();
      if (e.target.closest('[data-resend-btn]')) { api.sendCode(S.draft.signinPhone); toast('New code sent.'); startTimer(); }
    });
    // Physical keyboard and SMS autofill / paste
    const onKey = (e) => {
      if (e.target.matches('input:not([data-hidden])')) return;
      if (/^\d$/.test(e.key)) { press(e.key); flash(e.key); } else if (e.key === 'Backspace') { press('back'); flash('back'); } else if (e.key === 'Enter') verify();
    };
    const flash = (k) => {
      const b = $(`[data-key="${k}"]`, el);
      if (!b) return;
      b.classList.add('pressed');
      setTimeout(() => b.classList.remove('pressed'), 140);
    };
    document.addEventListener('keydown', onKey);
    hidden.addEventListener('input', () => { code = digits(hidden.value).slice(0, 6); hidden.value = ''; draw(); if (code.length === 6) verify(); });
    const onPaste = (e) => {
      const t = digits(e.clipboardData && e.clipboardData.getData('text'));
      if (t.length >= 6) { e.preventDefault(); code = t.slice(0, 6); draw(); verify(); }
    };
    document.addEventListener('paste', onPaste);

    // Resend countdown
    const resend = $('[data-resend]', el);
    let left = 42;
    let timer;
    function startTimer() {
      left = 42;
      clearInterval(timer);
      const tick = () => {
        if (left <= 0) {
          clearInterval(timer);
          resend.innerHTML = 'Didn’t get it? <button class="link-btn" data-resend-btn>Resend code</button>';
          return;
        }
        resend.innerHTML = `Resend code in <strong>0:${String(left).padStart(2, '0')}</strong>`;
        left--;
      };
      tick();
      timer = setInterval(tick, 1000);
    }
    startTimer();
    draw();
    return () => { clearInterval(timer); document.removeEventListener('keydown', onKey); document.removeEventListener('paste', onPaste); };
  },
};

/* ======================================================================
   02 Home
   ====================================================================== */
function buyAgainItems() {
  const seen = new Set();
  const out = [];
  for (const t of S.get().history) {
    if (t.refunded) continue;
    const key = t.type === 'zesa' ? 'z' + t.meter : 'a' + toLocal(t.phone);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length === 3) break;
  }
  return out;
}

function meterLabel(meter) {
  const m = S.get().meters.find((x) => x.meter === digits(meter));
  return m ? m.name : null;
}

export const home = {
  depth: 3,
  tab: 'home',
  render: () => {
    const s = S.get();
    const hr = new Date().getHours();
    const greet = hr < 12 ? 'Mangwanani,' : hr < 17 ? 'Masikati,' : 'Manheru,';
    const initials = (s.user.name[0] + (s.user.surname || ' ')[0]).toUpperCase();
    const items = buyAgainItems();
    return `
  <div class="screen-scroll">
    <div class="greet rise">
      <div class="avatar">${esc(initials)}</div>
      <div class="greet-text"><span>${greet}</span><span>${esc(s.user.name)}</span></div>
      <button class="icon-btn" aria-label="Notifications" data-bell>${icon('bell')}<span class="badge-dot"></span></button>
    </div>
    <div class="wallet rise" style="--i:1">
      <div class="wallet-top">
        <button class="eye-btn" data-eye aria-label="${s.hideBalance ? 'Show' : 'Hide'} balance">SendMe wallet ${icon(s.hideBalance ? 'eyeOff' : 'eye', 16)}</button>
        <span class="tag">USD</span>
      </div>
      <div class="wallet-bottom">
        <span class="balance${s.hideBalance ? ' hidden-amt' : ''}" data-balance>${money(s.wallet)}</span>
        <button class="add-money" data-add>${icon('plus', 16, { sw: 2.4 })}Add money</button>
      </div>
    </div>
    <h2 class="section-title rise" style="--i:2">What do you need?</h2>
    <div class="tiles">
      <a href="#/airtime" class="tile tile-dark rise" style="--i:3">
        <span class="tile-icon">${icon('phone', 22)}</span>
        <span class="tile-text"><span>Airtime</span><span>Econet · NetOne</span></span>
      </a>
      <a href="#/zesa" class="tile tile-light rise" style="--i:4">
        <span class="tile-icon">${icon('zap', 22)}</span>
        <span class="tile-text"><span>ZESA tokens</span><span>Prepaid electricity</span></span>
      </a>
    </div>
    <div class="section-head rise" style="--i:5"><h2>Buy again</h2><a href="#/history">See all</a></div>
    <div class="rows">
      ${items.length ? items.map((t, i) => {
        if (t.type === 'zesa') {
          return `<div class="row rise" style="--i:${6 + i}">
            <span class="well">${icon('zap', 18, { stroke: '#143A24' })}</span>
            <span class="row-text"><span class="row-title">${esc(meterLabel(t.meter) || t.meterName || 'Meter')}</span><span class="row-sub">${fmtMeter(t.meter)} · ${money(t.amount)}</span></span>
            <a href="#/zesa?meter=${t.meter}&amt=${t.amount}" class="pill">Buy</a>
          </div>`;
        }
        const net = t.net || network(t.phone);
        return `<div class="row rise" style="--i:${6 + i}">
          <span class="well">${icon('phone', 18, { stroke: '#143A24' })}<span class="net-dot ${net}"></span></span>
          <span class="row-text"><span class="row-title">${esc(S.savedLabel(t.phone) || t.label || fmtPhone(t.phone))} · ${netName(net)}</span><span class="row-sub">${mask(t.phone)} · ${money(t.amount)}</span></span>
          <a href="#/airtime?phone=${toLocal(t.phone)}&amt=${t.amount}" class="pill">Buy</a>
        </div>`;
      }).join('') : '<div class="empty rise" style="--i:6">Your recent purchases will show up here.</div>'}
    </div>
  </div>`;
  },
  mount(el) {
    const s = S.get();
    const bal = $('[data-balance]', el);
    if (!s.hideBalance) tween(bal, s.wallet, money, { from: 0, ms: 1100 });
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-eye]')) {
        const hide = !S.get().hideBalance;
        S.set({ hideBalance: hide });
        bal.classList.toggle('hidden-amt', hide);
        const b = e.target.closest('[data-eye]');
        b.innerHTML = `SendMe wallet ${icon(hide ? 'eyeOff' : 'eye', 16)}`;
        b.setAttribute('aria-label', `${hide ? 'Show' : 'Hide'} balance`);
        if (!hide) tween(bal, S.get().wallet, money, { from: 0, ms: 700 });
      }
      if (e.target.closest('[data-add]')) toast('Adding money is coming soon.');
      if (e.target.closest('[data-bell]')) {
        const dot = $('.badge-dot', el);
        if (dot) dot.remove();
        toast('You’re all caught up.');
      }
    });
  },
};

/* ======================================================================
   03 Buy airtime
   ====================================================================== */
export const airtime = {
  depth: 4,
  render: ({ q }) => {
    const s = S.get();
    const fromSaved = q.n && s.numbers.find((x) => x.id === q.n);
    const phone = toLocal(q.phone || (fromSaved && fromSaved.phone) || s.user.phone);
    const amt = q.amt ? Number(q.amt) : 5;
    const net = network(phone) || 'econet';
    airtime.st = { phone, net, amt, method: s.lastMethod || 'ecocash' };
    return `
  <div class="screen-scroll">
    ${topbar('Buy airtime', '#/home')}
    <div class="seg seg-net rise" style="--i:1;--n:2;--idx:${net === 'netone' ? 1 : 0}" role="group" aria-label="Network">
      <span class="seg-ind" aria-hidden="true"></span>
      <button data-net="econet" aria-pressed="${net === 'econet'}"><span class="dot econet"></span>Econet</button>
      <button data-net="netone" aria-pressed="${net === 'netone'}"><span class="dot netone"></span>NetOne</button>
    </div>
    <label for="airtime-number" class="label rise" style="--i:2">Send to</label>
    <div class="field rise" style="--i:2">
      <input id="airtime-number" type="tel" inputmode="tel" autocomplete="off" placeholder="0772 123 456" value="${fmtPhone(phone)}">
      <button class="field-btn" aria-label="Pick from contacts" data-contacts>${icon('contact')}</button>
    </div>
    <div class="hint" data-hint aria-live="polite"></div>
    <div class="chips rise" style="--i:3" data-chips>
      ${s.numbers.slice(0, 6).map((n) => `<button class="chip${toLocal(n.phone) === phone ? ' on' : ''}" data-phone="${toLocal(n.phone)}">${n.you ? 'My number' : esc(n.name)}</button>`).join('')}
    </div>
    <h2 class="label rise" style="--i:4">Amount (USD)</h2>
    <div class="amounts rise" style="--i:4" data-amounts></div>
    <h2 class="label rise" style="--i:5">Pay with</h2>
    <button class="pay-with rise" style="--i:5" data-paywith></button>
  </div>
  <div class="footer">
    <div class="footer-sum"><span>You pay</span><span><span class="roll" data-total>${money(amt)}</span> · no fees</span></div>
    <button class="btn btn-dark" data-pay><span class="btn-label"></span></button>
  </div>`;
  },
  mount(el) {
    const st = airtime.st;
    const input = $('#airtime-number', el);
    const hint = $('[data-hint]', el);
    const seg = $('.seg-net', el);
    const pay = $('[data-pay]', el);
    const total = $('[data-total]', el);
    let lastHint = '';

    const drawPayWith = () => {
      const m = S.METHODS.find((x) => x.id === st.method);
      $('[data-paywith]', el).innerHTML = `
        <span class="method-icon">${st.method === 'wallet' || st.method === 'card' ? m.initial : icon('phone', 18)}</span>
        <span class="row-text"><span class="row-title" style="font-weight:700">${m.name}</span><span class="row-sub">${esc(S.methodDetail(st.method))}</span></span>
        <span class="change">Change</span>`;
    };
    const drawPay = () => {
      const ok = validPhone(st.phone);
      const amtOk = amountOk(st.amt);
      const label = !ok ? 'Enter a valid number' : !amtOk ? 'Pick an amount' : `Pay ${money(st.amt)}`;
      $('.btn-label', pay).textContent = label;
      pay.classList.toggle('is-disabled', !(ok && amtOk));
      pay.setAttribute('aria-disabled', String(!(ok && amtOk)));
    };
    const drawHint = () => {
      const net = network(st.phone);
      const ok = validPhone(st.phone);
      const key = ok ? 'ok' + st.net + net : digits(st.phone).length >= 3 && !net ? 'bad' : 'none';
      if (key === lastHint) return;
      lastHint = key;
      if (ok && net && net !== st.net) {
        hint.className = 'hint muted';
        hint.innerHTML = `<span>This looks like a ${netName(net)} number</span>`;
      } else if (ok) {
        hint.className = 'hint';
        hint.innerHTML = `<span style="display:flex;gap:6px;align-items:center">${icon('check', 16, { sw: 2.4 })}${netName(st.net)} number</span>`;
      } else {
        hint.className = 'hint muted';
        hint.innerHTML = key === 'bad' ? '<span>Use an Econet (077, 078) or NetOne (071) number</span>' : '';
      }
    };
    const setNet = (n) => {
      if (n === st.net) return;
      st.net = n;
      setSeg(seg, n === 'netone' ? 1 : 0);
    };
    const setPhone = (p, fromChip) => {
      st.phone = toLocal(p).slice(0, 10);
      const f = fmtPhone(st.phone);
      if (input.value !== f) input.value = f;
      const n = network(st.phone);
      if (n) setNet(n);
      $$('[data-phone]', el).forEach((c) => c.classList.toggle('on', c.dataset.phone === st.phone));
      drawHint(); drawPay();
      if (fromChip) bump(input);
    };

    amountGrid($('[data-amounts]', el), {
      amounts: CONFIG.AIRTIME_AMOUNTS,
      value: st.amt,
      onChange: (v) => {
        const prev = st.amt;
        st.amt = v;
        tween(total, v, money, { from: prev, ms: 400 });
        bump(total);
        drawPay();
      },
    });
    drawPayWith(); drawHint(); drawPay();

    input.addEventListener('input', () => setPhone(input.value));
    el.addEventListener('click', async (e) => {
      const t = e.target;
      const netBtn = t.closest('[data-net]');
      if (netBtn) { vibrate(); setNet(netBtn.dataset.net); drawHint(); return; }
      const chip = t.closest('[data-phone]');
      if (chip) { vibrate(); setPhone(chip.dataset.phone, true); return; }
      if (t.closest('[data-contacts]')) {
        if ('contacts' in navigator && navigator.contacts.select) {
          try {
            const [c] = await navigator.contacts.select(['tel'], { multiple: false });
            if (c && c.tel && c.tel[0]) setPhone(c.tel[0], true);
          } catch (err) { /* cancelled */ }
        } else {
          toast('Your browser can’t open contacts. Type the number or pick a saved one.');
        }
        return;
      }
      if (t.closest('[data-paywith]')) {
        sheet(`<h2>Pay with</h2>${methodListHTML(st.method)}<button class="btn btn-dark" data-done><span class="btn-label">Done</span></button>`, {
          label: 'Pay with',
          onMount: (sh, close) => {
            wireMethodList(sh, (id) => { st.method = id; drawPayWith(); });
            $('[data-done]', sh).addEventListener('click', close);
          },
        });
        return;
      }
      if (t.closest('[data-pay]')) {
        if (!validPhone(st.phone)) { shake($('.field', el)); input.focus(); return; }
        if (!amountOk(st.amt)) { shake($('[data-amounts]', el)); toast(`Pick an amount between ${money(CONFIG.MIN_AMOUNT)} and ${money(CONFIG.MAX_AMOUNT)}.`, { error: true }); return; }
        const proc = processing(payCopy(st.method, st.amt));
        const res = await api.buyAirtime({ phone: st.phone, net: st.net, amount: st.amt, method: st.method, label: S.savedLabel(st.phone) || fmtPhone(st.phone) });
        proc.close();
        if (!res.ok) { toast(res.error, { error: true }); return; }
        S.draft.justPaid = res.tx.id;
        go(`#/airtime-done/${res.tx.id}`);
      }
    });
  },
};

/* ======================================================================
   04 Airtime sent
   ====================================================================== */
const findTx = (id) => S.get().history.find((t) => t.id === id);

export const airtimeDone = {
  depth: 6,
  guard: ({ id }) => (!findTx(id) ? '#/home' : null),
  render: ({ id }) => {
    const t = findTx(id);
    const net = t.net || network(t.phone);
    const saved = S.savedLabel(t.phone);
    const paid = S.METHODS.find((m) => m.id === t.method)?.mobile ? `${S.methodName(t.method)} · ${mask(S.get().payPhones[t.method])}` : S.methodName(t.method);
    return `
  <div class="screen-scroll">
    <div class="success">
      ${successCheck()}
      <h1 class="rise" style="--i:2">Airtime sent</h1>
      <p class="rise" style="--i:3">${money(t.amount)} ${netName(net)} airtime is on its way to <strong>${fmtPhone(t.phone)}</strong>.</p>
      <div class="receipt tall rise" style="--i:4;margin-top:28px;padding:6px 18px">
        <div class="receipt-row"><span>Network</span><span>${netName(net)}</span></div>
        <div class="receipt-row"><span>Paid with</span><span>${esc(paid)}</span></div>
        <div class="receipt-row"><span>Reference</span><span class="mono">${t.id}</span></div>
        <div class="receipt-row"><span>Date</span><span>${S.fullDate(t.date)}</span></div>
      </div>
      <div class="rise" style="--i:5;margin-top:16px;min-height:44px" data-save-slot>
        ${saved ? `<button class="ghost-btn done" disabled>${icon('check', 16, { sw: 2.4 })}Saved as ${esc(saved)}</button>`
          : `<button class="ghost-btn" data-save>${icon('bookmark', 16)}Save ${fmtPhone(t.phone)} for next time</button>`}
      </div>
    </div>
    <div class="btn-stack rise" style="--i:6;margin-top:20px">
      <a href="#/home" class="btn btn-dark"><span class="btn-label">Done</span></a>
      <a href="#/airtime" class="btn btn-lime"><span class="btn-label">Buy more airtime</span></a>
    </div>
  </div>`;
  },
  mount(el, { id }) {
    if (S.draft.justPaid === id) { S.draft.justPaid = null; setTimeout(confetti, 350); vibrate([10, 40, 10]); }
    el.addEventListener('click', (e) => {
      if (!e.target.closest('[data-save]')) return;
      const t = findTx(id);
      openSaveSheet({ kind: 'phone', number: t.phone, onSaved: (name) => {
        $('[data-save-slot]', el).innerHTML = `<button class="ghost-btn done pop-in" disabled>${icon('check', 16, { sw: 2.4 })}Saved as ${esc(name)}</button>`;
      } });
    });
  },
};

/* ======================================================================
   05 Buy ZESA  +  12 Meter not found
   ====================================================================== */
export const zesa = {
  depth: 4,
  render: ({ q }) => {
    const s = S.get();
    const fromSaved = q.m && s.meters.find((x) => x.id === q.m);
    const back = S.draft.zesa && !q.meter && !q.m ? S.draft.zesa : null;
    const meter = digits(q.meter || (fromSaved && fromSaved.meter) || (back && back.meter) || (s.meters[0] && s.meters[0].meter) || '');
    const amt = q.amt ? Number(q.amt) : back ? back.amount : 20;
    zesa.st = { meter, amt, status: 'idle', owner: '', address: '' };
    return `
  <div class="screen-scroll">
    ${topbar('Buy ZESA tokens', '#/home')}
    <label for="meter-number" class="label rise" style="--i:1;margin-top:20px">Meter number</label>
    <div class="field rise" style="--i:1" data-field>
      <input id="meter-number" inputmode="numeric" autocomplete="off" placeholder="0000 0000 0000" value="${fmtMeter(meter)}" aria-describedby="meter-error">
      <span data-field-btn></span>
    </div>
    <div id="meter-error" aria-live="polite" data-err></div>
    <div class="chips rise" style="--i:2" data-chips>
      ${s.meters.map((m) => `<button class="chip${m.meter === meter ? ' on' : ''}" data-meter="${m.meter}">${esc(m.name)}</button>`).join('')}
    </div>
    <div class="verify-slot" data-verify><div></div></div>
    <div data-try></div>
    <h2 class="label rise" style="--i:3;margin-top:20px">Amount (USD)</h2>
    <div class="amounts locked rise" style="--i:3" data-amounts></div>
    <div class="kwh locked rise" style="--i:4" data-kwh>
      ${icon('zap', 22, { stroke: '#143A24' })}
      <span class="kwh-text"><span>You'll get about</span><span><span class="roll" data-units>≈ ${S.kwhFor(amt).toFixed(1)}</span> kWh</span></span>
      <span class="kwh-note">Final units set by ZESA's tariff</span>
    </div>
  </div>
  <div class="footer">
    <button class="btn btn-dark is-disabled" data-continue><span class="btn-label"></span></button>
  </div>`;
  },
  mount(el) {
    const st = zesa.st;
    const input = $('#meter-number', el);
    const field = $('[data-field]', el);
    const fieldBtn = $('[data-field-btn]', el);
    const errBox = $('[data-err]', el);
    const tryBox = $('[data-try]', el);
    const slot = $('[data-verify]', el);
    const amounts = $('[data-amounts]', el);
    const kwh = $('[data-kwh]', el);
    const chips = $('[data-chips]', el);
    const cont = $('[data-continue]', el);
    const units = $('[data-units]', el);
    let reqId = 0;

    const savedBtn = `<button class="field-btn" aria-label="Saved meters" data-saved-meters>${icon('bookmark')}</button>`;
    const clearBtn = `<button class="field-btn danger" aria-label="Clear meter number" data-clear>${icon('x', 18, { sw: 2.4 })}</button>`;

    const draw = () => {
      const ok = st.status === 'ok';
      const bad = st.status === 'error';
      field.classList.toggle('invalid', bad);
      input.setAttribute('aria-invalid', String(bad));
      fieldBtn.innerHTML = bad ? clearBtn : savedBtn;
      amounts.classList.toggle('locked', !ok);
      kwh.classList.toggle('locked', !ok);
      kwh.style.display = bad ? 'none' : '';
      chips.style.display = bad ? 'none' : '';
      const label = ok ? `Continue with ${money(st.amt)} ${icon('next', 18, { sw: 2.2, cls: 'arrow' })}`
        : st.status === 'checking' ? 'Checking meter…'
          : bad ? 'Enter a valid meter to continue' : 'Enter your meter number';
      const canGo = ok && amountOk(st.amt);
      $('.btn-label', cont).innerHTML = ok && !amountOk(st.amt) ? 'Pick an amount' : label;
      cont.classList.toggle('is-disabled', !canGo);
      cont.setAttribute('aria-disabled', String(!canGo));
      $$('[data-meter]', chips).forEach((c) => c.classList.toggle('on', c.dataset.meter === st.meter));
    };

    const showSlot = (html) => {
      slot.firstElementChild.innerHTML = html;
      slot.classList.toggle('open', !!html);
    };

    const verify = async () => {
      const my = ++reqId;
      st.status = 'checking';
      errBox.innerHTML = ''; tryBox.innerHTML = '';
      showSlot(`<div class="checking"><span class="spinner" aria-hidden="true" style="color:#143A24"></span><span class="skeleton"><i></i><i></i></span><span class="sr-only">Checking meter</span></div>`);
      draw();
      const res = await api.verifyMeter(st.meter);
      if (my !== reqId) return;
      if (res.ok) {
        st.status = 'ok'; st.owner = res.owner; st.address = res.address;
        vibrate([8, 30, 8]);
        showSlot(`<div class="verified">
          <span class="verified-check">${icon('check', 18, { sw: 2.6 })}</span>
          <span class="verified-text"><span>Meter verified</span><span>${esc(res.owner)}</span><span>${esc(res.address)}</span></span>
        </div>`);
        tween(units, S.kwhFor(st.amt), (v) => '≈ ' + v.toFixed(1), { from: 0, ms: 800 });
      } else {
        st.status = 'error';
        showSlot('');
        shake(field);
        errBox.innerHTML = `<div class="meter-err">${icon('alert', 18, { cls: 'flex-none' })}<span><strong>We couldn't find this meter.</strong> Check the digits and try again. You haven't been charged.</span></div>`;
        const ms = S.get().meters;
        tryBox.innerHTML = `<div class="try-card">
          <span>Try this</span>
          <div class="try-step"><span class="try-num">1</span><span>Copy the number from the sticker on your meter, not an old receipt.</span></div>
          ${ms.length ? `<div class="try-step"><span class="try-num">2</span><span>Or pick a meter you've bought for before:</span></div>
          <div class="chips" style="margin-top:0;padding-left:36px;flex-wrap:wrap">${ms.map((m, i) => `<button class="chip pop-in${i === 0 ? ' on' : ''}" style="--i:${i}" data-meter="${m.meter}">${esc(m.name)}</button>`).join('')}</div>` : ''}
          <div class="try-step"><span class="try-num">${ms.length ? 3 : 2}</span><span>Still stuck? <a href="#/zesa" data-whatsapp style="font-weight:700">Chat to us on WhatsApp</a></span></div>
        </div>`;
      }
      draw();
    };

    const setMeter = (m, { fromChip } = {}) => {
      st.meter = digits(m).slice(0, CONFIG.METER_LENGTH);
      const f = fmtMeter(st.meter);
      if (input.value !== f) input.value = f;
      if (fromChip) bump(input);
      if (st.meter.length === CONFIG.METER_LENGTH) verify();
      else {
        reqId++;
        if (st.status !== 'idle') { st.status = 'idle'; showSlot(''); errBox.innerHTML = ''; tryBox.innerHTML = ''; }
        draw();
      }
    };

    amountGrid(amounts, {
      amounts: CONFIG.ZESA_AMOUNTS,
      value: st.amt,
      onChange: (v) => {
        const prev = st.amt;
        st.amt = v;
        tween(units, S.kwhFor(v), (x) => '≈ ' + x.toFixed(1), { from: S.kwhFor(prev), ms: 500 });
        bump(units);
        draw();
      },
    });

    input.addEventListener('input', () => setMeter(input.value));
    el.addEventListener('click', (e) => {
      const t = e.target;
      const chip = t.closest('[data-meter]');
      if (chip) { vibrate(); setMeter(chip.dataset.meter, { fromChip: true }); return; }
      if (t.closest('[data-clear]')) { setMeter(''); input.focus(); return; }
      if (t.closest('[data-saved-meters]')) {
        const ms = S.get().meters;
        if (!ms.length) { toast('No saved meters yet. Add one from the Saved tab.'); return; }
        sheet(`<h2>Saved meters</h2><div class="rows" style="margin-top:8px">${ms.map((m, i) => `
          <button class="row rise" style="--i:${i};border:none;width:100%;text-align:left" data-pick="${m.meter}">
            <span class="well${i === 0 ? ' dark' : ''}">${icon('zap', 18)}</span>
            <span class="row-text"><span class="row-title">${esc(m.name)}</span><span class="row-sub mono">${fmtMeter(m.meter)}</span></span>
          </button>`).join('')}</div>`, {
          label: 'Saved meters',
          onMount: (sh, close) => sh.addEventListener('click', (ev) => {
            const p = ev.target.closest('[data-pick]');
            if (p) { close(); setMeter(p.dataset.pick, { fromChip: true }); }
          }),
        });
        return;
      }
      if (t.closest('[data-whatsapp]')) { e.preventDefault(); toast('WhatsApp support is coming soon.'); return; }
      if (t.closest('[data-continue]')) {
        if (st.status !== 'ok') { shake(field); input.focus(); return; }
        if (!amountOk(st.amt)) { shake(amounts); return; }
        S.draft.zesa = { meter: st.meter, owner: st.owner, address: st.address, amount: st.amt, meterName: meterLabel(st.meter) || 'Meter' };
        go('#/zesa-review');
      }
    });

    draw();
    if (st.meter.length === CONFIG.METER_LENGTH) setTimeout(verify, reduced() ? 0 : 350);
  },
};

/* ======================================================================
   06 Review and pay
   ====================================================================== */
export const review = {
  depth: 5,
  guard: () => (!S.draft.zesa ? '#/zesa' : null),
  render: () => {
    const d = S.draft.zesa;
    const s = S.get();
    review.method = s.lastMethod || 'ecocash';
    const fee = CONFIG.ZESA_FEE;
    return `
  <div class="screen-scroll">
    ${topbar('Review and pay', '#/zesa')}
    <div class="review-card rise" style="--i:1">
      <div class="review-head">
        <span style="display:flex;flex-direction:column;gap:2px">
          <span style="font-size:13px;font-weight:600">ZESA token</span>
          <span class="big" data-big>${money(d.amount)}</span>
        </span>
        <span class="kwh-tag">≈ ${S.kwhFor(d.amount).toFixed(1)} kWh</span>
      </div>
      <div style="padding:4px 20px 6px">
        <div class="receipt-row"><span>Meter</span><span class="mono">${fmtMeter(d.meter)}</span></div>
        <div class="receipt-row"><span>Account name</span><span>${esc(d.owner)}</span></div>
        <div class="receipt-row"><span>Service fee</span><span>${fee ? money(fee) : 'None'}</span></div>
      </div>
    </div>
    <h2 class="label rise" style="--i:3;margin-top:20px">Pay with</h2>
    <div data-methods>${methodListHTML(review.method)}</div>
  </div>
  <div class="footer">
    <button class="btn btn-dark" data-pay><span class="btn-label">Pay ${money(d.amount + fee)}</span></button>
  </div>`;
  },
  mount(el) {
    const d = S.draft.zesa;
    tween($('[data-big]', el), d.amount, money, { from: 0, ms: 800 });
    wireMethodList($('[data-methods]', el), (id) => { review.method = id; });
    $('[data-pay]', el).addEventListener('click', async () => {
      const amount = d.amount + CONFIG.ZESA_FEE;
      const proc = processing(payCopy(review.method, amount));
      const res = await api.buyZesa({ ...d, method: review.method });
      proc.close();
      if (!res.ok) { toast(res.error, { error: true }); return; }
      S.draft.zesa = null;
      S.draft.justPaid = res.tx.id;
      go(`#/token/${res.tx.id}`);
    });
  },
};

/* ======================================================================
   07 Token ready
   ====================================================================== */
export const token = {
  depth: 6,
  guard: ({ id }) => (!findTx(id) || !findTx(id).token ? '#/history' : null),
  render: ({ id }) => {
    const t = findTx(id);
    const groups = S.fmtToken(t.token);
    let n = 0;
    return `
  <div class="screen-scroll" style="padding-top:calc(32px + var(--safe-top))">
    <div class="token-head">
      <span class="check-small">${icon('check', 24, { stroke: '#143A24', sw: 2.6 })}</span>
      <span style="display:flex;flex-direction:column">
        <h1 class="rise">Your token is ready</h1>
        <span class="row-sub rise" style="--i:1">Also sent by SMS to ${mask(S.get().user.phone)}</span>
      </span>
    </div>
    <div class="token-card rise" style="--i:1">
      <div class="token-top">
        <span>${icon('zap', 18, { stroke: '#C9EC4B' })}ZESA token</span>
        <span class="token-kwh">${t.kwh.toFixed(1)} kWh</span>
      </div>
      <div class="token-digits" aria-label="Token ${groups.join(' ')}">
        ${groups.map((g) => `<span aria-hidden="true">${[...g].map((c) => `<b style="--i:${n++}">${c}</b>`).join('')}</span>`).join('')}
      </div>
      <div class="token-actions">
        <button class="token-btn copy" data-copy>${icon('copy', 18)}<span>Copy token</span></button>
        <button class="token-btn share" data-share>${icon('share', 18)}Share</button>
      </div>
    </div>
    <div class="info-box rise" style="--i:2">${icon('info', 18, { stroke: '#143A24' })}<span>Type all 20 digits into your meter keypad, then press Enter.</span></div>
    <div class="receipt rise" style="--i:3;margin-top:14px">
      <div class="receipt-row"><span>Meter</span><span class="mono">${fmtMeter(t.meter)}</span></div>
      <div class="receipt-row"><span>Amount</span><span>${money(t.amount)}</span></div>
      <div class="receipt-row"><span>Paid with</span><span>${S.methodName(t.method)}</span></div>
      <div class="receipt-row"><span>Reference</span><span class="mono">${t.id}</span></div>
    </div>
    <div class="grow" style="min-height:20px"></div>
    <div class="btn-row rise" style="--i:4">
      <a href="#/zesa?meter=${t.meter}&amt=${t.amount}" class="btn btn-lime"><span class="btn-label">Buy again</span></a>
      <a href="#/home" class="btn btn-dark"><span class="btn-label">Done</span></a>
    </div>
  </div>`;
  },
  mount(el, { id }) {
    const t = findTx(id);
    if (S.draft.justPaid === id) { S.draft.justPaid = null; setTimeout(confetti, 600); vibrate([10, 40, 10]); }
    const copyBtn = $('[data-copy]', el);
    let timer;
    const copyText = async () => {
      const text = S.fmtToken(t.token).join(' ');
      try { await navigator.clipboard.writeText(text); return true; } catch (e) {
        const ta = h(`<textarea style="position:fixed;opacity:0">${text}</textarea>`);
        document.body.appendChild(ta); ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (er) { /* ignore */ }
        ta.remove();
        return ok;
      }
    };
    copyBtn.addEventListener('click', async () => {
      const ok = await copyText();
      if (!ok) { toast('Couldn’t copy. Press and hold the digits instead.', { error: true }); return; }
      vibrate(10);
      copyBtn.classList.add('copied');
      copyBtn.innerHTML = `${icon('check', 18, { sw: 2.6 })}<span>Copied</span>`;
      clearTimeout(timer);
      timer = setTimeout(() => {
        copyBtn.classList.remove('copied');
        copyBtn.innerHTML = `${icon('copy', 18)}<span>Copy token</span>`;
      }, 2500);
    });
    $('[data-share]', el).addEventListener('click', async () => {
      const text = `ZESA token for meter ${fmtMeter(t.meter)}: ${S.fmtToken(t.token).join(' ')} (${t.kwh.toFixed(1)} kWh, ${money(t.amount)}). Ref ${t.id}`;
      if (navigator.share) {
        try { await navigator.share({ title: 'ZESA token', text }); } catch (e) { /* cancelled */ }
      } else if (await copyText()) toast('Sharing isn’t available here, so we copied the token instead.');
    });
    return () => clearTimeout(timer);
  },
};

/* ======================================================================
   10 History
   ====================================================================== */
let histFilter = 'all';
function histRows() {
  const all = S.get().history.filter((t) => histFilter === 'all' || t.type === histFilter);
  if (!all.length) return '<div class="empty pop-in">Nothing here yet.</div>';
  return all.map((t, i) => {
    const methodShort = t.method === 'wallet' ? 'Wallet' : S.methodName(t.method);
    const right = `<span class="hist-amt"><span>${money(t.amount)}</span>${t.refunded ? '<span class="refunded">Refunded</span>' : `<span class="hist-when">${S.when(t.date)}</span>`}</span>`;
    if (t.type === 'zesa') {
      const title = `ZESA · ${esc(meterLabel(t.meter) || t.meterName || 'Meter')}`;
      const icn = `<span class="well dark">${icon('zap', 18)}</span>`;
      if (t.refunded) {
        return `<div class="row is-refunded pop-in" style="--i:${i}" data-refunded tabindex="0" role="button">${icn}<span class="row-text"><span class="row-title">${title}</span><span class="row-sub">Payment failed · ${methodShort}</span></span>${right}</div>`;
      }
      return `<a href="#/token/${t.id}" class="row pop-in" style="--i:${i}">${icn}<span class="row-text"><span class="row-title">${title}</span><span class="row-sub">${t.kwh.toFixed(1)} kWh · View token</span></span>${right}</a>`;
    }
    const net = t.net || network(t.phone);
    const icn = `<span class="well">${icon('phone', 18)}</span>`;
    const title = `${netName(net)} · ${esc(S.savedLabel(t.phone) || t.label || fmtPhone(t.phone))}`;
    if (t.refunded) {
      return `<div class="row is-refunded pop-in" style="--i:${i}" data-refunded tabindex="0" role="button">${icn}<span class="row-text"><span class="row-title">${title}</span><span class="row-sub">Payment failed · ${methodShort}</span></span>${right}</div>`;
    }
    return `<a href="#/airtime-done/${t.id}" class="row pop-in" style="--i:${i}">${icn}<span class="row-text"><span class="row-title">${title}</span><span class="row-sub">${fmtPhone(t.phone)} · ${methodShort}</span></span>${right}</a>`;
  }).join('');
}

export const history = {
  depth: 3,
  tab: 'history',
  render: () => {
    const now = new Date();
    const filters = [['all', 'All'], ['airtime', 'Airtime'], ['zesa', 'ZESA']];
    const idx = filters.findIndex((f) => f[0] === histFilter);
    return `
  <div class="screen-scroll">
    <div class="rise" style="display:flex;align-items:center;justify-content:space-between;height:48px;flex-shrink:0">
      <h1 class="h-tab">History</h1>
      <button class="icon-btn" aria-label="Download statement" data-download>${icon('download')}</button>
    </div>
    <div class="spend rise" style="--i:1">
      <div class="spend-top">
        <span><span class="spend-label">Spent in ${S.MONTHS_LONG[now.getMonth()]}</span><span class="spend-total" data-total>$0.00</span></span>
        <span class="spend-tag">USD</span>
      </div>
      <div class="spend-split">
        <span><span>Airtime</span><span data-air>$0.00</span><span class="bar"><i data-bar-air></i></span></span>
        <span><span>ZESA</span><span data-zesa>$0.00</span><span class="bar"><i data-bar-zesa></i></span></span>
      </div>
    </div>
    <div class="seg seg-filter rise" style="--i:2;--n:3;--idx:${idx}" role="group" aria-label="Filter">
      <span class="seg-ind" aria-hidden="true"></span>
      ${filters.map(([id, label]) => `<button data-filter="${id}" aria-pressed="${id === histFilter}">${label}</button>`).join('')}
    </div>
    <div class="rows hist-list" data-list aria-live="polite">${histRows()}</div>
  </div>`;
  },
  mount(el) {
    const now = new Date();
    const month = S.get().history.filter((t) => {
      const d = new Date(t.date);
      return !t.refunded && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });
    const air = month.filter((t) => t.type === 'airtime').reduce((a, t) => a + t.amount, 0);
    const zz = month.filter((t) => t.type === 'zesa').reduce((a, t) => a + t.amount, 0);
    const total = air + zz;
    tween($('[data-total]', el), total, money, { from: 0, ms: 1000 });
    tween($('[data-air]', el), air, money, { from: 0, ms: 1000 });
    tween($('[data-zesa]', el), zz, money, { from: 0, ms: 1000 });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $('[data-bar-air]', el).style.width = total ? (air / total) * 100 + '%' : '0';
      $('[data-bar-zesa]', el).style.width = total ? (zz / total) * 100 + '%' : '0';
    }));
    const seg = $('.seg-filter', el);
    const list = $('[data-list]', el);
    el.addEventListener('click', (e) => {
      const f = e.target.closest('[data-filter]');
      if (f) {
        if (f.dataset.filter === histFilter) return;
        vibrate();
        histFilter = f.dataset.filter;
        setSeg(seg, ['all', 'airtime', 'zesa'].indexOf(histFilter));
        list.innerHTML = histRows();
        return;
      }
      if (e.target.closest('[data-refunded]')) toast('This payment failed, so your money was refunded.');
      if (e.target.closest('[data-download]')) toast('Statements are coming soon.');
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-refunded]')) e.target.click(); });
  },
};

/* ======================================================================
   11 Saved
   ====================================================================== */
function savedRows() {
  const s = S.get();
  const phones = s.numbers.map((n, i) => {
    const net = network(n.phone) || 'econet';
    const ini = n.you ? (s.user.name[0] + (s.user.surname || ' ')[0]).toUpperCase() : (n.name.trim()[0] || '?').toUpperCase();
    return `<div class="row rise" style="--i:${i + 2}">
      <button class="well${n.you ? ' dark' : ''}" style="border:none;color:inherit" data-edit-phone="${n.id}" aria-label="Edit ${esc(n.name)}">${esc(ini)}<span class="net-dot ${net}"></span></button>
      <button class="row-text" style="border:none;background:none;padding:0;text-align:left" data-edit-phone="${n.id}">
        <span class="row-title">${esc(n.name)}${n.you ? ' <span class="you-tag">You</span>' : ''}</span>
        <span class="row-sub mono">${fmtPhone(n.phone)}</span>
      </button>
      <a href="#/airtime?n=${n.id}" class="pill">Top up</a>
    </div>`;
  }).join('') || '<div class="empty">No saved numbers yet.</div>';
  const base = s.numbers.length + 3;
  const meters = s.meters.map((m, i) => `<div class="row rise" style="--i:${base + i}">
      <button class="well${i === 0 ? ' dark' : ''}" style="border:none" data-edit-meter="${m.id}" aria-label="Edit ${esc(m.name)}">${icon('zap', 18)}</button>
      <button class="row-text" style="border:none;background:none;padding:0;text-align:left" data-edit-meter="${m.id}">
        <span class="row-title">${esc(m.name)}</span>
        <span class="row-sub mono">${fmtMeter(m.meter)}</span>
      </button>
      <a href="#/zesa?m=${m.id}" class="pill">Buy</a>
    </div>`).join('') || '<div class="empty">No saved meters yet.</div>';
  return `
    <h2 class="rise" style="--i:1;margin:20px 0 10px;font-size:15px;font-weight:700">Phone numbers</h2>
    <div class="rows">${phones}</div>
    <h2 class="rise" style="--i:${base - 1};margin:20px 0 10px;font-size:15px;font-weight:700">ZESA meters</h2>
    <div class="rows">${meters}</div>`;
}

// Add / edit sheet. Not in the designs yet; built from the same parts.
function openSaveSheet({ kind = 'phone', number = '', item = null, onSaved } = {}) {
  const editing = !!item;
  let k = kind;
  const html = `
    <h2>${editing ? 'Edit' : 'Save for next time'}</h2>
    ${editing ? '' : `<div class="seg seg-filter" style="--n:2;--idx:${k === 'meter' ? 1 : 0};margin:8px 0 4px" role="group" aria-label="Type">
      <span class="seg-ind" aria-hidden="true"></span>
      <button data-kind="phone" aria-pressed="${k === 'phone'}">Phone number</button>
      <button data-kind="meter" aria-pressed="${k === 'meter'}">ZESA meter</button>
    </div>`}
    <label class="label" for="save-name">Name</label>
    <input id="save-name" class="text-field" maxlength="24" placeholder="${k === 'meter' ? 'e.g. Home' : 'e.g. Mum'}" value="${esc(item ? item.name : '')}" autocomplete="off">
    <label class="label" for="save-num" data-num-label>${k === 'meter' ? 'Meter number' : 'Phone number'}</label>
    <input id="save-num" class="text-field mono" inputmode="numeric" placeholder="${k === 'meter' ? '0000 0000 0000' : '0772 123 456'}" value="${k === 'meter' ? fmtMeter(item ? item.meter : number) : fmtPhone(item ? item.phone : number)}" autocomplete="off">
    <p class="err-text" data-sheet-err aria-live="assertive"></p>
    <button class="btn btn-dark" data-save-it style="margin-top:12px"><span class="btn-label">Save</span></button>
    ${editing && !item.you ? `<button class="btn" data-remove style="margin-top:10px;background:var(--error-bg);color:var(--error-text)"><span class="btn-label">${icon('trash', 18)}Remove</span></button>` : ''}`;
  sheet(html, {
    label: editing ? 'Edit saved item' : 'Save for next time',
    onMount: (sh, close) => {
      const name = $('#save-name', sh);
      const num = $('#save-num', sh);
      const err = $('[data-sheet-err]', sh);
      const fmt = () => {
        const v = k === 'meter' ? fmtMeter(digits(num.value).slice(0, CONFIG.METER_LENGTH)) : fmtPhone(digits(num.value).slice(0, 10));
        if (num.value !== v) num.value = v;
      };
      num.addEventListener('input', fmt);
      sh.addEventListener('click', (e) => {
        const kb = e.target.closest('[data-kind]');
        if (kb) {
          k = kb.dataset.kind;
          setSeg($('.seg', sh), k === 'meter' ? 1 : 0);
          $('[data-num-label]', sh).textContent = k === 'meter' ? 'Meter number' : 'Phone number';
          num.placeholder = k === 'meter' ? '0000 0000 0000' : '0772 123 456';
          name.placeholder = k === 'meter' ? 'e.g. Home' : 'e.g. Mum';
          num.value = ''; err.textContent = '';
          return;
        }
        if (e.target.closest('[data-remove]')) {
          S.set((s) => (k === 'meter' ? { meters: s.meters.filter((m) => m.id !== item.id) } : { numbers: s.numbers.filter((n) => n.id !== item.id) }));
          close(); onSaved && onSaved(null);
          toast(`Removed ${item.name}.`);
          return;
        }
        if (!e.target.closest('[data-save-it]')) return;
        const nm = name.value.trim();
        const d = digits(num.value);
        if (!nm) { err.textContent = 'Give it a name you’ll recognise.'; shake(name); return; }
        if (k === 'phone' && !validPhone(d)) { err.textContent = 'Use an Econet (077, 078) or NetOne (071) number.'; shake(num); return; }
        if (k === 'meter' && d.length !== CONFIG.METER_LENGTH) { err.textContent = `Meter numbers have ${CONFIG.METER_LENGTH} digits.`; shake(num); return; }
        S.set((s) => {
          if (k === 'meter') {
            const meters = editing ? s.meters.map((m) => (m.id === item.id ? { ...m, name: nm, meter: d } : m)) : [...s.meters, { id: 'm' + S.uid(), name: nm, meter: d }];
            return { meters };
          }
          const p = toLocal(d);
          const numbers = editing ? s.numbers.map((n) => (n.id === item.id ? { ...n, name: nm, phone: p } : n)) : [...s.numbers, { id: 'n' + S.uid(), name: nm, phone: p }];
          return { numbers };
        });
        close();
        vibrate([8, 30, 8]);
        toast(`Saved ${nm}.`);
        onSaved && onSaved(nm);
      });
    },
  });
}

export const saved = {
  depth: 3,
  tab: 'saved',
  render: () => `
  <div class="screen-scroll">
    <div class="rise" style="display:flex;align-items:center;justify-content:space-between;height:48px;flex-shrink:0">
      <h1 class="h-tab">Saved</h1>
      <button class="dark-small-btn" data-add>${icon('plus', 16, { sw: 2.4 })}Add new</button>
    </div>
    <div data-lists>${savedRows()}</div>
  </div>`,
  mount(el) {
    const lists = $('[data-lists]', el);
    const refresh = () => { lists.innerHTML = savedRows(); };
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-add]')) { openSaveSheet({ onSaved: refresh }); return; }
      const ep = e.target.closest('[data-edit-phone]');
      if (ep) { openSaveSheet({ kind: 'phone', item: S.get().numbers.find((n) => n.id === ep.dataset.editPhone), onSaved: refresh }); return; }
      const em = e.target.closest('[data-edit-meter]');
      if (em) openSaveSheet({ kind: 'meter', item: S.get().meters.find((m) => m.id === em.dataset.editMeter), onSaved: refresh });
    });
  },
};

/* ---------- Profile (not designed yet: a small sheet for now) ---------- */
export function openProfile() {
  const s = S.get();
  const ini = (s.user.name[0] + (s.user.surname || ' ')[0]).toUpperCase();
  sheet(`
    <div style="display:flex;align-items:center;gap:14px;margin:4px 0 8px">
      <div class="avatar pop-in" style="width:56px;height:56px;font-size:18px">${esc(ini)}</div>
      <div style="display:flex;flex-direction:column"><h2 style="margin:0">${esc(s.user.name)} ${esc(s.user.surname || '')}</h2><span class="row-sub mono">+263 ${esc(fmtIntl(s.user.phone))}</span></div>
    </div>
    <p class="lede" style="margin-top:6px">Your full profile is on its way. For now you can reset the sample data or sign out.</p>
    <button class="btn btn-lime" data-reset><span class="btn-label">${icon('refresh', 18)}Reset sample data</span></button>
    <button class="btn btn-dark" data-signout style="margin-top:12px"><span class="btn-label">${icon('logout', 18)}Sign out</span></button>`, {
    label: 'Profile',
    onMount: (sh, close) => {
      $('[data-reset]', sh).addEventListener('click', () => {
        const signedIn = S.get().signedIn;
        S.reset(); S.set({ signedIn });
        close(); toast('Sample data is back.');
        window.dispatchEvent(new Event('sendme:refresh'));
      });
      $('[data-signout]', sh).addEventListener('click', () => { S.set({ signedIn: false }); close(); go('#/welcome'); });
    },
  });
}
