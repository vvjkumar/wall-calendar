// Sends the car's battery from TeslaMate to Homeboard. It only makes outgoing connections; nothing at home is opened to the internet.
import mqtt from 'mqtt';
import { createReadings } from './readings.mjs';

const { HOMEBOARD_URL = '', HOMEBOARD_TOKEN = '', MQTT_HOST = 'mosquitto' } = process.env;
const url = URL.canParse(HOMEBOARD_URL) ? new URL('/api/cars/readings', HOMEBOARD_URL) : null;
const local = url && ['localhost', '127.0.0.1'].includes(url.hostname);
if (!url || !HOMEBOARD_TOKEN || (url.protocol !== 'https:' && !local)) {
  console.error('Set HOMEBOARD_URL (starting with https://) and HOMEBOARD_TOKEN in .env.');
  process.exit(1);
}

const SOON = 5_000, EVERY = 5 * 60_000; // after a change; and at least this often, so Homeboard knows home is still there
const readings = createReadings();
let timer = null, due = 0, holdUntil = 0, wait = SOON, working = false;

/** Sends in `ms`, unless something sooner is already planned. After a failure nothing goes out before `holdUntil`. */
function plan(ms) {
  const at = Math.max(Date.now() + ms, holdUntil);
  if (timer && due <= at) return;
  clearTimeout(timer); due = at; timer = setTimeout(push, at - Date.now());
}

async function push() {
  timer = null;
  const body = readings.payload();
  if (!client.connected || !body.cars.length) return plan(EVERY); // cut off from TeslaMate: stay quiet, so the wall can say so
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${HOMEBOARD_TOKEN}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
    if (r.ok) {
      if (!working) console.log('Homeboard is receiving readings.');
      working = true; wait = SOON; return plan(EVERY);
    }
    working = false;
    if (r.status === 401) { console.error('Homeboard refused the token. Create a new one in Setup.'); holdUntil = Date.now() + EVERY; return plan(0); }
    throw new Error(`Homeboard answered ${r.status}`);
  } catch (e) {
    working = false;
    console.error(`Could not send: ${e.message}. Trying again in ${wait / 1000} seconds.`);
    holdUntil = Date.now() + wait; wait = Math.min(wait * 2, EVERY); plan(0);
  }
}

const client = mqtt.connect(`mqtt://${MQTT_HOST}`, { reconnectPeriod: SOON });
client.on('connect', () => { console.log('Listening to TeslaMate.'); client.subscribe('teslamate/cars/#'); plan(SOON); });
client.on('error', e => console.error(`TeslaMate's message broker: ${e.message || e.code}`));
client.on('message', (topic, value, packet) => { if (readings.onMessage(topic, value.toString(), packet.retain)) plan(SOON); });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
