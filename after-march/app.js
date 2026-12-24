'use strict';
{
const KEY = 'after-march';
const $ = (q, el = document) => el.querySelector(q);
const main = $('#main'), dlg = $('#dlg'), toastEl = $('#toast');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const DAY = 864e5;

/* ---------- dates: plain YYYY-MM-DD in the person's own day ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const num = d => Date.parse(d + 'T00:00:00Z') / DAY;
const gap = d => num(d) - num(today());
const plus = (d, n) => new Date((num(d) + n) * DAY).toISOString().slice(0, 10);
const isDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(num(d)) && plus(d, 0) === d;
const fmt = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(new Date(d + 'T00:00:00Z'));
const nice = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) });
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const rel = d => { const g = gap(d); return g === 0 ? 'today' : g === 1 ? 'tomorrow' : g > 0 ? `in ${g} days` : `${count(-g, 'day')} late`; };

/* ---------- state ---------- */
const fresh = () => ({ v: PLAN_VERSION, goals: STARTING_PLAN.map(g => ({ ...g, note: '', noteAt: '', touched: '', paused: false, steps: g.steps.map((x, i) => ({ ...x, id: `${g.id}-${i}`, done: '' })) })), ideas: [], backupAt: '' });
/* Rebuilds saved or imported data field by field, so a damaged file cannot break the app. */
function clean(x) {
  if (!x || !Array.isArray(x.goals)) throw Error('not a plan');
  const str = v => typeof v === 'string' ? v : '';
  const seen = new Set(), id = v => { let i = /^[\w-]{1,60}$/.test(v) ? v : uid(); while (seen.has(i)) i = uid(); seen.add(i); return i; };
  return { v: PLAN_VERSION, backupAt: isDate(x.backupAt) ? x.backupAt : '',
    goals: x.goals.filter(g => g && typeof g === 'object').map(g => ({ id: id(g.id), name: str(g.name) || 'Goal', why: str(g.why), color: /^#[0-9a-f]{6}$/i.test(g.color) ? g.color : '#17616b',
      start: isDate(g.start) ? g.start : today(), note: str(g.note), noteAt: isDate(g.noteAt) ? g.noteAt : '', touched: isDate(g.touched) ? g.touched : '', paused: g.paused === true,
      steps: (Array.isArray(g.steps) ? g.steps : []).filter(p => p && isDate(p.d)).map(p => ({ id: id(p.id), t: str(p.t) || 'Step', d: p.d, n: str(p.n), k: ['official', 'check'].includes(p.k) ? p.k : 'target', done: isDate(p.done) ? p.done : '' })) })),
    ideas: (Array.isArray(x.ideas) ? x.ideas : []).filter(i => i && str(i.t)).map(i => ({ id: id(i.id), t: i.t, at: isDate(i.at) ? i.at : today() })) };
}
let S, past = null, storageOK = true;
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { storageOK = false; }
  if (!raw) { S = fresh(); return; }
  try { S = clean(JSON.parse(raw)); }
  catch { try { localStorage.setItem(KEY + '-damaged', raw); } catch {} S = fresh(); }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); storageOK = true; } catch { storageOK = false; } }
function change(msg, fn) { past = JSON.stringify(S); fn(); save(); render(); toast(msg, true); }
let timer;
function toast(msg, undo) {
  $('span', toastEl).textContent = storageOK ? msg : 'This browser is blocking storage, so changes will be lost. Turn off private browsing.';
  $('button', toastEl).hidden = !undo; toastEl.hidden = false;
  clearTimeout(timer); timer = setTimeout(() => toastEl.hidden = true, 7000);
}
const goal = id => S.goals.find(g => g.id === id);
const findStep = id => { for (const g of S.goals) { const p = g.steps.find(p => p.id === id); if (p) return { g, p }; } return {}; };
const byDate = (a, b) => a.p.d < b.p.d ? -1 : a.p.d > b.p.d ? 1 : 0;
/* Once an official date has gone by, it and the preparation before it are over, not overdue. */
const passed = (g, p) => !p.done && gap(p.d) < 0 && g.steps.some(o => o.k === 'official' && o.d >= p.d && gap(o.d) < 0);
const live = g => g.steps.filter(p => !p.done && !passed(g, p)).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
const open = () => S.goals.filter(g => !g.paused).flatMap(g => live(g).map(p => ({ g, p }))).sort(byDate);
const boardsEnd = () => { const g = goal('boards'), d = g && !g.paused && g.steps.filter(p => !p.done).map(p => p.d).sort().pop(); return d && gap(d) >= 0 ? d : ''; };

