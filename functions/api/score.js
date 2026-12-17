import { json, cleanText, cleanNumber, loadScores, CORS } from './_lib.js';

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

    const name = cleanText(body.name, 32);
    if (!name || name.length < 2) return json({ ok: false, error: 'Pick a handle (2-32 characters)' }, 400);
    const tokens = cleanNumber(body.tokens, 1e15);
    if (!tokens || tokens <= 0) return json({ ok: false, error: 'tokens must be a positive number' }, 400);
    const sessions = cleanNumber(body.sessions, 1e9) ?? 0;
    const active_days = cleanNumber(body.active_days, 4000) ?? 0;
    const top_tool = cleanText(body.top_tool, 40) || 'Unknown';
    const top_model = cleanText(body.top_model, 60) || 'unknown';
    const persona = cleanText(body.persona, 40) || 'Mystery';

    const existing = await loadScores(env);
    const key = name.toLowerCase();
    const entry = { name, tokens, sessions, active_days, top_tool, top_model, persona };
    let merged = existing.filter((e) => String(e.name || '').toLowerCase() !== key);
    const prev = existing.find((e) => String(e.name || '').toLowerCase() === key);
    if (prev && (prev.tokens || 0) >= tokens) {
      // same handle already has a higher score — keep it, still return their rank
      merged = existing.slice();
      entry.tokens = prev.tokens;
    } else {
      merged.push(entry);
    }
    merged.sort((a, b) => (b.tokens || 0) - (a.tokens || 0));
    const total = merged.length;
    const rank = merged.findIndex((e) => String(e.name || '').toLowerCase() === key) + 1;
    await env.BOARD.put('scores', JSON.stringify(merged.slice(0, MAX_ENTRIES)));
    return json({ ok: true, rank: rank || total, total, entry, updated: new Date().toISOString().slice(0, 10) });
  } catch (err) {
    return json({ ok: false, error: String(err.message || 'unavailable') }, 503);
  }
}
