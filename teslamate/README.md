# The car's battery on the wall

Runs [TeslaMate](https://github.com/teslamate-org/teslamate) on a computer at home, with a small helper that sends the battery level to Homeboard. The helper only makes outgoing connections, so nothing at home is opened to the internet. It sends the car's name, battery, range, and whether it is charging, plugged in or asleep. It never sends where the car is.

You need a computer that stays on, with [Docker](https://docs.docker.com/engine/install/).

1. Copy this `teslamate` folder to that computer.
2. In Homeboard, signed in on a phone or computer: **Setup → Connectors → Tesla → Create a car token**.
3. Copy `.env.example` to `.env` and fill in every line.
4. In the folder, run `docker compose up -d --build`.
5. On the same computer open <http://localhost:4000> and sign in to Tesla. TeslaMate's [documentation](https://docs.teslamate.org/) explains how.
6. On the wall: layout button → **Add widget → Car battery**.

**If nothing shows up**, run `docker compose logs pusher`. It says whether it can hear TeslaMate and whether Homeboard accepts the token.

TeslaMate has no sign-in of its own, so port 4000 is open to this computer only. To reach it from elsewhere at home, change `127.0.0.1:4000:4000` in `docker-compose.yml`; do not open it to the internet. TeslaMate's Grafana charts are left out because Homeboard does not need them; its documentation shows how to add them.