/* ---------- pieces ---------- */
const KIND = { official: 'Official date', check: 'Date to confirm', target: '' };
const stepRow = ({ g, p }, inGoal) => { const late = !p.done && gap(p.d) < 0 && !passed(g, p); return `<li class="step ${p.done ? 'done' : ''}" style="--c:${g.color}">
  <button class="tick" type="button" data-a="tick" data-id="${p.id}" role="checkbox" aria-checked="${!!p.done}" aria-label="${esc(p.t)}"><i></i></button>
  <div><b>${esc(p.t)}</b><div class="meta">${inGoal ? '' : `<a href="#g-${g.id}"><span class="dot"></span>${esc(g.name)}</a>`}
  <span class="${late ? 'late' : ''}">${nice(p.d)}${p.done || passed(g, p) ? '' : `, ${rel(p.d)}`}</span>${KIND[p.k] ? `<span>${KIND[p.k]}</span>` : ''}</div>${p.n ? `<p>${esc(p.n)}</p>` : ''}</div>
  <button class="btn quiet" type="button" data-a="editStep" data-id="${p.id}" aria-label="Edit ${esc(p.t)}">Edit</button></li>`; };
const list = (rows, inGoal) => `<ul>${rows.map(r => stepRow(r, inGoal)).join('')}</ul>`;

function yearMap() {
  const now = today(), a = now.slice(0, 8) + '01', [y, m] = a.split('-').map(Number);
  const marks = Array.from({ length: 13 }, (_, i) => iso(new Date(y, m - 1 + i, 1)));
  const z = marks[12], pos = d => Math.min(100, Math.max(0, (num(d) - num(a)) / (num(z) - num(a)) * 100));
  const rows = S.goals.filter(g => !g.paused && g.steps.length).map(g => {
    const ds = g.steps.map(p => p.d).filter(d => d < z).sort(); if (!ds.length) return '';
    const l = pos(g.start < ds[0] ? g.start : ds[0]), r = pos(ds.at(-1)); if (r <= 0) return '';
    const name = l > 55 ? `right:${100 - r}%` : `left:${l}%`;
    return `<a href="#g-${g.id}" style="--c:${g.color}"><span class="nm" style="${name}">${esc(g.name)}</span><span class="bar" style="left:${l}%;width:${Math.max(1.5, r - l)}%"></span>${g.steps.filter(p => p.k === 'official' && p.d >= a && p.d < z).map(p => `<span class="pin" style="left:${pos(p.d)}%" title="${esc(p.t)}, ${nice(p.d)}"></span>`).join('')}</a>`;
  }).join('');
  return `<div class="map"><div class="months" aria-hidden="true">${marks.slice(0, 12).map(d => `<span style="left:${pos(d)}%">${fmt(d, { month: 'narrow' })}</span>`).join('')}</div><span class="now" style="left:${pos(now)}%"></span>${rows}</div>`;
}

