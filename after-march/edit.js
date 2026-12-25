'use strict';
/* Edits by voice or text: goals, steps, dates, tasks, habits, chapters, cards and study hours.
   edit(raw) returns { text, run } for an action, { text, ask } for a question back, or null when it is not an edit.
   Every delete asks for a yes first, and every change can be undone. */
function makeEdits(h, { subOf, words, like, norm }) {
  const { uid, today, gap, nice, change, isDate } = h, plus = Planner.plus, A = h.study.api, acts = h.study.api.acts;
  const say = (text, run, o) => ({ text, run, ...o }), cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const tidy = s => s.trim().replace(/^["“'‘:,-]+\s*|\s*["”'’.,:!-]+$/g, '').trim();
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const M = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)', WD = '(sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?';
  const make = (y, m, d) => { const s = x => `${x}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; if (y) { const v = s(y < 100 ? 2000 + y : y); return isDate(v) ? v : ''; } const n = +today().slice(0, 4), a = s(n), b = s(n + 1); return isDate(a) && a >= today() ? a : isDate(b) ? b : ''; };
  const N = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }, nn = v => N[v.toLowerCase()] ?? +v;
  const FORMS = [
    [/(\d{4})-(\d\d)-(\d\d)/, m => isDate(m[0]) ? m[0] : ''],
    [new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${M}\\b,?(?: (\\d{4}))?`), m => make(+m[3] || 0, MON.indexOf(m[2].slice(0, 3)) + 1, +m[1])],
    [new RegExp(`${M} (\\d{1,2})(?:st|nd|rd|th)?\\b,?(?: (\\d{4}))?`), m => make(+m[3] || 0, MON.indexOf(m[1].slice(0, 3)) + 1, +m[2])],
    [/(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/, m => make(+m[3] || 0, +m[2], +m[1])],
    [/day after tomorrow/, () => plus(today(), 2)], [/tomorrow|kal/, () => plus(today(), 1)], [/today|tonight|aaj/, () => today()], [/next week/, () => plus(today(), 7)], [/next month/, () => plus(today(), 30)],
    [/(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten) (day|week|month)s?(?: from now| later)?/, m => plus(today(), nn(m[1]) * { day: 1, week: 7, month: 30 }[m[2]])],
    [new RegExp(`(?:this |next )?${WD}\\b`), m => { const w = new Date(today() + 'T00:00:00Z').getUTCDay(); return plus(today(), (DAYS.indexOf(m[1].slice(0, 3)) - w + 6) % 7 + 1); }]
  ];
  const when = t => { const s = t.toLowerCase().trim(); for (const [r, f] of FORMS) { const m = s.match(new RegExp(`^(?:the |in )?(?:${r.source})$`)); if (m) return f(m); } return ''; };
  /* Takes a date off the end: "book the test by 5 June" */
  function split(t) {
    const w = t.trim().replace(/[.!]+$/, '').split(/\s+/);
    for (let n = Math.min(6, w.length); n > 0; n--) { const d = when(w.slice(-n).join(' ')); if (d) return { t: tidy(w.slice(0, -n).join(' ').replace(/\s*\b(by|on|before|for|till|until|at|due|in|to)\s*$/i, '')), d }; }
    return { t: tidy(t), d: '' };
  }
  /* The one item whose name fits the words best. A tie means unclear. */
  function find(t, list, nameOf) {
    const low = tidy(t).toLowerCase(), exact = list.filter(x => nameOf(x).toLowerCase() === low); if (exact.length) return exact[0];
    const w = words(norm(t)).filter(x => !['goal', 'step', 'habit', 'idea', 'task'].includes(x)); if (!w.length) return null;
    const r = list.map(x => { const n = words(norm(nameOf(x))), hit = w.filter(a => n.some(b => like(a, b))).length; return { x, v: hit / w.length + .5 * hit / Math.max(1, n.length), ok: hit / w.length > .5 || hit / w.length === 1 || hit && hit === n.length }; }).filter(x => x.ok).sort((a, b) => b.v - a.v);
    return !r.length || r[1]?.v === r[0].v ? null : r[0].x;
  }
  const goals = () => h.S.goals, goal = t => find(t, goals(), g => g.name), steps = () => goals().flatMap(g => g.steps.map(p => ({ g, p })));
  const step = t => { for (const m of [...t.matchAll(/\s+(?:in|from|of|for|to)\s+/gi)].reverse()) { const g = goal(t.slice(m.index + m[0].length)); if (g) { const p = find(t.slice(0, m.index), g.steps, p => p.t); if (p) return { g, p }; } } const l = steps(); return find(t, l.filter(x => !x.p.done), x => x.p.t) || find(t, l, x => x.p.t); };
  const lost = (what, t) => say(`I could not tell which ${what} you mean by "${tidy(t).slice(0, 60)}". Say its name as it is on the screen.`);
  const sure = (what, run) => say(`Delete ${what}? Say yes or no.`, null, { hint: 'Say yes to delete it, or no to keep it.', chips: ['Yes', 'No'], ask: a => /\b(yes|yeah|yep|haan|ha|sure|ok|okay|delete|do it)\b/i.test(a) && !/\b(no|not|dont|don't|nahi)\b/i.test(a) ? say('Deleted. Say undo if you want it back.', run) : /\b(no|nope|nahi|keep|cancel|dont|don't)\b/i.test(a) ? say('Kept. Nothing was deleted.') : null });
  const need = (q, f, hint) => say(q, null, { ask: f, hint: hint || q, chips: ['Cancel'] });
  const askDate = (q, f) => need(q, a => { const d = split(a).d; return d ? f(d) : null; }, 'I did not get the date. Say it like 5 June, or next Friday.');

  function addGoal(raw) {
    const { t, d } = split(raw); if (!t) return need('What is the goal?', a => addGoal(a));
    const n = cap(t).slice(0, 60); if (goals().some(g => g.name.toLowerCase() === n.toLowerCase())) return say(`You already have a goal called ${n}.`);
    return say(`Goal added: ${n}.${d ? ` Finish by ${nice(d)}.` : ''} To break it up, say: add step, then the step, to ${n}, by a date.`, () => { const id = uid(); change('Goal added', () => goals().push({ id, name: n, why: '', color: ['#17616b', '#8a4fc7', '#c2417c', '#2f6fdb', '#a86400', '#2e7d4f'][goals().length % 6], start: today(), note: '', noteAt: '', touched: today(), paused: false, steps: d ? [{ id: uid(), t: `Finish ${n}`.slice(0, 200), d, k: 'target', n: '', done: '' }] : [] })); location.hash = 'g-' + id; });
  }
  function addStep(g, raw, d0) {
    const x = split(raw), t = cap(x.t).slice(0, 200), d = d0 || x.d; if (!t) return need(`What is the step for ${g.name}?`, a => addStep(g, a, d));
    return d ? say(`Added to ${g.name}: ${t}, by ${nice(d)}.`, () => change('Step added', () => { const G = goals().find(y => y.id === g.id); G.steps.push({ id: uid(), t, d, k: 'target', n: '', done: '' }); G.touched = today(); })) : askDate('By which date?', d => addStep(g, raw, d));
  }
  function stepIn(raw) {
    let m = raw.match(/^(?:to|in|for)\s+([^:,]+)[:,]\s*(.+)$/i), g; if (m && (g = goal(m[1]))) return addStep(g, m[2]);
    const x = split(raw), cuts = [...x.t.matchAll(/\s+(?:to|in|for|under)\s+/gi)].reverse();
    for (const c of cuts) if (g = goal(x.t.slice(c.index + c[0].length))) return addStep(g, x.t.slice(0, c.index), x.d);
    return need('Which goal is it for?', a => (g = goal(a)) ? addStep(g, x.t, x.d) : null, 'I could not find that goal. Say its name as it is on the Goals page.');
  }
  const clock = t => { const m = t.toLowerCase().match(/(\d{1,2})(?:[:. ]?(\d\d))?\s*(a\.?m|p\.?m)?/); if (!m && /midnight/i.test(t)) return '00:00'; if (!m) return ''; let H = +m[1], mi = +(m[2] || 0); if (H > 23 || mi > 59) return ''; if (m[3]?.[0] === 'p' && H < 12) H += 12; if (m[3]?.[0] === 'a' && H === 12) H = 0; return { H, mi, half: !!m[3] || H > 12 || H === 0 }; };
  const hhmm = (H, mi) => `${String(H).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;

  return function edit(raw) {
    const t = raw.trim().replace(/^((hey|ok|okay)[ ,]+)?jarvis[ ,]*/i, '').replace(/^(please|can you|could you|i want to|i want you to)\s+/i, '').replace(/[.!?]+$/, ''), st = A.st(); let m, x;
    const S = (msg, fn) => () => change(msg, () => { fn(); A.replan(); });
    if (m = t.match(/^(?:add|create|make|new|set)(?: an?| my| the)?(?: new)? goal\b(?:\s+(?:called|named|to|of|for))?[ :,]*(.*)$/i) || t.match(/^add (.+) (?:to|as|in)(?: my| the| an?)?(?: new)? goals?$/i)) return addGoal(m[1]);
    if (m = t.match(/^(?:add|create|make|new)(?: an?| the)?(?: new)? (?:step|milestone|deadline)\b[ :,]*(.*)$/i)) return stepIn(m[1]);
    if (m = t.match(/^(?:rename|change the name of)(?: the| my)?(?: goal)? (.+?) (?:to|as) (.+)$/i)) { const g = goal(m[1]), n = cap(tidy(m[2])).slice(0, 60); if (g) return say(`Renamed ${g.name} to ${n}.`, () => change('Renamed', () => goals().find(y => y.id === g.id).name = n)); x = step(m[1]); return x ? say(`Renamed the step to ${n}.`, () => change('Renamed', () => x.p.t = cap(tidy(m[2])).slice(0, 200))) : lost('goal', m[1]); }
    if (m = t.match(/^(pause|resume|restart)(?: the| my)?(?: goal)? (.+)$/i)) { const g = goal(m[2]), on = /pause/i.test(m[1]); if (g) return g.paused === on ? say(`${g.name} is already ${on ? 'paused' : 'active'}.`) : say(`${g.name} is ${on ? 'paused' : 'active again'}.`, () => acts.app.pause(g.id)); }
    if (m = t.match(/^(?:add|save|write)(?: an?| this)? note (?:to|in|on|for) (.+?)\s*[:,]\s*(.+)$/i) || t.match(/^(?:add|save|write)(?: an?| this)? note (?:to|in|on|for) (\S+(?: \S+)?) (?:that |saying )(.+)$/i)) { const g = goal(m[1]); return g ? say(`Noted in ${g.name}.`, () => change('Noted', () => { const G = goals().find(y => y.id === g.id); G.note = [G.note, m[2].trim()].filter(Boolean).join('\n'); G.noteAt = G.touched = today(); })) : lost('goal', m[1]); }

    /* exam dates, before steps, because both say "move X to a date" */
    if ((m = t.match(/^(?:set|change|move|shift|my|the)\b(.+?)(?:\bto\b|\bis on\b|\bon\b)\s+(.+)$/i)) && /\b(exams?|papers?|pre ?-?boards?|boards?)\b/i.test(m[1]) && (x = subOf(norm(m[1])))) { const d = split(m[2]).d, pre = /pre ?-?board/i.test(m[1]); if (!d) return say('I did not get the date. Say it like 17 February.'); return say(`${x.name} ${pre ? 'pre-board' : 'board paper'} is now ${nice(d)}. I rebuilt the timetable.`, S('Date changed', () => { const s = A.st().subjects.find(s => s.id === x.id); s[pre ? 'pre' : 'exam'] = d; if (!pre) h.study.sync(); })); }
    if (m = t.match(/^(?:move|shift|change|set|postpone|reschedule)(?: the| my)?(?: date of| step| task)*\s+(.+?)\s+(?:to|for|till|until)\s+(.+)$/i)) { const d = split(m[2]).d; if (d && (x = step(m[1]))) return x.p.k === 'official' ? say(`${x.p.t} has an official date, so I left it. If it really changed, edit it on the goal page.`) : say(`Moved ${x.p.t} to ${nice(d)}.`, () => change('Moved', () => { x.p.d = d; x.g.touched = today(); })); if (d) return lost('step', m[1]); }
    if (m = t.match(/^(?:tick|finish|complete|mark|i finished|i completed|done with)(?: the| my)? (?:step|milestone) (.+?)(?: as)?(?: is)?(?: done| finished| complete| completed)?$/i)) { x = step(m[1]); return !x ? lost('step', m[1]) : x.p.done ? say(`${x.p.t} is already done.`) : say(`Done: ${x.p.t}, in ${x.g.name}.`, () => change('Done', () => { x.p.done = x.g.touched = today(); })); }

    if (m = t.match(/^(?:add|create|new)(?: an?| the)?(?: new)?(?: daily)? habit\b(?:\s+(?:to|of|called))?[ :,]*(.*)$/i)) { const f = v => { const n = cap(tidy(v)).slice(0, 80); return h.S.habits.some(y => y.t.toLowerCase() === n.toLowerCase()) ? say('That habit is already there.') : say(`Habit added: ${n}.`, () => change('Habit added', () => h.S.habits.push({ id: uid(), t: n, days: [] }))); }; return tidy(m[1]) ? f(m[1]) : need('What is the habit?', f); }
    if (m = t.match(/^(?:add|new|create)(?: an?| the)?(?: new)? chapter\b[ :,]*(.+?) (?:to|in|for) (.+)$/i)) { x = subOf(norm(m[2])); const n = cap(tidy(m[1])).slice(0, 80); return x ? say(`Added ${n} to ${x.name}. I rebuilt the timetable.`, S('Chapter added', () => A.st().subjects.find(s => s.id === x.id).chapters.push({ id: uid(), n, m: 5, lv: 2, got: 0, rev: 0, last: '' }))) : lost('subject', m[2]); }
    if (m = t.match(/^(?:add|make|new|create|save)(?: an?| the| this)?(?: new)?(?: recall| flash)? ?card (?:in|for|to) (social science|social studies|\S+)[ :,]*(.+?)(?:\s*\|\s*|\s+answer(?: is)?[ :,]*)(.+)$/i)) { x = subOf(norm(m[1])); const q = tidy(m[2].replace(/^question(?: is)?[ :,]*/i, '')); return x ? say(`Card saved in ${x.name}.`, () => change('Card added', () => A.st().cards.push({ id: uid(), s: x.id, q: cap(q).slice(0, 500), a: m[3].trim().slice(0, 1000), box: 0, due: today() }))) : lost('subject', m[1]); }

    /* study hours */
    if (m = t.match(/\b(?:sleep|bed ?time|go to bed|stop studying|study (?:till|until|upto|up to))\b\D*(.*)$/i)) { const c = /midnight/i.test(t) && !/\d/.test(t) ? { H: 0, mi: 0, half: true } : clock(t.slice(m.index)); if (c && /^(set|change|make|i|let|move|my|study|sleep|bed)/i.test(t) && !/\b(slept|hours?|\d+ ?h)\b/i.test(t)) { let { H, mi, half } = c; if (!half) H = H === 12 ? 0 : H >= 7 ? H + 12 : H; if (H > 3 && H < 19 || H === 3 && mi) return say('Bedtime has to be between 7 pm and 3 am.'); const v = hhmm(H, mi); return say(`Study now ends at ${v}. I rebuilt the timetable.${H > 0 && H < 7 ? ' Try to keep the hours of sleep the same.' : ''}`, S('Timetable rebuilt', () => A.st().bed = v)); } }
    if ((m = t.match(/\b(\d+) (?:blocks?|hours?)\b/i)) && /\b(every|per|a|each|on) (free |school |holiday )?(days?|holidays?)\b/i.test(t) && /^(set|change|make|give|plan|i can|i will|study|keep)/i.test(t)) { const sch = /school/i.test(t), n = +m[1], top = sch ? 9 : 15; if (n > top) return say(`The most I can plan is ${top} blocks on a ${sch ? 'school' : 'free'} day.`); return say(`${n} blocks on a ${sch ? 'school' : 'free'} day from now. I rebuilt the timetable.`, S('Timetable rebuilt', () => A.st()[sch ? 'perSchool' : 'perFree'] = n)); }
    if ((m = t.match(/^(?:add|take|make|give me|mark|keep|set|i need|i am taking)\b.*\b(?:day off|holiday|off day|off)\b(.*)$/i)) && (x = split(t).d || split(m[1]).d || split(t.replace(/\b(?:as )?(?:an? )?(?:day off|holiday|off day|off)\b/i, '')).d)) return st.off.includes(x) ? say(`${nice(x)} is already off.`) : say(`${nice(x)} is off. I moved the work to other days.`, S('Day off added', () => A.st().off.push(x)));

    /* deletes, each with a yes or no */
    if (m = t.match(/^(?:delete|remove|erase)(?: the| my| this)?\s+(.+)$/i)) {
      const k = m[1].match(/^(goal|step|milestone|task|to ?do|reminder|habit|idea|chapter|day off)s?\b\s*(.*)$/i), kind = k?.[1].toLowerCase() || '', v = k ? k[2] : m[1].replace(/\s+(goal|step|task|habit|idea|chapter)$/i, ''), end = m[1].match(/\s(goal|step|task|habit|idea|chapter)$/i)?.[1].toLowerCase(), K = kind || end || '';
      if (/^(all|every|everything)\b/i.test(m[1]) || /^(all|every)\b/i.test(v)) return say('I only delete one thing at a time. Say its name.');
      if (K === 'day off') { x = split(v).d; return st.off.includes(x) ? say(`${nice(x)} is a study day again.`, S('Day off removed', () => A.st().off = A.st().off.filter(d => d !== x))) : say('That date is not marked as a day off.'); }
      const S0 = h.S, drop = (key, y) => () => change('Deleted', () => h.S[key] = h.S[key].filter(z => z.id !== y.id));
      const T = {
        goal: () => (x = goal(v)) && sure(`the goal ${x.name}${x.steps.length ? ` and its ${h.count(x.steps.length, 'step')}` : ''}`, drop('goals', x)),
        step: () => (x = step(v)) && sure(`the step ${x.p.t}, from ${x.g.name}`, () => change('Deleted', () => { const g = goals().find(g => g.id === x.g.id); g.steps = g.steps.filter(p => p.id !== x.p.id); })),
        task: () => (x = find(v, S0.todos, y => y.t)) && sure(`the task ${x.t}`, drop('todos', x)), habit: () => (x = find(v, S0.habits, y => y.t)) && sure(`the habit ${x.t}`, drop('habits', x)), idea: () => (x = find(v, S0.ideas, y => y.t)) && sure(`the idea ${x.t}`, drop('ideas', x)),
        chapter: () => { const l = st.subjects.flatMap(s => s.chapters.map(c => ({ s, c }))); return (x = find(v, l, y => y.c.n)) && sure(`the chapter ${x.c.n} from ${x.s.name}`, S('Deleted', () => { const s = A.st().subjects.find(s => s.id === x.s.id); s.chapters = s.chapters.filter(c => c.id !== x.c.id); })); }
      };
      const one = { milestone: 'step', todo: 'task', 'to do': 'task', reminder: 'task' }[K] || K;
      if (one) return T[one]() || lost(one, v);
      return T.task() || T.goal() || T.habit() || T.idea() || say('Say what kind of thing it is, like delete goal, delete step, delete task or delete habit, and its name.');
    }
    return null;
  };
}
