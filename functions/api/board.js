import { json, loadScores, CORS } from './_lib.js';

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function onRequestGet({ env }) {
  try {
    const entries = await loadScores(env);
    const sorted = entries.slice().sort((a, b) => (b.tokens || 0) - (a.tokens || 0));
    return json({ live: true, entries: sorted, updated: new Date().toISOString().slice(0, 10) });
  } catch (err) {
    return json({ live: false, entries: [], error: String(err.message || 'unavailable') }, 503);
  }
}