/* ---------- screens ---------- */
const views = {
  today() {
    const all = open(), end = boardsEnd();
    const nextBig = all.find(x => x.p.k === 'official' && gap(x.p.d) >= 0) || all.find(x => gap(x.p.d) >= 0);
    let n, h, sub, blocks;
    const late = all.filter(x => gap(x.p.d) < 0 && !(end && x.g.id === 'boards'));
    const lateBlock = late.length ? `<section><h2>Slipped</h2><p class="soft">${late.length > 4 ? `${late.length} steps are behind. That is fine. Spread them out and carry on.` : 'Do it, move it, or delete it.'}</p>${list(late.slice(0, 4))}<div class="row" style="margin-top:8px"><button class="btn ${late.length > 4 ? 'main' : ''}" type="button" data-a="moveLate">Spread over the coming weeks</button>${late.length > 4 ? `<span class="soft small">Showing 4 of ${late.length}. One step per goal per week.</span>` : ''}</div></section>` : '';
    if (end) {
      const b = all.filter(x => x.g.id === 'boards'), rest = all.filter(x => x.g.id !== 'boards' && gap(x.p.d) >= 0 && x.p.d <= plus(end, 7));
      n = gap(end); h = `${n === 1 ? 'day' : 'days'} until your last board paper`;
      sub = `Boards come first. ${rest.length ? `Only ${count(rest.length, 'thing')} outside boards ${rest.length === 1 ? 'needs' : 'need'} you before the week after they end.` : 'Everything else can wait.'}`;
      blocks = `<section><h2>Boards</h2><p class="soft">Work down this list.</p>${list(b)}</section></div><div>${lateBlock}${rest.length ? `<section><h2>Cannot wait for March</h2><p class="soft">Small jobs. Do them in a study break, then go back.</p>${list(rest)}</section>` : ''}`;
    } else {
      const wk = all.filter(x => gap(x.p.d) >= 0 && gap(x.p.d) <= 7), mo = all.filter(x => gap(x.p.d) > 7 && gap(x.p.d) <= 30);
      n = nextBig ? gap(nextBig.p.d) : 0; h = nextBig ? `${n === 1 ? 'day' : 'days'} until ${esc(nextBig.p.t)}` : 'Nothing left on the plan';
      sub = `${count(wk.length, 'step')} due in the next seven days.`;
      const quiet = S.goals.filter(g => !g.paused && g.start <= plus(today(), -21) && live(g).length && (!g.touched || gap(g.touched) < -21));
      blocks = `${lateBlock}<section><h2>Next seven days</h2>${wk.length ? list(wk) : '<p class="soft">Nothing due. Pick one step from the next month and start early.</p>'}</section>${mo.length ? `<section><h2>Next month</h2>${list(mo)}</section>` : ''}</div><div>${quiet.length ? `<section><h2>You may be forgetting</h2><p class="soft">No activity for three weeks or more.</p><ul>${quiet.map(g => `<li class="step" style="--c:${g.color};grid-template-columns:minmax(0,1fr) auto"><div><b>${esc(g.name)}</b><p>${esc(g.note.trim() ? 'Left off: ' + g.note.trim().slice(0, 140) : 'Next: ' + live(g)[0].t)}</p></div><a class="btn quiet" href="#g-${g.id}">Open</a></li>`).join('')}</ul></section>` : ''}`;
    }
    const age = S.backupAt ? -gap(S.backupAt) : null;
    const idea = `<section class="panel" style="margin-top:40px"><h2>Something on your mind?</h2><p class="soft">Park it here and get back to work.</p>${ideaForm()}</section>`;
    const nudge = age === null || age > 30 ? `<section style="margin-top:28px"><p><b>${age === null ? 'No backup yet.' : `Last backup was ${age} days ago.`}</b> This plan lives only on this device. <a href="#backup" style="color:inherit">Save a copy and add the dates to your calendar</a>.</p></section>` : '';
    return `<div class="band hero"><div>${nextBig || end ? `<h1><span class="n">${n}</span>${h}</h1>` : `<h1>${h}</h1>`}<p>${sub}</p></div>${yearMap()}</div><div class="band cols"><div>${blocks}${idea}${nudge}</div></div>`;
  },
  year() {
    const by = {}; S.goals.filter(g => !g.paused).flatMap(g => g.steps.map(p => ({ g, p }))).sort(byDate).forEach(x => (by[x.p.d.slice(0, 7)] ??= []).push(x));
    const now = today().slice(0, 7), months = Object.entries(by).filter(([m, r]) => m >= now || r.some(x => !x.p.done && !passed(x.g, x.p)));
    return `<div class="band"><h1>The whole year</h1><p class="soft">Each line is a goal. Circles are official dates that will not move for you.</p>${yearMap()}${months.map(([m, r]) => `<section class="month"><h2>${fmt(m + '-01', { month: 'long', year: 'numeric' })}<br><small class="soft">${count(r.filter(x => !x.p.done && !passed(x.g, x.p)).length, 'step')} left</small></h2>${list(r)}</section>`).join('')}</div>`;
  },
  goals() {
    const card = g => { const left = live(g), d = g.steps.filter(p => p.done).length;
      return `<a class="goal" href="#g-${g.id}" style="--c:${g.color}"><h2>${esc(g.name)}</h2><div class="nx">${left[0] ? `<span class="soft small">Next, ${nice(left[0].d)}</span><b>${esc(left[0].t)}</b>` : `<b>${g.steps.length ? 'Nothing left to do' : 'No steps yet'}</b>`}</div><div class="prog" role="img" aria-label="${d} of ${g.steps.length} steps done"><i style="width:${g.steps.length ? d / g.steps.length * 100 : 0}%"></i></div><small class="soft" style="margin-top:6px">${d} of ${g.steps.length} done</small></a>`; };
    const on = S.goals.filter(g => !g.paused), off = S.goals.filter(g => g.paused);
    return `<div class="band"><div class="row apart"><h1>${count(on.length, 'goal')}</h1><button class="btn main" type="button" data-a="newGoal">Add a goal</button></div><div class="goals">${on.map(card).join('')}</div>${off.length ? `<h2>Paused</h2><div class="goals">${off.map(card).join('')}</div>` : ''}</div>`;
  },
  goal(g) {
    const rows = g.steps.map(p => ({ g, p })).sort(byDate), left = rows.filter(x => !x.p.done && !passed(g, x.p)), gone = rows.filter(x => passed(g, x.p)), done = rows.filter(x => x.p.done);
    return `<div class="band goalhead" style="--c:color-mix(in oklab,${g.color},#000 18%)"><p><a href="#goals">All goals</a></p><h1>${esc(g.name)}</h1><p>${esc(g.why)}</p><div class="row"><button class="btn" type="button" data-a="editGoal" data-id="${g.id}">Edit goal</button><button class="btn" type="button" data-a="pause" data-id="${g.id}">${g.paused ? 'Resume' : 'Pause'}</button></div></div>
    <div class="band cols"><section><div class="row apart"><h2>Steps</h2><button class="btn main" type="button" data-a="newStep" data-id="${g.id}">Add a step</button></div>${left.length ? list(left, true) : `<p class="soft" style="margin-top:12px">${rows.length ? 'Nothing left to do.' : 'Add the first step.'}</p>`}${left.some(x => x.p.k === 'target') ? `<div class="row" style="margin-top:12px"><button class="btn" type="button" data-a="shift" data-id="${g.id}">Push my dates back a week</button><span class="soft small">Official and unconfirmed dates stay put.</span></div>` : ''}${gone.length ? `<h3 style="margin-top:32px">Date passed</h3><p class="soft small">Tick what you did. Edit the date if you are trying again.</p>${list(gone, true)}` : ''}${done.length ? `<h3 style="margin-top:32px">Done</h3>${list(done, true)}` : ''}</section>
    <section><label for="note"><h2>Where I left off</h2><span class="soft small">Write one line every time you stop. In six months this is what brings you back.</span><textarea id="note" data-id="${g.id}" rows="7">${esc(g.note)}</textarea></label><p class="soft small" id="noteAt">${g.noteAt ? `Last updated ${nice(g.noteAt)}` : ''}</p></section></div>`;
  },
  ideas() {
    return `<div class="band"><h1>Ideas for later</h1><p class="soft">New projects go here first. If one still matters in a month, turn it into a goal.</p><div style="max-width:640px">${ideaForm()}</div>${S.ideas.length ? `<ul style="margin-top:28px">${S.ideas.map(i => `<li class="step" style="grid-template-columns:minmax(0,1fr) auto"><div><b>${esc(i.t)}</b><div class="meta">Added ${nice(i.at)}</div></div><div class="row"><button class="btn quiet" type="button" data-a="promote" data-id="${i.id}">Make it a goal</button><button class="btn quiet" type="button" data-a="dropIdea" data-id="${i.id}">Delete</button></div></li>`).join('')}</ul>` : '<p style="margin-top:28px">Nothing parked yet.</p>'}</div>`;
  },
  backup() {
    return `<div class="band"><h1>Make sure you cannot forget</h1><p class="soft">Do both of these today. It takes two minutes.</p><div class="cols" style="margin-top:28px"><div>
    <section><h2>Put every date in your calendar</h2><p>Your phone will then remind you even if you never open this site again. Each date gets a reminder at 9 am the day before, and official or unconfirmed dates get another a week before.</p><p class="soft small">iPhone: tap the button, then Add All. Google Calendar: open calendar.google.com on a computer, then Settings, Import. Google may use your calendar's own notification settings, so check they are on. If you change dates later, import into a separate calendar so you can replace it.</p><button class="btn main" type="button" data-a="ics">Download calendar file</button></section>
    <section><h2>Save a backup</h2><p>Clearing your browser or changing phones deletes this plan. Keep a copy in Drive or email it to yourself once a month.</p><p class="soft small">${S.backupAt ? `Last backup ${nice(S.backupAt)}.` : 'No backup yet.'}</p><button class="btn main" type="button" data-a="export">Download backup</button></section></div><div>
    <section><h2>Restore or move to another device</h2><p>Open After March there and choose your backup file. It replaces what is on that device.</p><label for="file" class="small">Backup file<input id="file" type="file" accept=".json,application/json"></label></section>
    <section><h2>Install it</h2><p>In your phone browser menu choose Add to Home Screen. It opens like an app and works offline.</p></section>
    <section><h2>Start over</h2><p>Brings back the original plan and removes your changes.</p><button class="btn risk" type="button" data-a="reset">Reset the plan</button></section></div></div></div>`;
  }
};
const ideaForm = () => `<form class="add" data-f="idea"><input id="idea" name="t" maxlength="300" required aria-label="New idea" placeholder="Type an idea"><button class="btn main">Park it</button></form>`;

