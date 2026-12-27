// Turns TeslaMate's MQTT topics into the readings Homeboard keeps. Only these topics are read, so the car's location never leaves home.
const text = v => v.trim() || undefined;
const number = v => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined);
const yesNo = v => (v === 'true' ? true : v === 'false' ? false : undefined);
const TOPICS = {
  display_name: ['name', text], battery_level: ['battery', number], rated_battery_range_km: ['rangeKm', number],
  charging_state: ['charging', text], state: ['state', text], plugged_in: ['pluggedIn', yesNo],
};

const NEWS = ['battery', 'rangeKm', 'charging'];
const AWAKE = ['online', 'driving', 'charging', 'updating'], BUSY = ['driving', 'charging'];
const QUIET_MS = 30 * 60_000; // a car that is charging or driving gives TeslaMate something to say far more often than this

export function createReadings(now = () => new Date()) {
  const cars = new Map(); // id -> what Homeboard is told
  const notes = new Map(); // id -> { heard: when TeslaMate last said anything live, waiting: a report whose car may turn out to be asleep }
  return {
    /** `retained`: the broker is repeating an old value, so it does not count as news from the car. Returns true when a value changed. */
    onMessage(topic, value, retained) {
      const [, id, name] = /^teslamate\/cars\/(\d+)\/(\w+)$/.exec(topic) ?? [];
      if (!name) return false;
      if (!retained && notes.has(id)) notes.get(id).heard = +now();
      if (!Object.hasOwn(TOPICS, name)) return false;
      const [key, read] = TOPICS[name], v = read(value);
      if (v === undefined) return false; // empty: the car did not say
      if (!cars.has(id)) { cars.set(id, { id }); notes.set(id, { heard: +now() }); }
      const car = cars.get(id), note = notes.get(id), before = car[key];
      car[key] = v;
      // TeslaMate repeats its last values when it starts, even for a car that has slept for days. That is news only if the car is awake or the value moved.
      if (!retained && NEWS.includes(key)) {
        const at = now().toISOString();
        if (AWAKE.includes(car.state) || (before !== undefined && before !== v)) car.reportedAt = at;
        else if (!car.state) note.waiting = at;
      }
      if (key === 'state') { if (note.waiting && AWAKE.includes(v)) car.reportedAt = note.waiting; delete note.waiting; }
      return before !== v;
    },
    /** Leaves out a car that was busy when TeslaMate fell silent, so the wall says "offline" rather than "Charging" for days. */
    payload: () => ({ cars: [...cars.values()].filter(c => !(BUSY.includes(c.state) && +now() - notes.get(c.id).heard > QUIET_MS)).map(c => ({ ...c })) }),
  };
}
