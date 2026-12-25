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
/* The day turns over at 3 am, so studying past midnight still counts as the same day. */
const NIGHT = 3 * 36e5, today = () => iso(new Date(Date.now() - NIGHT));
const num = d => Date.parse(d + 'T00:00:00Z') / DAY;
const gap = d => num(d) - num(today());
const plus = (d, n) => new Date((num(d) + n) * DAY).toISOString().slice(0, 10);
const isDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(num(d)) && plus(d, 0) === d;
const fmt = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(new Date(d + 'T00:00:00Z'));
const nice = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) });
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const rel = d => { const g = gap(d); return g === 0 ? 'today' : g === 1 ? 'tomorrow' : g > 0 ? `in ${g} days` : `${count(-g, 'day')} late`; };

/* ---------- state ---------- */
const VERSION = 2, HABITS = ['Slept eight hours', 'Phone in another room', 'Went through my mistakes', 'Moved for 20 minutes'];
let PLAN, study, stories, voice;
const makeHabits = () => HABITS.map((t, i) => ({ id: `h-${i}`, t, days: [] }));
const fresh = () => ({ v: VERSION, study: study.fresh(PLAN.subjects), habits: makeHabits(), todos: [], goals: PLAN.goals.map(g => ({ ...g, note: '', noteAt: '', touched: '', paused: false, steps: g.steps.map((x, i) => ({ ...x, id: `${g.id}-${i}`, done: '' })) })), ideas: [], backupAt: '' });
/* Rebuilds saved or imported data field by field, so a damaged file cannot break the app. */
function clean(x) {
  if (!x || !Array.isArray(x.goals)) throw Error('not a plan');
  const str = v => typeof v === 'string' ? v : '';
  const seen = new Set(), id = v => { let i = /^[\w-]{1,60}$/.test(v) ? v : uid(); while (seen.has(i)) i = uid(); seen.add(i); return i; };
  const arr = v => Array.isArray(v) ? v.filter(i => i && typeof i === 'object') : [];
  return { v: Number.isInteger(x.v) ? x.v : 1, study: study.clean(x.study, PLAN.subjects),
    habits: Array.isArray(x.habits) ? arr(x.habits).filter(i => str(i.t)).map(i => ({ id: id(i.id), t: i.t, days: Array.isArray(i.days) ? i.days.filter(isDate) : [] })) : makeHabits(),
    todos: arr(x.todos).filter(i => str(i.t)).map(i => ({ id: id(i.id), t: i.t, done: isDate(i.done) ? i.done : '' })), backupAt: isDate(x.backupAt) ? x.backupAt : '',
    goals: x.goals.filter(g => g && typeof g === 'object').map(g => ({ id: id(g.id), name: str(g.name) || 'Goal', why: str(g.why), color: /^#[0-9a-f]{6}$/i.test(g.color) ? g.color : '#17616b',
      start: isDate(g.start) ? g.start : today(), note: str(g.note), noteAt: isDate(g.noteAt) ? g.noteAt : '', touched: isDate(g.touched) ? g.touched : '', paused: g.paused === true,
      steps: (Array.isArray(g.steps) ? g.steps : []).filter(p => p && isDate(p.d)).map(p => ({ id: id(p.id), t: str(p.t) || 'Step', d: p.d, n: str(p.n), k: ['official', 'check'].includes(p.k) ? p.k : 'target', done: isDate(p.done) ? p.done : '' })) })),
    ideas: (Array.isArray(x.ideas) ? x.ideas : []).filter(i => i && str(i.t)).map(i => ({ id: id(i.id), t: i.t, at: isDate(i.at) ? i.at : today() })) };
}
/* Moves a version 1 plan to the current one. Ticks, notes, edits and added steps are kept; only untouched original steps are replaced. */
function upgrade(x) {
  if (x.v >= VERSION) return x;
  const same = (p, o) => p.t === o.t && p.d === o.d && p.n === o.n && p.k === o.k;
  for (const g of x.goals) {
    const was = PLAN.old.find(o => o.id === g.id), now = PLAN.goals.find(o => o.id === g.id); if (!was || !now) continue;
    if (g.why === was.why) g.why = now.why;
    if (g.start === was.start) g.start = now.start;
    const mine = g.steps.filter(p => { const o = was.steps[+p.id.slice(g.id.length + 1)]; return !o || !p.id.startsWith(g.id + '-') || p.done || !same(p, o); });
    const gone = was.steps.filter((o, i) => !g.steps.some(p => p.id === `${g.id}-${i}`)).map(o => o.t);
    g.steps = [...mine, ...now.steps.filter(o => !gone.includes(o.t) && !mine.some(p => p.t === o.t || p.id.startsWith(g.id + '-') && was.steps[+p.id.slice(g.id.length + 1)]?.t === o.t)).map((o, i) => ({ ...o, id: `${g.id}-v2-${i}`, done: '' }))];
  }
  x.v = VERSION; return x;
}
let S, past = null, storageOK = true;
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { storageOK = false; }
  if (!raw) { S = fresh(); return; }
  try { S = upgrade(clean(JSON.parse(raw))); }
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
const boardsEnd = () => study.over() ? '' : study.exams().at(-1).exam;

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

