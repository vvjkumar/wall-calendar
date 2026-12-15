#!/usr/bin/env node
// Round 2 of the wall layouts: five full-screen options on the real Homeboard tokens, sample data.
//   node vdesign/src/layouts.mjs   ->   vdesign/layouts.html
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const tokens = readFileSync(path.join(root, 'web/src/styles/vdesign-tokens.css'), 'utf8');
const font = f => readFileSync(path.join(root, 'web/public/fonts', f)).toString('base64');

/* ───────── sample data ───────── */
const NOW = 10 + 40 / 60; // 10:40 AM
const DAYS = [
  { n: 'Mon', d: 14, hi: 54, lo: 41, rain: 30, wx: 'rain' },
  { n: 'Tue', d: 15, hi: 51, lo: 37, rain: 4, wx: 'pcloud' },
  { n: 'Wed', d: 16, hi: 49, lo: 36, rain: 3, wx: 'cloud' },
  { n: 'Thu', d: 17, hi: 52, lo: 37, rain: 21, wx: 'cloud' },
  { n: 'Fri', d: 18, hi: 56, lo: 38, rain: 26, wx: 'rain' },
  { n: 'Sat', d: 19, hi: 50, lo: 37, rain: 19, wx: 'cloud' },
  { n: 'Sun', d: 20, hi: 64, lo: 44, rain: 30, wx: 'rain' },
];
const EV = [
  [{ s: 9, d: .5, t: 'Standup, Platform team', w: 'v' }, { s: 12.5, d: 1, t: 'Lunch with Priya', w: 'n' }, { s: 15.5, d: 1, t: 'Pediatrician checkup, Dr. Patel', w: 'e' }, { s: 18, d: 1, t: 'Soccer practice pickup', w: 'n' }],
  [{ all: 1, t: 'Trash and recycling out', w: 'e' }, { s: 10, d: 1.5, t: 'Quarterly planning review', w: 'v' }, { s: 17.5, d: 1, t: 'Dentist, cleaning', w: 'n' }],
  [{ s: 8.5, d: 1, t: 'School concert rehearsal', w: 'e' }, { s: 13, d: 1, t: 'Call with insurance about claim 48213', w: 'v' }, { s: 19, d: 2, t: 'Dinner with the Hendersons', w: 'e' }],
  [{ s: 11, d: 1, t: 'Design critique', w: 'v' }, { s: 16, d: 1, t: 'Piano lesson', w: 'e' }],
  [{ all: 1, t: 'Winter break starts', w: 'e' }, { s: 9.5, d: 2, t: 'Flight UA 482 to Newark', w: 'v' }, { s: 19.5, d: 2, t: 'Family movie night', w: 'e' }],
  [{ all: 1, t: 'Day trip to the coast', w: 'e' }, { s: 9, d: 1.5, t: "Farmers' market", w: 'n' }],
  [{ all: 1, t: "Grandma's birthday", w: 'e' }, { s: 10, d: 1.5, t: "Brunch at Rosa's", w: 'e' }, { s: 15, d: 1, t: 'Call with Mom and Dad', w: 'n' }],
];
const TASKS = {
  today: [['Book vet appointment', 'n'], ['Pay electricity bill', 'v'], ['Pick up dry cleaning', 'vn']],
  week: [['Order a gift for Grandma', 'n'], ['Renew car registration', 'v'], ['Schedule HVAC service', 'vn']],
  backlog: [['Fix the garage door sensor', 'v'], ['Sort photos from the summer', 'e'], ['Replace smoke detector batteries', 'e'], ['Research a new vacuum', 'n']],
};
const GROC = ['Milk', 'Eggs', 'Spinach', 'Sourdough bread', 'Greek yogurt', 'Bananas', 'Olive oil', 'Chicken thighs', 'Lemons'];
const NAME = { v: 'Vishal', n: 'Natalia', e: 'Everyone' };
const MONTH_EV = { 1: [['Trash day', 'e']], 3: [['Parent-teacher conference', 'e']], 5: [['Holiday market', 'e']], 8: [['Dentist, Natalia', 'n']], 10: [['Book club', 'n']], 12: [['Ugly sweater party', 'e']], 22: [['School play', 'e']], 24: [["Christmas Eve dinner", 'e']], 25: [['Christmas Day', 'e']], 27: [['Return flight', 'v']], 31: [["New Year's Eve at the Lees", 'e']] };
for (let i = 0; i < 7; i++) MONTH_EV[14 + i] = EV[i].map(e => [e.t, e.w, e.all ? null : e.s]);

/* ───────── small pieces ───────── */
const I = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  cloud: '<path d="M7 19h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 10 4.5 4.5 0 0 0 7 19z"/>',
  pcloud: '<path d="M9 4v1.5M3.8 6.3l1 1M2.5 11.5H4M14.2 6.3l-1 1"/><circle cx="8.8" cy="11" r="2.6"/><path d="M9 20h8.5a3.5 3.5 0 0 0 .5-6.96A4.8 4.8 0 0 0 9.6 14 3 3 0 0 0 9 20z"/>',
  rain: '<path d="M7 15h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 6 4.5 4.5 0 0 0 7 15z"/><path d="M8 18.5l-1 2M12 18.5l-1 2M16 18.5l-1 2"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  month: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
  left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
  home: '<path d="M4 11l8-7 8 7v8.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5z"/><path d="M10 21v-6h4v6"/>',
  basket: '<path d="M4 9h16l-1.6 9.6a2 2 0 0 1-2 1.4H7.6a2 2 0 0 1-2-1.4zM8 9l3-5M16 9l-3-5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};
