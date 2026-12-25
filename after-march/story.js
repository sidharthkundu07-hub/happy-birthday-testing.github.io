'use strict';
/* Stories: every chapter told topic by topic, read aloud while the line being spoken lights up. */
function makeStories(h) {
  const { esc, count, change } = h, $ = q => document.querySelector(q), st = () => h.S.study, PACE = 'after-march-pace', PACES = [.8, 1, 1.2, 1.4], synth = window.speechSynthesis;

  /* ----- numbers are written as words for the voice and shown as figures on the page ----- */
  const ONE = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TEN = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' '), W = [...ONE, ...TEN].join('|');
  const small = w => { const a = w.split(/[ -]/); let n = 0; for (const x of a) { const i = ONE.indexOf(x), j = TEN.indexOf(x); n += i >= 0 ? i : (j + 2) * 10; } return n; };
  const pair = `(?:(?:${TEN.join('|')})(?:[ -](?:${ONE.slice(1, 10).join('|')}))?|${ONE.join('|')})`, tens = `(?:(?:${TEN.join('|')})(?:[ -](?:${ONE.slice(1, 10).join('|')}))?|${ONE.slice(10).join('|')})`, teen = ONE.slice(10).join('|');
  const RUN = new RegExp(`\\b(?:(${teen}) (${TEN.map(t => t.replace('y', 'ies')).join('|')})|(twenty|thirty)[ -](first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)|(${teen}) (${tens})|(${pair}) point ((?:${ONE.slice(0, 10).join('|')})(?: (?:${ONE.slice(0, 10).join('|')}))?)|(?:(${pair}) hundred )?(?:(${pair}) )?thousand(?: (?:and )?(?:(${pair}) hundred(?: and)? ?)?(${pair})?)?|(${pair}) hundred(?: and (${pair}))?|(${tens}))\\b`, 'gi');
  const figures = t => t.replace(RUN, (all, a, b, c, d, e, f, g, i, j, k, l, m, n, o, p) => {
    const s = x => x ? small(x.toLowerCase()) : 0;
    if (a) return `${s(a)}${(TEN.indexOf(b.toLowerCase().replace('ies', 'y')) + 2) * 10}s`;
    if (c) return `${s(c) + ONE.indexOf({ first: 'one', second: 'two', third: 'three', fifth: 'five', eighth: 'eight', ninth: 'nine' }[d.toLowerCase()] || d.toLowerCase().replace('th', ''))}${{ first: 'st', second: 'nd', third: 'rd' }[d.toLowerCase()] || 'th'}`;
    if (e) return `${s(e)}${String(s(f)).padStart(2, '0')}`;
    if (g) return `${s(g)}.${i.split(' ').map(s).join('')}`;
    if (/thousand/i.test(all)) { if (!j && !k) return all; const v = (s(j) * 100 + s(k)) * 1000 + s(l) * 100 + s(m), out = v >= 2000 && v < 2100 ? String(v) : v.toLocaleString('en-IN'); return out + (/\s$/.test(all) ? ' ' : ''); }
    if (n) return String(s(n) * 100 + s(o));
    return all.trim().split(/[ -]/).length > 1 || s(p) > 12 ? String(s(p)) : all;
  });

  /* ----- the book ----- */
  const sentences = p => { const out = []; for (const s of p.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+(?:[.!?]\S[^.!?]*)*[.!?]*/g) || []) { const x = s.trim(); if (!x) continue; if (out.length && (out.at(-1).length < 45 || x.length < 25) && out.at(-1).length + x.length < 190) out[out.length - 1] += ' ' + x; else out.push(x); } return out; };
  const BOOK = STORIES.join('\n').trim().split(/^# /m).slice(1).map(raw => {
    const [head, ...rest] = raw.split('\n'), [id, title, hook, group] = head.split(' | '), b = { id, title, hook, group, topics: [], check: [], say: [] };
    const add = (t, kind, k, gap = .3) => b.say.push({ t, kind, k, gap }) - 1;
    for (const line of rest) {
      const x = line.trim(), T = b.topics.at(-1); if (!x) continue;
      if (x.startsWith('## ')) { b.topics.push({ title: x.slice(3), paras: [], points: [] }); const k = b.topics.length - 1; b.topics[k].i = add(x.slice(3) + (/[?!.]$/.test(x) ? '' : '.'), 'h', k, k ? 1.4 : .5); }
      else if (x.startsWith('> ')) { const [show, voice] = x.slice(2).split(' || '), k = b.topics.length - 1; T.points.push({ show, i: add((T.points.length ? '' : 'For your exam, remember. ') + (voice || show), 'x', k, T.points.length ? .5 : 1) }); }
      else if (x.startsWith('? ')) { const [q, a] = x.slice(2).split(' | '), n = b.check.length, k = b.topics.length; b.check.push({ q, a, i: add((n ? '' : 'Quick check. Answer in your head before I do. ') + q, 'q', k, n ? 1.4 : 1.6), j: add(a, 'a', k, 5) }); }
      else T.paras.push(sentences(x).map((s, n) => ({ show: figures(s), i: add(s, 's', b.topics.length - 1, n ? .3 : .6) })));
    }
    b.min = Math.max(1, Math.round((b.say.reduce((n, s) => n + s.t.split(' ').length, 0) / 155) + .4)); return b;
  });
  const book = id => BOOK.find(b => b.id === id), told = id => st().told[id] || [], whole = b => told(b.id).length >= b.topics.length;
  const known = () => new Map(st().subjects.filter(s => s.on).flatMap(s => s.chapters.map(c => [c.id, c])));

  /* ----- the player: now = { b: chapter, i: line, on: speaking } ----- */
  let now = null, turn = 0, wait = 0, wake = null, touched = 0, shown = '', loading = false;
  let pace = 1; try { const p = +localStorage.getItem(PACE); if (PACES.includes(p)) pace = p; } catch {}
  const awake = async on => { try { if (on) { if (!wake) { wake = await navigator.wakeLock?.request('screen'); wake?.addEventListener?.('release', () => wake = null); if (!now?.on) awake(false); } } else { const w = wake; wake = null; await w?.release(); } } catch {} };
  function keep() { if (!h.S || !now) return; st().place = { c: now.b.id, i: now.i }; h.save(); }
  const heard = k => { const b = now.b; if (k < 0 || k >= b.topics.length || told(b.id).includes(k)) return; st().told[b.id] = [...told(b.id), k].sort((a, z) => a - z); $(`#t-${k}`)?.classList.add('heard'); };
  function reach(i) {
    const was = now.b.say[now.i]?.k, k = now.b.say[i].k; loading = false; if (i === now.i + 1 && k === was + 1) heard(was); now.i = i; keep(); mark(true);
  }
  function mark(scroll) {
    if (!now || shown !== now.b.id) return; document.querySelectorAll('.tale .cur').forEach(e => e.classList.remove('cur'));
    const el = $(`[data-i="${now.i}"]`), s = now.b.say[now.i]; el?.classList.add('cur'); if (s?.kind === 'a') el?.closest('details')?.setAttribute('open', '');
    const n = now.b.topics.length, p = $('#tplay'); if (p) { p.classList.toggle('on', now.on); p.setAttribute('aria-label', now.on ? 'Pause' : 'Play'); $('#tname').textContent = loading ? 'Getting the voice ready' : s.k < n ? now.b.topics[s.k].title : 'Quick check'; $('#tpart').textContent = s.k < n ? `Topic ${s.k + 1} of ${n}` : `After ${n} topics`; $('#tbar').style.width = `${now.i / Math.max(1, now.b.say.length - 1) * 100}%`; }
    if (scroll && el && Date.now() - touched > 5000) { const r = el.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight * .62) scrollTo({ top: scrollY + r.top - innerHeight * .3, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
  }
  function pause() { turn++; clearTimeout(wait); if (!now?.on) return; now.on = loading = false; Speaker.stop(); synth?.cancel(); awake(false); keep(); mark(); }
  function done() { heard(now.b.topics.length - 1); now.on = false; now.i = 0; keep(); awake(false); h.render(); h.toast(`${now.b.title} is finished`); }
  function play(id, i) {
    const b = book(id); if (!b) return; pause(); const me = ++turn, from = Math.min(Math.max(0, i | 0), b.say.length - 1); now = { b, i: from, on: true }; touched = 0; keep(); awake(true);
    const parts = b.say.slice(from).map((s, n) => ({ t: s.t, gap: n ? s.gap / pace : 0 })), mine = () => me === turn;
    if (Speaker.on()) { loading = true; mark(true); Speaker.say('', ok => { if (mine()) ok ? done() : phone(now.i, mine); }, { parts, speed: pace * .97, at: n => mine() && reach(from + n), cut: () => mine() && pause() }); }
    else { mark(true); phone(from, mine); }
  }
  /* The phone's own voice, one line at a time. */
  function phone(i, mine) {
    if (!mine()) return; loading = false; const b = now.b; if (i >= b.say.length) return done(); if (!synth) { pause(); return h.toast('This browser cannot speak. You can still read the story.'); }
    reach(i); const t = Speaker.human(b.say[i].t), u = new SpeechSynthesisUtterance(t), v = h.pickVoice(); u.lang = v?.lang || 'en-GB'; if (v) u.voice = v; u.rate = pace * .95; let over = false;
    const next = () => { if (over || !mine()) return; over = true; clearTimeout(wait); wait = setTimeout(() => phone(i + 1, mine), (b.say[i + 1]?.gap || 0) * 1000 / pace); };
    u.onend = next; u.onerror = e => /cancel|interrupt/.test(e.error) ? mine() && pause() : e.error === 'not-allowed' ? mine() && (pause(), h.toast('Tap play to start')) : next(); wait = setTimeout(next, 4000 + t.length * 130 / pace); synth.speak(u);
  }
  for (const e of ['wheel', 'touchmove']) addEventListener(e, () => touched = Date.now(), { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && now?.on) awake(true); });

  /* ----- finding a chapter from what was said ----- */
  const SKIP = new Set('the a an of and in to its on do me my for how chapter chapters topic story stories please tell read out aloud narrate explain play start listen hear about like whole full lesson can you would want from with sst science social ka ki ke kahani sunao'.split(' '));
  const bits = t => t.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !SKIP.has(w)).map(w => w.replace(/ies$/, 'y').replace(/(?<=\w{3})s$/, ''));
  const ASKED = /\b(story|stories|read (out|aloud|me|to me)|narrate|listen to|kahani|story ?telling)\b/i;
  function match(t) {
    const story = ASKED.test(t), whole = /^\s*(?:(?:hey |ok )?jarvis[ ,]*)?(?:please )?(?:explain|teach)\b/i.test(t); if (!story && !whole || /\b(write|add|delete|remove|rename|footprints|flight|english|hindi|bengali)\b/i.test(t)) return null;
    const w = bits(t), same = (a, b) => a === b || Math.min(a.length, b.length) > 4 && (a.startsWith(b) || b.startsWith(a));
    const r = w.length ? BOOK.map(b => { const n = bits(b.title), a = w.filter(x => n.some(y => same(x, y))).length, c = n.filter(y => w.some(x => same(x, y))).length; return { b, v: a / w.length + c / n.length }; }).sort((a, b) => b.v - a.v) : [];
    if (r[0] && r[0].v >= (whole && !story ? 1.99 : 1.3) && r[0].v > (r[1]?.v || 0)) return { b: r[0].b }; return story ? { list: true, missing: w.length > 0 } : null;
  }
  const resume = b => { const p = st().place; if (now?.b === b) return now.i; if (p?.c === b.id) return p.i; const k = b.topics.findIndex((_, i) => !told(b.id).includes(i)); return k > 0 ? b.topics[k].i : 0; };
  function open(id, go) { const b = book(id); if (go) { Speaker.wake(); play(id, resume(b)); } location.hash = 's-' + id; }

  /* ----- pages ----- */
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pl" d="M8 5.5v13l11-6.5z"/><path class="pa" d="M7 5.5h3.6v13H7zM13.4 5.5H17v13h-3.6z"/></svg>';
  const state = b => whole(b) ? 'Heard' : told(b.id).length ? `${told(b.id).length} of ${b.topics.length} topics heard` : `${b.topics.length} topics, about ${b.min} min`;
  const row = b => `<li class="tl${whole(b) ? ' heard' : ''}"><a href="#s-${b.id}"><b>${esc(b.title)}</b><span>${esc(b.hook)}</span><small>${state(b)}</small></a><button class="tp" type="button" data-a="taleGo" data-id="${b.id}" aria-label="Play ${esc(b.title)}">${PLAY}</button></li>`;
  const fromToday = () => { const ids = st().day.blocks.filter(b => !b.done && b.kind !== 'paper').flatMap(b => b.cs); return [...new Set(ids)].map(book).filter(b => b && !whole(b)); };
  const last = () => { const p = st().place, b = p && book(p.c); return b && p.i > 0 ? b : null; };
  const views = {
    stories() {
      const L = last(), up = fromToday().filter(b => b !== L).slice(0, 3), all = BOOK.filter(b => { const s = st().subjects.find(s => b.id.startsWith(s.id + '-')); return !s || s.on; }), n = all.filter(whole).length, s = L?.say[Math.min(st().place.i, L.say.length - 1)];
      return h.page('stories', 'Stories', 'Every Science and Social Science chapter, told as a story and read out to you. Listen first, then read the book.', `
        ${L ? `<section class="tnow"><small>Carry on</small><h2>${esc(L.title)}</h2><p>${esc(s.k < L.topics.length ? L.topics[s.k].title : 'Quick check')}</p><button class="btn main big" type="button" data-a="taleGo" data-id="${L.id}">Continue the story</button></section>` : ''}
        ${up.length ? `<section class="tsec"><h2>On today's timetable</h2><ul>${up.map(row).join('')}</ul></section>` : ''}
        ${[...new Set(all.map(b => b.group))].map(g => `<section class="tsec"><h2>${g}</h2><ul>${all.filter(b => b.group === g).map(row).join('')}</ul></section>`).join('')}
        <p class="soft small">${n ? `${count(n, 'chapter')} heard out of ${all.length}. ` : ''}A story helps you understand and remember. For full marks, still read the NCERT chapter and do its questions.</p>`);
    },
    story(id) {
      const b = book(id); shown = id; if (!now || now.b !== b) { pause(); now = { b, i: Math.min(resume(b), b.say.length - 1), on: false }; }
      const seg = x => `<span data-i="${x.i}" data-a="taleAt" data-v="${x.i}">${esc(x.show)}</span>`, n = b.topics.length; setTimeout(() => mark(false));
      return `<div class="band tale"><a class="back" href="#stories">All stories</a><h1>${esc(b.title)}</h1><p class="hook">${esc(b.hook)}</p><p class="soft">${b.group}. ${count(n, 'topic')}, about ${count(b.min, 'minute')}. Tap any line to hear it from there.</p>
        ${Speaker.able() && !Speaker.on() ? '<p class="note"><b>This is your phone’s own voice.</b> The natural man’s voice suits stories much better. It is one download on Wi-Fi.<br><button class="btn" type="button" data-a="voiceGet" style="margin-top:10px">Get the better voice</button></p>' : ''}
        ${b.topics.map((t, k) => `<section id="t-${k}" class="topic${told(id).includes(k) ? ' heard' : ''}"><div class="th"><button class="tp" type="button" data-a="taleAt" data-v="${t.i}" aria-label="Play from ${esc(t.title)}">${PLAY}</button><h2 data-i="${t.i}">${esc(t.title)}</h2></div>
          ${t.paras.map(p => `<p>${p.map(seg).join(' ')}</p>`).join('')}
          <div class="xbox"><h3>For the exam</h3><ul>${t.points.map(p => `<li>${seg(p)}</li>`).join('')}</ul></div>
          <div class="row more"><span>Not clear yet?</span><button class="btn quiet" type="button" data-a="taleAsk" data-id="gem" data-v="${k}">Ask Gemini</button><button class="btn quiet" type="button" data-a="taleAsk" data-id="gpt" data-v="${k}">Ask ChatGPT</button></div></section>`).join('')}
        <section class="topic"><div class="th"><button class="tp" type="button" data-a="taleAt" data-v="${b.check[0].i}" aria-label="Play the quick check">${PLAY}</button><h2>Quick check</h2></div><p class="soft">Say the answer first, then open it.</p>
          ${b.check.map(c => `<details class="qa"><summary><span data-i="${c.i}">${esc(c.q)}</span></summary><p><span data-i="${c.j}">${esc(c.a)}</span></p></details>`).join('')}
          <div class="row" style="margin-top:16px"><button class="btn main" type="button" data-a="taleCards" data-id="${id}">Add to my recall cards</button>${BOOK[BOOK.indexOf(b) + 1] ? `<a class="btn" href="#s-${BOOK[BOOK.indexOf(b) + 1].id}">Next: ${esc(BOOK[BOOK.indexOf(b) + 1].title)}</a>` : ''}</div></section>
        <div id="player" class="glass" role="group" aria-label="Story player"><i id="tbar"></i><button type="button" id="tplay" data-a="talePlay" aria-label="Play">${PLAY}</button><div><b id="tname"></b><small id="tpart"></small></div>
          <button type="button" data-a="taleStep" data-v="-1" aria-label="Previous topic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6v12l-9-6zM6 6v12"/></svg></button><button type="button" data-a="taleStep" data-v="1" aria-label="Next topic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6v12l9-6zM18 6v12"/></svg></button><button type="button" id="tpace" data-a="talePace" aria-label="Speed ${pace} times">${pace}×</button></div></div>`;
    }
  };
  const card = () => { const L = last(), b = L && !whole(L) ? L : fromToday()[0] || BOOK.find(b => !whole(b) && known().has(b.id)); return b ? `<section><h2>${b === L ? 'Carry on listening' : 'Hear a chapter'}</h2><ul>${row(b)}</ul><a class="btn quiet" href="#stories" style="margin-left:-10px">All stories</a></section>` : ''; };
  const tap = () => Speaker.wake();
  const acts = {
    taleGo(id) { open(id, true); },
    talePlay() { tap(); now.on ? pause() : play(now.b.id, now.i); },
    taleAt(_, v) { if (getSelection()?.toString()) return; tap(); play(now.b.id, +v); },
    taleStep(_, v) { tap(); const b = now.b, k = b.say[now.i].k, starts = [...b.topics.map(t => t.i), b.check[0].i], to = starts[Math.min(starts.length - 1, Math.max(0, +v < 0 && now.i - starts[k] > 2 ? k : k + +v))]; if (now.on) play(b.id, to); else { now.i = to; keep(); touched = 0; mark(true); } },
    talePace() { pace = PACES[(PACES.indexOf(pace) + 1) % PACES.length]; try { localStorage.setItem(PACE, pace); } catch {} const p = $('#tpace'); p.textContent = `${pace}×`; p.setAttribute('aria-label', `Speed ${pace} times`); if (now.on) { tap(); play(now.b.id, now.i); } },
    taleAsk(app, v) { pause(); h.leave(app, `Explain the topic "${now.b.topics[+v].title}" from the chapter ${now.b.title}. I have heard a short version: ${now.b.topics[+v].points.map(p => p.show).join(' ')} Explain it again more simply with a new example.`); },
    taleCards(id) { const b = book(id), s = id.replace(/-\d+$/, ''), add = b.check.filter(c => !st().cards.some(x => x.q === c.q)); if (!add.length) return h.toast('These are already in your cards'); const y = scrollY; change(`${count(add.length, 'card')} added`, () => st().cards.push(...add.map(c => ({ id: h.uid(), s, q: c.q, a: c.a, box: 0, due: h.today() })))); scrollTo(0, y); }
  };
  return { views, acts, card, match, open, has: id => !!book(id), pause, left(page) { if (page !== 'story') { if (now?.on) pause(); shown = ''; } }, end() { pause(); now = null; shown = ''; }, BOOK, figures };
}
