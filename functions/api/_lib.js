// Shared helpers for the free Cloudflare Pages Functions leaderboard (KV binding: BOARD).
// No dependencies. Scores are self-reported, public and bragging-rights only.

export const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS },
  });
}

export function cleanText(value, max) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function cleanXHandle(value) {
  const raw = cleanText(value, 20).replace(/^@+/, '');
  if (!raw) return '';
  return /^[A-Za-z0-9_]{1,15}$/.test(raw) ? raw : null;
}

export function cleanNumber(value, max) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(Math.floor(n), max);
}

export async function loadScores(env) {
  if (!env || !env.BOARD) throw new Error('Leaderboard storage is not configured');
  const raw = await env.BOARD.get('scores');
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