const todoBlock = () => `<section><h2>To do today</h2>${S.todos.length ? `<ul>${S.todos.map(t => `<li class="todo ${t.done ? 'done' : ''}" style="--c:var(--act)"><button class="tick" type="button" role="checkbox" aria-checked="${!!t.done}" aria-label="${esc(t.t)}" data-a="todo" data-id="${t.id}"><i></i></button><b>${esc(t.t)}</b><button class="btn quiet" type="button" data-a="todoDel" data-id="${t.id}" aria-label="Delete ${esc(t.t)}">Delete</button></li>`).join('')}</ul>` : ''}<form class="add" data-f="todo"><input id="todo" maxlength="200" required aria-label="New task" placeholder="School work, errands, calls"><button class="btn">Add</button></form></section>`;
const habitBlock = () => { const ds = Array.from({ length: 7 }, (_, i) => plus(today(), i - 6));
  return `<section><div class="row apart"><h2>Daily habits</h2><button class="btn quiet" type="button" data-a="habits">Edit</button></div><ul>${S.habits.map(x => { const on = x.days.includes(today()); return `<li class="todo habit ${on ? 'on' : ''}" style="--c:var(--act)"><button class="tick" type="button" role="checkbox" aria-checked="${on}" aria-label="${esc(x.t)}" data-a="habit" data-id="${x.id}"><i></i></button><b>${esc(x.t)}</b><span class="week" role="img" aria-label="${ds.filter(d => x.days.includes(d)).length} of the last 7 days">${ds.map(d => `<i class="${x.days.includes(d) ? 'y' : ''}"></i>`).join('')}</span></li>`; }).join('')}</ul></section>`; };

