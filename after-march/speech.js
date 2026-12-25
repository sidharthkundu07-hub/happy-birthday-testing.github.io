/* Turns text into speech on this device. Runs apart from the page so nothing freezes. */
import * as ort from './voice/ort.wasm.min.mjs';
ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL('voice/', import.meta.url).href;
const get = async f => { const r = await fetch(new URL('voice/' + f, import.meta.url)); if (!r.ok) throw Error(f); return r.arrayBuffer(); };
const T = (d, s) => new ort.Tensor(d instanceof BigInt64Array ? 'int64' : 'float32', d, s), one = v => T(new Float32Array([v]), [1]);
let m = null, idx, V, line = Promise.resolve(), stop = 0;
const ready = (async () => {
  const s = {}; for (const k of ['duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder']) s[k] = await ort.InferenceSession.create(new Uint8Array(await get(k + '.int8.onnx')), { executionProviders: ['wasm'] });
  idx = new Int32Array(await get('unicode_indexer.bin')); V = new Float32Array((await get('voice.bin')).slice(48)); m = s;
})();
const run = async (k, f) => Object.values(await m[k].run(f))[0];
async function make({ text, voice, steps, id, speed = 1 }) {
  await ready; if (id < stop) return null;
  const t0 = performance.now(), ids = BigInt64Array.from([...`<en>${text.normalize('NFKD')}</en>`].map(c => BigInt(idx[c.codePointAt(0)] ?? -1)).filter(i => i >= 0n)), n = ids.length;
  const ti = T(ids, [1, n]), tm = T(new Float32Array(n).fill(1), [1, 1, n]), dp = 10 * 12800 + voice * 128, sd = T(V.slice(dp, dp + 128), [1, 8, 16]), st = T(V.slice(voice * 12800, (voice + 1) * 12800), [1, 50, 256]);
  const dur = (await run('duration_predictor', { text_ids: ti, style_dp: sd, text_mask: tm })).data[0] / (1.05 * speed), emb = await run('text_encoder', { text_ids: ti, style_ttl: st, text_mask: tm });
  const len = Math.floor(Math.min(dur, 40) * 44100), L = Math.ceil(len / 3072), lm = T(new Float32Array(L).fill(1), [1, 1, L]); let x = new Float32Array(144 * L);
  for (let i = 0; i < x.length; i++) x[i] = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  for (let i = 0; i < steps; i++) { x = (await run('vector_estimator', { noisy_latent: T(x, [1, 144, L]), text_emb: emb, style_ttl: st, latent_mask: lm, text_mask: tm, current_step: one(i), total_step: one(steps) })).data; if (id < stop) return null; }
  const pcm = (await run('vocoder', { latent: T(x, [1, 144, L]) })).data.slice(0, len);
  return { pcm, cost: (performance.now() - t0) / 1000 / (len / 44100) };
}
ready.then(() => postMessage({ ready: true }), e => postMessage({ dead: String(e) }));
onmessage = e => { const d = e.data; if (d.stop) { stop = d.stop; return; } line = line.then(() => make(d)).then(r => postMessage({ id: d.id, n: d.n, ...r }, r ? [r.pcm.buffer] : []), x => postMessage({ id: d.id, n: d.n, err: String(x) })); };
