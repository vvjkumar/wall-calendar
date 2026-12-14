#!/usr/bin/env node
// Builds the three Homeboard design options into single HTML files in vdesign/.
//   node vdesign/src/build.mjs            (uses ~/.claude/skills/vdesign, or VDESIGN_SKILL=<dir>)
// Each option is the vdesign sample template with the desktop surface filled; the bundler inlines the kit.
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '..');
const skill = process.env.VDESIGN_SKILL || path.join(homedir(), '.claude/skills/vdesign');
const tpl = path.join(skill, 'assets/sample-template');
const work = path.join(out, '.build');
const css = readFileSync(path.join(here, 'wall.css'), 'utf8');
const js = readFileSync(path.join(here, 'wall.js'), 'utf8');

/* One widget card: size in grid steps, title, optional sub-line and header controls, then the body */
const w = ({ cs = 4, rs = 3, title, sub = '', head = '', body, cls = '', tag = 'section' }) => `
  <${tag} class="card wl-w ${cls}" style="--cs:${cs};--rs:${rs}">
    ${title || head ? `<div class="wl-h">${title.trim() ? `<div><h2 class="h3">${title}</h2>${sub ? `<p class="small muted">${sub}</p>` : ''}</div>` : ''}${head}</div>` : ''}
    ${body}
  </${tag}>`;

const whos = `<div class="wl-whos" role="group" aria-label="Filter by person">${['v', 'm', 'a'].map(p => `<button type="button" data-who="${p}" aria-pressed="false" aria-label="${{ v: 'Vishal', m: 'Maya', a: 'Arjun' }[p]}"><span class="wl-av" data-p="${p}">${p.toUpperCase()}</span></button>`).join('')}</div>`;
const monthNav = `<div class="row" style="gap:4px"><button class="icon-btn" type="button" data-mnav="-1" aria-label="Previous month"><i class="ri-arrow-left-s-line" aria-hidden="true"></i></button><button class="icon-btn" type="button" data-mnav="1" aria-label="Next month"><i class="ri-arrow-right-s-line" aria-hidden="true"></i></button></div>`;

const month = (o = {}) => w({ title: '<span data-wl-mtitle>December 2026</span>', head: monthNav, body: '<div data-wl="month" data-variant="big"></div>', ...o });
const miniMonth = (o = {}) => w({ title: '<span data-wl-mtitle>December 2026</span>', body: '<div data-wl="month" data-variant="mini"></div>', ...o });
const agenda = (o = {}) => w({ title: 'This week', sub: 'Monday 14 to Sunday 20 December', body: '<div data-wl="agenda" data-variant="list"></div>', ...o });
const forecast = (o = {}) => w({ title: 'The week ahead', sub: 'Highs, lows and chance of rain', body: '<div data-wl="forecast"></div>', ...o });
const tasks = (o = {}) => w({ title: 'Tasks', sub: 'Tick to finish, or move it to another list', head: whos, body: '<div class="wl-tabs" role="group" aria-label="Task list"></div><div data-wl="tasks" data-variant="tabs"></div>', ...o });
const groceries = (o = {}) => w({
  title: 'Groceries', head: '<span class="badge" data-wl-gcount>9 to get</span>',
  body: `<div class="wl-add"><input class="input" placeholder="Add an item and press Enter" aria-label="Add a grocery item"><button class="btn secondary icon" type="button" data-wl-gadd aria-label="Add item" style="width:46px;height:46px"><i class="ri-add-line" aria-hidden="true"></i></button></div>
    <div data-wl="groceries" data-variant="${o.variant || 'list'}"></div>
    <div class="row between" style="margin-top:10px;flex:none"><span class="small muted">Shared with everyone in the household</span><button class="btn ghost sm" type="button" data-wl-clear>Clear ticked</button></div>`, ...o,
});

