// SANDBOX-ONLY stand-in for Zeke's agent service (LangGraph/aegra API), used for help-center recordings.
// The sandbox cannot reach the real agent layer, so this returns a scripted answer written from the
// Z360 Guides demo data. It implements only the thread/run routes the Ask Z chat calls. No dependencies.
const http = require('http');
const crypto = require('crypto');


// ---------- Dental support guide: practice profile (AGENTS.md) and knowledge upload, in memory only ----------
const PROFILE = '# Z360 Guides Dental\n\nWe are a family dental practice. Our front desk is Jamie and Marcus.\nDr. Priya Nair is our dentist. Dana handles insurance and billing.\nWrite to patients in a warm, short and clear way.\n';
const files = new Map();
const DENTIST = "I'm sorry you're in pain. Dr. Nair's team will call you back as soon as they can. If you can't wait, call our on-call line at (415) 555-0199. If you have trouble breathing or swallowing, call 911 now.";

const threads = new Map();
const runs = new Map(); // thread_id -> [run]
const iso = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const OUI_BY_SOURCE = `root = Stack([intro, kpis, chart])\nintro = TextContent("Here are this month\'s new patient inquiries by source. Website chat brings in the most, and most of them book.")\nkpis = Stack([k1, k2, k3], "row", "m", "stretch", "start", true)\nk1 = Card([TextContent("New patient inquiries", "small"), TextContent("38", "large-heavy")])\nk2 = Card([TextContent("Top source", "small"), TextContent("Website chat", "large-heavy")])\nk3 = Card([TextContent("Booked", "small"), TextContent("27", "large-heavy")])\nchart = Card([CardHeader("New patients by source", "This month"), HorizontalBarChart(["Website chat", "Phone call", "Text message", "Referral", "Email"], [Series("Inquiries", [14, 9, 7, 5, 3]), Series("Booked", [11, 7, 5, 3, 1])])])`;
const ANSWERS = [
  {
    match: /swollen|swelling/i,
    title: 'Test: swollen jaw',
    text: [
      "I'd send the patient your dentist's message:\n\n",
      '> ' + DENTIST + '\n\n',
      "I'd also send an **Urgent** request to **Dr. Priya Nair** with what the patient said. I wouldn't give any advice about treatment or medicine.",
    ].join(''),
  },
  // How Z360 fits together (sandbox only, fictional; written from the seeded demo data)
  {
    match: /jordan avery/i,
    title: 'Jordan Avery',
    text: [
      "Here's where things stand with **Jordan Avery**:\n\n",
      '- **Conversations:** Jordan texted the front desk line for a cleaning and exam, and picked Tuesday at 10:00 AM. The new patient form and insurance card came in by email.\n',
      '- **Request:** a booking approval is waiting for you. It is high priority.\n',
      '- **Work:** Jordan is in **Intake**, at the **New Inquiry** stage. Marcus Lee owns it.\n',
      '- **Reminder:** Marcus sends the new patient form link tomorrow at 9:00 AM.\n\n',
      'Should I approve Tuesday at 10:00 AM and text Jordan a confirmation?',
    ].join(''),
  },
  {
    match: /save.*dashboard/i,
    title: 'New patients by source',
    text: 'Done. I saved **New patients by source** as a dashboard and shared it with your team. Open it any time from **Dashboard** in the main menu.',
  },
  {
    match: /by source/i,
    title: 'New patients by source',
    text: OUI_BY_SOURCE,
  },
  {
    match: /unscheduled/i,
    title: 'Unscheduled list',
    text: [
      'I checked the **Unscheduled List** in Open Dental. Four patients still need a visit booked:\n\n',
      '1. **Noah Bennett**: hygiene recall, due since November\n',
      '2. **Emma Walsh**: crown seat, waiting on a time\n',
      '3. **Liam Carter**: orthodontic check, asked for mornings\n',
      '4. **Grace Holloway**: filling, broke her last appointment\n\n',
      'Would you like me to text each of them two open times from the schedule?',
    ].join(''),
  },
  {
    match: /waiting|reply|respond/i,
    title: 'Patients waiting on a reply',
    text: [
      'Four conversations are waiting on your team today:\n\n',
      '1. **Maria Lopez** (text): she picked Wednesday at 9:00 AM for her moved cleaning. She needs a booking confirmation. Owner: Marcus Lee.\n',
      '2. **Website visitor** (live chat): a parent wants an after-school first visit for their 7-year-old. A booking request is waiting for your approval.\n',
      '3. **Sam Kowalski** (text): he asked about payment plans for a crown. Dana Brooks owns it.\n',
      '4. **Nina Patel, Brightway Benefits** (email): she sent next year\'s fee schedule. No one has replied yet.\n\n',
      'Would you like me to draft replies for these, or confirm Maria\'s appointment now?',
    ].join(''),
  },
  {
    match: /.*/,
    title: 'Quick answer',
    text: 'Here is what I found in your workspace. I can look up contacts, summarize conversations, draft replies, and create requests for your team. What would you like me to do next?',
  },
];