/* ---------- screens ---------- */
const makeViews = () => ({
  today() {
    const all = open(), end = boardsEnd();
    const nextBig = all.find(x => x.p.k === 'official' && gap(x.p.d) >= 0) || all.find(x => gap(x.p.d) >= 0);
    let n, h, sub, blocks, side = '';
    const late = all.filter(x => gap(x.p.d) < 0 && !(end && x.g.id === 'boards'));
    const lateBlock = late.length ? `<section><h2>Slipped</h2><p class="soft">${late.length > 4 ? `${late.length} steps are behind. That is fine. Spread them out and carry on.` : 'Do it, move it, or delete it.'}</p>${list(late.slice(0, 4))}<div class="row" style="margin-top:8px"><button class="btn ${late.length > 4 ? 'main' : ''}" type="button" data-a="moveLate">Spread over the coming weeks</button>${late.length > 4 ? `<span class="soft small">Showing 4 of ${late.length}. One step per goal per week.</span>` : ''}</div></section>` : '';
    if (end) {
      const rest = all.filter(x => gap(x.p.d) >= 0 && x.p.d <= plus(today(), 21) && !x.p.id.startsWith('exam-')), ex = study.nextExam(), day = S.study.day.blocks, done = day.filter(b => b.done).length, run = study.streak();
      n = gap(ex.exam); h = n === 0 ? `${esc(ex.name)} paper today` : `${n === 1 ? 'day' : 'days'} until ${esc(ex.name)}`;
      sub = `${gap(end) === n ? 'This is your last board paper.' : `Last paper in ${gap(end)} days.`}`;
      side = `<div class="stats"><div><strong>${done} of ${day.length}</strong><span>blocks done today</span><div class="prog" style="--c:var(--hot)"><i style="width:${day.length ? done / day.length * 100 : 0}%"></i></div></div><div><strong>${count(run, 'day')}</strong><span>study streak</span></div>${study.bars()}</div>`;
      blocks = `${study.rateNudge()}${study.todayList()}</div><div>${todoBlock()}${habitBlock()}${stories.card()}${study.cardsDue()}${study.mistakesDue()}${lateBlock}${rest.length ? `<section><h2>Cannot wait for March</h2><p class="soft">Small jobs. Do them in a break, then go back.</p>${list(rest)}</section>` : ''}<section class="tip"><h2>Tip for today</h2><p>${esc(study.tipOfDay())}</p><a href="#tips">All study tips</a></section>`;
    } else {
      const wk = all.filter(x => gap(x.p.d) >= 0 && gap(x.p.d) <= 7), mo = all.filter(x => gap(x.p.d) > 7 && gap(x.p.d) <= 30);
      n = nextBig ? gap(nextBig.p.d) : 0; h = nextBig ? `${n === 1 ? 'day' : 'days'} until ${esc(nextBig.p.t)}` : 'Nothing left on the plan';
      sub = `${count(wk.length, 'step')} due in the next seven days.`;
      const quiet = S.goals.filter(g => !g.paused && g.start <= plus(today(), -21) && live(g).length && (!g.touched || gap(g.touched) < -21));
      blocks = `${lateBlock}<section><h2>Next seven days</h2>${wk.length ? list(wk) : '<p class="soft">Nothing due. Pick one step from the next month and start early.</p>'}</section>${mo.length ? `<section><h2>Next month</h2>${list(mo)}</section>` : ''}</div><div>${todoBlock()}${habitBlock()}${quiet.length ? `<section><h2>You may be forgetting</h2><p class="soft">No activity for three weeks or more.</p><ul>${quiet.map(g => `<li class="step" style="--c:${g.color};grid-template-columns:minmax(0,1fr) auto"><div><b>${esc(g.name)}</b><p>${esc(g.note.trim() ? 'Left off: ' + g.note.trim().slice(0, 140) : 'Next: ' + live(g)[0].t)}</p></div><a class="btn quiet" href="#g-${g.id}">Open</a></li>`).join('')}</ul></section>` : ''}`;
    }
    const age = S.backupAt ? -gap(S.backupAt) : null;
    const idea = `<section class="panel" ><h2>Something on your mind?</h2><p class="soft">Park it here and get back to work.</p>${ideaForm()}</section>`;
    const nudge = age === null || age > 30 ? `<section><p><b>${age === null ? 'No backup yet.' : `Last backup was ${age} days ago.`}</b> This plan lives only on this device. <a href="#backup" style="color:inherit">Save a copy and add the dates to your calendar</a>.</p></section>` : '';
    return `<div class="band hero"><div>${nextBig || end ? `<h1>${n ? `<span class="n">${n}</span>` : ''}${h}</h1>` : `<h1>${h}</h1>`}<p>${sub}</p></div>${side || yearMap()}</div><div class="band cols"><div>${blocks}${idea}${nudge}</div></div>`;
  },
  ...study.views, ...stories.views,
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
  more() {
    const a = [['ideas', 'Ideas for later', 'Park new projects so they stop distracting you.'], ['backup', 'Reminders and backup', 'Calendar reminders, backup, moving to a new phone.']];
    return `<div class="band"><h1>More</h1><ul class="links">${a.map(([k, t, d]) => `<li><a href="#${k}"><b>${t}</b><span class="soft">${d}</span></a></li>`).join('')}</ul>${touchOK || touch() ? `<section style="margin-bottom:28px"><h2>Fingerprint</h2><p class="soft">${touch() ? 'On. Your code still works if the fingerprint does not.' : 'Open the app with your fingerprint. Your code stays as a backup.'}</p><button class="btn ${touch() ? '' : 'main'}" type="button" data-a="${touch() ? 'touchOff' : 'touchOn'}">${touch() ? 'Turn off' : 'Turn on fingerprint'}</button></section>` : ''}${Speaker.able() ? `<section style="margin-bottom:28px"><h2>Voice</h2><p class="soft">${Speaker.on() ? 'A natural man’s voice, made by the computer on this device. It works offline.' : `Replace the phone’s voice with a natural man’s voice. It is a one-time download of about ${Speaker.SIZE} MB, so use Wi-Fi.`}</p>${Speaker.on() ? `<div class="row"><select id="vpick" aria-label="Voice" style="width:auto">${Speaker.VOICES.map(([v, n]) => `<option value="${v}" ${v === Speaker.voice() ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn" type="button" data-a="voiceTry">Listen</button><button class="btn quiet" type="button" data-a="voiceOff">Remove</button></div>` : '<button class="btn main" type="button" data-a="voiceGet">Get the better voice</button>'}</section>` : ''}<section style="margin-bottom:28px"><h2>AI assistant</h2><p class="soft">${AI.on() ? 'On. Ask doubts, or tell it what to change, in your own words. Each question goes to OpenAI with a short summary of your plan. Notes, ideas and your to-do list are not sent.' : 'Free: ask any doubt in the bar, then tap Ask Gemini or Ask ChatGPT, and your question goes there. To get answers inside this app you need an OpenAI key, which costs a little money and a parent’s permission.'}</p><div class="row"><button class="btn" type="button" data-a="aiOn">${AI.on() ? 'Change key' : 'Add an OpenAI key'}</button>${AI.on() ? '<button class="btn" type="button" data-a="aiOff">Turn off</button>' : ''}</div></section><button class="btn" type="button" data-a="lock">Lock now</button><p class="soft small" style="margin-top:12px">It also locks when you close it, or after ten minutes away.</p></div>`;
  },
  ideas() {
    return `<div class="band"><h1>Ideas for later</h1><p class="soft">New projects go here first. If one still matters in a month, turn it into a goal.</p><div style="max-width:640px">${ideaForm()}</div>${S.ideas.length ? `<ul style="margin-top:28px">${S.ideas.map(i => `<li class="step" style="grid-template-columns:minmax(0,1fr) auto"><div><b>${esc(i.t)}</b><div class="meta">Added ${nice(i.at)}</div></div><div class="row"><button class="btn quiet" type="button" data-a="promote" data-id="${i.id}">Make it a goal</button><button class="btn quiet" type="button" data-a="dropIdea" data-id="${i.id}">Delete</button></div></li>`).join('')}</ul>` : '<p style="margin-top:28px">Nothing parked yet.</p>'}</div>`;
  },
  backup() {
    return `<div class="band"><h1>Make sure you cannot forget</h1><p class="soft">Do both of these today. It takes two minutes.</p><div class="cols" style="margin-top:28px"><div>
    <section><h2>Put every date in your calendar</h2><p>Your phone will then remind you even if you never open this site again. Each date gets a reminder at 9 am the day before, and official or unconfirmed dates get another a week before. It also adds one daily reminder to open your timetable until boards end.</p><p class="soft small">iPhone: tap the button, then Add All. Google Calendar: open calendar.google.com on a computer, then Settings, Import. Google may use your calendar's own notification settings, so check they are on. If you change dates later, import into a separate calendar so you can replace it.</p><button class="btn main" type="button" data-a="ics">Download calendar file</button></section>
    <section><h2>Save a backup</h2><p>Clearing your browser or changing phones deletes this plan. Keep a copy in Drive or email it to yourself once a month.</p><p class="soft small">${S.backupAt ? `Last backup ${nice(S.backupAt)}.` : 'No backup yet.'}</p><button class="btn main" type="button" data-a="export">Download backup</button></section></div><div>
    <section><h2>Restore or move to another device</h2><p>Open After March there and choose your backup file. It replaces what is on that device.</p><label for="file" class="small">Backup file<input id="file" type="file" accept=".json,application/json"></label></section>
    <section><h2>Install it</h2><p>In your phone browser menu choose Add to Home Screen. It opens like an app and works offline.</p></section>
    <section><h2>Start over</h2><p>Brings back the original plan and removes your changes.</p><button class="btn risk" type="button" data-a="reset">Reset the plan</button></section></div></div></div>`;
  }
});
let views;
const ideaForm = () => `<form class="add" data-f="idea"><input id="idea" name="t" maxlength="300" required aria-label="New idea" placeholder="Type an idea"><button class="btn main">Park it</button></form>`;

let last = '';
function render() {
  if (!study || !S) return;
  if (study.ensure()) save();
  const h = location.hash.slice(1) || 'today', g = h.startsWith('g-') && goal(h.slice(2)), tale = h.startsWith('s-') && stories.has(h.slice(2)) && h.slice(2), v = tale ? 'story' : h.startsWith('s-') ? 'stories' : g ? 'goal' : (h !== 'goal' && h !== 'story' && Object.hasOwn(views, h)) ? h : h.startsWith('g-') ? 'goals' : 'today';
  const act = document.activeElement, keep = act?.dataset?.a && main.contains(act) ? `[data-a="${act.dataset.a}"]${act.dataset.id ? `[data-id="${act.dataset.id}"]` : ''}${act.dataset.v ? `[data-v="${act.dataset.v}"]` : ''}` : '';
  const drafts = ['idea', 'todo'].map(i => [i, $('#' + i)?.value]).filter(x => x[1]);
  stories.left(v); main.innerHTML = views[v](tale || g); document.body.classList.toggle('telling', !!tale); document.body.classList.toggle('sitting', !!$('.exam-on')); voice?.chips();
  const tab = $('.tabs [aria-current]'); if (tab) tab.parentNode.scrollLeft = tab.offsetLeft - 60;
  if (last === h) for (const [i, v] of drafts) if ($('#' + i)) $('#' + i).value = v;
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + (v === 'goal' ? 'goals' : ['stories', 'story', 'cards', 'paper', 'syllabus', 'scores', 'mistakes', 'tips', 'setup'].includes(v) ? 'study' : ['ideas', 'backup'].includes(v) ? 'more' : v) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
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
  const end = boardsEnd(), day = today().replace(/-/g, '');
  if (end) ev.push('BEGIN:VEVENT', 'UID:daily@after-march', `DTSTAMP:${stamp}`, `SEQUENCE:${Math.floor(Date.now() / 1000)}`, `DTSTART:${day}T080000`, `DTEND:${day}T081000`, `RRULE:FREQ=DAILY;UNTIL=${end.replace(/-/g, '')}T235959`, 'SUMMARY:Open After March and check the timetable', 'TRANSP:TRANSPARENT', ...alarm('PT0M', 'Check the timetable for today'), 'END:VEVENT');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//After March//Planner//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:After March', ...ev, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

/* ---------- focus timer: keeps its end time, so it survives a reload or a locked phone ---------- */
const bar = $('#timer'), TK = KEY + '-timer';
let T = null, beat = 0, audio;
const wakeAudio = () => { try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch {} };
const beep = () => { try { [0, .35, .7].forEach(d => { const o = audio.createOscillator(), v = audio.createGain(); o.frequency.value = 660; v.gain.value = .15; o.connect(v).connect(audio.destination); o.start(audio.currentTime + d); o.stop(audio.currentTime + d + .2); }); } catch {} };
const quiet = fn => { past = null; fn(); save(); render(); };
const timer$ = {
  now: () => T,
  start(t) { wakeAudio(); T = { id: t.id, label: t.label, end: Date.now() + t.min * 6e4, left: 0, rang: false }; timer$.keep(); },
  keep() { try { T ? sessionStorage.setItem(TK, JSON.stringify(T)) : sessionStorage.removeItem(TK); } catch {} clearInterval(beat); if (T && !T.left) beat = setInterval(timer$.show, 500); timer$.show(true); },
  stopFor(id) { if (T?.id === id) { T = null; timer$.keep(); } },
  show(full) {
    document.body.classList.toggle('timing', !!T); bar.hidden = !T; if (!T) { document.title = 'After March'; return; }
    const ms = T.left || T.end - Date.now(), over = ms <= 0, s = Math.max(0, Math.ceil(ms / 1000)), txt = over ? 'Time is up' : `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
    if (full === true || over && !T.rang) bar.innerHTML = `<div><strong></strong><span>${esc(T.label)}</span></div>${over ? '' : `<button class="btn" type="button" data-a="pauseTimer">${T.left ? 'Resume' : 'Pause'}</button>`}<button class="btn main" type="button" data-a="doneTimer">Done</button><button class="btn quiet" type="button" data-a="stopTimer">Stop</button>`;
    $('strong', bar).textContent = txt; document.title = over ? 'Time is up' : `${txt} ${T.label}`;
    if (over && !T.rang) { T.rang = true; timer$.keep(); clearInterval(beat); beep(); }
  }
};

/* ---------- actions ---------- */
const acts = {
  todo(id) { const t = S.todos.find(t => t.id === id); change(t.done ? 'Marked as not done' : 'Done', () => t.done = t.done ? '' : today()); },
  todoDel(id) { change('Task deleted', () => S.todos = S.todos.filter(t => t.id !== id)); },
  habit(id) { const x = S.habits.find(x => x.id === id), on = x.days.includes(today()); change(on ? 'Unticked' : 'Nice', () => x.days = on ? x.days.filter(d => d !== today()) : [...x.days, today()]); },
  habits() { ask('Daily habits', `<label for="hb">One per line. Four or five is plenty.<textarea id="hb" name="t" rows="6">${esc(S.habits.map(x => x.t).join('\n'))}</textarea></label>`, f => change('Saved', () => S.habits = [...new Set(f.t.split('\n').map(x => x.trim()).filter(Boolean))].map(t => S.habits.find(x => x.t === t) || { id: uid(), t, days: [] }))); },
  pauseTimer() { if (T.left) { T.end = Date.now() + T.left; T.left = 0; } else T.left = Math.max(1, T.end - Date.now()); timer$.keep(); },
  stopTimer() { T = null; timer$.keep(); },
  doneTimer() { const id = T.id, b = S.study.day.blocks.find(b => b.id === id); T = null; timer$.keep(); if (b && !b.done) acts.blk(id); else if (!b) toast('That block has been replanned. Tick it on the timetable if you finished it.'); },
  lock() { lock(); },
  voiceTry() { voice.sample(); },
  voiceOff() { Speaker.remove().then(() => { if (S) render(); toast('Voice removed. The phone’s own voice is back.'); }); },
  async voiceGet() {
    if (Speaker.busy()) return toast('Already downloading. You can keep using the app.');
    const tell = p => { const t = `Downloading the voice, ${p}%`; for (const b of document.querySelectorAll('#vget,[data-a=voiceGet]')) b.textContent = t; }; tell(0);
    try { await Speaker.download(tell); $('#vget').hidden = true; if (!S) return; render(); toast('The new voice is ready'); voice.sample(); }
    catch { for (const b of document.querySelectorAll('#vget,[data-a=voiceGet]')) b.textContent = 'Get the better voice'; if (S) toast('The download stopped. Check the internet and free space, then try again. It continues from where it was.'); }
  },
  aiOn() {
    ask('Turn on AI', `<p>OpenAI allows ages 13 to 17 only with a parent's permission, so do this together.</p><ol class="steps"><li>A parent makes an account at <a href="https://platform.openai.com" target="_blank" rel="noopener">platform.openai.com</a>.</li><li>Under Billing, add 5 dollars and turn off auto-reload.</li><li>Under API keys, make a new key used only here.</li><li>Paste it below. Never send it to anyone.</li></ol><label for="aik">OpenAI key<input id="aik" name="k" type="password" required autocomplete="off" spellcheck="false" pattern="\\s*sk-[\\w\\-]{20,}\\s*" title="It starts with sk-"></label><p class="soft small">The key is saved only on this device. It is not in your backups.</p>`, async f => {
      toast('Checking the key'); const r = await AI.check(f.k); if (!S) return;
      if (r === 'bad') return toast('OpenAI did not accept that key. Copy it again.');
      if (!AI.setKey(f.k)) return toast('This browser is blocking storage, so the key was not saved.');
      voice.chips(); render(); toast(r === 'ok' ? 'AI is on. Ask it anything.' : 'Key saved, but I could not check it. Try a question.');
    }, { ok: 'Turn on' });
  },
  aiOff() { AI.setKey(''); AI.forget(); voice.chips(); render(); toast('AI is off and the key is removed from this device'); },
  touchOn() { touchOn(); }, touchOff() { try { localStorage.removeItem(TOUCH); } catch {} render(); toast('Fingerprint turned off'); },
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
  reset() { ask('Reset the plan?', '<p>Your changes, notes and ideas will be removed. Download a backup first if you are unsure.</p>', () => change('Plan reset', () => { S = fresh(); study.sync(); }), { ok: 'Reset' }); },
  undo() { if (past) { S = JSON.parse(past); past = null; save(); render(); toast('Undone'); } }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && Object.hasOwn(acts, b.dataset.a)) acts[b.dataset.a](b.dataset.id, b.dataset.v); });
