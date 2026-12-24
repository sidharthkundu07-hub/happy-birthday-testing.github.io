/* Timetable engine. Pure functions: study data in, day by day plan out.
   It learns weak, high-mark chapters first, brings chapters back after growing gaps,
   adds full papers from four weeks out, then gives each exam the days just before it. */
const Planner = (() => {
  'use strict';
  const DAY = 864e5, num = d => Date.parse(d + 'T00:00:00Z') / DAY, plus = (d, n) => new Date((num(d) + n) * DAY).toISOString().slice(0, 10);
  const BLOCK = 50, GAP = 10, MEAL = 30, PAPER = 250;
  const NEED = { 1: 3, 2: 2, 3: 1 }, AGAIN = [3, 8, 16, 25];
  const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const clock = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const units = b => b.kind === 'paper' ? 4 : 1;
  const left = c => Math.max(0, NEED[c.lv] - (c.cut || 0) - c.got);
  /* What the syllabus screen shows: after the finish date, one block counts as covered. */
  const toLearn = (st, c, d) => d > st.by && c.got ? 0 : left(c);
  const active = st => st.subjects.filter(s => s.on);
  const isFree = (st, d) => d <= st.holidayTill || d >= st.leaveFrom || !st.schoolDays.includes(new Date(num(d) * DAY).getUTCDay());

  function fits(start, bed) { let t = start, n = 0; while (t + BLOCK <= bed) { n++; t += BLOCK + GAP; if (n % 3 === 0) t += MEAL; } return n; }
  /* A stop time before 4 am means after midnight. The night before a board paper always ends by 22:30. */
  const bedOf = (st, d) => { const b = mins(st.bed), late = b < 240 ? b + 1440 : b; return active(st).some(s => s.exam === plus(d, 1)) ? Math.min(late, 1350) : late; };
  function dayShape(st, d, examDay) {
    const free = isFree(st, d), start = examDay ? 960 : mins(free ? st.startFree : st.startSchool);
    const want = st.off.includes(d) ? 0 : examDay ? 3 : free ? st.perFree : st.perSchool;
    return { free, start, cap: Math.min(want, fits(start, bedOf(st, d))) };
  }
  /* A paper starts as near 10:30 as the day allows, the same time as the real one. */
  function setTimes(blocks, start) {
    const paper = blocks.find(b => b.kind === 'paper'), rest = blocks.filter(b => b !== paper);
    if (paper) rest.splice(Math.min(rest.length, Math.max(0, Math.round((630 - start) / 60))), 0, paper);
    let t = start, n = 0;
    for (const b of rest) { b.t = clock(t); if (b.kind === 'paper') { t += PAPER + 40; n = 0; } else { t += BLOCK + GAP; if (++n % 3 === 0) t += MEAL; } }
    return rest;
  }
  function apply(subs, b, d) {
    const s = subs.find(s => s.id === b.s); if (!s) return;
    if (b.kind === 'paper') { s.papers++; s.lastPaper = d; return; }
    for (const id of b.cs) { const c = s.chapters.find(c => c.id === id); if (!c) continue; if (b.kind === 'learn') c.got++; else c.rev++; c.last = d; }
  }
  const since = (d, last) => last ? num(d) - num(last) : 99;
  const weight = c => c.m * (4 - c.lv);

  /* Makes the syllabus fit before the finish date. If time is short, the lightest chapters get one block
     instead of two, never none. Returns how many blocks a day can go to recall. */
  function squeeze(st, subs, d, cap) {
    const cs = subs.filter(s => s.exam > d).flatMap(s => s.chapters); cs.forEach(c => c.cut = 0);
    if (d > st.by) { cs.forEach(c => { if (c.got) c.cut = NEED[c.lv]; }); return null; }
    const share = x => { const g = Math.min(...subs.filter(s => s.pre > x).map(s => num(s.pre) - num(x)), 99); return g === 1 ? 0 : g === 2 ? .4 : 1; };   /* time a pre-board leaves for new work */
    let room = Math.floor(cap * share(d)); for (let x = plus(d, 1); x <= st.by; x = plus(x, 1)) room += Math.floor(dayShape(st, x, false).cap * share(x));
    const aim = Math.floor(room * .85); let need = cs.reduce((n, c) => n + left(c), 0);
    const order = [...cs].sort((a, b) => weight(a) - weight(b));
    for (let again = true; need > aim && again;) { again = false; for (const c of order) if (need > aim && left(c) && c.got + left(c) > 1) { c.cut++; need--; again = true; } }
    return Math.max(0, Math.min(Math.ceil(cap * .35), Math.floor(cap * (room - need) / Math.max(1, room))));
  }

  function fill(subs, d, cap, first, recall = null) {
    const out = [], used = {}, seen = {}, coming = subs.filter(s => s.exam > d && s.chapters.length).sort((a, b) => a.exam < b.exam ? -1 : 1);
    if (!coming.length || cap < 1) return out;
    let room = cap;
    const add = (s, kind, cs = []) => { const b = { kind, s: s.id, cs: cs.map(c => c.id) }; out.push(b); room -= units(b); used[s.id] = (used[s.id] || 0) + 1; cs.forEach(c => seen[c.id] = (seen[c.id] || 0) + 1); apply(subs, b, d); };
    const freshest = (s, max = 1) => s.chapters.filter(c => (seen[c.id] || 0) < max);
    const next = coming[0], days = num(next.exam) - num(d);

    if (num(first) - num(d) <= 3) {                      /* exam season */
      if (days === 1) {
        const cs = [...next.chapters].sort((a, b) => weight(b) - weight(a)), n = Math.min(cap, cs.length);
        for (let i = 0; i < n; i++) add(next, 'final', cs.filter((_, j) => j % n === i));
        return out;
      }
      if (days >= 3 && room >= 4 && since(d, next.lastPaper) >= 2) add(next, 'paper');
      const second = coming[1] && num(coming[1].exam) - num(next.exam) <= 1 ? coming[1] : null;
      for (let i = 0; room > 0; i++) {
        const s = second && i % 3 === 2 ? second : next;
        const pool = freshest(s).length ? freshest(s) : s.chapters;
        const c = [...pool].sort((a, b) => (left(b) > 0) - (left(a) > 0) || since(d, b.last) * weight(b) - since(d, a.last) * weight(a))[0];
        add(s, left(c) > 0 ? 'learn' : 'revise', [c]);
      }
      return out;
    }

    const pre = coming.filter(s => s.pre > d).sort((a, b) => a.pre < b.pre ? -1 : 1)[0], preIn = pre ? num(pre.pre) - num(d) : 99;
    if (preIn <= 2) {                                    /* the two days before a pre-board belong mostly to it */
      const cs = [...pre.chapters].sort((a, b) => since(d, b.last) * weight(b) - since(d, a.last) * weight(a)), n = Math.min(cs.length, preIn === 1 ? cap : Math.ceil(cap / 2));
      for (let i = 0; i < n; i++) add(pre, 'final', cs.filter((_, j) => j % n === i));
    }
    const all = coming.flatMap(s => s.chapters.map(c => ({ s, c })));
    const todo = all.reduce((n, x) => n + left(x.c), 0), total = all.reduce((n, x) => n + NEED[x.c.lv], 0);
    const lastAny = coming.map(s => s.lastPaper).sort().pop();
    if (recall === null && preIn > 2 && num(first) - num(d) <= 28 && room >= 4 && since(d, lastAny) >= (todo / total > .3 ? 4 : 2)) {
      const ready = s => s.chapters.reduce((n, c) => n + left(c), 0) / s.chapters.length;
      add([...coming].sort((a, b) => (a.papers + ready(a)) - (b.papers + ready(b)) || (a.exam < b.exam ? -1 : 1))[0], 'paper');
      if (cap <= 5) return out;                          /* a full paper is enough for a school evening */
    }
    const due = all.filter(({ c }) => !left(c) && since(d, c.last) >= AGAIN[Math.min(c.rev, 3)]).sort((a, b) => weight(b.c) * since(d, b.c.last) - weight(a.c) * since(d, a.c.last));
    let revise = recall !== null && preIn <= 2 ? 0 : recall ?? (todo ? Math.ceil(cap * .35) : room);
    for (const { s, c } of due) { if (!revise || room < 1) break; if ((used[s.id] || 0) >= 2 && todo) continue; add(s, 'revise', [c]); revise--; }
    while (room > 0) {
      const pick = coming.map(s => ({ s, open: s.chapters.filter(c => left(c) && (seen[c.id] || 0) < 2) })).filter(x => x.open.length)
        .map(x => ({ ...x, score: x.open.reduce((n, c) => n + left(c), 0) / Math.max(7, num(x.s.exam) - num(d)) / (1 + 2 * (used[x.s.id] || 0)) })).sort((a, b) => b.score - a.score)[0];
      if (!pick) break;
      const c = pick.open.sort((a, b) => (b.got > 0) - (a.got > 0) || weight(b) - weight(a))[0];
      add(pick.s, 'learn', [c]);
    }
    while (room > 0) {
      const pool = all.filter(x => !seen[x.c.id]), x = (pool.length ? pool : all).sort((a, b) => since(d, b.c.last) * weight(b.c) / (1 + (used[b.s.id] || 0)) - since(d, a.c.last) * weight(a.c) / (1 + (used[a.s.id] || 0)))[0];
      add(x.s, 'practise', [x.c]);
    }
    const L = out.filter(b => b.kind === 'learn'), R = out.filter(b => b.kind !== 'learn'), mix = [];   /* alternate new work and recall */
    while (L.length || R.length) { if (L.length) mix.push(L.shift()); if (R.length) mix.push(R.shift()); }
    return mix;
  }

  /* today: { blocks } keeps an already fixed first day. */
  function run(st, from, today) {
    const subs = structuredClone(active(st)), dates = subs.map(s => s.exam).filter(Boolean).sort(), out = [], late = [];
    if (!dates.length) return { days: out, late };
    const first = dates[0], last = dates.at(-1);
    for (let d = from; d <= last; d = plus(d, 1)) {
      const exams = subs.filter(s => s.exam === d);
      exams.forEach(s => { const n = s.chapters.filter(c => left(c)).length; if (n) late.push({ s: s.name, n }); });
      if (d === from && today) { today.blocks.filter(b => !b.done).forEach(b => apply(subs, b, d)); out.push({ d, exams, blocks: today.blocks }); continue; }
      const shape = dayShape(st, d, exams.length > 0);
      const recall = squeeze(st, subs, d, shape.cap);
      out.push({ d, exams, blocks: setTimes(fill(subs, d, shape.cap, first, recall), shape.start) });
    }
    return { days: out, late };
  }
  /* Blocks for the rest of today. now = minutes since midnight, done = blocks already finished. */
  function today(st, d, now, done = []) {
    const subs = structuredClone(active(st)), dates = subs.map(s => s.exam).filter(Boolean).sort();
    if (!dates.length || d > dates.at(-1)) return done;
    const shape = dayShape(st, d, subs.some(s => s.exam === d)), start = Math.max(shape.start, Math.ceil(now / 15) * 15);
    const cap = Math.min(shape.cap - done.reduce((n, b) => n + units(b), 0), fits(start, bedOf(st, d)));
    const more = setTimes(fill(subs, d, cap, dates[0], squeeze(st, subs, d, cap)), start).map((b, i) => ({ ...b, id: `b${num(d)}-${now}-${i}`, done: false }));
    return [...done, ...more];
  }
  /* Keeps the n units of unfinished work that matter most, in their planned order. */
  function keepBest(st, d, blocks, n, now) {
    const subs = active(st), done = blocks.filter(b => b.done), open = blocks.filter(b => !b.done);
    const value = b => { const s = subs.find(s => s.id === b.s); if (!s) return 0; const cs = s.chapters.filter(c => b.cs.includes(c.id)), w = cs.reduce((n, c) => n + weight(c), 0) / Math.max(1, cs.length);
      const soon = [s.exam, s.pre].filter(x => x > d && num(x) - num(d) <= 2).length ? 200 : 0;
      return soon + w + (b.kind === 'learn' ? 60 + (cs.some(c => c.got) ? 15 : 0) : b.kind === 'paper' ? 40 : 0); };
    const keep = new Set(), seen = {}; let room = n;
    while (room > 0) {                                   /* a second block on the same subject counts for less */
      const b = open.filter(b => !keep.has(b) && units(b) <= room).sort((a, b) => value(b) / (1 + (seen[b.s] || 0)) - value(a) / (1 + (seen[a.s] || 0)))[0];
      if (!b) break; keep.add(b); seen[b.s] = (seen[b.s] || 0) + 1; room -= units(b);
    }
    const start = Math.max(dayShape(st, d, subs.some(s => s.exam === d)).start, Math.ceil(now / 15) * 15);
    return [...done, ...setTimes(open.filter(b => keep.has(b)), start)];
  }
  return { run, today, keepBest, left, toLearn, units, NEED, PAPER, BLOCK, clock, mins, active, plus, num };
})();
if (typeof module !== 'undefined') module.exports = Planner;
