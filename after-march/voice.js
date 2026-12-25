'use strict';
/* Voice assistant. Speech becomes text in the browser, then fixed rules below turn it into an action.
   parse() never changes anything: it returns what to do, or null when it does not understand. */
function makeVoice(h) {
  const { esc, uid, today, gap, nice, fmt, count, change, isDate } = h, P = Planner, A = h.study.api, acts = h.acts;
  const $ = (q, el = document) => el.querySelector(q), bub = $('#bubble'), dock = $('#dock'), box = $('#voice'), mic = $('#mic'), VK = 'after-march-voice';
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let mute = false; try { mute = localStorage.getItem(VK) === 'mute'; } catch {}
  let greeted = false, open = false, state = 'idle', rec = null, pending = null, quiz = false, tries = 0, turn = 0;

  /* ----- understanding ----- */
  const NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, ek: 1, teen: 3, char: 4, paanch: 5 };
  const norm = t => ` ${t.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9./ ]/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/(?<!\d)\./g, ' ')} `.replace(/\b[a-z]+\b/g, w => NUM[w] ?? w).replace(/\s+/g, ' ')
    .replace(/^ ((hey|ok|okay|hi|hello) )?(jarvis|assistant) /, ' ').replace(/ (please|can you|could you|yaar|bhai) /g, ' ').trim();
  const SUB = [['maths', /\b(maths?|mathematics)\b/], ['sst', /\b(sst|s s t|social science|social studies|social)\b/], ['science', /\bscience\b/], ['english', /\benglish\b/], ['hindi', /\bhindi\b/], ['bengali', /\b(bengali|bangla)\b/], ['computer', /\b(computers?|computer applications|information technology|artificial intelligence)\b/]];
  const subOf = t => { const id = SUB.find(([, r]) => r.test(t))?.[0]; return id && P.active(A.st()).find(s => s.id === id); };
  const SKIP = new Set('the a an of and in on to for my as is are am was i im its it his her chapter chapters block blocks lesson topic with done finished finish complete completed mark start begin timer now next this that current from have has just been do doing did today todays weak strong okay ok average good at please one session studying study shuru karo ho gaya khatam agla half'.split(' '));
  const stem = w => w.replace(/(ies)$/, 'y').replace(/(?<=\w{3})s$/, '');
  const words = t => t.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !SKIP.has(w)).map(stem);
  const like = (a, b) => a === b || Math.min(a.length, b.length) >= 5 && (a.startsWith(b) || b.startsWith(a));
  /* Best chapter for some words. A tie between different chapters counts as no match. */
  function chapterOf(t, pool) {
    const w = words(t).filter(x => !SUB.some(([, r]) => r.test(x))), sub = subOf(t); if (!w.length) return null;
    const r = pool.filter(c => !sub || c.s === sub.id || !pool.some(x => x.s === sub.id)).map(c => { const n = words(c.n), hit = w.filter(x => n.some(y => like(x, y))).length; return { c, v: hit / w.length + hit / Math.max(1, n.length) * .5, hit }; }).filter(x => x.hit && x.hit / w.length >= .5).sort((a, b) => b.v - a.v);
    return !r.length || r[1] && r[1].v === r[0].v && r[1].c.id !== r[0].c.id ? null : r[0].c;
  }
  const chapters = () => P.active(A.st()).flatMap(s => s.chapters.map(c => ({ id: c.id, n: c.n, s: s.id })));
  const todo = () => A.st().day.blocks.filter(b => !b.done);
  /* A block named in the sentence, the running one, or the next one. missing = words were said but nothing matched. */
  function blockOf(t) {
    const left = todo(), pool = left.flatMap(b => b.kind === 'paper' ? [] : b.cs.map(id => ({ id, s: b.s, n: chapters().find(c => c.id === id)?.n || '', b }))), extra = words(t), c = chapterOf(t, pool);
    if (c) return { b: c.b };
    const s = subOf(t); if (/\bpaper\b/.test(t)) { const b = left.find(b => b.kind === 'paper' && (!s || b.s === s.id)); return b ? { b } : { missing: true }; }
    if (s && !extra.filter(x => !SUB.some(([, r]) => r.test(x)) && !['social', 'science'].includes(x)).length) { const b = left.find(b => b.s === s.id); return b ? { b } : { missing: true }; }
    if (extra.length) return { missing: true };
    return { b: left.find(b => b.id === h.timer.now()?.id) || left[0] };
  }
  const goalOf = t => { const flat = t.replace(/ /g, ''); return h.S.goals.find(g => { const w = words(g.name).filter(x => !['exam', 'paper', '11'].includes(x)); return w.some(x => new RegExp(`\\b${x}s?\\b`).test(t) || x.length > 2 && x.length < 5 && flat.includes(x) && /\b\w \w\b/.test(t)) || g.id === 'class11' && /class 11|11th/.test(t); }); };
  const hrs = m => m < 60 ? count(m, 'minute') : `${count(Math.floor(m / 60), 'hour')}${m % 60 ? ` ${count(m % 60, 'minute')}` : ''}`;
  const name = b => h.study.blockName(b), subject = b => A.st().subjects.find(s => s.id === b.s)?.name;
  const nextLine = () => { const b = todo()[0]; return b ? `Next is ${name(b)}, ${subject(b)}, at ${b.t}.` : 'Nothing is left on today\'s timetable.'; };
  const daysLine = (n, d) => gap(d) === 0 ? `${n} is today.` : gap(d) < 0 ? `${n} was on ${nice(d)}.` : `${count(gap(d), 'day')} until ${n}, on ${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}.`;
  function briefing() {
    const H = new Date().getHours(), day = A.st().day.blocks, ex = h.study.nextExam(), cards = A.cardDue().length, mis = A.dueMistakes().length;
    return [`Good ${H < 4 ? 'night' : H < 12 ? 'morning' : H < 17 ? 'afternoon' : 'evening'}.`, ex && daysLine(ex.name, ex.exam), day.length && `You have finished ${day.filter(b => b.done).length} of ${day.length} blocks.`, nextLine(), cards && `${count(cards, 'recall card')} due.`, mis && `${count(mis, 'mistake')} to retry.`, H < 4 && 'It is late. Sleep is part of the plan.'].filter(Boolean).join(' ');
  }
  const PAGES = [['timetable', 'study'], ['syllabus', 'syllabus'], ['mistake', 'mistakes'], ['score', 'scores'], ['tip', 'tips'], ['set ?up|settings', 'setup'], ['paper', 'paper'], ['card', 'cards'], ['goal', 'goals'], ['year', 'year'], ['idea', 'ideas'], ['backup|reminder', 'backup'], ['more', 'more'], ['today|home|dashboard', 'today'], ['study', 'study']];
  const say = (text, run, o = {}) => ({ text, run, ...o });
  const EX = 'Try: what is next, start, done, only 2 hours left, or quiz me.';

  const edit = makeEdits(h, { subOf, words, like, norm });
  function parse(raw) {
    const t = norm(raw), has = r => r.test(t); let m; if (!t) return null;
    if (has(/^(stop listening|goodbye|bye|close|exit|go away|thank you|thanks|shukriya|never ?mind|cancel)\b/)) return say(/thank|shukriya/.test(t) ? 'Any time. Back to work.' : 'Standing by.', null, { close: true });
    if (!quiz && (m = h.stories.match(raw))) return m.b ? say('', () => h.stories.open(m.b.id, true), { close: true }) : say(m.missing ? 'I have stories for Science and Social Science. Pick one here.' : 'Here are the stories.', () => location.hash = 'stories', { close: true });
    if (!quiz && (m = edit(raw))) return m;
    if (has(/\b(reset|erase|delete|wipe|remove)\b/)) return say('Tell me the one thing to delete, like delete goal Rocket. I cannot reset the whole app.');
    /* free text first, so its words are never read as commands */
    const own = raw.replace(/^\s*((hey|ok|okay|hi|hello)[ ,]+)?jarvis[ ,]*/i, '').replace(/^\s*(please|can you|could you)\s+/i, '');
    if (m = own.match(/^\s*(?:remind me (?:to|about)|(?:add|new|make|create)(?: an?| new| the)? (?:task|to ?do|reminder)(?: to| for|:)?)\s+(.+)/i) || own.match(/^\s*add (.+?) to (?:my |the )?(?:to ?do|tasks?|list)(?: list)?\s*$/i)) { const x = m[1].trim(); return say(`Added to today's list: ${x}.${/^\s*remind/i.test(own) ? ' I cannot ring at a set time, so check the list.' : ''}`, () => change('Added', () => h.S.todos.push({ id: uid(), t: x.slice(0, 200), done: '' }))); }
    if (m = own.match(/^\s*(?:(?:add|save|park|note|new)(?: an?| this| new| the)? idea(?: to| for|:)?|i have an idea)\s+(.+)/i)) { const x = m[1].trim(); return say(`Parked: ${x}. Now back to work.`, () => change('Parked', () => h.S.ideas.unshift({ id: uid(), t: x.slice(0, 300), at: today() }))); }
    if (m = own.match(/^\s*(?:add|save|note|new|log)(?: an?| this| new| the| my)? mistakes?\b[ :,]*(.*)/i)) {
      const add = (s, x) => change('Added. It comes back tomorrow.', () => A.st().mistakes.push({ id: uid(), s: s.id, t: x.slice(0, 600), fix: '', why: 'Did not know it', box: 0, due: P.plus(today(), 1) }));
      const s = subOf(norm(m[1])), x = m[1].replace(/^\s*(?:in|for|from)\s+(?:social science|social studies|\w+)\s*[:,]?\s*/i, '').trim();
      if (!s) return say('Which subject?', null, { ask: a => { const s = subOf(norm(a)); return s ? x ? say(`Saved in ${s.name}. It comes back tomorrow.`, () => add(s, x)) : say('What was the mistake?', null, { ask: b => say('Saved. It comes back tomorrow.', () => add(s, b.trim())) }) : null; } });
      if (!x) return say('What was the mistake?', null, { ask: b => say(`Saved in ${s.name}. It comes back tomorrow.`, () => add(s, b.trim())) });
      return say(`Saved in ${s.name}: ${x}. It comes back tomorrow.`, () => add(s, x));
    }
    if (quiz) {
      const d = A.deck();
      if (d) {
        if (has(/\b(stop|end|quit|enough)\b/)) return say('Quiz stopped.', () => { quiz = false; acts.deckEnd(); });
        if (d.open && has(/\b(missed|wrong|no|dont know|didnt know|did not|not|nahi|incorrect|forgot)\b/)) return say('', () => acts.missed(), { next: true });
        if (d.open && has(/\b(knew|know|yes|right|correct|got it|haan|easy)\b/)) return say('', () => acts.knew(), { next: true });
        if (has(/\b(show|answer|reveal|flip|dont know|tell me|next)\b/)) return d.open ? say('Did you know it? Say knew it, or missed it.') : say(A.card()?.a || '', () => acts.flip(), { quizAnswer: true });
        if (has(/\b(repeat|again|question)\b/)) return say(A.card()?.q || '');
      } else quiz = false;
    }
    if (has(/\b(undo|take that back|galti se)\b/)) return say(h.canUndo() ? 'Undone.' : 'There is nothing to undo.', h.canUndo() ? () => acts.undo() : null);
    if (has(/\b(lock)\b/)) return say('Locking.', () => acts.lock());
    if ((m = t.match(/(\d+(?:\.\d+)?) ?(?:out of|by|\/|on|upon) ?(\d+)/)) && +m[2] >= 10) {
      const got = +m[1], max = +m[2], s = subOf(t), add = s => change('Score added', () => A.st().scores.push({ id: uid(), s: s.id, d: today(), got, max, parts: [] })), line = s => `Saved ${got} out of ${max} in ${s.name}. That is ${(got / max * 100).toFixed(1).replace('.0', '')} per cent.${got < max ? ' Add the lost marks to your mistake book.' : ''}`;
      if (got > max) return say('That score is higher than the total. Say it again.');
      return s ? say(line(s), () => add(s)) : say('Which subject was that?', null, { ask: a => { const s = subOf(norm(a)); return s ? say(line(s), () => add(s)) : null; } });
    }
    if ((m = t.match(/(\d+(?:\.5)?) ?(?:more )?(?:hours?|hrs?|ghante|ghanta|blocks?)/)) && has(/\b(only|left|short|have|just|bacha|bache|sirf)\b/) && !has(/\b(how|what|done|finished|studied|completed)\b/)) {
      const all = todo().reduce((n, b) => n + P.units(b), 0), n = Math.floor(+m[1]);
      return n < 1 ? say('Pick one task and do that. Say start when you are ready.') : n >= all ? say(`You only have ${count(all, 'block')} left, so everything fits. ${nextLine()}`) : say(null, () => { h.study.shorten(n); return `Done. I kept the ${n} that matter most and moved the rest. ${nextLine()}`; });
    }
    if (has(/\b(replan|plan again|full day|rebuild)\b/)) return say(null, () => { acts.replan(); return `Replanned from now. ${nextLine()}`; });
    if (has(/\b(quiz me|test me|ask me|revise cards|start (the )?(recall |my )?(cards?|quiz|flash ?cards?)|recall cards?)\b/)) return A.cardDue().length ? say(null, () => { quiz = true; acts.deck(); return `${count(A.cardDue().length, 'card')}. Say show answer, then knew it or missed it. ${A.card().q}`; }) : say(A.st().cards.length ? 'No cards are due today.' : 'You have no cards yet. Open cards and add the ready-made ones.');
    const T = h.timer.now();
    if (has(/\b(pause|ruko)\b/)) return T ? T.left ? say('The timer is already paused.') : say('Paused.', () => acts.pauseTimer()) : say('No timer is running.');
    if (has(/\b(resume|continue|unpause)\b/)) return T ? T.left ? say('Resumed.', () => acts.pauseTimer()) : say('The timer is already running.') : say('No timer is running. Say start to begin one.');
    if (has(/\b(stop|band karo|end)\b/) && has(/\b(timer|clock|stop|band)\b/)) return T ? say('Timer stopped. The block is still open.', () => acts.stopTimer()) : say('No timer is running.');
    if (has(/\b(time left|how long|kitna time)\b/) && T) return say(T.left ? 'The timer is paused.' : T.end <= Date.now() ? 'Time is up.' : `${count(Math.ceil((T.end - Date.now()) / 6e4), 'minute')} left on ${T.label}.`);
    if (m = t.match(/\b(weak|strong|okay|average|medium)\b/)) {
      const c = chapterOf(t.replace(/\bi am\b/, ''), chapters()), lv = { weak: 1, strong: 3 }[m[1]] || 2;
      if (c) return say(`${c.n} is now ${['', 'weak', 'okay', 'strong'][lv]}. I rebuilt the timetable around it.`, () => acts.lv(c.id, lv));
      if (words(t).length) return say('I could not tell which chapter. Say its name as it is in the syllabus.');
    }
    if (has(/\b(how many days|days (to|until|till|left)|when (is|are|does)|kitne din|countdown|how long until)\b/)) {
      const s = subOf(t); if (s) { const pre = has(/\bpre ?board/); return pre ? s.pre ? say(daysLine(`the ${s.name} pre-board`, s.pre)) : say(`I do not have the ${s.name} pre-board date. Add it in set up.`) : say(daysLine(`the ${s.name} paper`, s.exam)); }
      const g = !has(/\bboards?\b/) && goalOf(t); if (g) { const p = g.steps.filter(p => !p.done && gap(p.d) >= 0).sort((a, b) => a.d < b.d ? -1 : 1), o = p.find(p => p.k === 'official') || p[0]; return o ? say(`${daysLine(`${g.name}: ${o.t}`, o.d)}${o.k === 'check' ? ' That date is not confirmed.' : ''}`) : say(`Nothing is coming up for ${g.name}.`); }
      const e = h.study.nextExam(), l = h.study.exams().at(-1); return e ? say(`${daysLine(`the ${e.name} paper`, e.exam)} ${l !== e ? `Your last paper is on ${nice(l.exam)}.` : ''}`) : say('Your board papers are over.');
    }
    if (has(/\b(hours?|how much|kitna)\b/) && has(/\b(stud(y|ied)|done|padha)\b/) || has(/\bstreak\b/)) { const L = A.st().log, w = Array.from({ length: 7 }, (_, i) => L[P.plus(today(), -i)] || 0).reduce((a, b) => a + b, 0); return say(`${hrs(L[today()] || 0)} today and ${hrs(w)} in the last seven days. Your streak is ${count(h.study.streak(), 'day')}.`); }
    if (has(/\b(habit|slept|exercised?|worked out|walked|moved)\b/)) {
      const w = words(t).filter(x => x !== 'habit'), x = h.S.habits.map(x => ({ x, v: words(x.t).filter(a => w.some(b => like(a, b))).length })).sort((a, b) => b.v - a.v)[0];
      if (has(/\b(not|didnt|no)\b/)) return say('Noted. Left unticked.');
      return x?.v ? x.x.days.includes(today()) ? say(`${x.x.t} is already ticked.`) : say(`Ticked: ${x.x.t}.`, () => acts.habit(x.x.id)) : say('Which habit? Say its name as it is on your list.');
    }
    if (has(/\b(not|havent|hasnt|isnt|didnt|nahi)\b/) && has(/\b(done|finish\w*|complete\w*|hua)\b/)) return say(`Okay, I left it open. ${nextLine()}`);
    if (has(/\b(done|finished|complete|completed|ho gaya|khatam|tick)\b/) && !has(/\b(what|how|which)\b/)) {
      const { b, missing } = blockOf(t);
      if (missing || !b) { const said = words(t), share = x => { const w = words(norm(x.t)); return Math.min(w.filter(a => said.some(b => like(a, b))).length / Math.max(1, w.length), said.filter(a => w.some(b => like(a, b))).length / Math.max(1, said.length) - .15); }, best = h.S.todos.filter(x => !x.done).map(x => ({ x, v: share(x) })).sort((a, b) => b.v - a.v), task = best[0]?.v >= .5 && best[0].v !== best[1]?.v ? best[0].x : null; if (task) return say(`Done: ${task.t}.`, () => acts.todo(task.id)); return say(missing ? `I could not find that on today's timetable. ${nextLine()}` : 'Everything on the timetable is already done.'); }
      return b.kind === 'paper' ? say('Well done. Now enter your marks.', () => acts.blk(b.id), { close: true }) : say(null, () => { const n = name(b); acts.blk(b.id); return `${n} is done. ${todo().length ? `Take ten minutes. ${nextLine()}` : 'That was the last one. Go and rest.'}`; });
    }
    if (has(/\b(start|begin|shuru|lets (go|study))\b/)) {
      if (has(/\bpaper\b/)) { const s = subOf(t); return say(`${s ? s.name + ' paper' : 'Sample paper'} is ready. Clear the desk, then press start.`, () => { if (s) A.pick(s.id); location.hash = 'paper'; h.render(); }, { close: true }); }
      const { b, missing } = blockOf(t);
      if (!b) return say(missing ? `That is not on today's timetable. ${nextLine()}` : 'Nothing is left for today.');
      return b.kind === 'paper' ? say('The sample paper is ready. Press start when your desk is clear.', () => acts.start(b.id), { close: true }) : say(`${name(b)}. ${P.BLOCK} minutes. Phone away. Go.`, () => acts.start(b.id), { hush: true });
    }
    if (m = has(/\b(open|go to|take me|show( me)?)\b/) && PAGES.find(([r]) => new RegExp(`\\b(${r})s?\\b`).test(t))) return say(`Opening ${m[1] === 'today' ? 'today' : m[1]}.`, () => location.hash = m[1], { close: true });
    const g = goalOf(t); if (g && g.id !== 'boards') { const p = g.steps.filter(p => !p.done && gap(p.d) >= 0).sort((a, b) => a.d < b.d ? -1 : 1)[0]; return has(/\bopen|show\b/) ? say(`Opening ${g.name}.`, () => location.hash = 'g-' + g.id, { close: true }) : say(p ? `Next for ${g.name}: ${p.t}, by ${nice(p.d)}.` : `Nothing is left for ${g.name}.`); }
    if (has(/\b(tip|advice|motivat\w*|tired|bored|stress\w*|cant study)\b/)) return say(has(/tired|stress/) ? 'Then take fifteen minutes. Water, a short walk, no phone. After that, do one block only and see how you feel.' : h.study.tipOfDay());
    if (has(/\b(next|now|kya karna|kya karu|what should|agla)\b/)) return say(nextLine());
    if (has(/\b(brief\w*|status|report|good (morning|afternoon|evening|night)|summary|plan|schedule|timetable|left|today|progress|hello|hi|hey|jarvis)\b/)) return say(briefing());
    if (has(/\b(time|date|day)\b/)) return say(new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date()) + '.');
    if (has(/\b(help|commands?|what can you)\b/)) return say('I can run your study blocks, quiz you, save scores and mistakes, and edit goals, steps, dates, tasks, habits and chapters. ' + EX);
    return null;
  }

  /* ----- speaking and listening ----- */
  const synth = window.speechSynthesis;
  /* The phone's own voice, used until the natural one is downloaded. Picks a man's voice where the phone names one. */
  const pickVoice = () => { const v = (synth?.getVoices() || []).filter(v => /^en/i.test(v.lang)), man = v.filter(v => /\bmale\b|daniel|rishi|ravi|prabhat|ryan|george|james|david|mark|guy|arthur|aaron|oliver|thomas|alex\b/i.test(v.name) && !/female/i.test(v.name)); return man.find(v => /natural|online|premium|enhanced/i.test(v.name)) || man.find(v => /GB|IN/.test(v.lang)) || man[0] || v.find(v => /GB/.test(v.lang)) || v[0]; };
  function speak(text, then) {
    const id = ++turn, end = () => { if (id === turn) { turn++; then?.(); } };
    if (mute || !text) { setTimeout(end, 500); return; }
    setState('speaking'); synth?.cancel(); Speaker.stop(); if (text.length > 420) text = `${text.slice(0, 420).replace(/[^.?!]*$/, '') || text.slice(0, 420)} The rest is on the screen.`;
    const plain = () => { if (id !== turn) return; if (!synth) return setTimeout(end, 500); const t = Speaker.human(text), u = new SpeechSynthesisUtterance(t), v = pickVoice(); u.lang = v?.lang || 'en-GB'; if (v) u.voice = v; u.onend = u.onerror = end; setTimeout(end, 2500 + t.length * 95); synth.speak(u); };
    if (Speaker.on()) Speaker.say(text, ok => { if (ok) end(); else plain(); }); else plain();
  }
  const NOTE = { idle: 'Tap to talk', listening: 'Listening', speaking: 'Speaking', off: 'Type below', thinking: 'Thinking' };
  function setState(s) { state = s; if (open) { $('#vstate').textContent = NOTE[s === 'idle' && !Rec ? 'off' : s]; box.dataset.s = s; $('#core').setAttribute('aria-label', s === 'listening' ? 'Stop listening' : 'Talk'); } }
  function listen() {
    if (!open || !Rec) return setState('idle'); hush();
    const r = rec = new Rec(); let got = false; r.lang = 'en-IN'; r.interimResults = true; r.maxAlternatives = 4;
    r.onstart = () => { if (rec === r) setState('listening'); };
    r.onresult = e => { if (rec !== r) return; const x = e.results[e.results.length - 1]; $('#vheard').textContent = x[0].transcript; if (x.isFinal && !got) { got = true; rec = null; tries = 0; run([...x].map(a => a.transcript)); } };
    r.onerror = e => { if (rec !== r) return; rec = null; got = true; setState('idle');
      const why = { 'not-allowed': 'The microphone is blocked. Allow it in the site settings of your browser, or type below.', 'service-not-allowed': 'This browser does not allow voice here. Open the app in Chrome, or type below.', 'audio-capture': 'No microphone found. Type below.', network: 'Voice needs internet. You can still type below.' }[e.error]; if (why) show(why); };
    r.onend = () => { if (rec === r) { rec = null; if (!got) setState('idle'); } };
    try { r.start(); } catch { rec = null; setState('idle'); }
  }
  function hush() { turn++; synth?.cancel(); Speaker.stop(); const r = rec; rec = null; try { r?.abort(); } catch {} }
  let gone = 0;
  function show(text, undo) {
    clearTimeout(gone); const long = text.length > 220;
    if (open) { $('#vsay').textContent = text; box.classList.toggle('long', long); box.classList.toggle('mid', !long && text.length > 90); return; }
    h.hush(); bub.hidden = !text; $('p', bub).textContent = text; $('#bundo').hidden = !undo; $('div', bub).scrollTop = 0;
    if (text && text !== 'Thinking' && !long && !pending && !quiz && !asked) gone = setTimeout(() => bub.hidden = true, 5000 + text.length * 70);
  }
  /* ----- the AI: gets a short summary of the plan, answers, and may ask for commands ----- */
  const clip = (t, n) => String(t).slice(0, n);
  function plan() {
    const s = A.st(), subs = P.active(s), c = A.card(), lv = ['', 'weak', 'okay', 'strong'];
    return [`Now: ${new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeStyle: 'short' }).format(new Date())}.`, briefing(),
      `Today: ${s.day.blocks.map(b => `${b.t} ${name(b)} (${subject(b)}, ${b.kind}${b.done ? ', done' : ''})`).join('; ') || 'nothing planned'}.`,
      `Papers: ${subs.map(x => `${x.name} ${x.exam}${x.pre ? `, pre-board ${x.pre}` : ''}`).join('; ')}.`, `Studied today: ${hrs(s.log[today()] || 0)}. Streak ${h.study.streak()}.`,
      ...subs.map(x => `${x.name} chapters: ${x.chapters.map(c => `${c.n} [${lv[c.lv]}${P.toLearn(s, c, today()) ? '' : ', learnt'}]`).join('; ')}.`),
      s.scores.length && `Recent scores: ${s.scores.slice(-5).map(p => `${subs.find(x => x.id === p.s)?.name || p.s} ${p.got}/${p.max}`).join('; ')}.`,
      `Goals, next step: ${h.S.goals.filter(g => !g.paused).map(g => { const p = g.steps.filter(p => !p.done && gap(p.d) >= 0).sort((a, b) => a.d < b.d ? -1 : 1)[0]; return p && `${g.name}: ${clip(p.t, 80)} by ${p.d}`; }).filter(Boolean).join('; ')}.`,
      quiz && c && `Quiz card on screen: ${clip(c.q, 300)} Answer: ${clip(c.a, 300)}`].filter(Boolean).join('\n');
  }
  const ASKS = /^((hey |ok )?jarvis )?(explain|why|solve|derive|define|describe|compare|write|make|give|suggest|help me|samjha\w*|tell me (?!what is next)|difference|(what )?should i (focus|improve|work on|study for)|can i|who|where|how (do|does|can|to|should|is|are)|what (is|are|does|do you|if|was|were) (?!(my )?(next|left|now|the (time|date))))/;
  const FREE = /^\s*(please )?(remind me|(add|save|park|note|new|log|create|make)( an?| this| new| the| my)? (task|to ?do|reminder|idea|mistakes?))\b/i;
  const MANY = /\b(and|then|with|also|plus)\b.*\b(add|steps?|make|mark|delete|move|goal|task|start)\b/i;
  const wantsAI = t => { const n = norm(t); if (!MANY.test(t) && edit(t)) return false; return !FREE.test(t) && (ASKS.test(n) || n.split(' ').length > 11 || / (and|then|aur) .*\b(start|mark|add|finish\w*|done|hours?|quiz|replan)\b/.test(n)); };
  const NEVER = /^\W*(lock|reset|erase|wipe)\b/i;
  let busy = null, ask1 = null;
  const halt = () => { busy?.abort(); busy = null; };
  async function think(text) {
    halt(); const me = busy = new AbortController(), late = setTimeout(() => me.abort('late'), 45000); $('#vheard').textContent = text; setState('thinking'); show('Thinking');
    let a, err; try { a = await AI.ask(clip(text, 2000), plan(), me.signal); } catch (e) { err = e; }
    clearTimeout(late); if (busy !== me || !h.S) return; busy = null;
    if (err) return answer({ text: err.shown ? err.message : 'The AI took too long. Ask again.' }, h.mark());
    const from = h.mark(), out = []; let done = '', wait = null;
    h.group(() => { for (const c of a.commands) { const r = NEVER.test(c) ? null : parse(c); if (r?.ask) { out.push(r.text); wait = r; break; } if (!r || !r.run) { out.push(r?.text || `I could not do this: ${c}.`); continue; } const x = r.run(); out.push(r.text ?? (typeof x === 'string' ? x : '')); if (r.close) done = true; if (!h.S) break; } });
    pending = wait?.ask || null; ask1 = wait;
    if (h.S) answer({ text: [a.say, ...out].filter(Boolean).join('\n') || 'Nothing to change.', close: done }, from);
  }
  /* Without a key, a study doubt goes to a free AI app in one tap, with the question ready. */
  let asked = '';
  const doubt = t => ASKS.test(norm(t)) && !FREE.test(t) && !edit(t) && !/\b(tips?|briefing|status|report|advice|plan|timetable|schedule|today|now|next|left|day off|half marks?)\b/i.test(t);
  function offer(q) { $('#vheard').textContent = q; const from = h.mark(); asked = q; answer({ text: 'That is a job for an AI. Choose one below. It is free, and your question goes with you.', hush: true }, from); }
  function leave(app, own) {
    const q = `I am in Class 10 CBSE, preparing for the boards. Explain clearly and give the answer in the way that gets full marks: ${own || asked}`, url = app === 'gpt' ? `https://chatgpt.com/?q=${encodeURIComponent(q)}` : 'https://gemini.google.com/app';
    hush(); setState('idle'); navigator.clipboard?.writeText(q).then(() => h.toast('Question copied. If the box is empty, paste it.'), () => {}); window.open(url, '_blank', 'noopener');
  }
  /* Show and speak a reply. from = the undo point before it, so the reply can offer Undo. */
  function answer(r, from) {
    show(r.text, h.mark() !== from && h.canUndo()); chips();
    if (!open) { setState('idle'); return; }
    if (r.close) { close(true); show(r.text, h.mark() !== from && h.canUndo()); speak(r.text); return; }
    speak(r.text, () => { if (open) r.hush ? setState('idle') : again ? listen() : setState('idle'); });
  }
  function run(list) {
    halt(); asked = ''; if (!pending && !h.stories.match(list[0]) && (AI.on() ? wantsAI(list[0]) : !quiz && doubt(list[0]))) { if (AI.on()) return think(list[0]); return offer(list[0]); }
    const from = h.mark(); let r = null, heard = list[0];
    if (pending) { const f = pending; for (const a of list) { r = /^\s*(cancel|never ?mind)\b/i.test(a) ? say('Cancelled.') : f(a); if (r) { heard = a; break; } } if (!r) { r = say(ask1?.hint || 'I did not catch the subject. Say maths, science, English, social science or Hindi.', null, { ask: f, hint: ask1?.hint, chips: ask1?.chips }); } pending = null; }
    else for (const a of list) if (r = parse(a)) { heard = a; break; }
    if (!r && AI.on()) return think(list[0]);
    $('#vheard').textContent = heard; if (!r) { r = say(`I did not understand that, so I changed nothing. ${EX}`); if (!quiz) asked = heard; }
    let text = r.text; const out = r.run?.(); if (text === null) text = typeof out === 'string' ? out : '';
    if (!h.S) return;                                   /* locked by voice */
    pending = r.ask || null; ask1 = r.ask ? r : null;
    if (r.next) { const c = A.card(); if (c) text = c.q; else { quiz = false; text = 'That is all for today. Good work.'; } }
    answer({ text, close: r.close, hush: r.hush }, from);
  }
  let again = false;                                    /* keep the conversation going only when it began by voice */
  const chips = () => { const list = (asked ? '<button type="button" data-go="gem">Ask Gemini</button><button type="button" data-go="gpt">Ask ChatGPT</button>' : '') + (pending && ask1?.chips ? ask1.chips : quiz && A.deck() ? A.deck().open ? ['Knew it', 'Missed it', 'Stop'] : ['Show answer', 'Stop'] : ['Briefing', 'What is next', 'Start', 'Done', 'Quiz me', 'Add a goal', 'Only 2 hours left', ...(AI.on() ? ['What should I focus on?', 'Give me a hard question'] : []), 'Days until boards', 'Undo']).map(c => `<button type="button" data-say="${c}">${c}</button>`).join(''); for (const q of ['#vchips', '#dchips']) if ($(q).innerHTML !== list) $(q).innerHTML = list; const need = !!pending && !!ask1?.chips || !!asked || quiz && !!A.deck(); dock.classList.toggle('asking', need); bub.classList.toggle('up', need); };
  const SOUND = () => { $('#vmute').setAttribute('aria-pressed', String(!mute)); $('#vmute').setAttribute('aria-label', mute ? 'Turn voice on' : 'Turn voice off'); };

  /* ----- the orb: a ball of moving liquid light, drawn by the graphics chip. Louder when it speaks or listens. ----- */
  const cv = $('#vcv'), still = matchMedia('(prefers-reduced-motion: reduce)'); let raf = 0, amp = .2, warm = 1, clock = 0, prev = 0, gl = null, U = null;
  const FRAG = `precision highp float; uniform vec2 R; uniform float T, A, W;
    vec2 g(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return -1.+2.*fract(sin(p)*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f); return mix(mix(dot(g(i),f),dot(g(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(g(i+vec2(0,1)),f-vec2(0,1)),dot(g(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y); }
    void main(){
      vec2 p=(gl_FragCoord.xy*2.-R)/R.y; float a=atan(p.y,p.x), d=length(p);
      float r=.66+A*A*.05*(sin(a*3.+T*1.7)+sin(a*2.-T*1.1)*.8)+A*A*.04*n(vec2(cos(a),sin(a))*1.6+T*.6);
      float q=d/r, z=sqrt(max(0.,1.-q*q)); vec2 s=p/r*(1.-.32*z);
      vec2 w=vec2(n(s*1.+vec2(T*.22,0.)),n(s*1.+vec2(4.,-T*.26))); float k=n(s*.95+w*(1.5+A*.6)+T*.12), m=n(s*1.15-w*1.9-T*.17);
      vec3 deep=vec3(.02,.22,.30), teal=vec3(.08,.66,.66), mint=vec3(.60,1.,.90), amber=vec3(1.,.63,.16), cream=vec3(1.,.93,.78);
      vec3 hot=mix(mint,amber,W), c=mix(deep,teal,smoothstep(-.5,.36,k)); c=mix(c,hot,smoothstep(-.06,.5,m+A*.12)); c=mix(c,mix(mint,cream,W),smoothstep(.24,.56,k*m*3.+m*.5)*.8);
      float rim=pow(1.-z,2.6); c=c*(.62+.58*z)+mix(vec3(.45,1.,.95),cream,W*.45)*rim*.62;
      c+=vec3(1.)*(smoothstep(.34,.0,length((p/r-vec2(-.34,.52))*vec2(1.,1.9)))*.42+smoothstep(.13,.0,length((p/r-vec2(.42,-.60))*vec2(1.,1.5)))*.22);
      float in_=smoothstep(1.,1.-3.5/(R.y*r)*2.,q), glow=exp(-max(0.,d-r)*(5.6-A*1.6))*(.30+A*.22)*smoothstep(1.,.74,d);
      vec3 gc=mix(vec3(.12,.78,.76),vec3(1.,.55,.14),W*.75); float al=mix(glow,1.,in_); gl_FragColor=vec4(mix(gc*glow,c,in_),al);
    }`;
  function setup3d() {
    try {
      gl = cv.getContext('webgl', { alpha: true, antialias: false }); if (!gl) return;
      const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); return o; }, p = gl.createProgram();
      gl.attachShader(p, mk(gl.VERTEX_SHADER, 'attribute vec2 v; void main(){ gl_Position=vec4(v,0.,1.); }')); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const v = gl.getAttribLocation(p, 'v'); gl.enableVertexAttribArray(v); gl.vertexAttribPointer(v, 2, gl.FLOAT, false, 0, 0);
      U = Object.fromEntries(['R', 'T', 'A', 'W'].map(n => [n, gl.getUniformLocation(p, n)]));
    } catch { U = null; }
    if (!U) $('#core').classList.add('flat');           /* no graphics chip: a still orb made with CSS */
  }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); U = null; }); cv.addEventListener('webglcontextrestored', setup3d);
  function draw(ms) {
    if (!U) { raf = 0; return; }
    const dt = Math.min(.05, (ms - prev) / 1000 || 0), w = Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1)); prev = ms; if (cv.width !== w) cv.width = cv.height = w;
    const s = ms / 1000, loud = state === 'speaking' ? Speaker.level() : -1, aim = { idle: .25, thinking: .7, listening: .75 + .25 * Math.sin(s * 5) * Math.sin(s * 1.9), speaking: loud >= 0 ? .35 + loud * 1.15 : .95 + .4 * Math.sin(s * 11) * Math.sin(s * 4.3) }[state] ?? .25;
    amp += (aim - amp) * (loud >= 0 ? .28 : .1); warm += ((state === 'listening' ? 0 : state === 'thinking' ? .5 : 1) - warm) * .06; clock += still.matches ? 0 : dt * (.55 + amp * (state === 'thinking' ? 2.4 : 1.1));
    gl.viewport(0, 0, w, w); gl.uniform2f(U.R, w, w); gl.uniform1f(U.T, clock + 9); gl.uniform1f(U.A, still.matches ? .3 : amp); gl.uniform1f(U.W, warm); gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = open && h.S ? requestAnimationFrame(draw) : 0;
  }

  /* ----- open and close ----- */
  function show_() {
    if (!h.S || open) return; Speaker.wake(); halt(); bub.hidden = true; open = true; box.classList.remove('long'); box.hidden = false; document.documentElement.classList.add('talking'); $('#vheard').textContent = ''; pending = null; quiz = !!A.deck();
    SOUND(); chips(); const b = briefing(); show(b); setState('idle'); if (!gl) setup3d(); cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); $('#core').focus();
    $('#vnote').textContent = NOTES(); $('#vget').hidden = !Speaker.able() || Speaker.on(); again = !!Rec; if (greeted) listen(); else { greeted = true; speak(b, () => open && listen()); }
  }
  const NOTES = () => `Chrome sends speech to Google to turn it into words. ${AI.on() ? 'Questions go to OpenAI.' : 'The rest stays on this device.'}`;
  function close(talk) { if (!open) return; if (!talk) halt(); open = false; const r = rec; rec = null; try { r?.abort(); } catch {} if (!talk) { turn++; synth?.cancel(); Speaker.stop(); } box.hidden = true; document.documentElement.classList.remove('talking'); cancelAnimationFrame(raf); raf = 0; pending = null; state = 'idle'; if (h.S && !talk) mic.focus({ preventScroll: true }); }
  mic.addEventListener('click', show_);
  $('#core').addEventListener('click', () => { Speaker.wake(); if (state === 'listening') { hush(); setState('idle'); } else { again = true; listen(); } });
  $('#vclose').addEventListener('click', () => close());
  $('#vmute').addEventListener('click', () => { mute = !mute; try { localStorage.setItem(VK, mute ? 'mute' : 'on'); } catch {} if (mute) { synth?.cancel(); Speaker.stop(); } SOUND(); });
  $('#vget').addEventListener('click', () => { hush(); setState('idle'); acts.voiceGet(); });
  /* the glass bar on every page */
  const send = t => { again = false; run([t]); };
  for (const q of ['#dchips', '#vchips']) $(q).addEventListener('click', e => { if (e.target.dataset.go) leave(e.target.dataset.go); });
  $('#dchips').addEventListener('click', e => { const s = e.target.dataset.say; if (s) send(s); });
  $('#dform').addEventListener('submit', e => { e.preventDefault(); const i = $('#dtext'), t = i.value.trim(); if (!t) return i.focus(); i.value = ''; send(t); });
  $('#bclose').addEventListener('click', () => { halt(); clearTimeout(gone); pending = null; asked = ''; bub.hidden = true; chips(); });
  $('#bundo').addEventListener('click', () => { acts.undo(); h.hush(); show('Undone.'); });
  $('#vchips').addEventListener('click', e => { const s = e.target.dataset.say; if (s) { hush(); again = false; run([s]); } });
  $('#vform').addEventListener('submit', e => { e.preventDefault(); const i = $('#vtext'), t = i.value.trim(); i.value = ''; if (t) { hush(); again = false; run([t]); } });
  document.addEventListener('keydown', e => {
    if (!open || document.querySelector('dialog[open]')) return; if (e.key === 'Escape') close();
    if (e.key === 'Tab') { const f = [...box.querySelectorAll('button,input')].filter(x => x.offsetParent), a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && open) { hush(); setState('idle'); } });
  return { close, parse, chips, leave, pickVoice, sample() { Speaker.wake(); speak('Good evening. Everything is ready. Shall we begin with Triangles?'); }, reset() { halt(); hush(); Speaker.sleep(); asked = ''; AI.forget(); pending = null; quiz = false; bub.hidden = true; clearTimeout(gone); $('#dtext').value = ''; } };
}