document.addEventListener('submit', e => {
  const f = e.target.dataset.f; if (!f) return; e.preventDefault();
  if (f === 'setup') return study.saveSetup(e.target);
  const i = $('#' + f), t = i.value.trim(); i.value = ''; if (!t) return;
  change(f === 'idea' ? 'Parked' : 'Added', () => f === 'idea' ? S.ideas.unshift({ id: uid(), t, at: today() }) : S.todos.push({ id: uid(), t, done: '' })); $('#' + f)?.focus({ preventScroll: true });
});
document.addEventListener('change', e => { if (e.target.id === 'vpick') { Speaker.pick(e.target.value); voice.sample(); } });
document.addEventListener('input', e => { if (e.target.id !== 'note') return; const g = goal(e.target.dataset.id); past = null; g.note = e.target.value; g.noteAt = g.touched = today(); save(); $('#noteAt').textContent = 'Saved'; toastEl.hidden = storageOK; if (!storageOK) toast(''); });
document.addEventListener('change', async e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  try { const next = upgrade(clean(JSON.parse(await e.target.files[0].text()))); change('Backup restored', () => { S = next; study.sync(); }); }
  catch { toast('That file is not an After March backup. Nothing was changed.'); }
  if ($('#file')) $('#file').value = '';
});
addEventListener('hashchange', render);
addEventListener('storage', e => { if (S && e.key === KEY && !dlg.open) { load(); past = null; render(); } });

