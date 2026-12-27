# Movable widgets, and Plaid and Tesla connectors

Approved in conversation on 2026-12-26.

## Why

The wall should answer "what's on, what are we spending, is the car charged?" at a glance (our reading, not corrected),
arranged the way the household likes it. Google Calendar was the first connector; Plaid and TeslaMate are next.

## Goals

Three steps, in this order, each usable on its own.

### 1. Movable widgets
- **Edit** on the wall: drag to move, pull a corner to resize, x to remove. **Add widget** opens a gallery. **Reset** restores today's layout.
- Snaps to a grid; works by touch.
- Weather, calendar, coming up, week weather, tasks and groceries are each their own widget.
- One saved layout shared by every wall. The phone app is unchanged.

### 2. Plaid
- Setup gets a **Connectors** section: Google Calendar, Plaid, Tesla.
- Only a signed-in person can connect or disconnect a bank, never a paired display. Access tokens are encrypted at rest like Google's.
- Widgets: **total card balance**, **spent this month**, **account balances**. The household chooses which accounts count.
- Monthly spend: calendar month, minus refunds, excluding transfers and card payments.
- The browser gets totals and account names, never individual transactions. Each figure shows when it was last updated.
- Money widgets show dots until tapped and hide again after a minute; can be turned off per widget.

### 3. Tesla
- **Car battery** widget: %, range, charging or not, and when it last reported. With several cars, each widget picks one.
- TeslaMate is not running yet; the owner will run it on an always-on machine at home.
- A helper beside TeslaMate sends readings to Homeboard, which stores them in its own table.

## Non-goals

Per-wall layouts, a phone layout editor, transaction lists, budgets, controlling the car, Powerwall.

## Anti-goals

Exposing anything at home to the internet; putting Homeboard's database password on the home machine; bank tokens or
transactions reaching a browser; a stale figure that looks current.

## Constraints

- One Vercel Function (30 s limit), Neon Postgres, embedded Postgres locally. No long-running processes, so no MQTT subscriber on the server.
- Plaid's free Trial plan: 10 bank logins in total, and disconnecting does not free one. Say so before connecting. Amex support is unconfirmed.
- Demo mode must show every widget with made-up figures and no keys.
- Existing vdesign tokens and kit; no new colours.

## Approaches

**Tesla.** (a) *Picked:* a helper reads TeslaMate's MQTT and posts over HTTPS with a revocable token that can only write car
readings. One extra container; nothing exposed. (b) Homeboard calls TeslaMate through a tunnel: exposes a home service and
fails when the tunnel does. (c) The helper writes straight to Neon: least code, but puts full database access on the home machine.
The owner asked for a push into a Homeboard table; (a) does that.

**Banks.** *Picked:* Plaid, the owner's preference, with a free plan that fits a household.

**Layout.** *Picked:* a free snap-to-grid board. Fixed slots or size presets would be simpler but do not give "resize all
widgets, move them around".

## Left to the builder (our calls)

- Grid library or own code, grid dimensions, minimum widget sizes, and what small screens do (stack in reading order).
- How often Plaid is refreshed, provided it works without a background process.
- Table and route names.
