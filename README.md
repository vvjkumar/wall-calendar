# Homeboard

A household wall display and phone companion. The wall shows this week with the weather for every day, a month you can tap, and tasks and groceries. Phones (iPhone through Safari, or any browser) add and tick things off.

- **Family.** Add everyone with a photo. Tasks and groceries go to one person, several, or everyone.
- **Week and month.** Tap a day in the month and the week beside it switches to that week.
- **Tasks and groceries.** A widget on the wall; tap the expand button for the full page: every task, who has it, and what was finished this week.
- **Repeats.** Tasks and events can repeat daily, weekly, every other week, monthly, quarterly or yearly. A repeating task joins This week on Sunday and moves to Today on its day. Tap an event to give it a repeat; for a series, choose All events to change it, or Never to end it after the one you tapped.
- **Calendars.** Connect one or more Google accounts, show any of their calendars, and say whose each one is. Add events, or tap one to change or delete it; it is saved in Google Calendar, and changes made there show within a minute.
- **Your layout.** Tap **+** at the top of the wall, then **Layout**, to add, remove, move and resize widgets. Every wall shares the same arrangement.
- **Money.** Connect banks and cards through Plaid and show the total card balance, what was spent this month, and account balances. Amounts stay hidden until tapped.
- **Tesla.** The car's battery, range and charging, from a [TeslaMate](teslamate/README.md) you run at home.
- **Home battery.** A Powerwall's charge, with solar, house and grid, sent by the same helper folder.
- **Weather.** Now and the hours ahead in the top bar; tap it for the next 15 days (Open-Meteo, free, no key).
- **Wall display.** Pairs with a 6-digit code (Google refuses sign-in inside an Android app, so the wall never needs a password). Android app, Chrome install, and screen-awake all supported.

## Run it on your computer

Needs Node 22.9+.

```sh
npm install
npm run build
npm run demo        # http://localhost:3000, made-up family, no sign-in
```

`npm run dev` runs the API (3000) and the web app (5173) together. Without `DATABASE_URL` it stores data in an embedded Postgres under `data/`.

## Deploy on Vercel (the real thing)

The web app and the API both run on Vercel, the data in a Neon Postgres database.

1. **Database.** In the Vercel project: **Storage → Create database → Neon (free)**, connect it to this project. This sets `DATABASE_URL`.
2. **Who may sign in.** Add `ALLOWED_EMAILS` (comma separated Google addresses, e.g. `you@gmail.com,partner@gmail.com`). Anyone you later add in Setup with an email can sign in too.
3. **Google sign-in.** In the [Google Cloud console](https://console.cloud.google.com/): create a project, enable the **Google Calendar API**, configure the **OAuth consent screen** (External, add the family as test users; set it to *In production* to stop weekly re-sign-in), and create an **OAuth client ID** (Web application). Authorised redirect URI: `https://<your-vercel-domain>/auth/google/callback`. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to the Vercel project.
4. Redeploy. `SESSION_SECRET` and `ENCRYPTION_KEY` are already set (the second encrypts Google tokens; never change it once calendars are connected).

Then open the site on your phone, sign in with Google, and the Setup page walks you through the family, calendars and weather.

## Banks and cards

1. Create an account at [dashboard.plaid.com](https://dashboard.plaid.com/). Its free Trial plan uses real banks, for 10 bank logins in total; disconnecting one does not free its place. The sandbox has made-up banks to try first.
2. In Plaid's dashboard, add `https://<your-vercel-domain>/connect-bank` to the **Allowed redirect URIs**.
3. In the Vercel project add `PLAID_CLIENT_ID`, `PLAID_SECRET` and `PLAID_ENV` (`sandbox` or `production`; each has its own secret), then redeploy.
4. On your phone or computer: **Setup → Connectors → Connect a bank or card**. Then add a money widget from the wall: **+**, then **Layout**.

Disconnect sandbox banks before switching `PLAID_ENV` to `production`. Homeboard checks each bank every three hours while someone is looking; banks themselves can lag by a day or so. Spending is this calendar month, less refunds, leaving out transfers (Zelle and cash withdrawals too) and card payments. It keeps amounts, dates and categories, never shop names.

## Put it on the wall

1. On the wall tablet open the site (or the Android app) and tap **This is the wall display**. It shows a code.
2. On your phone: **Family → Connect a wall display**, type the code. The wall is signed in for a year and can be removed from the same screen.
3. Chrome: menu → **Add to Home screen**. Or install the APK (below).

## iPhone

Open the site in **Safari → Share → Add to Home Screen**. It then runs full screen like an app.

## Android app (wall tablet)

`.github/workflows/android.yml` builds an APK (a thin full-screen shell that keeps the screen on and can be set as the home app). Run it from the Actions tab and download the `homeboard-apk` artifact. On first launch it asks for the site address.

## Where things are

- `api/index.ts`, `server/`: the Express API (one Vercel Function), Postgres, Google, sign-in and pairing.
- `web/`: the React app on the vdesign kit: wall, lists page, setup, phone.
- `teslamate/`: TeslaMate and the helper that sends the car's battery here, for a computer at home.
- `android/`, `shell/`: the Capacitor Android shell.
- `vdesign/`: the design options and brief this was built from.

## Not built yet

Reminders; the lock-screen/screen-saver mode on the tablet.