const ic = (n, s = 22, sw = 1.8) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
const av = (w, s = 30) => `<span class="av" data-w="${w}" style="--s:${s}px">${w === 'e' ? ic('home', s * .58, 2) : NAME[w][0]}</span>`;
const avs = (w, s = 28) => `<span class="avs">${[...w].map(x => av(x, s)).join('')}</span>`;
const hm = h => { const H = Math.floor(h), M = Math.round((h - H) * 60); return `${((H + 11) % 12) + 1}:${String(M).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };
const short = h => { const H = Math.floor(h); return `${((H + 11) % 12) + 1}${H < 12 ? 'a' : 'p'}`; };

const wxChip = (d, big = false) => `<span class="wxc${big ? ' big' : ''}">${ic(d.wx, big ? 30 : 20)}<b>${d.hi}°</b><i>${d.lo}°</i><em>${d.rain}%</em></span>`;
const ev = (e, o = {}) => `<div class="ev" data-w="${e.w}"><span class="et">${e.all ? 'All day' : hm(e.s)}</span><span class="en">${e.t}</span>${o.av === false ? '' : av(e.w, 26)}</div>`;

const top = (sub = 'Week 51', extra = '') => `
  <header class="top"><div><h1>Monday, December 14</h1><p>${sub}</p></div>
    <div class="topr"><span class="clock">10:40 AM</span>${extra}<button class="ib" aria-label="Set up">${ic('gear', 24)}</button><button class="btn lum">${ic('plus', 20, 2.4)}Quick add</button></div></header>`;
const hours = ['10 AM', '11', '12', '1 PM', '2', '3', '4'];
const banner = () => `
  <section class="wx"><div class="wx-now">${ic('moon', 46, 1.6)}<b>46°<sup>F</sup></b><div><strong>Clear</strong><span>High 60 · Low 34 · Feels like 41</span></div></div>
    <p>Clear, then cloudy from about 5 AM, then foggy from the late morning.</p>
    <div class="wx-h">${[['Now', 'moon', 46], ['11 PM', 'moon', 44], ['2 AM', 'moon', 40], ['5 AM', 'cloud', 37], ['8 AM', 'cloud', 37], ['11 AM', 'cloud', 41]].map(([t, w, d], i) => `<span class="${i ? '' : 'on'}"><small>${t}</small>${ic(w, 24)}<b>${d}°</b></span>`).join('')}</div></section>`;

const taskRow = ([t, w], done = false) => `<div class="task"><span class="cb${done ? ' on' : ''}">${done ? ic('check', 16, 3) : ''}</span><span class="tt">${t}</span>${avs(w, 26)}</div>`;
const group = (label, items, more = 0, hot = false) => `<div class="grp${hot ? ' hot' : ''}"><div class="gh"><b>${label}</b><span>${items.length + more}</span></div>${items.map(t => taskRow(t)).join('')}${more ? `<div class="more">+${more} more</div>` : ''}</div>`;
const tasksCard = ({ cls = '', backlog = 2, who = true, title = 'Tasks' } = {}) => `
  <section class="card tasks ${cls}"><div class="ch"><h2>${title}</h2><span class="sub">3 today · 7 later</span><span class="sp"></span>${who ? `<span class="whos">${['v', 'n'].map(w => av(w, 34)).join('')}</span>` : ''}<button class="ib sm" aria-label="Open the full list">${ic('expand', 20)}</button></div>
    <div class="tbody">${group('Today', TASKS.today, 0, true)}${group('This week', TASKS.week)}${group('Backlog', TASKS.backlog.slice(0, backlog), TASKS.backlog.length - backlog)}</div></section>`;
const grocCard = ({ cls = '', cols = 2, n = 5 } = {}) => `
  <section class="card groc ${cls}"><div class="ch"><h2>Groceries</h2><span class="sub">${GROC.length} to get</span><span class="sp"></span><button class="ib sm" aria-label="Open the full list">${ic('expand', 20)}</button></div>
    <div class="gbody" style="--cols:${cols}">${GROC.slice(0, n).map(g => `<span class="gi"><span class="cb"></span>${g}</span>`).join('')}${GROC.length > n ? `<span class="gi more">+${GROC.length - n} more</span>` : ''}</div></section>`;
const nextUp = () => `
  <section class="card feat"><small>Next up · in 4 h 50 min</small><b>Pediatrician checkup, Dr. Patel</b><span>${hm(15.5)} · Everyone</span></section>`;

/* ───────── 1. Agenda ───────── */
const o1 = () => `
${top('Week 51 · next 7 days', `<button class="btn sec">${ic('month', 20)}Month</button>`)}${banner()}
<main class="body" style="grid-template-columns:1fr 560px">
  <section class="card agenda"><div class="ch"><h2>Next 7 days</h2><span class="sub">Tap a day to open it</span></div>
    <div class="rows">${DAYS.map((d, i) => `
      <div class="arow${i === 0 ? ' today' : ''}"><div class="ahead"><small>${d.n}${i === 0 ? ' · Today' : ''}</small><b>${d.d}</b>${wxChip(d)}</div>
        <div class="aev">${EV[i].map(e => ev(e)).join('') || '<span class="none">Nothing planned</span>'}</div></div>`).join('')}</div></section>
  <div class="rail">${tasksCard({ cls: 'grow' })}${grocCard({ cls: 'fixed' })}</div>
</main>`;

/* ───────── 2. Timeline ───────── */
const H = 52, T0 = 8, T1 = 22;
const o2 = () => `
${top('Week 51 · next 7 days', `<button class="btn sec">${ic('month', 20)}Month</button>`)}${banner()}
<main class="body" style="grid-template-columns:1fr 650px">
  <section class="card tl"><div class="tl-head"><span class="gut"></span>${DAYS.map((d, i) => `<div class="th${i === 0 ? ' today' : ''}"><b>${d.n} ${d.d}</b>${wxChip(d)}</div>`).join('')}</div>
    <div class="tl-all"><span class="gut">All day</span>${DAYS.map((d, i) => `<div class="tc">${EV[i].filter(e => e.all).map(e => `<div class="ev chip" data-w="${e.w}"><span class="en">${e.t}</span></div>`).join('')}</div>`).join('')}</div>
    <div class="tl-grid" style="--H:${H}px"><div class="gut hrs">${Array.from({ length: T1 - T0 }, (_, k) => `<span style="top:${k * H}px">${k + T0 === 12 ? '12 PM' : k + T0 < 12 ? `${k + T0} AM` : `${k + T0 - 12} PM`}</span>`).join('')}</div>
      ${DAYS.map((d, i) => `<div class="tcol${i === 0 ? ' today' : ''}">${EV[i].filter(e => !e.all).map(e => `<div class="blk${i === 0 && e.s + e.d < NOW ? ' past' : ''}" data-w="${e.w}" style="top:${(e.s - T0) * H}px;height:${Math.max(e.d * H - 3, e.t.length > 26 ? 84 : 66)}px"><small>${hm(e.s)}</small><span>${e.t}</span></div>`).join('')}${i === 0 ? `<div class="now" style="top:${(NOW - T0) * H}px"><i></i></div>` : ''}</div>`).join('')}</div></section>
  <div class="rail row2">${tasksCard({ cls: 'grow', backlog: 4, who: false })}${grocCard({ cls: 'narrow nosub', cols: 1, n: 9 })}</div>
</main>`;

/* ───────── 3. Today first ───────── */
const todayRows = () => { let marked = false; return EV[0].map(e => { const m = !marked && e.s > NOW ? (marked = true, `<div class="nowmark"><i></i><span>Now · 10:40 AM</span></div>`) : ''; return `${m}<div class="trow${e.s + e.d < NOW ? ' past' : ''}${e.s === 15.5 ? ' nx' : ''}" data-w="${e.w}"><span class="et">${hm(e.s)}</span><span class="rail-dot"></span><span class="en">${e.t}</span>${av(e.w, 28)}</div>`; }).join(''); };
const o3 = () => `
${top('Week 51 · today, tomorrow and the days after', `<button class="btn sec">${ic('month', 20)}Month</button>`)}${banner()}
<main class="body" style="grid-template-columns:620px 1fr 500px">
  <section class="card todaycard"><div class="ch"><h2>Today</h2><span class="sub">Mon 14 · rain likely this afternoon</span></div>
    <div class="feat in"><small>Next up · in 4 h 50 min</small><b>Pediatrician checkup, Dr. Patel</b><span>${hm(15.5)} · Everyone</span></div>
    <div class="tday">${todayRows()}</div>
    <div class="ch tom"><h2>Tomorrow</h2><span class="sub">Tue 15</span><span class="sp"></span>${wxChip(DAYS[1])}</div>
    <div class="tday">${EV[1].map(e => `<div class="trow" data-w="${e.w}"><span class="et">${e.all ? 'All day' : hm(e.s)}</span><span class="rail-dot"></span><span class="en">${e.t}</span>${av(e.w, 28)}</div>`).join('')}</div></section>
  <section class="card next6"><div class="ch"><h2>Coming up</h2><span class="sub">Wednesday to Sunday</span></div>
    ${DAYS.slice(2).map((d, k) => `<div class="nrow"><div class="nhead"><small>${d.n}</small><b>${d.d}</b>${wxChip(d)}</div><div class="nev">${EV[k + 2].map(e => ev(e)).join('') || '<span class="none">Nothing planned</span>'}</div></div>`).join('')}</section>
  <div class="rail">${tasksCard({ cls: 'grow', backlog: 2 })}${grocCard({ cls: 'fixed' })}</div>
</main>`;

/* ───────── 4. Month first ───────── */
const monthCells = () => {
  const cells = [];
  for (let k = 0; k < 35; k++) { const d = k - 1; cells.push(d < 1 ? { d: 30 + d, out: 1 } : d > 31 ? { d: d - 31, out: 1 } : { d }); }
  return cells.map((c, k) => {
    const evs = c.out ? [] : MONTH_EV[c.d] || [], wk = c.d >= 14 && c.d <= 20 && !c.out ? DAYS[c.d - 14] : null;
    const shown = evs.slice(0, 2), more = evs.length - shown.length;
    return `<div class="mc${c.out ? ' out' : ''}${c.d === 14 && !c.out ? ' today' : ''}"><div class="mn"><b>${c.d}</b>${wk ? `<span class="wxm">${ic(wk.wx, 18)}${wk.hi}°</span>` : ''}</div>
      ${shown.map(([t, w, s]) => `<div class="ev mini" data-w="${w}"><span class="en">${s ? `<em>${short(s)}</em> ` : ''}${t}</span></div>`).join('')}${more > 0 ? `<span class="more">+${more} more</span>` : ''}</div>`;
  }).join('');
};
const o4 = () => `
${top('Week 51', '')}${banner()}
<main class="body" style="grid-template-columns:1fr 540px">
  <section class="card month"><div class="ch"><h2>December 2026</h2><button class="btn sec sm">Today</button><button class="ib sm" aria-label="Previous">${ic('left', 20)}</button><button class="ib sm" aria-label="Next">${ic('right', 20)}</button><span class="sp"></span><span class="seg"><button>Week</button><button class="on">Month</button></span></div>
    <div class="mh">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<span>${d}</span>`).join('')}</div><div class="mg">${monthCells()}</div></section>
  <div class="rail">${nextUp()}${tasksCard({ cls: 'grow', backlog: 0 })}${grocCard({ cls: 'fixed' })}</div>
</main>`;

/* ───────── 5. By person ───────── */
const personEv = { v: [[9, .5, 'Standup, Platform team', true], [10, 1.5, 'Quarterly planning review', false, 'Tue']], n: [[12.5, 1, 'Lunch with Priya'], [18, 1, 'Soccer practice pickup']], e: [[15.5, 1, 'Pediatrician checkup, Dr. Patel'], [19, 2, 'Dinner with the Hendersons', false, 'Wed']] };
const personTasks = { v: [['Pay electricity bill', 'v', 1], ['Pick up dry cleaning', 'vn', 1], ['Renew car registration', 'v'], ['Fix the garage door sensor', 'v']], n: [['Book vet appointment', 'n', 1], ['Pick up dry cleaning', 'vn', 1], ['Order a gift for Grandma', 'n'], ['Schedule HVAC service', 'vn']], e: [['Plan the holiday menu', 'e', 1], ['Sort photos from the summer', 'e'], ['Replace smoke detector batteries', 'e']] };
const lane = w => `
  <section class="card pcard" data-w="${w}"><div class="ph">${av(w, 52)}<div><h2>${NAME[w]}</h2><span>${w === 'e' ? 'The whole household' : `${personTasks[w].filter(t => t[2]).length} tasks today · ${w === 'v' ? 1 : w === 'n' ? 2 : 1} events today`}</span></div></div>
    <h3>Coming up</h3>${(w === 'v' ? [{ s: 9, t: 'Standup, Platform team', day: 'Today', past: 1 }, { s: 10, t: 'Quarterly planning review', day: 'Tue' }, { s: 13, t: 'Call with insurance about claim 48213', day: 'Wed' }, { s: 9.5, t: 'Flight UA 482 to Newark', day: 'Fri' }] : w === 'n' ? [{ s: 12.5, t: 'Lunch with Priya', day: 'Today' }, { s: 18, t: 'Soccer practice pickup', day: 'Today' }, { s: 17.5, t: 'Dentist, cleaning', day: 'Tue' }, { s: 9, t: "Farmers' market", day: 'Sat' }] : [{ s: 15.5, t: 'Pediatrician checkup, Dr. Patel', day: 'Today' }, { s: 19, t: 'Dinner with the Hendersons', day: 'Wed' }, { s: 19.5, t: 'Family movie night', day: 'Fri' }, { s: 10, t: "Brunch at Rosa's", day: 'Sun' }]).map(e => `<div class="pev${e.past ? ' past' : ''}"><span class="pd">${e.day}</span><span class="pt">${hm(e.s)}</span><span class="en">${e.t}</span></div>`).join('')}
    <h3>Tasks</h3>${personTasks[w].map(([t, x, today]) => `<div class="task"><span class="cb"></span><span class="tt">${t}</span>${today ? '<span class="tag">Today</span>' : ''}${x.length > 1 ? avs(x.replace(w, ''), 22) : ''}</div>`).join('')}</section>`;
const o5 = () => `
${top('Week 51 · who is doing what', `<button class="btn sec">${ic('month', 20)}Month</button>`)}${banner()}
<main class="body col">
  <div class="lanes">${['v', 'n', 'e'].map(lane).join('')}</div>
  <div class="lowrow"><section class="card strip"><div class="ch"><h2>The week</h2><span class="sub">Tap a day to open it</span></div><div class="srow">${DAYS.map((d, i) => `<div class="sday${i === 0 ? ' today' : ''}"><small>${d.n}</small><b>${d.d}</b>${wxChip(d)}<div class="dots">${EV[i].map(e => `<i data-w="${e.w}"></i>`).join('')}</div><span>${EV[i].length} event${EV[i].length === 1 ? '' : 's'}</span></div>`).join('')}</div></section>${grocCard({ cls: 'wide', cols: 3, n: 9 })}</div>
</main>`;

/* ───────── page ───────── */
const OPTS = [
  ['1', 'Agenda', 'The week as seven rows. Each day gets the full width, so an event title is never squeezed into a narrow column.', 'Events read like a list: time, full title, who. Tasks and groceries both stay visible all day on the right.', 'You lose the month on the wall; it opens from a button.', o1],
  ['2', 'Timeline', 'The week as a time grid, like Google Calendar. You see how the day is shaped and where it is free.', 'Best for busy, overlapping days. The weather sits in each column header, and tasks and groceries sit side by side as two tall columns.', 'Busier to look at; narrow columns wrap long titles onto three lines.', o2],
  ['3', 'Today first', 'Three zones: today in detail, the next six days, then the lists.', 'The thing you glance at in the morning, what is next and when, gets the most room. A "now" line shows what is behind you.', 'Days beyond tomorrow are lists, not a grid.', o3],
  ['4', 'Month first', 'A paper wall calendar. The whole month, with events written into every day.', 'Feels like the fridge calendar. A tap on a day opens that day in a panel. The lists sit in a tall rail with a "next up" card.', 'Each day fits two events and a "+N more"; a busy day needs a tap.', o4],
  ['5', 'By person', 'The wall is organised by who: a column each for Vishal, Natalia and Everyone, with their next events and their tasks together.', 'Answers "what do I have to do?" for each person. The week is a slim strip below, and groceries sit beside it.', 'The week is less prominent. This changes how the wall works, not just its look.', o5],
];

const css = `
@font-face{font-family:Montserrat;font-weight:400 800;src:url(data:font/woff2;base64,${font('montserrat-400-800.woff2')}) format('woff2')}
@font-face{font-family:'Space Mono';font-weight:400;src:url(data:font/woff2;base64,${font('space-mono-400.woff2')}) format('woff2')}
${tokens}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--background);color:var(--foreground);font-family:var(--font-sans);letter-spacing:var(--body-track)}
.page{max-width:1480px;margin:0 auto;padding:40px 24px 80px}
.page>header h1{font-size:40px;font-weight:800;letter-spacing:-.04em;margin:0 0 10px}
.page>header p{margin:0;max-width:64ch;font-size:18px;line-height:1.5;color:var(--muted-foreground)}
.opt{margin-top:64px}
.opt-h{display:flex;gap:16px;align-items:baseline;margin-bottom:6px}
.opt-h .num{font:700 15px var(--font-mono);color:var(--muted-foreground)}
.opt-h h2{margin:0;font-size:30px;font-weight:800;letter-spacing:-.04em}
.opt>.pitch{margin:0 0 16px;font-size:18px;line-height:1.5;max-width:70ch}
.stage{position:relative;border-radius:18px;overflow:hidden;box-shadow:0 0 0 1px var(--border-strong), var(--shadow-float);background:var(--device)}
.f{width:1920px;height:1080px;transform-origin:0 0;position:absolute;left:0;top:0;background:var(--background);display:flex;flex-direction:column;overflow:hidden}
.notes{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px}
.notes div{background:var(--card);border-radius:16px;padding:16px 20px;font-size:16px;line-height:1.5}
.notes b{display:block;font:700 12px var(--font-mono);text-transform:uppercase;letter-spacing:.08em;color:var(--muted-foreground);margin-bottom:4px}
@media(max-width:720px){.notes{grid-template-columns:1fr}}

/* ── wall kit ── */
.f h1,.f h2,.f h3,.f p{margin:0}
.ic{flex:none}
.top{display:flex;justify-content:space-between;align-items:center;padding:14px 24px 8px;height:72px;flex:none}
.top h1{font-size:28px;font-weight:800;letter-spacing:-.04em;line-height:1.1}.top p{font-size:14px;color:var(--muted-foreground);margin-top:2px}
.topr{display:flex;align-items:center;gap:12px}.clock{font-size:26px;font-weight:800;letter-spacing:-.03em;margin-right:8px}
.btn{display:inline-flex;align-items:center;gap:8px;height:48px;padding:0 22px;border-radius:999px;border:0;font:700 16px var(--font-sans);color:var(--foreground)}
.btn.lum{background:var(--luminary);color:var(--luminary-foreground);box-shadow:0 3px 0 oklch(0.55 0.12 66 / .45)}
.btn.sec{background:var(--secondary);box-shadow:0 3px 0 var(--border-strong)}.btn.sm{height:40px;padding:0 16px;font-size:15px}
.ib{width:48px;height:48px;border-radius:999px;border:0;background:transparent;color:var(--foreground);display:grid;place-items:center}.ib.sm{width:40px;height:40px;background:var(--muted)}
.wx{margin:0 24px 14px;height:84px;border-radius:22px;background:var(--feature);color:var(--on-feature);display:flex;align-items:center;gap:26px;padding:0 22px;flex:none}
.wx-now{display:flex;align-items:center;gap:14px}.wx-now b{font-size:48px;font-weight:800;letter-spacing:-.05em;line-height:1}.wx-now sup{font-size:20px;vertical-align:top}
.wx-now div{display:grid;gap:2px}.wx-now strong{font-size:20px}.wx-now span{font-size:14px;color:var(--on-feature-muted)}
.wx>p{flex:1;font-size:15px;line-height:1.35;color:var(--on-feature)}
.wx-h{display:flex;gap:6px}.wx-h span{display:grid;justify-items:center;gap:1px;width:72px;padding:6px 0;border-radius:14px;font-size:14px}.wx-h span.on{background:var(--feature-3)}
.wx-h small{font:400 11px var(--font-mono);color:var(--on-feature-muted);text-transform:uppercase}.wx-h b{font-weight:800}
.body{flex:1;min-height:0;display:grid;gap:16px;padding:0 24px 24px}
.card{background:var(--card);border-radius:22px;padding:18px 20px;min-width:0;min-height:0;display:flex;flex-direction:column}
.ch{display:flex;align-items:center;gap:12px;margin-bottom:12px;flex:none}.ch h2{font-size:24px;font-weight:800;letter-spacing:-.04em}
.sub{font-size:14px;color:var(--muted-foreground)}.sp{flex:1}
.rail{display:flex;flex-direction:column;gap:16px;min-height:0}.rail.row2{flex-direction:row}
.grow{flex:1 1 0}.fixed{flex:none;height:246px}.narrow{flex:none;width:262px}.nosub .sub{display:none}
/* people */
.av{width:var(--s);height:var(--s);border-radius:50%;display:inline-grid;place-items:center;flex:none;font-weight:800;font-size:calc(var(--s)*.46);line-height:1;color:var(--on-feature);background:var(--feature-2)}
.av[data-w=v]{background:var(--chart-3);color:var(--tone-3-ink)}.av[data-w=n]{background:var(--chart-2);color:var(--tone-2-ink)}.av[data-w=e]{background:var(--tone-1-fill);color:var(--tone-1-ink)}
.avs{display:inline-flex}.avs .av+.av{margin-left:-8px;box-shadow:-2px 0 0 var(--card)}
/* events */
.ev{--pc:var(--border-strong);display:flex;align-items:center;gap:10px;min-width:0;border-radius:12px;padding:9px 12px 9px 14px;background:color-mix(in oklch,var(--pc) 13%,var(--card));box-shadow:inset 5px 0 0 var(--pc)}
.ev[data-w=v],.blk[data-w=v],.trow[data-w=v],.sday i[data-w=v]{--pc:var(--chart-3)}.ev[data-w=n],.blk[data-w=n],.trow[data-w=n],.sday i[data-w=n]{--pc:var(--chart-2)}.ev[data-w=e],.blk[data-w=e],.trow[data-w=e],.sday i[data-w=e]{--pc:var(--border-strong)}
.et{font:400 13px var(--font-mono);color:var(--muted-foreground);white-space:nowrap;flex:none}.en{font-size:17px;font-weight:700;line-height:1.2;flex:1;min-width:0;overflow-wrap:anywhere}
.none{font-size:15px;color:var(--muted-foreground);align-self:center}
.wxc{display:inline-flex;align-items:center;gap:6px;font-size:15px;color:var(--muted-foreground);white-space:nowrap}.wxc b{color:var(--foreground);font-weight:800}.wxc i{font-style:normal}.wxc em{font:400 12px var(--font-mono);font-style:normal}
/* tasks and groceries */
.tbody{display:flex;flex-direction:column;gap:6px;min-height:0;overflow:hidden}
.gh{display:flex;justify-content:space-between;align-items:center;font:700 12px var(--font-mono);text-transform:uppercase;letter-spacing:.08em;color:var(--muted-foreground);padding:6px 2px 2px}
.grp.hot .gh{color:var(--foreground)}.gh span{background:var(--muted);border-radius:999px;padding:1px 9px}
.task{display:flex;align-items:center;gap:12px;min-height:46px;padding:6px 2px;border-bottom:1px solid var(--border)}.tt{flex:1;font-size:18px;font-weight:600;line-height:1.25;overflow-wrap:anywhere}
.cb{width:28px;height:28px;border-radius:50%;border:2.5px solid var(--control-edge);flex:none;display:inline-grid;place-items:center;color:var(--primary-foreground)}.cb.on{background:var(--primary);border-color:var(--primary)}
.more{font:400 13px var(--font-mono);color:var(--muted-foreground);padding:6px 2px}
.tag{font:700 11px var(--font-mono);text-transform:uppercase;letter-spacing:.06em;background:var(--secondary);border-radius:999px;padding:3px 9px}
.whos{display:flex;gap:6px}
.gbody{display:grid;grid-template-columns:repeat(var(--cols),1fr);gap:4px 14px;align-content:start;min-height:0;overflow:hidden}
.gi.more{font:400 14px var(--font-mono);color:var(--muted-foreground);border-bottom:0}.gi{display:flex;align-items:center;gap:10px;min-height:46px;font-size:18px;font-weight:600;border-bottom:1px solid var(--border)}
.feat{background:var(--feature);color:var(--on-feature);border-radius:18px;padding:16px 20px;display:grid;gap:3px;flex:none}.feat small{font:400 12px var(--font-mono);text-transform:uppercase;letter-spacing:.06em;color:var(--on-feature-muted)}.feat b{font-size:22px;font-weight:800;letter-spacing:-.03em;line-height:1.2}.feat span{font-size:15px;color:var(--on-feature-muted)}
.feat.in{margin-bottom:10px}
/* 1 agenda */
.agenda .rows{flex:1;display:grid;grid-template-rows:1.3fr repeat(6,1fr);gap:8px;min-height:0}
.arow{display:grid;grid-template-columns:200px 1fr;gap:16px;align-items:center;min-height:0;padding:8px 10px;border-radius:16px;background:var(--background)}.arow.today{background:color-mix(in oklch,var(--chart-1) 55%,var(--card));box-shadow:inset 0 0 0 2px var(--border-strong)}
.ahead{display:grid;grid-template-columns:auto 1fr;grid-template-areas:'s s' 'd w';align-items:end;column-gap:12px;row-gap:2px}.ahead small{grid-area:s;font:400 12px var(--font-mono);text-transform:uppercase;letter-spacing:.08em;color:var(--muted-foreground)}.ahead b{grid-area:d;font-size:38px;font-weight:800;letter-spacing:-.05em;line-height:1}.ahead .wxc{grid-area:w;flex-wrap:wrap;gap:4px 6px;padding-bottom:2px}.ahead .wxc em{display:none}
.aev{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-items:stretch}.arow.today .aev{grid-template-columns:repeat(4,1fr)}.aev .ev{align-items:flex-start;flex-wrap:wrap;gap:3px 8px}.aev .et{flex-basis:100%}
/* 2 timeline */
.tl{padding:12px 14px 14px}.gut{width:62px;flex:none;font:400 12px var(--font-mono);color:var(--muted-foreground)}
.tl-head,.tl-all{display:flex;flex:none}.th{flex:1;min-width:0;padding:4px 8px 10px;display:grid;gap:3px;border-left:1px solid var(--border)}.th b{font-size:20px;font-weight:800;letter-spacing:-.03em}.th.today b{color:var(--primary)}.th .wxc{font-size:13px;gap:4px}.th .wxc em{display:none}
.th.today{background:color-mix(in oklch,var(--chart-1) 55%,var(--card));border-radius:12px 12px 0 0}
.tl-all{border-bottom:1px solid var(--border);padding-bottom:6px}.tl-all .gut{align-self:center}.tc{flex:1;min-width:0;padding:0 4px;display:grid;gap:3px;min-height:36px}.ev.chip{padding:5px 8px 5px 12px;border-radius:8px}.ev.chip .en{font-size:13px}
.tl-grid{flex:1;display:flex;position:relative;overflow:hidden;min-height:0}.hrs{position:relative}.hrs span{position:absolute;right:8px;transform:translateY(-6px);font-size:11px}
.tcol{flex:1;position:relative;border-left:1px solid var(--border);min-width:0;background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(var(--H) - 1px),var(--border) calc(var(--H) - 1px),var(--border) var(--H))}.tcol.today{background-color:color-mix(in oklch,var(--chart-1) 30%,var(--card))}
.blk{--pc:var(--chart-3);position:absolute;left:3px;right:3px;border-radius:9px;padding:5px 8px;overflow:hidden;background:color-mix(in oklch,var(--pc) 16%,var(--card));box-shadow:inset 4px 0 0 var(--pc);display:grid;align-content:start;gap:1px}.blk small{font:400 11px var(--font-mono);color:var(--muted-foreground)}.blk span{font-size:14px;font-weight:700;line-height:1.2}.blk.past{opacity:.5}
.now{position:absolute;left:0;right:0;height:2px;background:var(--ember)}.now i{position:absolute;left:-5px;top:-4px;width:10px;height:10px;border-radius:50%;background:var(--ember)}
.row2 .grow{min-width:0}.row2 .tt{font-size:17px}
.narrow .gi{font-size:17px}
/* 3 today first */
.todaycard .tday{display:grid;gap:8px;align-content:start}.trow{--pc:var(--border-strong);display:flex;align-items:center;gap:12px;padding:12px 12px 12px 14px;border-radius:14px;background:var(--background)}.trow .en{font-size:18px}.trow .et{width:74px}.trow.past{opacity:.5}.trow.nx{background:color-mix(in oklch,var(--pc) 15%,var(--card));box-shadow:inset 0 0 0 2px var(--border-strong)}.rail-dot{width:10px;height:10px;border-radius:50%;background:var(--pc);flex:none}
.nowmark{display:flex;align-items:center;gap:8px;color:var(--ember-ink);font:700 12px var(--font-mono);text-transform:uppercase;letter-spacing:.06em}.nowmark i{flex:1;height:2px;background:var(--ember);order:2}.ch.tom{margin:18px 0 10px}.tday .trow.nx+.trow{}
.nowline{margin-top:auto;border-top:2px solid var(--ember);padding-top:6px;font:700 12px var(--font-mono);color:var(--ember-ink);text-transform:uppercase;letter-spacing:.06em}
.next6{overflow:hidden}.nrow{display:grid;grid-template-columns:150px 1fr;gap:14px;padding:10px 0;border-bottom:1px solid var(--border);align-items:start;flex:1}.nrow:last-child{border-bottom:0}.nhead{display:grid;grid-template-columns:auto 1fr;grid-template-areas:'s s' 'd w';align-items:end;column-gap:10px}.nhead small{grid-area:s;font:400 12px var(--font-mono);text-transform:uppercase;letter-spacing:.08em;color:var(--muted-foreground)}.nhead b{grid-area:d;font-size:34px;font-weight:800;letter-spacing:-.05em;line-height:1}.nhead .wxc{grid-area:w;flex-wrap:wrap;font-size:13px}.nhead .wxc em{display:none}
.nev{display:grid;gap:6px}.nev .ev{align-items:flex-start;flex-wrap:wrap;gap:2px 10px;padding:7px 12px 7px 14px}.nev .en{font-size:16px}
/* 4 month */
.month{padding:14px 16px}.month .ch{margin-bottom:8px}.seg{display:inline-flex;background:var(--muted);border-radius:999px;padding:4px}.seg button{border:0;background:transparent;font:700 15px var(--font-sans);padding:9px 20px;border-radius:999px;color:var(--muted-foreground)}.seg .on{background:var(--primary);color:var(--primary-foreground)}
.mh{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-bottom:6px;flex:none}.mh span{font:400 12px var(--font-mono);text-transform:uppercase;letter-spacing:.08em;color:var(--muted-foreground);padding:0 8px}
.mg{flex:1;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-template-rows:repeat(5,minmax(0,1fr));gap:5px;min-height:0}
.mc{background:var(--background);border-radius:14px;padding:6px 7px;display:flex;flex-direction:column;gap:3px;min-height:0;min-width:0;overflow:hidden}.mc.out{opacity:.45}.mc.today{background:color-mix(in oklch,var(--chart-1) 55%,var(--card));box-shadow:inset 0 0 0 2px var(--primary)}
.mn{display:flex;justify-content:space-between;align-items:center}.mn b{font-size:18px;line-height:1.1;font-weight:800;letter-spacing:-.03em}.wxm{display:inline-flex;align-items:center;gap:3px;font-size:13px;font-weight:700;color:var(--muted-foreground)}
.ev.mini{padding:3px 6px 3px 10px;border-radius:8px;box-shadow:inset 4px 0 0 var(--pc);align-items:flex-start}.ev.mini .en{font-size:12.5px;font-weight:700;line-height:1.17}.ev.mini em{font:400 11px var(--font-mono);font-style:normal;color:var(--muted-foreground)}
.mc .more{padding:0 2px}
/* 5 by person */
.body.col{display:flex;flex-direction:column}.lanes{flex:1;display:grid;grid-template-columns:repeat(3,1fr);gap:16px;min-height:0}
.pcard{padding:18px 22px;overflow:hidden}.ph{display:flex;align-items:center;gap:14px;margin-bottom:10px}.ph h2{font-size:28px;font-weight:800;letter-spacing:-.04em}.ph span{font-size:14px;color:var(--muted-foreground)}
.pcard h3{font:700 12px var(--font-mono);text-transform:uppercase;letter-spacing:.08em;color:var(--muted-foreground);margin:10px 0 4px}
.pev{display:flex;align-items:baseline;gap:12px;padding:7px 0;border-bottom:1px solid var(--border)}.pev.past{opacity:.5}.pd{font:700 12px var(--font-mono);width:44px;text-transform:uppercase;color:var(--primary)}.pt{font:400 13px var(--font-mono);color:var(--muted-foreground);width:68px;flex:none}.pev .en{font-size:17px}
.pcard .task{min-height:44px}.pcard .tt{font-size:17px}
.lowrow{display:grid;grid-template-columns:1fr 600px;gap:16px;height:246px;margin-top:16px;flex:none}
.strip{padding:16px 18px}.srow{flex:1;display:grid;grid-template-columns:repeat(7,1fr);gap:8px;min-height:0}
.sday{background:var(--background);border-radius:14px;padding:10px;display:grid;align-content:start;gap:4px}.sday.today{background:color-mix(in oklch,var(--chart-1) 55%,var(--card));box-shadow:inset 0 0 0 2px var(--primary)}.sday small{font:400 12px var(--font-mono);text-transform:uppercase;letter-spacing:.08em;color:var(--muted-foreground)}.sday b{font-size:30px;font-weight:800;letter-spacing:-.05em;line-height:1}.sday .wxc{font-size:13px;gap:4px;flex-wrap:wrap}.sday .wxc em{display:none}.sday>span{font-size:13px;color:var(--muted-foreground)}
.dots{display:flex;gap:5px;flex-wrap:wrap;padding:4px 0}.sday i{--pc:var(--border-strong);width:12px;height:12px;border-radius:50%;background:var(--pc)}
.wide .gi{font-size:17px}
`;

const frames = OPTS.map(([n, name, pitch, good, trade, fn]) => `
<article class="opt"><div class="opt-h"><span class="num">OPTION ${n}</span><h2>${name}</h2></div><p class="pitch">${pitch}</p>
  <div class="stage" data-stage><div class="f">${fn()}</div></div>
  <div class="notes"><div><b>Good for</b>${good}</div><div><b>Trade-off</b>${trade}</div></div></article>`).join('');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Wall layouts, round two</title><style>${css}</style></head>
<body><div class="page"><header><h1>Wall layouts, round two</h1><p>Five ways to lay out the same 1920 by 1080 wall, with the real Homeboard colours and sample data. Today is Monday 14 December at 10:40 AM. Long titles are left long on purpose, because cutting them off is what went wrong. In every option the tasks and groceries are tall and visible without switching tabs.</p></header>${frames}</div>
<script>
function fit(){document.querySelectorAll('[data-stage]').forEach(function(s){var k=s.clientWidth/1920;s.style.height=(1080*k)+'px';s.firstElementChild.style.transform='scale('+k+')'})}
addEventListener('resize',fit);fit();document.fonts&&document.fonts.ready.then(fit);
</script></body></html>`;

writeFileSync(path.join(root, 'vdesign/layouts.html'), html);
console.log('vdesign/layouts.html', Math.round(html.length / 1024) + ' KB');