/* The home view's top bar actions: edit layout, and the one luminary, Quick add */
const actions = `
  <div class="vp-view-actions" data-vp-actions>
    <button class="btn ghost sm" type="button" data-wl-reset hidden><i class="ri-restart-line" aria-hidden="true"></i><span>Reset</span></button>
    <button class="btn secondary sm" type="button" data-wl-edit><i class="ri-layout-grid-line" aria-hidden="true"></i><span>Edit layout</span></button>
    <button class="btn luminary sm" type="button" data-opens="#wl-quick"><i class="ri-add-line" aria-hidden="true"></i><span>Quick add</span></button>
  </div>`;

const quick = `
<div class="dialog" id="wl-quick" aria-labelledby="wl-quick-t">
  <div class="dialog-head"><div><h3 class="h3" id="wl-quick-t">Quick add</h3><p class="muted small">Goes straight onto the wall.</p></div><button class="icon-btn sm" data-close aria-label="Close"><i class="ri-close-line" aria-hidden="true"></i></button></div>
  <div class="wl-kind" role="group" aria-label="What to add"><button class="chip" type="button" data-kind="task" aria-pressed="true"><i class="ri-checkbox-circle-line" aria-hidden="true"></i>Task</button><button class="chip" type="button" data-kind="grocery" aria-pressed="false"><i class="ri-shopping-basket-2-line" aria-hidden="true"></i>Grocery</button></div>
  <label class="field"><span class="label">Item</span><input class="input" placeholder="What needs doing?" autofocus></label>
  <div class="wl-who" role="group" aria-label="Assign to">${['v', 'm', 'a', 'e'].map(p => `<button class="chip" type="button" data-who="${p}" aria-pressed="false"><span class="wl-av" data-p="${p}">${p === 'e' ? '<i class="ri-home-heart-line" aria-hidden="true"></i>' : { v: 'V', m: 'M', a: 'A' }[p]}</span>${{ v: 'Vishal', m: 'Maya', a: 'Arjun', e: 'Everyone' }[p]}</button>`).join('')}</div>
  <div class="dialog-foot"><button class="btn ghost" data-close>Cancel</button><button class="btn primary" type="button" data-wl-submit>Add</button></div>
</div>`;

const home = (body, sub) => `
<section class="vp-view" data-vp-view-panel="home" data-vp-label="Home" data-vp-icon="ri-home-5-line" data-vp-title="Monday 14 December" data-vp-sub="${sub}" data-vp-default>
  ${actions}
  <div class="wl-board">${body}
  </div>
</section>
${quick}`;