let last = '';
function render() {
  const h = location.hash.slice(1) || 'today', g = h.startsWith('g-') && goal(h.slice(2)), v = g ? 'goal' : ['today', 'year', 'goals', 'ideas', 'backup'].includes(h) ? h : h.startsWith('g-') ? 'goals' : 'today';
  const act = document.activeElement, keep = act?.dataset?.a && main.contains(act) ? `[data-a="${act.dataset.a}"][data-id="${act.dataset.id || ''}"]` : '';
  const draft = $('#idea')?.value;
  main.innerHTML = views[v](g);
  if (draft && $('#idea') && last === h) $('#idea').value = draft;
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + (v === 'goal' ? 'goals' : v) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (last !== h) { if (last) { scrollTo(0, 0); main.focus({ preventScroll: true }); } last = h; }
  else if (keep) $(keep, main)?.focus({ preventScroll: true });
  $('#yr').textContent = new Date().getFullYear();
}

/* ---------- dialogs ---------- */
function ask(title, body, onSave, { ok = 'Save', del } = {}) {
  dlg.innerHTML = `<form method="dialog"><h2 id="dlgT">${esc(title)}</h2>${body}<div class="row apart"><div class="row"><button class="btn main" value="ok">${esc(ok)}</button><button class="btn" type="button" data-x>Cancel</button></div>${del ? '<button class="btn risk" type="button" data-del>Delete</button>' : ''}</div></form>`;
  $('form', dlg).onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); for (const k in f) f[k] = f[k].trim(); dlg.close(); onSave(f); };
  $('[data-x]', dlg).onclick = () => dlg.close();
  if (del) $('[data-del]', dlg).onclick = () => { dlg.close(); del(); };
  dlg.showModal();
}
const stepFields = p => `<label for="ft">Step<input id="ft" name="t" required maxlength="200" pattern=".*\\S.*" value="${esc(p.t)}"></label><label for="fd">Date<input id="fd" name="d" type="date" required min="2020-01-01" max="2100-01-01" value="${p.d}"></label><label for="fk">Kind of date<select id="fk" name="k">${[['target', 'My own target'], ['check', 'Not confirmed yet'], ['official', 'Official, cannot move']].map(([v, t]) => `<option value="${v}" ${p.k === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label for="fn">Notes<textarea id="fn" name="n" maxlength="1000">${esc(p.n)}</textarea></label>`;
const goalFields = g => `<label for="ft">Goal<input id="ft" name="name" required maxlength="60" pattern=".*\\S.*" value="${esc(g.name)}"></label><label for="fw">Why it matters<textarea id="fw" name="why" maxlength="400">${esc(g.why)}</textarea></label><label for="fs">Start working on it<input id="fs" name="start" type="date" required min="2020-01-01" max="2100-01-01" value="${g.start}"></label><label for="fc">Colour<input id="fc" name="color" type="color" value="${g.color}"></label>`;
const addGoal = (name, ideaId) => ask('New goal', goalFields({ name, why: '', start: today(), color: '#17616b' }), f => { const id = uid(); change('Goal added', () => { S.goals.push({ id, ...f, note: '', noteAt: '', touched: today(), paused: false, steps: [] }); if (ideaId) S.ideas = S.ideas.filter(i => i.id !== ideaId); }); location.hash = 'g-' + id; });

function download(name, type, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
function calendar() {
  const t = v => v.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const enc = new TextEncoder();
  const fold = l => { let out = '', n = 0; for (const c of l) { const b = enc.encode(c).length; if (n + b > 73) { out += '\r\n '; n = 1; } out += c; n += b; } return out; };
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), alarm = (tr, x) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${t(x)}`, `TRIGGER:${tr}`, 'END:VALARM'];
  const ev = open().filter(x => gap(x.p.d) >= 0).flatMap(({ g, p }) => { const title = `${g.name}: ${p.t}`;
    return ['BEGIN:VEVENT', `UID:${p.id}@after-march`, `DTSTAMP:${stamp}`, `SEQUENCE:${Math.floor(Date.now() / 1000)}`, `DTSTART;VALUE=DATE:${p.d.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${plus(p.d, 1).replace(/-/g, '')}`, `SUMMARY:${t(title)}`, ...(p.n || p.k === 'check' ? [`DESCRIPTION:${t([p.k === 'check' ? 'Date to confirm.' : '', p.n].filter(Boolean).join(' '))}`] : []), 'TRANSP:TRANSPARENT', ...alarm('-PT15H', title), ...(p.k === 'target' ? [] : alarm('-P6DT15H', `One week: ${title}`)), 'END:VEVENT']; });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//After March//Planner//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:After March', ...ev, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

