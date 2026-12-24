// Opens or seals the starting plan in after-march/plan.js. The code is never stored here.
//   PLAN_CODE=... node tools/plan.mjs open plan.json
//   PLAN_CODE=... node tools/plan.mjs seal plan.json
import { readFileSync, writeFileSync } from 'node:fs';
import { pbkdf2Sync, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
const [, , mode, file] = process.argv, code = process.env.PLAN_CODE, target = new URL('../after-march/plan.js', import.meta.url), rounds = 1000000;
if (!code || !file || !['open', 'seal'].includes(mode)) { console.error('PLAN_CODE=... node tools/plan.mjs open|seal plan.json'); process.exit(1); }
const key = (salt, n) => pbkdf2Sync(code, salt, n, 32, 'sha256');
if (mode === 'seal') {
  const salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(salt, rounds), iv);
  const data = Buffer.concat([c.update(JSON.stringify(JSON.parse(readFileSync(file, 'utf8')))), c.final(), c.getAuthTag()]);
  writeFileSync(target, `/* Encrypted starting plan. Change it with tools/plan.mjs. */\nconst VAULT = ${JSON.stringify({ rounds, salt: salt.toString('base64'), iv: iv.toString('base64'), data: data.toString('base64') })};\n`);
} else {
  const v = JSON.parse(readFileSync(target, 'utf8').match(/VAULT = (.*);/)[1]), raw = Buffer.from(v.data, 'base64'), d = createDecipheriv('aes-256-gcm', key(Buffer.from(v.salt, 'base64'), v.rounds), Buffer.from(v.iv, 'base64'));
  d.setAuthTag(raw.subarray(-16)); writeFileSync(file, JSON.stringify(JSON.parse(Buffer.concat([d.update(raw.subarray(0, -16)), d.final()])), null, 1));
}
