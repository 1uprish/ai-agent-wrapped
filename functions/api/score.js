import { json, cleanText, cleanXHandle, cleanNumber, loadScores, CORS } from './_lib.js';

const MAX_ENTRIES = 200;

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function onRequestPost({ request, env }) {
  try {
    const text = await request.text();
    if (text.length > 4096) return json({ ok: false, error: 'Payload too large' }, 413);
    let body;
    try { body = JSON.parse(text); } catch { return json({ ok: false, error: 'Invalid JSON' }, 400); }
    if (!body || typeof body !== 'object') return json({ ok: false, error: 'Invalid score' }, 400);

    const x_handle = cleanXHandle(body.x_handle);
    if (x_handle === null) return json({ ok: false, error: 'X username can use letters, numbers and _ (1-15 characters)' }, 400);
    let name = cleanText(body.name, 32);
    if (x_handle) {
      name = '@' + x_handle;
    } else if (!name || name.length < 2) {
      return json({ ok: false, error: 'Add your X username or a name (2-32 characters)' }, 400);
    }
    const tokens = cleanNumber(body.tokens, 1e15);
    if (!tokens || tokens <= 0) return json({ ok: false, error: 'tokens must be a positive number' }, 400);
    const sessions = cleanNumber(body.sessions, 1e9) ?? 0;
    const active_days = cleanNumber(body.active_days, 4000) ?? 0;
    const top_tool = cleanText(body.top_tool, 40) || 'Unknown';
    const top_model = cleanText(body.top_model, 60) || 'unknown';
    const persona = cleanText(body.persona, 40) || 'Mystery';

    const existing = await loadScores(env);
    const entryKey = (e) => {
      const h = cleanXHandle(e && e.x_handle);
      return String(h || (e && e.name) || '').replace(/^@+/, '').trim().toLowerCase();
    };
    const key = (x_handle || name).replace(/^@+/, '').trim().toLowerCase();
    const entry = { name, tokens, sessions, active_days, top_tool, top_model, persona };
    if (x_handle) entry.x_handle = x_handle;
    let merged = existing.filter((e) => entryKey(e) !== key);
    const prev = existing.find((e) => entryKey(e) === key);
    if (prev && (prev.tokens || 0) >= tokens) {
      // same handle/username already has a higher score — keep the score, still return their rank
      const kept = x_handle ? { ...prev, name: '@' + x_handle, x_handle } : prev;
      merged = existing.map((e) => (e === prev ? kept : e));
      entry.tokens = kept.tokens;
      if (kept.x_handle) entry.x_handle = kept.x_handle;
      entry.name = kept.name || entry.name;
    } else {
      merged.push(entry);
    }
    merged.sort((a, b) => (b.tokens || 0) - (a.tokens || 0));
    const total = merged.length;
    const rank = merged.findIndex((e) => entryKey(e) === key) + 1;
    await env.BOARD.put('scores', JSON.stringify(merged.slice(0, MAX_ENTRIES)));
    return json({ ok: true, rank: rank || total, total, entry, updated: new Date().toISOString().slice(0, 10) });
  } catch (err) {
    return json({ ok: false, error: String(err.message || 'unavailable') }, 503);
  }
}
