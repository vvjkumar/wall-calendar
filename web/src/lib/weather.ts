// Turns Open-Meteo's response into what the banner and the week need.
export interface Hour { label: string; temp: number; code: number; day: boolean }
export interface DayWx { code: number; hi: number; lo: number; pop: number }
export interface Wx {
  now: { temp: number; feels: number; code: number; day: boolean; hi: number; lo: number };
  hours: Hour[]; days: Record<string, DayWx>; summary: string; condition: string;
}

export function icon(code: number, day = true) {
  if (code === 0 || code === 1) return day ? 'ri-sun-line' : 'ri-moon-clear-line';
  if (code === 2) return day ? 'ri-sun-cloudy-line' : 'ri-moon-cloudy-line';
  if (code === 45 || code === 48) return 'ri-foggy-line';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'ri-rainy-line';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'ri-snowy-line';
  if (code >= 95) return 'ri-thunderstorms-line';
  return 'ri-cloudy-line';
}

type Kind = 'clear' | 'part' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';
const kind = (c: number): Kind =>
  c <= 1 ? 'clear' : c === 2 ? 'part' : c === 3 ? 'cloud' : c <= 48 ? 'fog' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : c >= 95 ? 'storm' : 'rain';
const WORD: Record<Kind, [string, string]> = { clear: ['Sunny', 'Clear'], part: ['Partly cloudy', 'Partly cloudy'], cloud: ['Cloudy', 'Cloudy'], fog: ['Foggy', 'Foggy'], rain: ['Rain', 'Rain'], snow: ['Snow', 'Snow'], storm: ['Thunderstorms', 'Thunderstorms'] };
const word = (k: Kind, day: boolean) => WORD[k][day ? 0 : 1];
const clock = (h: number) => `${h % 12 || 12}${h < 12 ? ' AM' : ' PM'}`;
const hourOf = (t: string) => Number(t.slice(11, 13));

export function buildWeather(raw: any): Wx {
  const h = raw.hourly, d = raw.daily, cur = raw.current;
  const hourKey = String(cur.time).slice(0, 13);
  let at = h.time.findIndex((t: string) => t.startsWith(hourKey)); if (at < 0) at = 0;
  const hours: Hour[] = [0, 3, 6, 9, 12, 15, 18].map(off => at + off).filter(i => i < h.time.length).map(i => ({
    label: i === at ? 'Now' : clock(hourOf(h.time[i])), temp: Math.round(h.temperature_2m[i]), code: h.weather_code[i], day: !!h.is_day[i],
  }));
  const days: Record<string, DayWx> = {};
  d.time.forEach((t: string, i: number) => {
    days[t] = { code: d.weather_code[i], hi: Math.round(d.temperature_2m_max[i]), lo: Math.round(d.temperature_2m_min[i]), pop: d.precipitation_probability_max[i] ?? 0 };
  });
  const today = days[String(cur.time).slice(0, 10)] || { hi: Math.round(cur.temperature_2m), lo: Math.round(cur.temperature_2m) };

  // "Sunny until about 1, clouds by 4, clear tonight": walk the next 12 hours and name each change.
  const end = Math.min(at + 12, h.time.length - 1), steps: string[] = [];
  let prev = kind(h.weather_code[at]);
  const first = word(prev, !!h.is_day[at]);
  let sentence = '';
  for (let i = at + 1; i <= end && steps.length < 2; i++) {
    const k = kind(h.weather_code[i]);
    if (k !== prev) { steps.push(`${word(k, !!h.is_day[i]).toLowerCase()} from about ${clock(hourOf(h.time[i]))}`); prev = k; }
  }
  sentence = steps.length ? `${first}, then ${steps.join(', then ')}.` : `${first} for the rest of the day.`;
  const rainy = [...Array(end - at + 1).keys()].map(o => at + o).filter(i => (h.precipitation_probability[i] ?? 0) >= 60);
  if (rainy.length && !/rain/i.test(sentence)) sentence += ` Rain likely around ${clock(hourOf(h.time[rainy[0]]))}.`;

  return {
    now: { temp: Math.round(cur.temperature_2m), feels: Math.round(cur.apparent_temperature), code: cur.weather_code, day: !!cur.is_day, hi: today.hi, lo: today.lo },
    hours, days, summary: sentence, condition: word(kind(cur.weather_code), !!cur.is_day),
  };
}

/** A short word for a day's weather code, for the week list. */
export const describe = (code: number) => word(kind(code), true);