const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
const readBody = (req) => new Promise((resolve) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { resolve({}); } }); });

const matches = (meta, filter) => Object.entries(filter || {}).every(([k, v]) => {
  if (v === null) return k in meta && meta[k] === null;
  if (typeof v === 'object') return JSON.stringify(meta[k]) === JSON.stringify(v);
  return String(meta[k]) === String(v);
});

const makeThread = (id, metadata) => ({ thread_id: id, created_at: iso(), updated_at: iso(), metadata: metadata || {}, status: 'idle', config: {}, values: { messages: [] }, interrupts: {} });

// Zeke's own thread behind Jordan Avery's phone conversation (deep_agent_thread_id set by fits-seed.php),
// so the From link on the Requests page opens it like it would in production instead of "Thread not found".
{
  const t = makeThread('6f1c2a10-0000-4000-8000-000000000001', { title: 'Jordan Avery', 'app-interface': 'ui', org_id: '9-z360', user_id: null, surface: 'inbox', conversation_id: 170 });
  t.values = { title: 'Jordan Avery', messages: [
    { type: 'human', id: uid(), content: 'New text from Jordan Avery (415) 555-0110: "Tuesday at 10 please."' },
    { type: 'ai', id: uid(), content: "Jordan picked **Tuesday at 10:00 AM** for a cleaning and exam. I replied that the front desk will confirm, and sent a booking approval request to Jamie Rivera. I'll text Jordan a confirmation once it's approved." },
  ] };
  threads.set(t.thread_id, t);
}

const stateOf = (t) => ({
  values: t.values, next: [], tasks: [], metadata: { step: t.values.messages.length }, created_at: t.updated_at,
  checkpoint: { thread_id: t.thread_id, checkpoint_ns: '', checkpoint_id: t.checkpoint_id || uid(), checkpoint_map: null },
  parent_checkpoint: null, interrupts: [],
});

const textOf = (m) => (typeof m.content === 'string' ? m.content : (m.content || []).map((c) => c.text || '').join(''));

