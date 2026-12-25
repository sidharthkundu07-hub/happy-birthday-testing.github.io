'use strict';
/* Optional AI. It runs only with the person's own OpenAI key, which stays on this device and out of backups.
   The model can answer, and can suggest commands. voice.js runs those through the same rules as spoken ones. */
const AI = (() => {
  const URL_ = 'https://api.openai.com/v1/', KEY = 'after-march-ai', MODELS = ['gpt-6-luna', 'gpt-5.4-mini'];
  const key = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const setKey = k => { try { k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY); return true; } catch { return false; } };
  let chat = [], model = 0;
  const RULES = `You are the assistant inside After March, a private planner used by one Class 10 CBSE student in India, aged under 18, preparing for the 2027 boards.
Reply in the language the student uses: English, or Hindi or Hinglish in Latin letters. Be warm, direct and brief: one to three sentences for simple things, up to 150 words when explaining. Your reply is read aloud, so use plain text only: no markdown, no bullet symbols, no LaTeX. Write formulas simply, like V = IR.
For subject doubts, teach at NCERT Class 10 level with one clear example, and give the wording that earns marks in the board exam. For numericals show the steps. If you are not sure, say so and point to the NCERT chapter. Never invent exam dates, marks, or facts about the plan: use only PLAN below. If it is not there, say you do not have it.
You cannot change the plan yourself. To act, put commands in "commands", in order. Use one only when the student clearly asks for that change, never on your own idea. The app runs them and reports what happened, so in "say" do not claim that anything was done. If only commands are needed, "say" can be empty. Allowed commands, exact wording:
start CHAPTER | pause | resume | stop the timer | I finished CHAPTER | only N hours left | replan | mark CHAPTER as weak | mark CHAPTER as strong | mark CHAPTER as okay | add task TEXT | add idea TEXT | add mistake in SUBJECT TEXT | I got N out of N in SUBJECT | quiz me | add goal NAME by DATE | add step to GOAL: TEXT by DATE | finish step TEXT | move step TEXT to DATE | rename goal GOAL to NAME | pause goal GOAL | resume goal GOAL | add note to GOAL: TEXT | add habit TEXT | add chapter NAME to SUBJECT | add card in SUBJECT QUESTION | ANSWER (the bar here is part of the command) | set SUBJECT pre-board to DATE | set SUBJECT exam to DATE | set bedtime to HH:MM | plan N blocks on a free day | plan N blocks on a school day | take a day off on DATE | delete goal GOAL | delete step TEXT | delete task TEXT | delete habit TEXT | delete idea TEXT | delete chapter CHAPTER | open PAGE (today, timetable, cards, paper, syllabus, scores, mistakes, tips, goals, year, ideas) | undo
CHAPTER, GOAL and step TEXT must be copied from PLAN. DATE is always YYYY-MM-DD and every step needs one: work it out from Now, and choose sensible dates if the student asks you to plan. "by DATE" is optional only for add goal. The app asks for a yes before it deletes, so put a delete last and send only one.
Keep everything suitable for a teenager. If the student seems very low, unsafe or talks of self-harm, stop the study talk, answer with care, ask them to talk to a parent or another adult they trust now, and give the free Indian helplines Tele-MANAS 14416 and Childline 1098. Good sleep matters more than one more block.`;
  const SCHEMA = { type: 'object', additionalProperties: false, required: ['say', 'commands'], properties: { say: { type: 'string' }, commands: { type: 'array', items: { type: 'string' } } } };
  const fail = t => Object.assign(Error(t), { shown: true });

  async function call(body, signal) {
    let r; try { r = await fetch(URL_ + 'responses', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key() }, body: JSON.stringify(body) }); }
    catch (e) { if (e.name === 'AbortError' || e.name === 'TimeoutError') throw e; throw fail('I could not reach the AI. Check the internet. The normal commands still work.'); }
    const d = await r.json().catch(() => ({})); return { r, d, code: d?.error?.code || d?.error?.type || '' };
  }
  async function ask(text, plan, signal) {
    const input = [...chat, { role: 'user', content: text }];
    let plain = false;
    for (let n = 0; n < 5; n++) {
      const { r, d, code } = await call({ model: MODELS[model], store: false, instructions: `${RULES}\n\nPLAN\n${plan}`, input, max_output_tokens: 3000, ...(plain ? {} : { reasoning: { effort: 'low' } }), text: { format: { type: 'json_schema', name: 'reply', strict: true, schema: SCHEMA } } }, signal);
      if (r.ok) {
        const parts = (d.output || []).filter(o => o.type === 'message').flatMap(o => o.content || []), no = parts.find(p => p.type === 'refusal'); let x;
        if (no) x = { say: no.refusal, commands: [] };
        else try { x = JSON.parse(parts.filter(p => p.type === 'output_text').map(p => p.text).join('')); } catch { throw fail('The AI answer came back incomplete. Ask again, maybe in a shorter way.'); }
        const out = { say: String(x.say || '').replace(/\*\*|__|`|^#+ /gm, '').trim(), commands: (Array.isArray(x.commands) ? x.commands : []).filter(c => typeof c === 'string').slice(0, 14) };
        chat = [...input, { role: 'assistant', content: JSON.stringify(out) }].slice(-8); return out;
      }
      if (r.status === 401) throw fail('OpenAI did not accept the key. Open More and add it again.');
      if (r.status === 429) throw fail(/quota|billing/.test(code) ? 'The OpenAI credit is finished, so the AI is off. The normal commands still work.' : 'The AI is busy. Try again in a minute.');
      if (r.status === 400 && !plain) { plain = true; continue; }
      if ([400, 403, 404].includes(r.status) && model < MODELS.length - 1) { model++; plain = false; continue; }
      throw fail(r.status >= 500 ? 'OpenAI has a problem right now. Try again in a minute.' : 'The AI could not answer that. The normal commands still work.');
    }
    throw fail('The AI could not answer that. The normal commands still work.');
  }
  /* Is the key right? Costs nothing. */
  async function check(k) { try { const r = await fetch(URL_ + 'models', { headers: { Authorization: 'Bearer ' + k }, signal: AbortSignal.timeout(15000) }); return r.status === 401 ? 'bad' : r.ok || r.status === 403 ? 'ok' : 'unknown'; } catch { return 'unknown'; } }
  return { on: () => !!key(), setKey, ask, check, forget: () => { chat = []; } };
})();
