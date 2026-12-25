'use strict';
/* Study screens: timetable, syllabus, scores, mistakes, tips and set up. h = helpers from app.js. */
function makeStudy(h) {
  const { esc, uid, today, gap, plus, nice, fmt, count, change, ask, isDate } = h, P = Planner;
  const st = () => h.S.study;
  const subject = id => st().subjects.find(s => s.id === id);
  const LV = { 1: 'Weak', 2: 'Okay', 3: 'Strong' }, KIND = { learn: 'Learn', revise: 'Recall', practise: 'Practise', final: 'Final recall', paper: 'Full paper' };
  const WHY = ['Did not know it', 'Silly slip', 'Forgot it', 'Ran out of time'], BOX = [1, 3, 7, 16];
  const hm = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
  const mins = b => b.kind === 'paper' ? P.PAPER : P.BLOCK;
  const nowMin = () => { const d = new Date(); const m = d.getHours() * 60 + d.getMinutes(); return m < 180 ? m + 1440 : m; };
  const exams = () => P.active(st()).filter(s => s.exam).sort((a, b) => a.exam < b.exam ? -1 : 1);
  const nextExam = () => exams().find(s => gap(s.exam) >= 0);
  const blockName = b => { const s = subject(b.s); return b.kind === 'paper' ? `${s?.name || ''} sample paper` : b.cs.map(id => s?.chapters.find(c => c.id === id)?.n).filter(Boolean).join(', ') || s?.name || ''; };

  /* ----- data ----- */
  const fresh = list => ({ v: 2, by: '2027-01-03', rated: false, subjects: list.map(s => ({ pre: '', ...s, papers: 0, lastPaper: '', chapters: s.chapters.map(([n, m], i) => ({ id: `${s.id}-${i}`, n, m, lv: 2, got: 0, rev: 0, last: '' })) })),
    schoolDays: [1, 2, 3, 4, 5], holidayTill: '2027-01-03', leaveFrom: '2027-02-01', startFree: '08:30', startSchool: '16:30', perFree: 14, perSchool: 7, bed: '01:00', off: [], day: { d: '', blocks: [] }, log: {}, scores: [], mistakes: [], cards: [], told: {}, place: null });
  function clean(x, list) {
    const f = fresh(list); if (!x || typeof x !== 'object' || !Array.isArray(x.subjects)) return f;
    const arr = v => Array.isArray(v) ? v.filter(i => i && typeof i === 'object') : [], str = (v, d = '') => typeof v === 'string' ? v : d, int = (v, a, b, d) => Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
    const id = v => /^[\w-]{1,60}$/.test(v) ? v : uid(), date = (v, d = '') => isDate(v) ? v : d, time = (v, d) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d;
    const o = { ...f, rated: x.rated === true };
    o.subjects = arr(x.subjects).map(s => ({ id: id(s.id), name: str(s.name, 'Subject'), color: /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#17616b', exam: date(s.exam), pre: date(s.pre), on: s.on === true, max: int(s.max, 1, 200, 80), papers: int(s.papers, 0, 999, 0), lastPaper: date(s.lastPaper),
      chapters: arr(s.chapters).map(c => ({ id: id(c.id), n: str(c.n, 'Chapter'), m: int(c.m, 1, 80, 5), lv: [1, 2, 3].includes(c.lv) ? c.lv : 2, got: int(c.got, 0, 99, 0), rev: int(c.rev, 0, 999, 0), last: date(c.last) })) }));
    o.schoolDays = Array.isArray(x.schoolDays) ? x.schoolDays.filter(n => Number.isInteger(n) && n >= 0 && n < 7) : f.schoolDays;
    for (const k of ['holidayTill', 'leaveFrom', 'by']) o[k] = date(x[k], f[k]);
    for (const k of ['startFree', 'startSchool', 'bed']) o[k] = time(x[k], f[k]);
    o.perFree = int(x.perFree, 0, 15, 14); o.perSchool = int(x.perSchool, 0, 9, 7); o.off = Array.isArray(x.off) ? x.off.filter(isDate) : [];
    const known = b => o.subjects.some(s => s.id === b.s) && KIND[b.kind];
    o.day = { d: date(x.day?.d), short: int(x.day?.short, 0, 30, 0), blocks: arr(x.day?.blocks).filter(known).map(b => ({ id: id(b.id), s: b.s, kind: b.kind, cs: Array.isArray(b.cs) ? b.cs.map(String) : [], t: time(b.t, '09:00'), done: b.done === true, prev: b.prev && typeof b.prev === 'object' ? b.prev : null })) };
    o.log = Object.fromEntries(Object.entries(x.log && typeof x.log === 'object' ? x.log : {}).filter(([d, m]) => isDate(d) && Number.isFinite(m) && m > 0));
    o.scores = arr(x.scores).filter(p => isDate(p.d) && Number.isFinite(p.got) && Number.isFinite(p.max) && p.max > 0).map(p => ({ id: id(p.id), s: str(p.s), d: p.d, got: p.got, max: p.max, parts: arr(p.parts).filter(q => Number.isFinite(q.got) && Number.isFinite(q.max) && q.max > 0).map(q => ({ n: str(q.n, 'Section'), got: q.got, max: q.max, min: int(q.min, 0, 400, 0) })) }));
    o.cards = arr(x.cards).filter(c => str(c.q)).map(c => ({ id: id(c.id), s: str(c.s), q: c.q, a: str(c.a), box: int(c.box, 0, 9, 0), due: date(c.due, today()) }));
    o.mistakes = arr(x.mistakes).filter(m => str(m.t)).map(m => ({ id: id(m.id), s: str(m.s), t: m.t, fix: str(m.fix), why: WHY.includes(m.why) ? m.why : WHY[0], box: int(m.box, 0, 4, 0), due: date(m.due, today()) }));
    o.told = Object.fromEntries(Object.entries(x.told && typeof x.told === 'object' ? x.told : {}).filter(([k, v]) => /^[\w-]{1,60}$/.test(k) && Array.isArray(v)).map(([k, v]) => [k, [...new Set(v.filter(n => Number.isInteger(n) && n >= 0 && n < 30))]]));
    o.place = typeof x.place?.c === 'string' && Number.isInteger(x.place.i) && x.place.i >= 0 ? { c: x.place.c, i: x.place.i } : null;
    if (x.v !== 2) { o.bed = f.bed; o.perFree = Math.max(o.perFree, f.perFree); o.perSchool = Math.max(o.perSchool, f.perSchool); o.fix = true; }   /* later nights, earlier finish */
    if (x.fix === true) o.fix = true;
    return o;
  }
  const over = () => { const e = exams(); return !e.length || gap(e.at(-1).exam) < 0; };
  /* short = the smaller number of units chosen for a bad day. It survives rebuilds until the day ends or it is cleared. */
  function replan(short) {
    const s = st(), d = today(), same = s.day.d === d, done = same ? s.day.blocks.filter(b => b.done) : [], n = Number.isInteger(short) ? short : same ? s.day.short || 0 : 0;
    let blocks = P.today(s, d, nowMin(), done);
    if (n) blocks = P.keepBest(s, d, blocks, Math.max(0, n - done.reduce((t, b) => t + P.units(b), 0)), nowMin());
    s.day = { d, short: n, blocks };
  }
  const ensure = () => { if (st().fix || st().day.d !== today()) { delete st().fix; replan(); return true; } return false; };
  /* Keeps the exam dates on the Board exams goal, the year view and the calendar file in step with Set up. */
  function sync() {
    const g = h.S.goals.find(g => g.id === 'boards'); if (!g) return;
    const want = exams();
    g.steps = g.steps.filter(p => !p.id.startsWith('exam-') || want.some(s => `exam-${s.id}` === p.id));
    for (const s of want) { const p = g.steps.find(p => p.id === `exam-${s.id}`), t = `${s.name} board paper`; if (p) { p.d = s.exam; p.t = t; } else g.steps.push({ id: `exam-${s.id}`, t, d: s.exam, k: 'official', n: 'Match this with your admit card.', done: '' }); }
  }
  const streak = () => { let d = today(), n = 0; if (!st().log[d]) d = plus(d, -1); while (st().log[d]) { n++; d = plus(d, -1); } return n; };
  const dueMistakes = () => st().mistakes.filter(m => m.box < 4 && gap(m.due) <= 0);

  /* ----- pieces ----- */
  const tag = s => s ? `<span class="tag" style="--c:${s.color}"><span class="dot"></span>${esc(s.name)}</span>` : '';
  const how = b => TIPS.bySubject[b.s]?.[b.kind] || TIPS.how[b.kind];
  const blockRow = (b, tip) => { const s = subject(b.s);
    return `<li class="blk ${b.done ? 'done' : ''}" style="--c:${s?.color}"><time>${b.t}</time><button class="tick" type="button" role="checkbox" aria-checked="${b.done}" aria-label="${esc(blockName(b))}" data-a="blk" data-id="${b.id}"><i></i></button>
      <div><b>${esc(blockName(b))}</b><div class="meta">${tag(s)}<span>${KIND[b.kind]}</span><span>${hm(mins(b))}</span></div>${tip ? `<p>${how(b)}</p>` : ''}</div>${b.done ? '' : `<button class="btn go" type="button" data-a="start" data-id="${b.id}" aria-label="Start timer for ${esc(blockName(b))}">Start</button>`}</li>`; };
  function todayList() {
    const { blocks } = st().day, ex = exams().filter(s => s.exam === today()), open = blocks.filter(b => !b.done).length;
    return `<section><div class="row apart"><h2>Today's timetable</h2><div class="row tight">${open > 1 ? '<button class="btn quiet" type="button" data-a="short">Short on time</button>' : ''}<button class="btn quiet" type="button" data-a="replan">Replan from now</button></div></div>
      ${paperOn() ? '<p class="note"><b>A sample paper is running.</b> <a href="#paper">Go back to it</a></p>' : ''}${st().day.short ? '<p class="soft small">Short day. Only the blocks that matter most are here and the rest moved to later days. Replan from now brings back a full day.</p>' : ''}
      ${ex.length ? `<p class="exam">${esc(ex.map(s => s.name).join(' and '))} paper today at 10:30. You have done the work. Read every question twice.</p>` : ''}
      ${blocks.length ? `<ul class="blks">${blocks.map(b => blockRow(b, b === blocks.find(x => !x.done))).join('')}</ul>${open ? '' : '<p style="margin-top:14px"><b>Everything for today is done.</b> Stop here and rest. Tomorrow is already planned.</p>'}` : `<p class="soft">${st().off.includes(today()) ? 'Day off.' : 'No study time left today. Sleep well. Tomorrow is already planned.'}</p>`}</section>`;
  }
  const bars = () => { const ds = Array.from({ length: 7 }, (_, i) => plus(today(), i - 6)), top = Math.max(300, ...ds.map(d => st().log[d] || 0));
    if (!ds.some(d => st().log[d])) return '<p class="wide">Tick your first block and your study hours for the week will build up here.</p>';
    return `<div class="bars" role="img" aria-label="Study time, last seven days: ${ds.map(d => `${fmt(d, { weekday: 'long' })} ${hm(st().log[d] || 0)}`).join(', ')}">${ds.map(d => { const m = st().log[d] || 0; return `<div><small>${m ? (m / 60).toFixed(1).replace('.0', '') + ' h' : ''}</small><i style="height:${m / top * 100}%"></i><span>${fmt(d, { weekday: 'narrow' })}</span></div>`; }).join('')}</div>`; };
  const mistakeRow = m => `<li class="mis" style="--c:${subject(m.s)?.color || '#888888'}"><b>${esc(m.t)}</b><div class="meta">${tag(subject(m.s))}<span>${esc(m.why)}</span><span>${m.box > 3 ? 'Fixed' : gap(m.due) <= 0 ? 'Due now' : `Again ${nice(m.due)}`}</span></div>${m.fix ? `<details><summary>Show the right answer</summary><p>${esc(m.fix)}</p></details>` : ''}<div class="row">${m.box < 4 && gap(m.due) <= 0 ? `<button class="btn" type="button" data-a="misOk" data-id="${m.id}">Got it right</button><button class="btn" type="button" data-a="misNo" data-id="${m.id}">Missed again</button>` : ''}<button class="btn quiet" type="button" data-a="misEdit" data-id="${m.id}" aria-label="Edit ${esc(m.t)}">Edit</button></div></li>`;
  const mistakesDue = () => { const due = dueMistakes(); return `<section><div class="row apart"><h2>Mistakes to retry</h2><button class="btn quiet" type="button" data-a="misNew">Add one</button></div>${due.length ? `<ul>${due.slice(0, 3).map(mistakeRow).join('')}</ul>${due.length > 3 ? `<a class="btn" href="#mistakes">See all ${due.length}</a>` : ''}` : '<p class="soft">Nothing due. Whenever you lose a mark, add it here. It will come back until you get it right.</p>'}</section>`; };
  const tipOfDay = () => TIPS.general[P.num(today()) % TIPS.general.length];
  const tabs = on => `<div class="tabs scroll">${[['study', 'Timetable'], ['stories', 'Stories'], ['cards', 'Cards'], ['paper', 'Paper'], ['syllabus', 'Syllabus'], ['scores', 'Scores'], ['mistakes', 'Mistakes'], ['tips', 'Tips'], ['setup', 'Set up']].map(([k, t]) => `<a href="#${k}" ${k === on ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</div>`;
  const page = (on, title, sub, body) => `<div class="band">${tabs(on)}<h1>${title}</h1><p class="soft">${sub}</p>${body}</div>`;
  const rateNudge = () => st().rated ? '' : `<p class="note"><b>Make this timetable yours.</b> Every chapter is set to Okay right now. <a href="#syllabus">Mark your weak and strong chapters</a> and it will rebuild around them. Takes three minutes.</p>`;

  /* ----- recall cards: a card comes back after 1, 2, 4, 8, 16 then 30 days, but always before the exam ----- */
  const WAIT = [1, 2, 4, 8, 16, 30];
  let deck = null;
  const cardDue = () => st().cards.filter(c => gap(c.due) <= 0);
  const cardsDue = () => { const n = cardDue().length; return `<section><h2>Recall cards</h2>${n ? `<p class="soft">${count(n, 'card')} due. About ${Math.max(1, Math.round(n / 4))} min.</p><button class="btn main" type="button" data-a="deck">Start</button>` : `<p class="soft">${st().cards.length ? 'All done for today.' : 'Formulas, dates and definitions, tested a little every day.'}</p>${st().cards.length ? '' : '<a class="btn" href="#cards">Set up cards</a>'}`}</section>`; };
  function nextDue(c, days) { const ex = [subject(c.s)?.pre, subject(c.s)?.exam].filter(x => x && gap(x) > 1).sort()[0], d = plus(today(), days); return ex && d >= ex ? plus(ex, -1) : d; }

  /* ----- sample paper mode ----- */
  const SEC = {
    maths: [['Section A, 1 mark each', 20, 30], ['Section B, 2 marks each', 10, 20], ['Section C, 3 marks each', 18, 40], ['Section D, 5 marks each', 20, 45], ['Section E, case studies', 12, 30]],
    science: [['Biology', 30, 62], ['Chemistry', 25, 51], ['Physics', 25, 52]],
    sst: [['History', 20, 41], ['Geography', 20, 42], ['Political Science', 20, 41], ['Economics', 20, 41]],
    english: [['Reading', 20, 40], ['Grammar and writing', 20, 45], ['Literature', 40, 80]],
    hindi: [['Unseen passages', 14, 28], ['Grammar', 16, 30], ['Textbooks', 30, 62], ['Writing', 20, 45]],
    computer: [['Objective questions', 24, 40], ['Written questions', 26, 65]]
  };
  const secOf = id => SEC[id] || [['First half', 40, 82], ['Second half', 40, 83]], READ = 15, CHECK = 15, PK = 'after-march-paper';
  let paper = null, stage = '', pick = '';
  const readPaper = () => { try { const p = JSON.parse(localStorage.getItem(PK)); paper = p && subject(p.s) && Number.isFinite(p.at) && Array.isArray(p.done) ? p : null; } catch { paper = null; } };
  const paperOn = () => { if (!paper) readPaper(); return paper; };
  const keepPaper = () => { try { paper ? localStorage.setItem(PK, JSON.stringify(paper)) : localStorage.removeItem(PK); } catch {} };
  const wall = t => { const d = new Date(t); return P.clock(d.getHours() * 60 + d.getMinutes()); };
  function paperState() {
    const secs = secOf(paper.s), len = secs.reduce((n, s) => n + s[2], 0) + CHECK, write = paper.at + READ * 6e4, end = write + len * 6e4, now = Date.now();
    const st = now < write ? 'read' : now >= end ? 'over' : now >= end - CHECK * 6e4 ? 'check' : 'write';
    return { secs, len, write, end, st, left: Math.max(0, (st === 'read' ? write : end) - now) };
  }
  const hms = ms => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), p = n => String(n).padStart(2, '0'); return `${h ? h + ':' : ''}${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
  setInterval(() => {
    if (!h.S || !paper) return; const x = paperState(), el = document.getElementById('pclock');
    if (el) el.textContent = hms(x.left);
    if (stage && stage !== x.st) { stage = x.st; h.beep(); if (el && !document.querySelector('dialog[open]')) h.render(); } else stage = x.st;
  }, 500);
  let wake = null; const awake = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch {} };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && paper) awake(); });

  /* ----- screens ----- */
  let allDays = false;
  const views = {
    study() {
      if (over()) return page('study', 'Boards are done', 'Nothing left to plan here. Your next steps are on Today and Goals.', '');
      const { days, late } = P.run(st(), today(), st().day), show = allDays ? days : days.slice(0, 15);
      const papers = days.reduce((n, d) => n + d.blocks.filter(b => b.kind === 'paper' && !b.done).length, 0), time = days.reduce((n, d) => n + d.blocks.filter(b => !b.done).reduce((n, b) => n + mins(b), 0), 0);
      const lastLearn = days.filter(d => d.blocks.some(b => b.kind === 'learn' && !b.done)).at(-1);
      return page('study', 'Your boards timetable', 'Rebuilt every day from what you actually finished, so a missed block is moved, never lost.', `${rateNudge()}
        ${late.length ? `<p class="note bad"><b>Not enough time as set.</b> ${esc(late.map(l => `${l.s}: ${count(l.n, 'chapter')}`).join(', '))} would not be fully covered before the exam. Add study blocks in <a href="#setup">Set up</a>, or re-rate chapters you already know.</p>` : ''}
        ${lastLearn && lastLearn.d > st().by && today() <= st().by ? `<p class="note bad"><b>The syllabus does not fit before ${nice(st().by)}.</b> New chapters run on until ${nice(lastLearn.d)}. Add blocks in <a href="#setup">Set up</a>, or mark chapters you already know as Strong.</p>` : ''}
        <dl class="facts"><div><dt>Study time left</dt><dd>${Math.round(time / 60)} hours</dd></div><div><dt>Full papers planned</dt><dd>${papers}</dd></div><div><dt>Syllabus finished on</dt><dd>${lastLearn ? fmt(lastLearn.d, { day: 'numeric', month: 'short' }) : 'Done'}</dd></div></dl>
        ${show.map(dayRow).join('')}<div class="row noprint" style="margin-top:20px">${days.length > 15 ? `<button class="btn main" type="button" data-a="allDays">${allDays ? 'Show two weeks' : `Show all ${days.length} days`}</button>` : ''}<button class="btn" type="button" data-a="print">Print timetable</button></div>`);
    },
    cards() {
      const all = st().cards, due = cardDue();
      if (deck) {
        deck.q = deck.q.filter(id => all.some(c => c.id === id));
        const c = all.find(c => c.id === deck.q[0]);
        if (!c) { const { ok, no } = deck; deck = null; return page('cards', 'Done for today', `${ok} right first time, ${no} missed. The missed ones come back tomorrow.`, '<a class="btn main" href="#today">Back to today</a>'); }
        return page('cards', 'Recall cards', `${count(deck.q.length, 'card')} left. Say the answer before you look.`, `<div class="card" style="--c:${subject(c.s)?.color || '#17616b'}"><div class="meta">${tag(subject(c.s))}</div><p class="q">${esc(c.q)}</p>${deck.open ? `<p class="a">${esc(c.a)}</p>` : ''}</div>
          <div class="row">${deck.open ? '<button class="btn main big" type="button" data-a="knew" autofocus>Knew it</button><button class="btn big" type="button" data-a="missed">Missed it</button>' : '<button class="btn main big" type="button" data-a="flip" autofocus>Show answer</button>'}<button class="btn quiet" type="button" data-a="deckEnd">Stop</button></div>`);
      }
      const starters = P.active(st()).filter(s => STARTER[s.id] && !all.some(c => c.id.startsWith(`st-${s.id}-`)));
      return page('cards', 'Recall cards', 'A few minutes a day. Cards you miss come back tomorrow, cards you know come back later, and all of them return before the exam.', `<div class="row">${due.length ? `<button class="btn main" type="button" data-a="deck">Start, ${due.length} due</button>` : ''}<button class="btn ${due.length ? '' : 'main'}" type="button" data-a="cardNew">Add a card</button><button class="btn" type="button" data-a="cardMany">Add many</button></div>
        ${starters.length ? `<section class="panel" style="margin-top:28px"><h2>Ready-made cards</h2><p class="soft">Key formulas, reactions and dates. Up to 12 new ones a day from each set. Check any that look different from your NCERT book.</p><div class="row">${starters.map(s => `<button class="btn" type="button" data-a="starter" data-id="${s.id}">Add ${STARTER[s.id].split('\n').length} for ${esc(s.name)}</button>`).join('')}</div></section>` : ''}
        ${all.length ? P.active(st()).map(s => { const r = all.filter(c => c.s === s.id); return r.length ? `<details class="deck" style="--c:${s.color}"><summary>${esc(s.name)}, ${count(r.length, 'card')}</summary><ul>${r.map(c => `<li class="line"><div><b>${esc(c.q)}</b><p class="soft">${esc(c.a)}</p></div><button class="btn quiet" type="button" data-a="cardEdit" data-id="${c.id}" aria-label="Edit ${esc(c.q)}">Edit</button></li>`).join('')}</ul></details>` : ''; }).join('') : '<p style="margin-top:28px">No cards yet. Add the ready-made ones, then write your own for whatever you keep forgetting.</p>'}`);
    },
    paper() {
      if (paperOn()) {
        const x = paperState(), s = subject(paper.s), cur = paper.done.findIndex(v => !v); let t = x.write; stage ||= x.st;
        const head = { read: 'Reading time', write: 'Time left', check: 'Last 15 minutes. Check your answers', over: 'Time is up. Pens down' }[x.st];
        return `<div class="band exam-on"><h1>${esc(s.name)} paper</h1><p>${head}</p><div id="pclock" role="timer">${hms(x.left)}</div>
          <ol>${x.secs.map(([n, m, min], i) => { const from = t; t += min * 6e4; const d = paper.done[i], late = d ? Math.round((d - t) / 6e4) : 0; return `<li class="${d ? 'fin' : i === cur && x.st !== 'read' ? 'cur' : ''}"><div><b>${esc(n)}</b><span>${m} marks, ${wall(from)} to ${wall(t)}</span></div>${d ? `<em>${late > 0 ? `${late} min behind` : late < 0 ? `${-late} min ahead` : 'On time'}</em>` : x.st === 'read' ? '' : `<button class="btn" type="button" data-a="secDone" data-id="${i}">Finished</button>`}</li>`; }).join('')}<li class="${x.st === 'check' ? 'cur' : ''}"><div><b>Check everything</b><span>${wall(t)} to ${wall(x.end)}</span></div></li></ol>
          <div class="row">${x.st === 'read' ? '<button class="btn main" type="button" data-a="skipRead">Start writing now</button>' : '<button class="btn main" type="button" data-a="paperEnd">Finish and enter marks</button>'}<button class="btn" type="button" data-a="paperQuit">Quit</button></div><p class="small">No pause, like the real exam. The clock keeps running if you close the app.</p></div>`;
      }
      const act = P.active(st()), planned = st().day.blocks.find(b => b.kind === 'paper' && !b.done), id = act.some(s => s.id === pick) ? pick : planned?.s || act[0]?.id; if (!id) return page('paper', 'Sample paper', 'Turn on a subject in Set up first.', '');
      pick = id; const secs = secOf(id), len = secs.reduce((n, s) => n + s[2], 0) + CHECK;
      return page('paper', 'Sample paper mode', 'Print or open a paper, clear the desk, and put the phone where you can see the clock but not reach it.', `<div class="cols" style="margin-top:20px"><section><label for="psub">Subject<select id="psub">${act.map(s => `<option value="${s.id}" ${s.id === id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label><ul>${[['Reading time', 0, READ], ...secs, ['Check everything', 0, CHECK]].map(([n, m, min]) => `<li class="line"><div><b>${esc(n)}</b>${m ? `<div class="meta">${m} marks</div>` : ''}</div><span>${min} min</span></li>`).join('')}</ul><button class="btn main big" type="button" data-a="paperGo" data-id="${id}" style="margin-top:18px">Start ${hm(len + READ)}</button></section><section><h2>How to use it</h2><p>Write on paper. Tap Finished after each section to see if you are ahead or behind.</p><p>Afterwards, mark it with the CBSE marking scheme and enter marks for each section. Scores will show which section costs you most.</p><p class="soft small">Section marks follow the recent pattern. If your paper is split differently, go by the paper.</p></section></div>`);
    },
    syllabus() {
      return page('syllabus', 'Syllabus', 'Be strict. Strong means you could answer any question on it tomorrow. Weak chapters get more time.', P.active(st()).map(s => { const got = s.chapters.filter(c => !P.toLearn(st(), c, today())).length;
        return `<section class="subj" style="--c:${s.color}"><div class="row apart"><div><h2>${esc(s.name)}</h2><p class="soft small">${got} of ${s.chapters.length} chapters covered, ${count(s.papers, 'paper')} done</p></div><button class="btn quiet" type="button" data-a="chNew" data-id="${s.id}">Add chapter</button></div><div class="prog" role="img" aria-label="${got} of ${s.chapters.length} covered"><i style="width:${s.chapters.length ? got / s.chapters.length * 100 : 0}%"></i></div>
        <ul>${s.chapters.map(c => `<li class="chap"><div><b>${esc(c.n)}</b><div class="meta"><span>About ${count(c.m, 'mark')}</span><span>${P.toLearn(st(), c, today()) ? (c.got ? 'Started' : 'Not started') : `Covered, recalled ${count(c.rev, 'time')}`}</span></div></div><div class="seg" role="group" aria-label="How well you know ${esc(c.n)}">${[1, 2, 3].map(v => `<button type="button" data-a="lv" data-id="${c.id}" data-v="${v}" aria-pressed="${c.lv === v}">${LV[v]}</button>`).join('')}</div><button class="btn quiet" type="button" data-a="chEdit" data-id="${c.id}" aria-label="Edit ${esc(c.n)}">Edit</button></li>`).join('')}</ul></section>`; }).join('') + '<p class="soft small" style="margin-top:28px">Marks per chapter are estimates used to decide what comes first. Check the chapter list against your school\'s syllabus.</p>');
    },
    scores() {
      const L = st().scores, rows = P.active(st()).map(s => { const r = L.filter(p => p.s === s.id).sort((a, b) => a.d < b.d ? -1 : 1), last = r.slice(-3); return { s, r, avg: last.length ? last.reduce((n, p) => n + p.got / p.max, 0) / last.length * 100 : null }; });
      return page('scores', 'Paper scores', 'To finish on 98% with full internal marks you can lose only 2 marks out of 80 in a paper. The line below is that target.', `<button class="btn main" type="button" data-a="scNew">Add a score</button>
        <div class="score">${rows.map(({ s, r, avg }) => `<div style="--c:${s.color}"><b>${esc(s.name)}</b><div class="track"><i style="width:${avg ?? 0}%"></i><em></em></div><span>${avg === null ? 'No papers yet' : `${avg.toFixed(1)}% average of last ${Math.min(3, r.length)}. ${avg >= 97.5 ? 'On target.' : `Find ${((97.5 - avg) / 100 * s.max).toFixed(1)} more marks per paper.`}`}</span></div>`).join('')}</div>
        ${weakest(L)}${L.length ? `<h2 style="margin-top:36px">All papers</h2><ul>${[...L].sort((a, b) => a.d < b.d ? 1 : -1).map(p => `<li class="line"><div><b>${p.got} / ${p.max}</b><div class="meta">${tag(subject(p.s))}<span>${nice(p.d)}</span>${(p.parts || []).map(q => `<span>${esc(q.n.split(',')[0])} ${q.got}/${q.max}</span>`).join('')}</div></div><button class="btn quiet" type="button" data-a="scDel" data-id="${p.id}" aria-label="Delete score ${p.got} of ${p.max}">Delete</button></li>`).join('')}</ul>` : ''}`);
    },
    mistakes() {
      const M = st().mistakes, due = dueMistakes(), rest = M.filter(m => m.box < 4 && gap(m.due) > 0).sort((a, b) => a.due < b.due ? -1 : 1), fixed = M.filter(m => m.box > 3);
      const tally = WHY.map(w => [w, M.filter(m => m.why === w).length]).sort((a, b) => b[1] - a[1]);
      return page('mistakes', 'Mistake book', 'Every lost mark goes here. It returns after 1, 3, 7 and 16 days until you have beaten it four times.', `<button class="btn main" type="button" data-a="misNew">Add a mistake</button>
        ${M.length > 4 ? `<p class="note">Your most common reason is <b>${tally[0][0].toLowerCase()}</b>, ${tally[0][1]} of ${M.length}. ${{ 'Did not know it': 'Mark those chapters Weak so they get more time.', 'Silly slip': 'Slow down on easy questions and keep fifteen minutes to check.', 'Forgot it': 'Do your recall blocks on time.', 'Ran out of time': 'Do sections against a clock, not only full papers.' }[tally[0][0]]}</p>` : ''}
        ${due.length ? `<h2 style="margin-top:32px">Due now</h2><ul>${due.map(mistakeRow).join('')}</ul>` : ''}${rest.length ? `<h2 style="margin-top:32px">Coming back later</h2><ul>${rest.map(mistakeRow).join('')}</ul>` : ''}${fixed.length ? `<h2 style="margin-top:32px">Fixed</h2><ul>${fixed.map(mistakeRow).join('')}</ul>` : ''}${M.length ? '' : '<p style="margin-top:24px">Nothing here yet. Start with your last school paper: add every mark you lost.</p>'}`);
    },
    tips() {
      return page('tips', 'How to study for 98', 'No timetable can promise a mark. These habits are what give you the best chance at it.', `<div class="tipgrid">${P.active(st()).map(s => `<section style="--c:${s.color}"><h2>${esc(s.name)}</h2><ul>${(TIPS.subjects[s.id] || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>`).join('')}<section style="--c:var(--ink)"><h2>Every subject</h2><ul>${TIPS.general.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section></div>`);
    },
    setup() {
      const s = st(), opt = (n, m, v) => Array.from({ length: m - n + 1 }, (_, i) => `<option ${i + n === v ? 'selected' : ''}>${i + n}</option>`).join('');
      return page('setup', 'Set up', 'Change anything here and the whole timetable is rebuilt.', `<form data-f="setup" class="cols" style="margin-top:20px"><section><h2>Subjects and exam dates</h2><p class="soft small">Dates are from the published CBSE Class 10 date sheet. Match them with your admit card. Add your pre-board dates too, and the two days before each one go mostly to that subject.</p><ul>${s.subjects.map(x => `<li class="sub" style="--c:${x.color}"><label class="chk"><input type="checkbox" name="on-${x.id}" id="on-${x.id}" ${x.on ? 'checked' : ''}><span>${esc(x.name)}</span></label><label for="pre-${x.id}">Pre-board<input type="date" name="pre-${x.id}" id="pre-${x.id}" value="${x.pre}" min="2026-12-01" max="2030-01-01"></label><label for="ex-${x.id}">Board<input type="date" name="ex-${x.id}" id="ex-${x.id}" aria-label="${esc(x.name)} exam date" value="${x.exam}" min="2026-12-01" max="2030-01-01" required></label></li>`).join('')}</ul></section>
        <section><h2>Your days</h2><p class="soft small">One block is 50 minutes of work and a 10 minute break.</p><div class="two"><label for="pf">Blocks on a free day<select id="pf" name="perFree">${opt(0, 15, s.perFree)}</select></label><label for="ps">Blocks on a school day<select id="ps" name="perSchool">${opt(0, 9, s.perSchool)}</select></label><label for="sf">Start on a free day<input id="sf" type="time" name="startFree" value="${s.startFree}" required></label><label for="ss">Start on a school day<input id="ss" type="time" name="startSchool" value="${s.startSchool}" required></label><label for="ht">Winter holidays until<input id="ht" type="date" name="holidayTill" value="${s.holidayTill}" required></label><label for="lf">Study leave from<input id="lf" type="date" name="leaveFrom" value="${s.leaveFrom}" required></label><label for="by">Finish the syllabus by<input id="by" type="date" name="by" value="${s.by}" required></label><label for="bd">Stop studying by<input id="bd" type="time" name="bed" value="${s.bed}" required></label></div>
        <fieldset><legend>School days</legend><div class="row">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<label class="chk" for="sd${i}"><input type="checkbox" id="sd${i}" name="sd${i}" ${s.schoolDays.includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div></fieldset>
        <label for="of">Days off<textarea id="of" name="off" rows="3" placeholder="One date per line, like 2027-01-26">${s.off.join('\n')}</textarea></label><button class="btn main">Save and rebuild</button></section></form>`);
    }
  };
  const dayRow = ({ d, exams, blocks }) => { const pre = P.active(st()).filter(s => s.pre === d); return `<section class="dayrow ${exams.length || pre.length ? 'isexam' : ''}"><h3>${d === today() ? 'Today' : fmt(d, { weekday: 'short' })}<br><span>${fmt(d, { day: 'numeric', month: 'short' })}</span></h3><div>${pre.length ? `<p class="exam">${esc(pre.map(s => s.name).join(' and '))} pre-board</p>` : ''}${exams.length ? `<p class="exam">${esc(exams.map(s => s.name).join(' and '))} board paper, 10:30</p>` : ''}${blocks.length ? `<ol>${blocks.map(b => `<li style="--c:${subject(b.s)?.color}" class="${b.done ? 'done' : ''}"><time>${b.t}</time><span class="dot"></span><span><b>${esc(blockName(b))}</b> <span class="soft">${KIND[b.kind]}</span></span></li>`).join('')}</ol>` : exams.length ? '' : '<p class="soft">Off</p>'}</div></section>`; };

  function weakest(L) {
    const sum = {}; L.forEach(p => (p.parts || []).forEach(q => { const k = `${p.s}|${q.n}`, o = sum[k] ??= { s: p.s, n: q.n, lost: 0, c: 0 }; o.lost += q.max - q.got; o.c++; }));
    const top = Object.values(sum).map(o => ({ ...o, avg: o.lost / o.c })).filter(o => o.avg > 0).sort((a, b) => b.avg - a.avg).slice(0, 3);
    return top.length ? `<h2 style="margin-top:36px">Where your marks go</h2><ul>${top.map(o => `<li class="line"><div><b>${esc(o.n)}</b><div class="meta">${tag(subject(o.s))}</div></div><span>${o.avg.toFixed(1).replace('.0', '')} lost per paper</span></li>`).join('')}</ul>` : '';
  }

  /* ----- actions ----- */
  const findCh = id => { for (const s of st().subjects) { const c = s.chapters.find(c => c.id === id); if (c) return { s, c }; } return {}; };
  function tick(id, on) {
    const s = st(), b = s.day.blocks.find(b => b.id === id); if (!b || (on && b.done)) return null;
    const sub = subject(b.s), d = s.day.d, cs = sub.chapters.filter(c => b.cs.includes(c.id));
    if (!b.done) {
      b.prev = { p: sub.lastPaper, c: Object.fromEntries(cs.map(c => [c.id, c.last])) }; b.done = true;
      if (b.kind === 'paper') { sub.papers++; sub.lastPaper = d; } else cs.forEach(c => { c[b.kind === 'learn' ? 'got' : 'rev']++; c.last = d; });
      s.log[d] = (s.log[d] || 0) + mins(b);
    } else {
      b.done = false;
      if (b.kind === 'paper') { sub.papers = Math.max(0, sub.papers - 1); sub.lastPaper = b.prev?.p || ''; } else cs.forEach(c => { const k = b.kind === 'learn' ? 'got' : 'rev'; c[k] = Math.max(0, c[k] - 1); c.last = b.prev?.c?.[c.id] || ''; });
      const m = (s.log[d] || 0) - mins(b); if (m > 0) s.log[d] = m; else delete s.log[d];
    }
    return b;
  }
  const subOpts = v => P.active(st()).map(s => `<option value="${s.id}" ${s.id === v ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  const chForm = c => `<label for="cn">Chapter<input id="cn" name="n" required maxlength="120" pattern=".*\\S.*" value="${esc(c.n)}"></label><label for="cm">Marks, roughly<input id="cm" name="m" type="number" min="1" max="80" required value="${c.m}"></label>`;
  const misForm = m => `<label for="ms">Subject<select id="ms" name="s">${subOpts(m.s)}</select></label><label for="mt">What did you get wrong?<textarea id="mt" name="t" required maxlength="600">${esc(m.t)}</textarea></label><label for="mf">The right answer or method<textarea id="mf" name="fix" maxlength="1000">${esc(m.fix)}</textarea></label><label for="mw">Why<select id="mw" name="why">${WHY.map(w => `<option ${w === m.why ? 'selected' : ''}>${w}</option>`).join('')}</select></label>`;
  const scoreForm = (id = '') => { ask('Add a score', `<label for="xs">Subject<select id="xs" name="s">${subOpts(id)}</select></label><div class="two"><label for="xg">Marks you got<input id="xg" name="got" type="number" min="0" max="200" step="0.5" required></label><label for="xm">Out of<input id="xm" name="max" type="number" min="1" max="200" value="${subject(id)?.max || 80}" required></label></div><label for="xd">Date<input id="xd" name="d" type="date" value="${today()}" required></label><p class="soft small">Then add every lost mark to your mistake book.</p>`, f => { const got = Math.min(+f.got, +f.max); change('Score added', () => st().scores.push({ id: uid(), s: f.s, d: f.d, got, max: +f.max })); }); };
  const acts = {
    blk(id) { const was = st().day.blocks.find(b => b.id === id)?.done; let b; change(was ? 'Marked as not done' : 'Done. Take ten minutes off.', () => b = tick(id)); if (!was) { h.timer.stopFor(id); if (b?.kind === 'paper') scoreForm(b.s); } },
    start(id) { const b = st().day.blocks.find(b => b.id === id); if (b.kind === 'paper') { pick = b.s; location.hash = 'paper'; return; } h.timer.start({ id, label: blockName(b), min: b.kind === 'paper' ? 180 : P.BLOCK }); },
    replan() { change('Planned again from now', () => replan(0)); },
    short() {
      const open = st().day.blocks.filter(b => !b.done), all = open.reduce((n, b) => n + P.units(b), 0);
      ask('Short on time?', `<p>How much can you still do today? The app keeps what matters most and moves the rest to later days.</p><label for="sn">Time left<select id="sn" name="n">${Array.from({ length: all - 1 }, (_, i) => `<option value="${i + 1}" ${i === 1 ? 'selected' : ''}>${i + 1} ${i ? 'hours' : 'hour'}, ${count(i + 1, 'block')}</option>`).join('')}</select></label>`, f => shorten(+f.n), { ok: 'Shorten today' });
    },
    deck() { deck = { q: cardDue().map(c => c.id), open: false, ok: 0, no: 0, bad: new Set() }; if (location.hash === '#cards') h.render(); else location.hash = 'cards'; },
    deckEnd() { deck = null; h.render(); }, flip() { deck.open = true; h.render(); focusMain(); },
    knew() { h.quiet(() => { const id = deck.q.shift(), c = st().cards.find(c => c.id === id); deck.open = false; if (!deck.bad.has(c.id)) { deck.ok++; c.due = nextDue(c, WAIT[Math.min(c.box, 5)]); c.box = Math.min(9, c.box + 1); } }); focusMain(); },
    missed() { h.quiet(() => { const id = deck.q.shift(), c = st().cards.find(c => c.id === id); deck.open = false; if (!deck.bad.has(id)) { deck.bad.add(id); deck.no++; } c.box = 0; c.due = plus(today(), 1); deck.q.push(id); }); focusMain(); },
    cardNew() { ask('Add a card', cardForm({ s: '', q: '', a: '' }), f => change('Card added', () => st().cards.push({ id: uid(), ...f, box: 0, due: today() }))); },
    cardEdit(id) { const c = st().cards.find(c => c.id === id); ask('Edit card', cardForm(c), f => change('Saved', () => Object.assign(c, f)), { del: () => change('Card deleted', () => st().cards = st().cards.filter(x => x !== c)) }); },
    cardMany() { ask('Add many cards', `<label for="ks">Subject<select id="ks" name="s">${subOpts('')}</select></label><label for="kt">One card per line, with | between question and answer<textarea id="kt" name="t" rows="8" required placeholder="Ohm's law | V = IR"></textarea></label>`, f => { const r = f.t.split('\n').map(l => { const i = l.indexOf('|'); return i < 1 ? null : { q: l.slice(0, i).trim(), a: l.slice(i + 1).trim() }; }).filter(c => c && c.q && c.a); if (!r.length) return h.toast('No cards found. Put | between question and answer.'); change(`${count(r.length, 'card')} added`, () => r.forEach(c => st().cards.push({ id: uid(), s: f.s, ...c, box: 0, due: today() }))); }); },
    starter(id) { change('Cards added', () => STARTER[id].split('\n').forEach((l, i) => { const [q, a] = l.split(' | '); st().cards.push({ id: `st-${id}-${i}`, s: id, q, a, box: 0, due: plus(today(), Math.floor(i / 12)) }); })); },
    paperGo(id) { h.wakeAudio(); h.acts.stopTimer(); paper = { s: id, at: Date.now(), done: secOf(id).map(() => 0) }; stage = 'read'; keepPaper(); awake(); h.render(); scrollTo(0, 0); },
    skipRead() { paper.at = Date.now() - READ * 6e4; stage = 'write'; keepPaper(); h.render(); },
    secDone(i) { paper.done[+i] = Date.now(); keepPaper(); h.render(); },
    paperQuit() { ask('Quit this paper?', '<p>The time will not be saved.</p>', () => { endPaper(); h.render(); }, { ok: 'Quit' }); },
    paperEnd() {
      const x = paperState(), p = paper, now = Math.min(Date.now(), x.end);
      ask('Enter your marks', `<p>Mark it first with the marking scheme. You can cancel and come back; nothing is lost.</p>${x.secs.map(([n, m], i) => `<label for="pm${i}">${esc(n)}, out of ${m}<input id="pm${i}" name="m${i}" type="number" min="0" max="${m}" step="0.5" required></label>`).join('')}`, f => {
        const b = st().day.blocks.find(b => b.kind === 'paper' && b.s === p.s && !b.done);
        change('Paper saved. Add your lost marks to the mistake book.', () => {
          let from = x.write; const parts = x.secs.map(([n, m], i) => { const e = p.done[i] || now, min = Math.max(0, Math.round((e - from) / 6e4)); from = Math.max(from, e); return { n, got: +f[`m${i}`], max: m, min }; });
          st().scores.push({ id: uid(), s: p.s, d: today(), got: parts.reduce((n, q) => n + q.got, 0), max: parts.reduce((n, q) => n + q.max, 0), parts });
          if (b) tick(b.id); else { const s = subject(p.s); s.papers++; s.lastPaper = today(); st().log[today()] = (st().log[today()] || 0) + 180; }
        });
        endPaper(); location.hash = 'scores';
      }, { ok: 'Save marks' });
    },
    lv(id, v) { const { c } = findCh(id); change('Timetable rebuilt', () => { c.lv = +v; st().rated = true; replan(); }); },
    chEdit(id) { const { s, c } = findCh(id); ask('Edit chapter', chForm(c), f => change('Saved', () => { c.n = f.n; c.m = +f.m; replan(); }), { del: () => change('Chapter removed', () => { s.chapters = s.chapters.filter(x => x !== c); replan(); }) }); },
    chNew(id) { ask('Add a chapter', chForm({ n: '', m: 5 }), f => change('Chapter added', () => { subject(id).chapters.push({ id: uid(), n: f.n, m: +f.m, lv: 2, got: 0, rev: 0, last: '' }); replan(); })); },
    scNew() { scoreForm(); }, scDel(id) { change('Score deleted', () => st().scores = st().scores.filter(p => p.id !== id)); },
    misNew() { ask('Add a mistake', misForm({ s: '', t: '', fix: '', why: WHY[0] }), f => change('Added. It comes back tomorrow.', () => st().mistakes.push({ id: uid(), ...f, box: 0, due: plus(today(), 1) }))); },
    misEdit(id) { const m = st().mistakes.find(m => m.id === id); ask('Edit mistake', misForm(m), f => change('Saved', () => Object.assign(m, f)), { del: () => change('Mistake deleted', () => st().mistakes = st().mistakes.filter(x => x !== m)) }); },
    misOk(id) { const m = st().mistakes.find(m => m.id === id); change(m.box === 3 ? 'Fixed for good' : 'Good. It will come back later.', () => { m.box++; m.due = plus(today(), BOX[Math.min(m.box, 3)]); }); },
    misNo(id) { const m = st().mistakes.find(m => m.id === id); change('It comes back tomorrow', () => { m.box = 0; m.due = plus(today(), 1); }); },
    allDays() { allDays = !allDays; h.render(); }, print() { allDays = true; h.render(); window.print(); }
  };
  const shorten = n => change('Kept what matters most. The rest is moved.', () => { const s = st(), did = s.day.blocks.filter(b => b.done).reduce((t, b) => t + P.units(b), 0); s.day.blocks = P.keepBest(s, s.day.d, s.day.blocks, n, nowMin()); s.day.short = did + n; });
  /* What the voice assistant may read or set. */
  const api = { st, cardDue, dueMistakes, deck: () => deck, card: () => deck && st().cards.find(c => c.id === deck.q[0]), pick: id => pick = id, replan: () => replan(), get acts() { return { app: h.acts }; } };
  const endPaper = () => { paper = null; stage = ''; keepPaper(); wake?.release?.().catch(() => {}); wake = null; };
  const focusMain = () => document.querySelector('.band [autofocus]')?.focus({ preventScroll: true });
  const cardForm = c => `<label for="ks">Subject<select id="ks" name="s">${subOpts(c.s)}</select></label><label for="kq">Question<textarea id="kq" name="q" required maxlength="500">${esc(c.q)}</textarea></label><label for="ka">Answer<textarea id="ka" name="a" required maxlength="1000">${esc(c.a)}</textarea></label>`;
  document.addEventListener('change', e => { if (e.target.id === 'psub') { pick = e.target.value; h.render(); } });
  function saveSetup(form) {
    const f = Object.fromEntries(new FormData(form)), bad = f.off.split('\n').map(x => x.trim()).filter(x => x && !isDate(x));
    if (bad.length) return h.toast(`Write days off like 2027-01-26. Could not read: ${bad[0]}`);
    change('Timetable rebuilt', () => { const s = st(); s.subjects.forEach(x => { x.on = !!f[`on-${x.id}`]; if (isDate(f[`ex-${x.id}`])) x.exam = f[`ex-${x.id}`]; x.pre = isDate(f[`pre-${x.id}`]) ? f[`pre-${x.id}`] : ''; });
      for (const k of ['startFree', 'startSchool', 'bed', 'holidayTill', 'leaveFrom', 'by']) s[k] = f[k]; s.perFree = +f.perFree; s.perSchool = +f.perSchool;
      s.schoolDays = [0, 1, 2, 3, 4, 5, 6].filter(i => f[`sd${i}`]); s.off = f.off.split('\n').map(x => x.trim()).filter(isDate); replan(); sync(); });
    location.hash = 'study';
  }
  return { views, acts, fresh, clean, ensure, sync, over, nextExam, exams, streak, todayList, bars, mistakesDue, cardsDue, tipOfDay, rateNudge, page, saveSetup, tick, hm, blockName, shorten, api };
}