const lines = (arr) => arr.join('');
const setupInner = (btnAttr) => `
  <div class="wl-setup">
    <div class="card feature pad-lg">
      <div><span class="eyebrow">Step 1 of 4</span><h2 class="h2" style="margin-top:4px">Sign in with Google</h2><p class="lede" style="margin-top:6px;max-width:560px">Homeboard reads your calendars and keeps your tasks and groceries in sync across every screen in the house.</p></div>
      <button class="btn primary lg" type="button" ${btnAttr}><i class="ri-google-fill" aria-hidden="true"></i>Continue with Google</button>
    </div>
    <section class="card pad-lg">
      <div><span class="eyebrow">Step 2</span><h2 class="h3" style="margin-top:2px">Who lives here</h2></div>
      <div class="stack" data-wl-people style="gap:8px">
        ${[['v', 'Vishal', 'Owner, signed in'], ['m', 'Maya', 'Adult'], ['a', 'Arjun', 'Child, sees tasks and groceries only']].map(([p, n, r]) => `<div class="wl-line"><span class="wl-av lg" data-p="${p}">${n[0]}</span><div class="grow"><b>${n}</b><small>${r}</small></div>${p === 'v' ? '' : `<button class="icon-btn sm" type="button" data-wl-remove aria-label="Remove ${n}"><i class="ri-close-line" aria-hidden="true"></i></button>`}</div>`).join('')}
      </div>
      <label class="field"><span class="label">Add a person</span><input class="input" data-wl-addperson placeholder="Type a name and press Enter"></label>
    </section>
    <section class="card pad-lg">
      <div><span class="eyebrow">Step 3</span><h2 class="h3" style="margin-top:2px">Calendars to show</h2></div>
      <div class="stack" style="gap:8px">
        ${[['v', 'Vishal', 'Personal and work', true], ['m', 'Maya', 'Personal', true], ['a', 'Arjun', 'School and activities', true], ['e', 'Family', 'Shared with everyone', true], ['e', 'US holidays', 'Public holidays', false]].map(([p, n, d, on]) => `<div class="wl-line" data-p="${p}"><span class="wl-key"></span><div class="grow"><b>${n}</b><small>${d}</small></div><label class="switch"><input type="checkbox" ${on ? 'checked' : ''} aria-label="Show ${n} calendar"><span class="track"></span></label></div>`).join('')}
      </div>
    </section>
    <section class="card pad-lg">
      <div><span class="eyebrow">Step 4</span><h2 class="h3" style="margin-top:2px">Weather and units</h2></div>
      <div class="wl-line"><i class="ri-map-pin-line" aria-hidden="true"></i><div class="grow"><b>Use this screen's location</b><small>Forecast follows the wall, not a phone</small></div><label class="switch"><input type="checkbox" checked aria-label="Use this screen's location"><span class="track"></span></label></div>
      <div class="row between"><b>Temperature</b><div class="seg" data-seg aria-label="Temperature unit"><button data-value="f" aria-selected="true">&deg;F</button><button data-value="c">&deg;C</button></div></div>
      <div class="row between"><b>Clock</b><div class="seg" data-seg aria-label="Clock"><button data-value="12" aria-selected="true">12 hour</button><button data-value="24">24 hour</button></div></div>
    </section>
    <section class="card pad-lg">
      <div><span class="eyebrow">Optional</span><h2 class="h3" style="margin-top:2px">Connected services</h2></div>
      <div class="stack" style="gap:8px">
        <div class="wl-line"><i class="ri-google-fill" aria-hidden="true"></i><div class="grow"><b>Google Calendar</b><small>4 calendars syncing</small></div><span class="badge pos"><i class="ri-check-line" aria-hidden="true"></i>Connected</span></div>
        <div class="wl-line"><i class="ri-charging-pile-2-line" aria-hidden="true"></i><div class="grow"><b>Tesla</b><small>Charge level, last charge and Powerwall, through Tesla's Fleet API</small></div><button class="btn secondary sm" type="button" data-vp-toast="Tesla sign-in is the next step" data-vp-toast-desc="Charging and Powerwall data appear on the wall once you connect." data-vp-toast-icon="ri-charging-pile-2-line">Connect</button></div>
      </div>
    </section>
  </div>`;
const setup = `
<section class="vp-view" data-vp-view-panel="setup" data-vp-label="Setup" data-vp-icon="ri-settings-3-line" data-vp-title="Set up your wall" data-vp-sub="Sign in, add the household, choose calendars">${setupInner('data-vp-done="Signed in with Google" data-vp-toast-desc="Calendars are ready to choose."')}
</section>`;
const setupDialog = `
<div class="dialog wide wl-setup-dlg" id="wl-setup" aria-labelledby="wl-setup-t">
  <div class="dialog-head"><div><h3 class="h3" id="wl-setup-t">Set up your wall</h3><p class="muted small">Sign in, add the household, choose calendars.</p></div><button class="icon-btn sm" data-close aria-label="Close"><i class="ri-close-line" aria-hidden="true"></i></button></div>
  ${setupInner('data-vp-toast="Signed in with Google" data-vp-toast-desc="Calendars are ready to choose." data-vp-toast-icon="ri-google-fill"')}
  <div class="dialog-foot"><button class="btn ghost" data-close>Done</button></div>
</div>`;

/* ───────── Full-screen helpers (no sidebar) ───────── */
const actionsFull = `
  <div class="vp-view-actions" data-vp-actions>
    <button class="icon-btn" type="button" data-opens="#wl-setup" aria-label="Set up the wall"><i class="ri-settings-3-line" aria-hidden="true"></i></button>
    <button class="btn luminary sm" type="button" data-opens="#wl-quick"><i class="ri-add-line" aria-hidden="true"></i><span>Quick add</span></button>
  </div>`;