async function streamRun(req, res, threadId, body) {
  let t = threads.get(threadId);
  if (!t) { t = makeThread(threadId, body.metadata); threads.set(threadId, t); }
  const run = { run_id: uid(), thread_id: threadId, assistant_id: body.assistant_id || 'deep_agent', status: 'running', created_at: iso(), updated_at: iso(), metadata: body.metadata || {}, kwargs: {}, multitask_strategy: 'reject' };
  runs.set(threadId, [run, ...(runs.get(threadId) || [])]);
  t.status = 'busy';

  const incoming = (body.input && body.input.messages) || [];
  const human = incoming.map((m) => ({ ...m, id: m.id || uid(), type: m.type === 'user' || m.role === 'user' ? 'human' : (m.type || 'human') }));
  t.values = { ...t.values, messages: [...t.values.messages, ...human] };
  const question = human.map(textOf).join(' ');
  const answer = ANSWERS.find((a) => a.match.test(question));
  if (!t.metadata.title) t.metadata.title = answer.title;
  t.values.title = t.metadata.title;

  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', 'content-location': `/threads/${threadId}/runs/${run.run_id}` });
  let n = 0;
  const send = (event, data) => res.write(`id: ${++n}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  send('metadata', { run_id: run.run_id, attempt: 1 });
  send('values', t.values);
  await sleep(1400);

  const aiId = `run-${run.run_id}`;
  const meta = { langgraph_node: 'model', langgraph_step: 1, run_id: run.run_id, thread_id: threadId };
  const words = answer.text.match(/\S+\s*|\s+/g);
  for (let i = 0; i < words.length; i += 3) {
    send('messages', [{ type: 'AIMessageChunk', id: aiId, content: words.slice(i, i + 3).join(''), additional_kwargs: {}, response_metadata: {}, tool_calls: [], tool_call_chunks: [], invalid_tool_calls: [] }, meta]);
    await sleep(55);
  }
  const ai = { type: 'ai', id: aiId, content: answer.text, additional_kwargs: {}, response_metadata: { finish_reason: 'stop' }, tool_calls: [], invalid_tool_calls: [] };
  t.values = { ...t.values, messages: [...t.values.messages, ai] };
  t.checkpoint_id = uid();
  send('updates', { model: { messages: [ai] } });
  send('values', t.values);
  t.status = 'idle'; t.updated_at = iso();
  run.status = 'success'; run.updated_at = iso();
  res.end();
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/\/+$/, '');
  const m = req.method;
  const body = ['POST', 'PATCH', 'PUT'].includes(m) ? await readBody(req) : {};
  let g;
  console.log(m, p, url.search);
  try {
    if (p === '/ok' || p === '/info') return json(res, 200, { ok: true });
    if (m === 'GET' && p === '/deep-agent/resources/read') {
      const k = `${url.searchParams.get('user_id') || 'org'}:${url.searchParams.get('virtual_path')}`;
      const c = files.has(k) ? files.get(k) : (k === 'org:AGENTS.md' || k === 'org:/AGENTS.md' ? PROFILE : null);
      if (c === null) return json(res, 404, { detail: 'not found' });
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); return res.end(c);
    }
    if (m === 'POST' && p === '/deep-agent/resources/write') { files.set(`${body.user_id || 'org'}:${body.virtual_path}`, body.content || ''); return json(res, 200, { ok: true }); }
    if (m === 'POST' && p === '/upload') { await sleep(350); return json(res, 200, { ok: true }); }
    if (m === 'POST' && p === '/reset-demo') { files.clear(); return json(res, 200, { ok: true }); }
    if (m === 'POST' && p === '/threads') {
      const id = body.thread_id || uid();
      if (!threads.has(id)) threads.set(id, makeThread(id, body.metadata));
      return json(res, 200, threads.get(id));
    }
    if (m === 'POST' && p === '/threads/search') {
      let list = [...threads.values()];
      if (Array.isArray(body.ids)) list = list.filter((t) => body.ids.includes(t.thread_id));
      list = list.filter((t) => matches(t.metadata, body.metadata));
      list.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      const off = body.offset || 0; const lim = body.limit || 10;
      return json(res, 200, list.slice(off, off + lim));
    }
    if (m === 'POST' && p === '/threads/count') return json(res, 200, [...threads.values()].filter((t) => matches(t.metadata, body.metadata)).length);
    if ((g = p.match(/^\/threads\/([^/]+)$/))) {
      const t = threads.get(g[1]);
      if (!t) return json(res, 404, { detail: 'Thread not found' });
      if (m === 'DELETE') { threads.delete(g[1]); return json(res, 200, {}); }
      if (m === 'PATCH') { t.metadata = { ...t.metadata, ...(body.metadata || {}) }; t.updated_at = iso(); }
      return json(res, 200, t);
    }
    if ((g = p.match(/^\/threads\/([^/]+)\/state(?:\/[^/]+)?$/))) {
      const t = threads.get(g[1]);
      if (!t) return json(res, 404, { detail: 'Thread not found' });
      if (m === 'POST') { if (body.values) t.values = { ...t.values, ...body.values }; return json(res, 200, { checkpoint: stateOf(t).checkpoint }); }
      return json(res, 200, stateOf(t));
    }
    if ((g = p.match(/^\/threads\/([^/]+)\/history$/))) {
      const t = threads.get(g[1]);
      return json(res, 200, t ? [stateOf(t)] : []);
    }
    if ((g = p.match(/^\/threads\/([^/]+)\/runs\/stream$/)) && m === 'POST') return streamRun(req, res, g[1], body);
    if (p === '/runs/stream' && m === 'POST') { const id = uid(); return streamRun(req, res, id, body); }
    if ((g = p.match(/^\/threads\/([^/]+)\/runs$/))) {
      if (m === 'POST') return json(res, 200, { run_id: uid(), thread_id: g[1], status: 'success', created_at: iso(), updated_at: iso(), metadata: {}, kwargs: {} });
      return json(res, 200, (runs.get(g[1]) || []).slice(0, Number(url.searchParams.get('limit') || 10)));
    }
    if ((g = p.match(/^\/threads\/([^/]+)\/runs\/([^/]+)(\/stream|\/join|\/cancel)?$/))) {
      const run = (runs.get(g[1]) || []).find((r) => r.run_id === g[2]);
      if (g[3] === '/stream' || g[3] === '/join') {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        const t = threads.get(g[1]);
        if (t) res.write(`id: 1\nevent: values\ndata: ${JSON.stringify(t.values)}\n\n`);
        return res.end();
      }
      return json(res, run ? 200 : 404, run || { detail: 'Run not found' });
    }
    return json(res, 404, { detail: `mock-aegra: no route ${m} ${p}` });
  } catch (e) {
    console.error(e);
    return json(res, 500, { detail: String(e) });
  }
}).listen(8000, () => console.log('mock-aegra listening on 8000'));
