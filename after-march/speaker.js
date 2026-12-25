'use strict';
/* The natural voice. About 110 MB, downloaded once when asked for, then it works offline. */
const Speaker = (() => {
  const KEY = 'after-march-speaker', BOX = 'am-voice-1', DIR = 'voice/', SIZE = 111;
  const FILES = ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'voice.bin', 'unicode_indexer.bin', 'duration_predictor.int8.onnx', 'ort-wasm-simd-threaded.wasm', 'vocoder.int8.onnx', 'text_encoder.int8.onnx', 'vector_estimator.int8.onnx'];
  const VOICES = [[8, 'Voice 1'], [7, 'Voice 2, deepest'], [9, 'Voice 3'], [10, 'Voice 4']];
  let conf = { v: 8, on: false, steps: 5 }; try { const c = JSON.parse(localStorage.getItem(KEY)); if (c && VOICES.some(v => v[0] === c.v)) conf = { v: c.v, on: c.on === true, steps: Math.min(5, Math.max(2, c.steps | 0)) }; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(conf)); } catch {} };
  let w = null, live = false, ctx = null, an = null, buf = null, job = 0, cur = null, busy = null, slow = 0;
  const able = () => !!(window.Worker && window.caches && window.WebAssembly && (window.AudioContext || window.webkitAudioContext));
  /* Browsers allow sound only after a tap, so this is called from taps. */
  function wake() { if (!conf.on) return; try { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); if (!an) { an = ctx.createAnalyser(); an.fftSize = 512; buf = new Float32Array(512); an.connect(ctx.destination); } } catch {} start(); }
  function start() {
    if (w || !conf.on) return; try { w = new Worker('speech.js?v=10', { type: 'module' }); } catch { w = null; return; }
    const lost = () => { w?.terminate(); w = null; live = false; const c = cur; cur = null; c?.fail(); };
    w.onerror = lost; w.onmessage = e => { const d = e.data; if (d.ready) { live = true; return; } if (d.dead) return lost(); if (!cur || d.id !== cur.id) return; d.pcm ? cur.got(d) : cur.fail(); };
  }
  async function download(tell) {
    if (busy) return busy; return busy = (async () => {
      const box = await caches.open(BOX); let have = 0; navigator.storage?.persist?.().catch(() => {});
      for (const f of FILES) {
        const url = new URL(DIR + f, location.href).href, old = await box.match(url); if (old) { have += +old.headers.get('x-size') || 0; tell(Math.min(99, Math.round(have / 1e4 / SIZE))); continue; }
        const r = await fetch(url, { cache: 'reload' }); if (!r.ok) throw Error(f); const rd = r.body.getReader(), parts = []; let n = 0;
        for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; have += value.length; tell(Math.min(99, Math.round(have / 1e4 / SIZE))); }
        await box.put(url, new Response(new Blob(parts), { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream', 'x-size': String(n) } }));
      }
      conf.on = true; conf.steps = 5; slow = 0; keep(); wake();
    })().finally(() => busy = null);
  }
  /* Spelled-out numbers are said more clearly than digits. */
  const LOW = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TEN = ' ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const spell = n => n < 20 ? LOW[n] : TEN[n / 10 | 0] + (n % 10 ? ' ' + LOW[n % 10] : '');
  const big = n => n > 1099 && n < 2100 && (n < 2000 || n > 2009) ? `${spell(n / 100 | 0)} ${n % 100 ? (n % 100 < 10 ? 'oh ' : '') + spell(n % 100) : 'hundred'}` : n > 999 ? `${spell(n / 1000 | 0)} thousand${n % 1000 ? ' ' + big(n % 1000) : ''}` : n > 99 ? `${spell(n / 100 | 0)} hundred${n % 100 ? ' and ' + spell(n % 100) : ''}` : spell(n);
  const human = t => t.replace(/ : /g, ', ').replace(/\b(1\d|20)([2-9])0s\b/g, (_, a, b) => `${spell(+a)} ${TEN[b].replace('y', 'ies')}`).replace(/\b([A-Z][a-z]+) (II|IV)\b/g, (_, a, b) => `${a} the ${b === 'II' ? 'second' : 'fourth'}`).replace(/\bF2\b/g, 'F two').replace(/CH₂/g, 'C H two').replace(/\bkm\b/g, 'kilometres').replace(/\bcm\b/g, 'centimetres').replace(/(\d) V\b/g, '$1 volts').replace(/°C/g, ' degrees').replace(/ ?÷ ?/g, ' divided by ').replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/±/g, ' plus or minus ').replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_, a, b) => `${(+a + 11) % 12 + 1}${b === '00' ? '' : ':' + b} ${+a < 12 ? 'AM' : 'PM'}`).replace(/−/g, ' minus ').replace(/×/g, ' times ').replace(/÷/g, ' divided by ').replace(/²/g, ' squared').replace(/³/g, ' cubed').replace(/√/g, ' root ').replace(/°/g, ' degrees').replace(/→/g, ' gives ').replace(/=/g, ' equals ').replace(/\+/g, ' plus ').replace(/%/g, ' per cent').replace(/ \/ ?(?=\w)/g, ' over ').replace(/[_#|[\]\\/<>{}~^*()]/g, ' ').replace(/(?<![\d.,:])(\d{1,2})(?:\.(\d{1,2}))?(?![\d,:]|\.\d)(?=\b)/g, (_, a, b) => spell(+a) + (b ? ' point ' + [...b].map(d => LOW[d]).join(' ') : '')).replace(/\s+/g, ' ').trim().replace(/(?<![\d.,:])[1-9]\d{2,3}(?![\d.]\d|\d|,\d)/g, n => big(+n));
  /* Whole sentences, short ones joined, so the first words come quickly. */
  function cut(t) { const out = []; for (let s of human(t).match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+\S[^.!?]*)*[.!?]*/g) || []) { s = s.trim(); if (!s) continue; if (!/[.!?]$/.test(s)) s += '.'; while (s.length > 220) { const c = Math.max(s.lastIndexOf(', ', 200), 0) || s.lastIndexOf(' ', 200) || 200; out.push(s.slice(0, c + 1)); s = s.slice(c + 1).trim(); } if (out.length > 1 && out.at(-1).length + s.length < 90) out[out.length - 1] += ' ' + s; else out.push(s); } return out; }
  /* end(ok): ok is false when the voice could not speak, so the phone's own voice can take over. */
  /* o.parts: ready-made lines with the silence before each. o.at(n) runs when line n starts. o.cut runs if something else stops it. */
  function say(text, end, o = {}) {
    stop(); const parts = o.parts?.map(p => human(p.t)) || cut(text), id = ++job; if (!parts.length) return end(true); wake(); if (!w || !ctx) return end(false);
    let at = 0, got = 0, spoke = false, late = 0; const nodes = [], ticks = new Set(), later = (f, ms) => { const t = setTimeout(() => { ticks.delete(t); if (cur?.id === id) f(); }, ms); ticks.add(t); }, over = ok => { if (cur?.id !== id) return; clearTimeout(late); ticks.forEach(clearTimeout); cur = null; end(ok); };
    const watch = ms => { clearTimeout(late); late = setTimeout(() => { const c = cur; if (c?.id === id) { w?.postMessage({ stop: job + 1 }); c.nodes.forEach(n => { try { n.stop(); } catch {} }); over(spoke); } }, ms); };
    const send = () => w.postMessage({ id, n: got, text: parts[got], voice: conf.v - 1, steps: conf.steps, speed: o.speed || 1 });
    cur = { id, nodes, cut: o.cut, clear() { clearTimeout(late); ticks.forEach(clearTimeout); }, fail: () => over(spoke), got(d) {
      if (ctx.state === 'suspended') return over(false);
      let top = .05; for (const v of d.pcm) if (Math.abs(v) > top) top = Math.abs(v); const up = Math.min(4, .85 / top); for (let i = 0; i < d.pcm.length; i++) d.pcm[i] *= up;
      const b = ctx.createBuffer(1, d.pcm.length, 44100); b.copyToChannel(d.pcm, 0); const n = ctx.createBufferSource(); n.buffer = b; n.connect(an); at = Math.max(at + (o.parts?.[got].gap ?? .12), ctx.currentTime + .03); n.start(at); at += b.duration; nodes.push(n); n.onended = () => nodes.splice(nodes.indexOf(n), 1); if (o.at) { const g = got; later(() => o.at(g), (at - b.duration - ctx.currentTime) * 1000); } spoke = true; got++;
      if (d.cost > .85) { if (conf.steps > 2) { conf.steps--; keep(); } else if (d.cost > 1.6 && ++slow > 3) { conf.on = false; keep(); } }
      const ahead = at - ctx.currentTime; if (got < parts.length) { if (ahead > 40) later(send, (ahead - 30) * 1000); else send(); watch(45000 + ahead * 1000); } else { n.onended = () => over(true); watch((at - ctx.currentTime) * 1000 + 3000); }
    } };
    watch(live ? 15000 : 30000); send();
  }
  function stop() { if (!cur) return; const c = cur; cur = null; job++; w?.postMessage({ stop: job }); c.clear(); c.cut?.(); c.nodes.forEach(n => { n.onended = null; try { n.stop(); } catch {} }); }
  const level = () => { if (!cur || !an) return -1; an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return Math.min(1, Math.sqrt(s / buf.length) * 3); };
  return { able, wake, download, say, stop, level, human, cut, VOICES, SIZE, on: () => conf.on, busy: () => !!busy, voice: () => conf.v, pick(v) { conf.v = VOICES.some(x => x[0] === +v) ? +v : 8; keep(); },
    async remove() { stop(); w?.terminate(); w = null; live = false; conf.on = false; keep(); await caches.delete(BOX); }, sleep() { stop(); w?.terminate(); w = null; live = false; } };
})();