const homeFull = (body) => `
<section class="vp-view" data-vp-view-panel="home" data-vp-label="Home" data-vp-icon="ri-home-5-line" data-vp-title="Monday 14 December" data-vp-sub="Week 51" data-vp-default>
  ${actionsFull}
  <div class="wl-board">${body}
  </div>
</section>
${quick}
${setupDialog}`;

/* Tasks and groceries in one widget: two tabs, one shared body */
const combo = (o = {}) => w({
  head: `<div class="wl-pill2" role="tablist" aria-label="List"><button class="chip" type="button" data-panel="tasks" aria-pressed="true"><i class="ri-checkbox-circle-line" aria-hidden="true"></i>Tasks <b data-wl-tcount>3</b></button><button class="chip" type="button" data-panel="groceries" aria-pressed="false"><i class="ri-shopping-basket-2-line" aria-hidden="true"></i>Groceries <b data-wl-gcount data-n>8</b></button></div>${whos}`,
  title: '',
  body: `<div data-panelbody="tasks"><div class="wl-tabs" role="group" aria-label="Task list"></div><div data-wl="tasks" data-variant="tabs"></div></div>
    <div data-panelbody="groceries" hidden>
      <div class="wl-add"><input class="input" placeholder="Add an item and press Enter" aria-label="Add a grocery item"><button class="btn secondary icon" type="button" data-wl-gadd aria-label="Add item" style="width:46px;height:46px"><i class="ri-add-line" aria-hidden="true"></i></button></div>
      <div data-wl="groceries" data-variant="list"></div>
      <div class="row between" style="margin-top:10px;flex:none"><span class="small muted">Shared with everyone in the household</span><button class="btn ghost sm" type="button" data-wl-clear>Clear ticked</button></div>
    </div>`, ...o,
});

/* ───────── The options ───────── */
const OPTIONS = [
  {
    id: 'a-bento', opt: 'bento', palette: 'sage', name: 'Option A, Bento', sub: 'Week 51 · Sunny, 46°F',
    desktop: home(
      w({ cs: 4, rs: 3, cls: 'feature', body: '<div data-wl="weather" data-variant="full"></div>' })
      + month() + agenda() + forecast()
      + groceries() + tasks(), 'Week 51 · Sunny, 46°F'),
  },
  {
    id: 'b-today', opt: 'today', palette: 'canyon', name: 'Option B, Today', sub: 'Week 51 · Sunny, 46°F',
    desktop: home(
      w({ cs: 12, rs: 2, cls: 'feature', body: '<div data-wl="weather" data-variant="hero"></div>' })
      + w({ cs: 4, rs: 4, title: 'Today', sub: 'Monday 14 December', body: '<div data-wl="agenda" data-variant="today"></div>' })
      + w({ cs: 8, rs: 2, title: 'Today, by person', sub: 'Everyone’s tasks for today. Tick to finish.', head: '<button class="btn ghost sm" type="button" data-opens="#wl-quick"><i class="ri-add-line" aria-hidden="true"></i>Add task</button>', body: '<div data-wl="tasks" data-variant="people"></div>' })
      + groceries({ cs: 5, rs: 2, variant: 'cols' })
      + w({ cs: 3, rs: 2, title: 'Car and home', body: '<div data-wl="car"></div>' }), 'Week 51 · Sunny, 46°F'),
  },
  {
    id: 'c-week', opt: 'week', palette: 'tidewater', name: 'Option C, Week', sub: 'Week 51 · Sunny, 46°F',
    desktop: home(
      w({ cs: 9, rs: 1, cls: 'feature wl-barw', body: '<div data-wl="weather" data-variant="bar"></div>' })
      + miniMonth({ cs: 3, rs: 2 })
      + w({ cs: 9, rs: 5, title: 'The week', sub: 'Monday 14 to Sunday 20 December, with the weather for each day', body: '<div data-wl="agenda" data-variant="columns"></div>' })
      + tasks({ cs: 3, rs: 2 }) + groceries({ cs: 3, rs: 2 }), 'Week 51 · Sunny, 46°F'),
  },
  {
    id: 'c2-rail', opt: 'rail', palette: 'tidewater', name: 'Option C2, Week with a rail', full: true,
    desktop: homeFull(
      w({ cs: 9, rs: 1, cls: 'feature wl-barw', body: '<div data-wl="weather" data-variant="bar"></div>' })
      + miniMonth({ cs: 3, rs: 2 })
      + w({ cs: 9, rs: 5, title: 'This week', sub: 'Monday 14 to Sunday 20 December', body: '<div data-wl="agenda" data-variant="columns2"></div>' })
      + combo({ cs: 3, rs: 4 })),
  },
  {
    id: 'c3-strip', opt: 'strip', palette: 'tidewater', name: 'Option C3, Week with a strip', full: true,
    desktop: homeFull(
      w({ cs: 12, rs: 1, cls: 'feature wl-barw', body: '<div data-wl="weather" data-variant="bar"></div>' })
      + w({ cs: 12, rs: 3, title: 'This week', sub: 'Monday 14 to Sunday 20 December', body: '<div data-wl="agenda" data-variant="columns2"></div>' })
      + combo({ cs: 8, rs: 2 })
      + miniMonth({ cs: 4, rs: 2 })),
  },
];

