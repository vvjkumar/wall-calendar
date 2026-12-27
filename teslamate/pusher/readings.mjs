// Turns TeslaMate's MQTT topics into the readings Homeboard keeps. Only these topics are read, so the car's location never leaves home.
const text = v => v.trim() || undefined;
const number = v => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined);
const yesNo = v => (v === 'true' ? true : v === 'false' ? false : undefined);
const TOPICS = {
  display_name: ['name', text], battery_level: ['battery', number], rated_battery_range_km: ['rangeKm', number],
  charging_state: ['charging', text], state: ['state', text], plugged_in: ['pluggedIn', yesNo],
};

export function createReadings(now = () => new Date()) {
  const cars = new Map();
  return {
    /** `retained`: the broker is repeating an old value, so it does not count as news from the car. Returns true when a value changed. */
    onMessage(topic, value, retained) {
      const [, id, name] = /^teslamate\/cars\/(\d+)\/(\w+)$/.exec(topic) ?? [];
      if (!name || !Object.hasOwn(TOPICS, name)) return false;
      const [key, read] = TOPICS[name], v = read(value);
      if (v === undefined) return false; // empty: the car did not say
      const car = cars.get(id) ?? { id }; cars.set(id, car);
      if (!retained) car.reportedAt = now().toISOString();
      if (car[key] === v) return false;
      car[key] = v; return true;
    },
    payload: () => ({ cars: [...cars.values()].map(c => ({ ...c })) }),
  };
}
