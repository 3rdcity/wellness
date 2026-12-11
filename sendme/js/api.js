// Mock backend. Every function returns a Promise so the screens won't change
// when these are swapped for real calls (e.g. Netlify Functions that talk to
// the airtime / ZESA aggregator and EcoCash / OneMoney).

import { digits, nextRef, kwhFor, get, set } from './store.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Sample meter directory. Any other number comes back "not found".
const METERS = {
  '371455200193': { owner: 'T. MOYO', address: '14 Ridgeview Rd, Avondale, Harare' },
  '041277835501': { owner: 'S. MOYO', address: '22 Mutare Rd, Chikanga, Mutare' },
  '370211894426': { owner: 'T. MOYO', address: 'Stand 118, Glen View 3, Harare' },
  '370944120587': { owner: 'R. CHIKWANHA', address: '5 Lomagundi Rd, Mount Pleasant, Harare' },
};

export async function sendCode(phone) {
  await wait(700);
  return { ok: true, phone };
}

// Demo rule: any 6 digits work except 000000, so the error state can be seen.
export async function verifyCode(code) {
  await wait(650);
  return { ok: digits(code).length === 6 && code !== '000000' };
}

export async function verifyMeter(meter) {
  await wait(900);
  const hit = METERS[digits(meter)];
  return hit ? { ok: true, ...hit } : { ok: false };
}

async function charge({ method, amount }) {
  await wait(method === 'wallet' ? 1100 : 2600);
  if (method === 'wallet') {
    const s = get();
    if (s.wallet < amount) return { ok: false, error: 'There isn’t enough in your wallet for this. Pick another way to pay.' };
    set({ wallet: Math.round((s.wallet - amount) * 100) / 100 });
  }
  return { ok: true };
}

export async function buyAirtime({ phone, net, amount, method, label }) {
  const paid = await charge({ method, amount });
  if (!paid.ok) return paid;
  const tx = { id: nextRef(), type: 'airtime', phone, net, amount, method, label, date: new Date().toISOString() };
  set((s) => ({ history: [tx, ...s.history], lastMethod: method }));
  return { ok: true, tx };
}

export async function buyZesa({ meter, owner, meterName, amount, method }) {
  const paid = await charge({ method, amount });
  if (!paid.ok) return paid;
  let token = '';
  for (let i = 0; i < 20; i++) token += Math.floor(Math.random() * 10);
  const tx = { id: nextRef(), type: 'zesa', meter, owner, meterName, amount, kwh: kwhFor(amount), method, token, date: new Date().toISOString() };
  set((s) => ({ history: [tx, ...s.history], lastMethod: method }));
  return { ok: true, tx };
}