/* ---------- lock: the plan in plan.js is encrypted, and the right code is the only thing that opens it ---------- */
const OPEN = KEY + '-open', AWAY = KEY + '-away', FAIL = KEY + '-fails', gate = $('#gate'), code = $('#code'), gmsg = $('#gmsg');
const ses = { get(k) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} } };
const bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
async function decrypt(pin) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(VAULT.salt), iterations: VAULT.rounds }, raw, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(VAULT.iv) }, key, bytes(VAULT.data)));
}
/* ---------- fingerprint: the phone checks it and only answers yes or no. The code itself is never stored. ---------- */
const TOUCH = KEY + '-touch', tbtn = $('#touch');
let touchOK = false, asking = false;
const touch = () => { try { const t = JSON.parse(localStorage.getItem(TOUCH)); return t && t.id && t.salt === VAULT.salt ? t : null; } catch { return null; } };
const keepTouch = (id, text) => localStorage.setItem(TOUCH, JSON.stringify({ id, salt: VAULT.salt, plan: text }));
const verified = r => (new Uint8Array(r.response.authenticatorData ?? r.response.getAuthenticatorData())[32] & 4) !== 0;
async function touchOn() {
  try {
    const r = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'After March' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'After March', displayName: 'After March' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
    if (!S) return;
    keepTouch(btoa(String.fromCharCode(...new Uint8Array(r.rawId))), ses.get(OPEN) || JSON.stringify(PLAN)); render(); toast('Fingerprint is on');
  } catch (e) { toast(e?.name === 'NotAllowedError' ? 'Fingerprint was cancelled. Nothing changed.' : 'This phone or browser could not set up fingerprint. Your code still works.'); }
}
async function touchOpen(auto) {
  const t = touch(); if (!t || asking || S) return; asking = true; gmsg.textContent = '';
  try {
    const r = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: bytes(t.id), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
    if (!verified(r)) throw Error('not verified');
    if (!S) { ses.set(OPEN, t.plan); start(t.plan); }
  } catch { if (!auto && !S) gmsg.textContent = 'Fingerprint did not work. Try again or use your code.'; }
  asking = false;
}
const showTouch = () => { tbtn.hidden = !touch(); };
tbtn.addEventListener('click', () => touchOpen(false));
window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.().then(y => { touchOK = y; if (S && location.hash === '#more') render(); }).catch(() => {});

