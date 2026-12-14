# Homeboard

A household wall display for a big touchscreen (built for an Android wall tablet): this week's calendar with the weather for every day, a month you can tap, and tasks and groceries in one widget. It replaces the stock signage app and runs on a server you own. No Vercel, no cloud account.

- **Week and month.** Tap any day in the month and the week beside it switches to the week that day sits in. "Back to this week" (and two quiet minutes) bring it home.
- **Weather.** Now, the next 12 hours in 3-hour steps, and a forecast under every day. Open-Meteo, free, no key.
- **Tasks and groceries.** Tabs in one widget. Tasks live in Backlog, This week or Today; tick to finish, tap to move. Groceries are one shared list. Everything is saved on the server, so any device sees the same lists.
- **Calendar.** Google Calendar, read only, one or more calendars.
- **Quick add** for a task or a grocery. Light theme by default, dark or auto in Setup.

## Run it

Needs Node 22.9 or newer.

```sh
npm install
npm run build
npm start          # http://localhost:3000
```

Try it with demo data (a made-up family week, San Francisco weather) and no setup:

```sh
npm run demo       # http://localhost:3000
```

Developing: `npm run dev` (web on :5173, API on :3000).

## Connect Google

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and enable the **Google Calendar API**.
2. **OAuth consent screen:** External, add yourself as a test user.
3. **Credentials:** create an **OAuth client ID**, type *Web application*, with the authorised redirect URI `http://localhost:3000/auth/google/callback`.
4. Copy `.env.example` to `.env` and paste the client ID and secret.
5. Restart, open `http://localhost:3000` **on the machine running the server**, tap the gear, and choose *Continue with Google*.

Google only allows sign-in from `localhost` or an https address, so do step 5 once from the server itself (or set `BASE_URL` to an https address, for example through Tailscale or a reverse proxy, and add it as a redirect URI). The refresh token stays in `data/store.json` on the server. After that the tablet only displays.

## Put it on the wall

1. Run the server on something always on: a Raspberry Pi, a mini PC, a NAS. `npm start` under systemd or Docker both work.
2. On the tablet, open Chrome at `http://<server-address>:3000`, then menu, **Add to Home screen**. It opens full screen and keeps the screen awake.
3. In the tablet's own settings, set it to never sleep while charging.

The page reloads itself at 3 a.m., refreshes weather every 10 minutes and the calendar every 5, and picks up task and grocery changes from other devices within 30 seconds.

## Where things are

- `server/`: the Node API (Express), Google, weather, a JSON store.
- `web/`: the React app, built on the vdesign kit (tokens, Montserrat, Remix Icon).
- `vdesign/`: the design options and brief this was built from. Open the HTML files in a browser. The chosen direction is `option-c2-rail.html`.

## Not built yet

Tesla charging and Powerwall, per-person tasks (everything is shared for now), and a phone app. The server API is already plain JSON, so a phone app can talk to it.