rmSync(work, { recursive: true, force: true });
for (const o of OPTIONS) {
  const dir = path.join(work, o.id);
  mkdirSync(dir, { recursive: true });
  for (const f of ['index.html', 'app.css', 'app.js']) cpSync(path.join(tpl, f), path.join(dir, f));
  cpSync(path.join(skill, 'assets/patterns/patterns.css'), path.join(dir, 'patterns.css'));
  cpSync(path.join(skill, 'assets/kit'), path.join(dir, 'kit'), { recursive: true });
  cpSync(path.join(skill, 'assets/vendor'), path.join(dir, 'vendor'), { recursive: true });
  let html = readFileSync(path.join(dir, 'index.html'), 'utf8');
  html = html
    .replace(/<main data-surface="landing">[\s\S]*?<\/main>/, '')
    .replace(/<main data-surface="mobile" hidden>[\s\S]*?<\/main>\n/, '')
    .replace('<main data-surface="web" hidden>', '<main data-surface="web">')
    .replace(o.full ? '<div class="window">' : '\u0000', '<div class="window no-side">')
    .replace(o.full ? /<aside class="window-side">[\s\S]*?<\/aside>\n/ : /\u0000/, '')
    .replace(/<title data-fill="app-name">Fieldnote<\/title>/, `<title>Homeboard, ${o.name}</title>`)
    .replace('<body data-title="Fieldnote">', `<body data-title="Homeboard" data-opt="${o.opt}"${o.full ? ' data-full data-dock="off"' : ''}>`)
    .replace(/<span data-fill="app-name">Fieldnote<\/span>/, 'Homeboard')
    .replace(/<div class="vp-user" data-fill="user">[\s\S]*?<\/div>\n/, '<div class="vp-user"><span class="wl-av" data-p="v" aria-hidden="true">V</span><span class="grow"><b>Vishal</b><span class="muted small">3 people at home</span></span></div>\n')
    .replace('<!-- vd:head -->', () => `<!-- vd:head -->\n<script>VPalette.apply('${o.palette}', { animate: false, persist: false })</script>`)
    .replace('/* vd:css */', () => `/* vd:css */\n${css}`)
    .replace('<!-- vd:desktop -->', () => `<!-- vd:desktop -->\n${o.desktop}${o.full ? '' : '\n' + setup}`)
    .replace('/* vd:js */', () => `/* vd:js */\n${js}`);
  writeFileSync(path.join(dir, 'index.html'), html);
  execFileSync('node', [path.join(skill, 'scripts/bundle-sample.mjs'), dir, '--out', path.join(out, `option-${o.id}.html`)], { stdio: 'inherit' });
}
console.log('built', OPTIONS.map(o => `option-${o.id}.html`).join(', '));