function start(text) {
  PLAN = JSON.parse(text);
  study ??= makeStudy({ get S() { return S; }, esc, uid, today, gap, plus, nice, fmt, count, change, ask, isDate, render, toast, quiet, beep, wakeAudio, acts, timer: timer$ });
  stories ??= makeStories({ get S() { return S; }, esc, uid, today, count, change, render, toast, save, page: study.page, leave: (a, q) => voice.leave(a, q), pickVoice: () => voice.pickVoice() });
  views ??= makeViews(); for (const m of [study, stories]) for (const k in m.acts) acts[k] = m.acts[k];
  voice ??= makeVoice({ get S() { return S; }, esc, uid, today, gap, nice, fmt, count, change, isDate, render, toast, study, stories, acts, timer: timer$, canUndo: () => !!past, mark: () => past, hush: () => { toastEl.hidden = true; },
    group(fn) { const before = JSON.stringify(S); fn(); if (S && JSON.stringify(S) !== before) past = before; } });
  voice.chips();
  load(); S.todos = S.todos.filter(t => !t.done || t.done === today()); study.sync(); save();
  document.documentElement.classList.remove('locked'); gate.hidden = true; render();
  try { T = JSON.parse(ses.get(TK)); } catch { T = null; } timer$.keep();
  if (!storageOK) toast('');
  navigator.storage?.persist?.().catch(() => {});
}
function lock() {
  stories?.end();
  voice?.close(); voice?.reset();
  ses.set(OPEN, null); if (dlg.open) dlg.close(); main.innerHTML = ''; toastEl.hidden = true; past = null; S = null; last = '';
  T = null; clearInterval(beat); bar.hidden = true; document.body.classList.remove('timing'); document.title = 'After March';
  document.documentElement.classList.add('locked'); gate.hidden = false; code.value = ''; gmsg.textContent = ''; showTouch(); (touch() ? tbtn : code).focus();
}
const fails = () => { try { return JSON.parse(localStorage.getItem(FAIL)) || { n: 0, until: 0 }; } catch { return { n: 0, until: 0 }; } };
gate.addEventListener('submit', async e => {
  e.preventDefault(); const f = fails(), wait = Math.ceil((f.until - Date.now()) / 1000), btn = $('button', gate);
  if (wait > 0) { gmsg.textContent = `Too many tries. Wait ${wait} seconds.`; return; }
  if (!window.crypto?.subtle) { gmsg.textContent = 'Open this page with https to unlock it.'; return; }
  btn.disabled = true; gmsg.textContent = 'Opening';
  try {
    const text = await decrypt(code.value.trim());
    try { localStorage.removeItem(FAIL); const old = JSON.parse(localStorage.getItem(TOUCH)); if (old?.id && old.salt !== VAULT.salt) keepTouch(old.id, text); } catch {} ses.set(OPEN, text); code.value = ''; gmsg.textContent = ''; start(text);
  } catch (err) {
    if (err?.name !== 'OperationError') { console.error(err); gmsg.textContent = 'Something went wrong. Reload the page and try again.'; }
    else { f.n++; if (f.n % 5 === 0) f.until = Date.now() + 3e4 * (f.n / 5); try { localStorage.setItem(FAIL, JSON.stringify(f)); } catch {} gmsg.textContent = 'Wrong code.'; code.select(); }
  }
  btn.disabled = false;
});
let day = today();
const stale = () => { const a = +ses.get(AWAY); return a && Date.now() - a > 6e5 && !T; };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { ses.set(AWAY, String(Date.now())); return; }
  if (S && stale()) { lock(); touchOpen(true); } ses.set(AWAY, null);
  if (S && day !== today() && !dlg.open) { day = today(); render(); }
});
setInterval(() => { if (S && day !== today() && !dlg.open && !document.hidden) { day = today(); render(); } }, 3e4);

const held = ses.get(OPEN); try { T = JSON.parse(ses.get(TK)); } catch {}
if (held && !stale()) { try { start(held); } catch (e) { console.error(e); lock(); } } else { T = null; showTouch(); if (touch()) touchOpen(true); else code.focus(); }
ses.set(AWAY, null);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