/* ---------- actions ---------- */
const acts = {
  tick(id) { const { g, p } = findStep(id); change(p.done ? 'Marked as not done' : 'Done', () => { p.done = p.done ? '' : today(); g.touched = today(); }); },
  editStep(id) { const { g, p } = findStep(id); ask('Edit step', stepFields(p), f => change('Saved', () => { Object.assign(p, f); g.touched = today(); }), { del: () => change('Step deleted', () => g.steps = g.steps.filter(x => x !== p)) }); },
  newStep(id) { const g = goal(id); ask('New step', stepFields({ t: '', d: plus(today(), 7), k: 'target', n: '' }), f => change('Step added', () => { g.steps.push({ id: uid(), done: '', ...f }); g.touched = today(); })); },
  newGoal() { addGoal(''); },
  editGoal(id) { const g = goal(id); ask('Edit goal', goalFields(g), f => change('Saved', () => Object.assign(g, f)), { del: () => change('Goal deleted', () => S.goals = S.goals.filter(x => x !== g)) }); },
  pause(id) { const g = goal(id); change(g.paused ? 'Resumed' : 'Paused', () => { g.paused = !g.paused; g.touched = today(); }); },
  shift(id) { const g = goal(id); change('Your dates moved back a week', () => { g.steps.forEach(p => { if (!p.done && p.k === 'target') p.d = plus(p.d, 7); }); g.touched = today(); }); },
  moveLate() { const end = boardsEnd(), from = end || today(); change('Spread over the coming weeks', () => S.goals.filter(g => !g.paused && !(end && g.id === 'boards')).forEach(g => live(g).filter(p => gap(p.d) < 0).forEach((p, i) => p.d = plus(from, 7 * (i + 1))))); },
  promote(id) { addGoal(S.ideas.find(i => i.id === id).t.slice(0, 60), id); },
  dropIdea(id) { change('Idea deleted', () => S.ideas = S.ideas.filter(i => i.id !== id)); },
  ics() { download('after-march.ics', 'text/calendar;charset=utf-8', calendar()); toast('Calendar file downloaded'); },
  export() { S.backupAt = today(); save(); download(`after-march-backup-${today()}.json`, 'application/json', JSON.stringify(S, null, 1)); render(); toast('Backup downloaded'); },
  reset() { ask('Reset the plan?', '<p>Your changes, notes and ideas will be removed. Download a backup first if you are unsure.</p>', () => change('Plan reset', () => S = fresh()), { ok: 'Reset' }); },
  undo() { if (past) { S = JSON.parse(past); past = null; save(); render(); toast('Undone'); } }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) acts[b.dataset.a](b.dataset.id); });
document.addEventListener('submit', e => { if (e.target.dataset.f !== 'idea') return; e.preventDefault(); const i = $('#idea'), t = i.value.trim(); i.value = ''; if (t) { change('Parked', () => S.ideas.unshift({ id: uid(), t, at: today() })); $('#idea')?.focus({ preventScroll: true }); } });
document.addEventListener('input', e => { if (e.target.id !== 'note') return; const g = goal(e.target.dataset.id); past = null; g.note = e.target.value; g.noteAt = g.touched = today(); save(); $('#noteAt').textContent = 'Saved'; toastEl.hidden = storageOK; if (!storageOK) toast(''); });
document.addEventListener('change', async e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  try { const next = clean(JSON.parse(await e.target.files[0].text())); change('Backup restored', () => S = next); }
  catch { toast('That file is not an After March backup. Nothing was changed.'); }
  if ($('#file')) $('#file').value = '';
});
addEventListener('hashchange', render);
addEventListener('storage', e => { if (e.key === KEY && !dlg.open) { load(); past = null; render(); } });
let day = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && day !== today() && !dlg.open) { day = today(); render(); } });

load(); save(); render();
if (!storageOK) toast('');
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
