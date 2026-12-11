# SendMe

Mobile web app for buying Econet / NetOne airtime and ZESA prepaid electricity tokens, built from the `SendMe-handoff` designs (12 screens). It installs to the home screen as a PWA and works offline once loaded.

Plain HTML, CSS and ES modules. No build step, no dependencies.

## Run it locally

```bash
cd sendme && python3 -m http.server 8000
```

Then open http://localhost:8000. Sign in with any number, and any 6-digit code works (`000000` shows the wrong-code state).

## Host it on Netlify

SendMe is its own Netlify site, separate from the Wellness site in this repo.

1. Netlify → Add new site → Import an existing project → pick this repo.
2. Base directory: `sendme`. Build command: leave empty. Publish directory: `sendme`.
3. Deploy.

Or from the command line: `cd sendme && npx netlify deploy --prod --dir .`

`sendme/netlify.toml` serves the app shell on every path and stops `sw.js` being cached.

## Layout

| File | What it does |
|---|---|
| `index.html` | Shell: phone frame, screen host, tab bar |
| `css/app.css` | Design tokens, every component, all animations |
| `js/app.js` | Hash router, screen transitions, sliding tab bar |
| `js/screens.js` | One object per screen (`render` + `mount`) |
| `js/store.js` | State in localStorage, sample data, formatting, **placeholder config** |
| `js/api.js` | Mock backend: send/verify code, verify meter, pay. Swap for real calls |
| `js/ui.js` | Toasts, bottom sheets, payment overlay, confetti, number tweens |
| `sw.js` | Offline cache |

## Animations

Screens slide forward and back, tabs crossfade, and the lime tab circle springs between tabs. Content rises in with a stagger. Amounts pop, totals and kWh roll to new values, segmented controls slide. The OTP boxes bounce in each digit and wave on success. Meter checks shimmer, then the verified card drops in (or the field shakes). Payments show an "approve on your phone" screen, then the check draws itself and confetti fires. Token digits flip in one by one. All motion turns off with the system "reduce motion" setting.

## Before launch (from the handoff)

- `CONFIG.KWH_PER_USD` (5.63) is made up. Use ZESA's stepped tariff or the provider's units.
- `CONFIG.ZESA_FEE` is 0 and shows "None". Airtime says "no fees", so keep them in step.
- `CONFIG.METER_LENGTH` is 12. Check against real meters.
- Everything is USD. Decide on ZiG.
- `js/api.js` is a mock. Real payments need a server (Netlify Functions would fit) talking to the airtime/ZESA aggregator and EcoCash / OneMoney. Never put provider keys in the front end.
- Not designed yet, so they're stubs: Profile (a small sheet with sign out and reset), Add new / edit saved items (a sheet built from existing parts), Other amount (turns into an input), Continue with Google, WhatsApp support, Add money, statements, payment declined (shown as a toast).
