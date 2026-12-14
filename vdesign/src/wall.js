/* Homeboard widgets for the wall display. Each [data-wl="<kind>"] element is a widget body; data-variant picks its form.
   State lives in memory: checking a task, adding a grocery or resizing a widget all work in the sample. */
(() => {
  const V = window.V; if (!V) return;
  const { $, $$ } = V;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ───────── Household and data ───────── */
  const P = { v: 'Vishal', m: 'Maya', a: 'Arjun', e: 'Everyone' };
  const av = (w, cls = '') => `<span class="wl-av ${cls}" data-p="${w}" role="img" aria-label="${P[w]}">${w === 'e' ? '<i class="ri-home-heart-line" aria-hidden="true"></i>' : P[w][0]}</span>`;

  const TODAY = new Date(2026, 11, 14);
  const NOW = { h: 10, m: 42 };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const t12 = t => { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

  const EVENTS = [
    ['2026-12-02', '19:00', 'Book club', 'm'], ['2026-12-05', '10:00', 'Christmas tree lot', 'e'], ['2026-12-09', '18:30', 'Team dinner', 'v'], ['2026-12-11', '18:00', 'School play', 'a'],
    ['2026-12-14', '08:15', 'School drop-off', 'm'], ['2026-12-14', '11:30', 'Product review', 'v'], ['2026-12-14', '13:00', 'Lunch with Priya', 'm'],
    ['2026-12-14', '15:30', 'Dentist', 'a'], ['2026-12-14', '17:30', 'Soccer practice', 'a'], ['2026-12-14', '19:00', 'Pasta night', 'e'],
    ['2026-12-15', '09:00', 'Offsite planning', 'v'], ['2026-12-15', '18:00', 'Dinner with the Okafors', 'e'],
    ['2026-12-16', '16:00', 'Piano lesson', 'a'], ['2026-12-16', '18:30', 'Parent-teacher call', 'm'],
    ['2026-12-17', '07:30', 'Bins and recycling out', 'e'], ['2026-12-17', '18:30', 'Winter concert', 'a'],
    ['2026-12-18', '10:00', 'Car service', 'v'], ['2026-12-18', '19:00', 'Movie night', 'e'],
    ['2026-12-19', '09:00', 'Farmers market', 'e'], ['2026-12-19', '14:00', 'Noah’s birthday party', 'a'],
    ['2026-12-20', '11:00', 'Brunch with grandparents', 'e'],
    ['2026-12-22', '06:30', 'Flights to Denver', 'e'], ['2026-12-24', '17:00', 'Christmas Eve dinner', 'e'], ['2026-12-25', '09:00', 'Christmas morning', 'e'], ['2026-12-31', '20:00', 'New Year’s Eve', 'e'],
  ].map(([d, t, title, who]) => ({ d, t, title, who }));
  const evOn = d => EVENTS.filter(e => e.d === d).sort((a, b) => a.t.localeCompare(b.t));

  const SKY = { sun: 'ri-sun-line', part: 'ri-sun-cloudy-line', cloud: 'ri-cloudy-line', rain: 'ri-rainy-line', night: 'ri-moon-clear-line', ncloud: 'ri-moon-cloudy-line' };
  const WEEK = [['sun', 52, 38, 0], ['part', 49, 37, 10], ['rain', 45, 34, 70], ['rain', 43, 33, 60], ['cloud', 47, 35, 20], ['sun', 51, 38, 0], ['sun', 54, 40, 0]];
  const HOURS = [['Now', 'sun', 46], ['1 PM', 'part', 52], ['4 PM', 'cloud', 50], ['7 PM', 'night', 44], ['10 PM', 'night', 40]];
  const dayOf = i => addDays(TODAY, i);

  const TASKS = [
    { t: 'Call the pediatrician about flu shots', who: 'm', tag: 'today' }, { t: 'Send offsite expenses', who: 'v', tag: 'today' },
    { t: 'Practise piano for 20 minutes', who: 'a', tag: 'today' }, { t: 'Water the plants', who: 'e', tag: 'today', done: true },
    { t: 'Replace the hallway bulb', who: 'v', tag: 'week' }, { t: 'Book holiday flights', who: 'm', tag: 'week' },
    { t: 'Science project poster', who: 'a', tag: 'week' }, { t: 'Wrap Noah’s present', who: 'm', tag: 'week' },
    { t: 'Sort the garage shelves', who: 'e', tag: 'backlog' }, { t: 'Renew car registration', who: 'v', tag: 'backlog' },
    { t: 'Fix the back gate latch', who: 'v', tag: 'backlog' }, { t: 'Order a new bike helmet', who: 'a', tag: 'backlog' },
    { t: 'Update the family photo album', who: 'm', tag: 'backlog' },
  ].map((x, i) => ({ id: i, ...x }));
  let taskId = TASKS.length;
  const GROC = [
    { n: 'Oat milk', q: '2' }, { n: 'Eggs', q: '12', done: true }, { n: 'Sourdough loaf' }, { n: 'Bananas', q: '6' }, { n: 'Baby spinach' },
    { n: 'Greek yogurt', q: '1 kg' }, { n: 'Chicken thighs', q: '1 kg' }, { n: 'Olive oil' }, { n: 'Clementines', q: '8' },
  ].map((x, i) => ({ id: i, ...x }));
  let grocId = GROC.length;
  const TAGS = { today: 'Today', week: 'This week', backlog: 'Backlog' };

  const widgets = (kind) => $$(`[data-wl="${kind}"]`);
  const refresh = kind => widgets(kind).forEach(RENDER[kind]);

  /* ───────── Month ───────── */
  const monthState = { y: 2026, m: 11, sel: iso(TODAY) };
  function renderMonth(el) {
    const mini = el.dataset.variant === 'mini';
    const first = new Date(monthState.y, monthState.m, 1), start = addDays(first, -first.getDay());
    const cells = [];
    const dim = new Date(monthState.y, monthState.m + 1, 0).getDate(), weeks = Math.ceil((first.getDay() + dim) / 7);
    for (let i = 0; i < weeks * 7; i++) {
      const d = addDays(start, i), k = iso(d), out = d.getMonth() !== monthState.m, evs = evOn(k);
      const who = [...new Set(evs.map(e => e.who))].slice(0, 3);
      const dots = `<span class="wl-dots">${who.map(w => `<i data-p="${w}"></i>`).join('')}</span>`;
      const cls = `wl-d${out ? ' out' : ''}${k === iso(TODAY) ? ' today' : ''}`;
      cells.push(mini
        ? `<div class="${cls}">${d.getDate()}${dots}</div>`
        : `<button class="${cls}" data-day="${k}" aria-pressed="${k === monthState.sel}" aria-label="${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}, ${evs.length} events">${d.getDate()}${dots}</button>`);
    }
    const sel = evOn(monthState.sel), sd = new Date(monthState.sel + 'T00:00');
    const detail = mini ? '' : `<div class="wl-dayev"><b>${DOW[sd.getDay()]} ${sd.getDate()} ${MON[sd.getMonth()]}</b>${sel.length
      ? sel.slice(0, 2).map(e => `<div class="row">${av(e.who)}<span>${t12(e.t)} &middot; ${esc(e.title)}</span></div>`).join('') + (sel.length > 2 ? `<span class="muted">+${sel.length - 2} more</span>` : '')
      : '<span class="muted">Nothing planned.</span>'}</div>`;
    $('[data-wl-mtitle]', el.closest('.wl-w')).textContent = `${MON[monthState.m]} ${monthState.y}`;
    el.innerHTML = `<div class="wl-mhead">${DOW.map(d => `<span>${d.slice(0, 3)}</span>`).join('')}</div><div class="wl-mgrid">${cells.join('')}</div>${detail}`;
    if (mini) el.classList.add('wl-mini');
    el.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0';
  }

  /* ───────── Agenda ───────── */
  const evRow = e => `<div class="wl-ev" data-p="${e.who}">${av(e.who)}<div><b>${esc(e.title)}</b><small>${t12(e.t)}</small></div></div>`;
  function renderAgenda(el) {
    const v = el.dataset.variant;
    if (v === 'today') {
      const evs = evOn(iso(TODAY)), nowM = NOW.h * 60 + NOW.m, mins = e => +e.t.slice(0, 2) * 60 + +e.t.slice(3);
      const nxt = evs.find(e => mins(e) > nowM), left = nxt ? mins(nxt) - nowM : 0;
      const parts = []; let placed = false;
      evs.forEach(e => {
        if (!placed && mins(e) > nowM) { parts.push(`<div class="wl-now">${t12(`${NOW.h}:${NOW.m}`).replace(/^(\d+):/, '$1:')}</div>`); placed = true; }
        parts.push(`<div class="wl-ev${mins(e) <= nowM ? ' past' : ''}" data-p="${e.who}">${av(e.who)}<div><b>${esc(e.title)}</b><small>${t12(e.t)}</small></div></div>`);
      });
      el.innerHTML = (nxt ? `<div class="wl-next"><span class="eyebrow">Next, in ${Math.floor(left / 60) ? Math.floor(left / 60) + ' h ' : ''}${left % 60} min</span><b>${esc(nxt.title)}</b><small class="muted">${P[nxt.who]}, ${t12(nxt.t)}</small></div>` : '')
        + `<div class="wl-scroll">${parts.join('')}</div>`;
      el.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0';
      return;
    }
    if (v === 'columns' || v === 'columns2') {
      el.innerHTML = Array.from({ length: 7 }, (_, i) => {
        const d = dayOf(i), w = WEEK[i], evs = evOn(iso(d));
        const wx = v === 'columns2'
          ? `<div class="wl-col-wx"><i class="${SKY[w[0]]}" aria-hidden="true"></i><div><b>${w[1]}&deg;</b><span>${w[2]}&deg; low</span></div></div><span class="wl-rain${w[3] ? '' : ' dry'}">${w[3] ? w[3] + '% rain' : 'Dry'}</span>`
          : `<span class="wl-col-w"><i class="${SKY[w[0]]}" aria-hidden="true"></i>${w[1]}&deg; <span class="muted">${w[2]}&deg;</span></span>`;
        return `<div class="wl-col${i === 0 ? ' today' : ''}"><div class="wl-col-h"><span class="eyebrow">${DOW[d.getDay()]}${i === 0 ? ' &middot; today' : ''}</span><b>${d.getDate()}</b>${wx}</div>
          <div class="wl-col-b">${evs.map(e => `<div class="wl-ce" data-p="${e.who}"><small>${t12(e.t)}</small><b>${esc(e.title)}</b><span>${av(e.who)}</span></div>`).join('')}</div></div>`;
      }).join('');
      return;
    }
    el.innerHTML = `<div class="wl-scroll">${Array.from({ length: 7 }, (_, i) => {
      const d = dayOf(i);
      return `<div class="wl-day-h${i === 0 ? ' today' : ''}"><b>${i === 0 ? 'Today' : DOW[d.getDay()]}</b><span>${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()].slice(0, 3)}</span></div>${evOn(iso(d)).map(evRow).join('')}`;
    }).join('')}</div>`;
    el.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0';
  }

  /* ───────── Weather ───────── */
  const hoursHtml = () => `<div class="wl-hours">${HOURS.map((h, i) => `<div class="wl-hr${i === 0 ? ' now' : ''}"><small>${h[0]}</small><i class="${SKY[h[1]]}" aria-hidden="true"></i><b>${h[2]}&deg;</b></div>`).join('')}</div>`;
  function renderWeather(el) {
    const v = el.dataset.variant;
    if (v === 'full') {
      el.innerHTML = `<div class="row between" style="align-items:flex-start"><div><div class="wl-temp">46<sup>&deg;F</sup></div><div class="wl-cond" style="margin-top:8px">Sunny</div><div class="wl-sub">High 52 &middot; Low 38 &middot; Feels like 43</div></div><i class="ri-sun-line wl-big-ic" aria-hidden="true"></i></div>
        <p class="wl-sub" style="margin:14px 0 auto;font-size:17px;color:var(--on-feature)">Sunny until about 1, clouds by 4, clear tonight.</p>${hoursHtml()}`;
      el.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0';
    } else if (v === 'hero') {
      el.innerHTML = `<div class="wl-hero-clock"><div class="wl-clock"><b data-wl-clock>10:42</b><span data-wl-ampm>AM</span></div><div class="wl-sub">Monday, 14 December</div></div>
        <div class="wl-hero-now"><i class="ri-sun-line wl-big-ic" aria-hidden="true"></i><div><div class="wl-temp">46<sup>&deg;F</sup></div><div class="wl-cond">Sunny</div><div class="wl-sub">High 52 &middot; Low 38</div></div></div>
        <div class="wl-hero-mid"><p class="wl-sub" style="font-size:17px;color:var(--on-feature);margin-bottom:12px">Sunny until about 1, clouds by 4, clear tonight.</p>${hoursHtml()}</div>
        <div class="wl-hero-week">${WEEK.map((w, i) => `<div><small>${DOW[dayOf(i).getDay()]}</small><i class="${SKY[w[0]]}" aria-hidden="true"></i><b>${w[1]}&deg;</b><em>${w[2]}&deg;</em></div>`).join('')}</div>`;
    } else {
      el.innerHTML = `<div class="wl-bar-now"><i class="ri-sun-line" aria-hidden="true"></i><span class="wl-bar-t">46<sup>&deg;F</sup></span><div><div class="wl-cond">Sunny</div><div class="wl-sub">High 52 &middot; Low 38</div></div></div>
        <p class="wl-sub wl-bar-sum">Sunny until about 1, clouds by 4, clear tonight.</p>${hoursHtml()}`;
    }
  }
  function renderForecast(el) {
    const lo = 33, hi = 54;
    el.innerHTML = `<div class="wl-scroll">${WEEK.map((w, i) => `<div class="wl-fc"><b>${i === 0 ? 'Today' : DOW[dayOf(i).getDay()]}</b><i class="${SKY[w[0]]}" aria-hidden="true"></i>
      <div><div class="wl-range" aria-hidden="true"><span style="left:${(w[2] - lo) / (hi - lo) * 100}%;right:${100 - (w[1] - lo) / (hi - lo) * 100}%"></span></div>${w[3] ? `<span class="wl-rain">${w[3]}% rain</span>` : ''}</div>
      <span class="num"><span class="lo">${w[2]}&deg;</span> <span class="hi">${w[1]}&deg;</span></span></div>`).join('')}</div>`;
    el.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0';
  }

  /* ───────── Tasks ───────── */
  const taskState = new WeakMap();
  const st = el => { if (!taskState.has(el)) taskState.set(el, { tab: 'today', who: null }); return taskState.get(el); };
  const taskRow = t => {
    const moves = t.tag === 'today' ? ['week'] : t.tag === 'week' ? ['today'] : ['today', 'week'];
    return `<div class="wl-task${t.done ? ' done' : ''}" data-id="${t.id}" data-p="${t.who}">
      <label class="check"><input type="checkbox" ${t.done ? 'checked' : ''} aria-label="Done: ${esc(t.t)}"><span class="box"></span><span class="wl-tt">${esc(t.t)}</span></label>
      ${av(t.who)}${moves.map(m => `<button class="chip" type="button" data-move="${m}" aria-label="Move to ${TAGS[m]}">${m === 'today' ? '<i class="ri-sun-line" aria-hidden="true"></i>' : '<i class="ri-calendar-2-line" aria-hidden="true"></i>'}${TAGS[m]}</button>`).join('')}</div>`;
  };
  function renderTasks(el) {
    const s = st(el), root = el.closest('.wl-w');
    if (el.dataset.variant === 'people') {
      el.innerHTML = ['v', 'm', 'a', 'e'].map(w => {
        const mine = TASKS.filter(t => t.who === w && t.tag === 'today'), done = mine.filter(t => t.done).length, wk = TASKS.filter(t => t.who === w && t.tag === 'week').length;
        return `<div class="wl-pcol" data-p="${w}"><div class="wl-pcol-h">${av(w, 'lg')}<div class="grow"><b>${P[w]}</b><small>${done} of ${mine.length} done today</small></div></div>
          <div class="meter" style="--v:${mine.length ? done / mine.length * 100 : 0}%"><span></span></div>
          <div class="wl-scroll">${mine.sort((a, b) => !!a.done - !!b.done).map(t => `<div class="wl-task${t.done ? ' done' : ''}" data-id="${t.id}"><label class="check"><input type="checkbox" ${t.done ? 'checked' : ''} aria-label="Done: ${esc(t.t)}"><span class="box"></span><span class="wl-tt">${esc(t.t)}</span></label></div>`).join('') || '<div class="wl-empty">Nothing today.</div>'}</div>
          <small class="muted">${wk} more this week</small></div>`;
      }).join('');
      return;
    }
    const base = TASKS.filter(t => !s.who || t.who === s.who);
    const cnt = k => base.filter(t => t.tag === k && !t.done).length;
    const tc = $('[data-wl-tcount]', root); if (tc) tc.textContent = TASKS.filter(t => t.tag === 'today' && !t.done).length;
    const tabs = $('.wl-tabs', root);
    tabs.innerHTML = Object.keys(TAGS).map(k => `<button class="chip" type="button" data-tab="${k}" aria-pressed="${s.tab === k}">${TAGS[k]} <b>${cnt(k)}</b></button>`).join('');
    const list = base.filter(t => t.tag === s.tab).sort((a, b) => !!a.done - !!b.done);
    el.innerHTML = `<div class="wl-scroll">${list.map(taskRow).join('') || `<div class="wl-empty">All clear. Nothing in ${TAGS[s.tab].toLowerCase()}.</div>`}</div>`;
    el.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0';
    $$('.wl-whos button', root).forEach(b => b.setAttribute('aria-pressed', String(s.who === b.dataset.who)));
  }

  /* ───────── Groceries ───────── */
  function renderGroc(el) {
    const root = el.closest('.wl-w'), left = GROC.filter(g => !g.done).length;
    const gc = $('[data-wl-gcount]', root); gc.textContent = 'n' in gc.dataset ? left : `${left} to get`;
    const list = [...GROC].sort((a, b) => !!a.done - !!b.done);
    el.innerHTML = `<div class="wl-scroll ${el.dataset.variant === 'cols' ? 'wl-cols' : ''}">${list.map(g => `<div class="wl-g${g.done ? ' done' : ''}" data-id="${g.id}"><label class="check"><input type="checkbox" ${g.done ? 'checked' : ''} aria-label="Got: ${esc(g.n)}"><span class="box"></span><span class="wl-tt">${esc(g.n)}</span></label>${g.q ? `<small>${esc(g.q)}</small>` : ''}</div>`).join('')}</div>`;
    el.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0';
  }

  /* ───────── Car and home ───────── */
  function renderCar(el) {
    el.innerHTML = `<div class="wl-car"><div class="wl-car-row"><i class="ri-plug-line" aria-hidden="true"></i><div class="grow"><b>Model Y</b><small>Plugged in at home</small></div><span class="figure">82%</span></div>
      <div class="meter" style="--v:82%"><span></span></div>
      <div class="wl-car-grid"><div><small>Range</small><b>248 mi</b></div><div><small>Last charge</small><b>31 kWh</b></div><div><small>Solar now</small><b>2.1 kW</b></div><div><small>Powerwall</small><b>64%</b></div></div></div>`;
  }

  const RENDER = { month: renderMonth, agenda: renderAgenda, weather: renderWeather, forecast: renderForecast, tasks: renderTasks, groceries: renderGroc, car: renderCar };
  Object.keys(RENDER).forEach(refresh);

  /* ───────── Interaction ───────── */
  document.addEventListener('change', e => {
    const task = e.target.closest('.wl-task'), g = e.target.closest('.wl-g');
    if (task && e.target.type === 'checkbox') {
      const t = TASKS.find(x => x.id == task.dataset.id); t.done = e.target.checked; if (t.done) V.haptic('light');
      V.flip($('[data-wl="tasks"]', task.closest('.wl-w')).parentElement, () => refresh('tasks'), { selector: '.wl-task' });
    }
    if (g && e.target.type === 'checkbox') {
      GROC.find(x => x.id == g.dataset.id).done = e.target.checked; V.haptic('light'); refresh('groceries');
    }
  });
  document.addEventListener('click', e => {
    const tab = e.target.closest('[data-tab]'), mv = e.target.closest('[data-move]'), who = e.target.closest('.wl-whos button'), day = e.target.closest('[data-day]'), nav = e.target.closest('[data-mnav]');
    if (tab) { st($('[data-wl="tasks"]', tab.closest('.wl-w'))).tab = tab.dataset.tab; refresh('tasks'); }
    if (who) { const s = st($('[data-wl="tasks"]', who.closest('.wl-w'))); s.who = s.who === who.dataset.who ? null : who.dataset.who; refresh('tasks'); }
    if (mv) {
      const t = TASKS.find(x => x.id == mv.closest('.wl-task').dataset.id); t.tag = mv.dataset.move; V.haptic('selection');
      V.toast({ title: `Moved to ${TAGS[t.tag]}`, desc: t.t, icon: 'ri-arrow-right-line' }); refresh('tasks');
    }
    if (day) { monthState.sel = day.dataset.day; refresh('month'); }
    if (nav) { const d = new Date(monthState.y, monthState.m + +nav.dataset.mnav, 1); monthState.y = d.getFullYear(); monthState.m = d.getMonth(); monthState.sel = iso(d); refresh('month'); }
    const pn = e.target.closest('[data-panel]');
    if (pn) {
      const root = pn.closest('.wl-w');
      $$('[data-panel]', root).forEach(b => b.setAttribute('aria-pressed', String(b === pn)));
      $$('[data-panelbody]', root).forEach(p => { p.hidden = p.dataset.panelbody !== pn.dataset.panel; });
      const wh = $('.wl-whos', root); if (wh) wh.hidden = pn.dataset.panel !== 'tasks';
      V.haptic('selection');
    }
    const clear = e.target.closest('[data-wl-clear]');
    if (clear) { for (let i = GROC.length - 1; i >= 0; i--) if (GROC[i].done) GROC.splice(i, 1); refresh('groceries'); }
    const addBtn = e.target.closest('[data-wl-gadd]');
    if (addBtn) addGroc($('input', addBtn.closest('.wl-add')));
  });
  function addGroc(input, who) {
    const n = input.value.trim(); if (!n) return;
    GROC.unshift({ id: grocId++, n }); input.value = ''; refresh('groceries'); V.haptic('light');
  }
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.wl-add input')) addGroc(e.target); });

  /* Quick add */
  const dlg = $('#wl-quick');
  if (dlg) {
    const q = { kind: 'task', who: 'v' };
    const sync = () => {
      $$('[data-kind]', dlg).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === q.kind)));
      $$('[data-who]', dlg).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.who === q.who)));
      $('.wl-who', dlg).hidden = q.kind !== 'task';
      $('input.input', dlg).placeholder = q.kind === 'task' ? 'What needs doing?' : 'What do we need?';
    };
    dlg.addEventListener('click', e => {
      const k = e.target.closest('[data-kind]'), w = e.target.closest('[data-who]');
      if (k) { q.kind = k.dataset.kind; sync(); } if (w) { q.who = w.dataset.who; sync(); }
    });
    $('[data-wl-submit]', dlg).addEventListener('click', () => {
      const inp = $('input.input', dlg), text = inp.value.trim(); if (!text) { inp.focus(); return; }
      if (q.kind === 'task') { TASKS.push({ id: taskId++, t: text, who: q.who, tag: 'today' }); refresh('tasks'); V.toast({ title: 'Task added for ' + P[q.who], desc: text, icon: 'ri-checkbox-circle-line' }); }
      else { GROC.unshift({ id: grocId++, n: text }); refresh('groceries'); V.toast({ title: 'Added to groceries', desc: text, icon: 'ri-shopping-basket-2-line' }); }
      inp.value = ''; V.close(dlg);
    });
    sync();
  }

  /* Edit layout: drag a widget's corner to resize it in grid steps; the others flow around it */
  const board = $('.wl-board'), editBtn = $('[data-wl-edit]'), resetBtn = $('[data-wl-reset]');
  if (board && editBtn) {
    const KEY = 'wl-layout-' + (document.body.dataset.opt || 'x');
    const ws = $$('.wl-w', board);
    const base = ws.map(w => [w.style.getPropertyValue('--cs') || '4', w.style.getPropertyValue('--rs') || '3']);
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) ws.forEach((w, i) => { if (s[i]) { w.style.setProperty('--cs', s[i][0]); w.style.setProperty('--rs', s[i][1]); } }); } catch (e) {}
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ws.map(w => [w.style.getPropertyValue('--cs'), w.style.getPropertyValue('--rs')]))); } catch (e) {} };
    ws.forEach(w => {
      const grip = V.mk('button', 'wl-grip', '<i class="ri-drag-move-2-line" aria-hidden="true"></i>'); grip.type = 'button'; grip.setAttribute('aria-label', 'Resize ' + ($('.h3', w)?.textContent || 'widget'));
      const tag = V.mk('span', 'wl-size', ''); w.append(tag, grip);
      const label = () => { tag.textContent = `${w.style.getPropertyValue('--cs')} × ${w.style.getPropertyValue('--rs')}`; }; label();
      grip.addEventListener('pointerdown', e => {
        e.preventDefault(); grip.setPointerCapture(e.pointerId);
        const b = board.getBoundingClientRect(), cs = getComputedStyle(board), gap = parseFloat(cs.columnGap) || 16;
        const uw = (b.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + gap) / 12, uh = (b.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) + gap) / 6;
        const c0 = +w.style.getPropertyValue('--cs'), r0 = +w.style.getPropertyValue('--rs'), x0 = e.clientX, y0 = e.clientY;
        w.classList.add('is-sizing');
        const mv = ev => {
          w.style.setProperty('--cs', Math.max(2, Math.min(12, c0 + Math.round((ev.clientX - x0) / uw))));
          w.style.setProperty('--rs', Math.max(1, Math.min(6, r0 + Math.round((ev.clientY - y0) / uh)))); label();
        };
        const up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); w.classList.remove('is-sizing'); save(); };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up);
      });
    });
    editBtn.addEventListener('click', () => {
      const on = board.classList.toggle('is-edit');
      editBtn.querySelector('span').textContent = on ? 'Done' : 'Edit layout';
      editBtn.querySelector('i').className = on ? 'ri-check-line' : 'ri-layout-grid-line';
      if (resetBtn) resetBtn.hidden = !on;
      if (on) V.toast({ title: 'Drag a corner to resize', desc: 'Neighbouring widgets flow around it.', icon: 'ri-drag-move-2-line' });
    });
    if (resetBtn) resetBtn.addEventListener('click', () => { ws.forEach((w, i) => { w.style.setProperty('--cs', base[i][0]); w.style.setProperty('--rs', base[i][1]); const t = $('.wl-size', w); t.textContent = `${base[i][0]} × ${base[i][1]}`; }); save(); });
  }

  /* Live clock, starting from the sample's morning */
  const t0 = Date.now();
  const tickClock = () => {
    const d = new Date(new Date(2026, 11, 14, NOW.h, NOW.m, 0).getTime() + (Date.now() - t0));
    $$('[data-wl-clock]').forEach(c => { c.textContent = `${((d.getHours() + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, '0')}`; });
    $$('[data-wl-ampm]').forEach(c => { c.textContent = d.getHours() < 12 ? 'AM' : 'PM'; });
  };
  tickClock(); setInterval(tickClock, 5000);

  /* Setup view */
  document.addEventListener('click', e => {
    const rm = e.target.closest('[data-wl-remove]'); if (rm) { rm.closest('.wl-line').remove(); V.toast({ title: 'Removed from the household' }); }
  });
  const addPerson = $('[data-wl-addperson]');
  if (addPerson) addPerson.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !addPerson.value.trim()) return;
    const n = addPerson.value.trim(); addPerson.value = '';
    $('[data-wl-people]').insertAdjacentHTML('beforeend', `<div class="wl-line"><span class="wl-av" data-p="e">${esc(n[0].toUpperCase())}</span><div class="grow"><b>${esc(n)}</b><small>Added just now</small></div><button class="icon-btn sm" type="button" data-wl-remove aria-label="Remove ${esc(n)}"><i class="ri-close-line" aria-hidden="true"></i></button></div>`);
    V.toast({ title: n + ' joined the household', icon: 'ri-user-add-line' });
  });
})();
