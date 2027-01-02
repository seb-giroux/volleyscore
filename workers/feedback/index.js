/**
 * Cloudflare Worker receiving feedback submissions from https://monvolley.ca and forwarding them
 * to a verified destination address via Cloudflare Email Sending (`send_email` binding).
 *
 * Required Worker environment:
 *   - Binding `SEND_EMAIL` (Cloudflare Email Sending)
 *   - Secret  `TO_EMAIL`   (verified destination inbox in Cloudflare Email Routing)
 * Optional vars:
 *   - `FROM_EMAIL`         (defaults to "contact@monvolley.ca")
 *   - `ALLOWED_ORIGINS`    (comma-separated origins; defaults to "https://monvolley.ca")
 */

const MAX_BODY_BYTES = 10_000;
const MIN_MESSAGE_LEN = 5;
const MAX_MESSAGE_LEN = 3000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const KIND_LABELS = {
  bug: 'Erreur signalée',
  idea: 'Idée / suggestion',
};

function allowedOrigins(env) {
  const raw = env.ALLOWED_ORIGINS || 'https://monvolley.ca';
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function corsHeaders(origin, allowed) {
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function jsonResponse(data, status, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders },
  });
}

function sanitizeLine(value, maxLen = 200) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

export default {
  async fetch(request, env) {
    const origin = (request.headers.get('Origin') || '').replace(/\/+$/, '');
    const allowed = allowedOrigins(env);
    const cors = corsHeaders(origin, allowed);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405, cors);
    }

    if (!origin || !allowed.includes(origin)) {
      return jsonResponse({ error: 'Origin not allowed' }, 403, cors);
    }

    const contentLength = Number(request.headers.get('Content-Length') || '0');
    if (contentLength > MAX_BODY_BYTES) {
      return jsonResponse({ error: 'Payload too large' }, 413, cors);
    }

    let rawBody;
    try {
      rawBody = await request.text();
    } catch {
      return jsonResponse({ error: 'Invalid request body' }, 400, cors);
    }
    if (rawBody.length > MAX_BODY_BYTES) {
      return jsonResponse({ error: 'Payload too large' }, 413, cors);
    }

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: 'Invalid JSON' }, 400, cors);
    }

    if (!payload || typeof payload !== 'object') {
      return jsonResponse({ error: 'Invalid payload' }, 400, cors);
    }

    // Honeypot: silently accept bot submissions without sending mail
    if (typeof payload.website === 'string' && payload.website.trim().length > 0) {
      return jsonResponse({ ok: true }, 200, cors);
    }

    const kindLabel = typeof payload.kind === 'string' ? KIND_LABELS[payload.kind] : undefined;
    const message = typeof payload.message === 'string' ? payload.message.trim() : '';
    if (message.length < MIN_MESSAGE_LEN) {
      return jsonResponse({ error: 'Message too short' }, 400, cors);
    }
    if (message.length > MAX_MESSAGE_LEN) {
      return jsonResponse({ error: 'Message too long' }, 400, cors);
    }

    const replyTo = sanitizeLine(payload.email, 254);
    if (replyTo && !EMAIL_RE.test(replyTo)) {
      return jsonResponse({ error: 'Invalid email address' }, 400, cors);
    }

    if (!env.SEND_EMAIL || !env.TO_EMAIL) {
      return jsonResponse({ error: 'Worker not configured' }, 500, cors);
    }

    const ctx = payload.context && typeof payload.context === 'object' ? payload.context : {};
    const page = sanitizeLine(ctx.page, 300);
    const division = sanitizeLine(ctx.division, 120);
    const team = sanitizeLine(ctx.team, 120);
    const language = sanitizeLine(ctx.language, 16);

    const preview = sanitizeLine(message, 70);
    const subjectPrefix = kindLabel ? `[Mon Volley · ${kindLabel}]` : '[Mon Volley]';
    const subject = `${subjectPrefix} ${preview}${message.length > 70 ? '…' : ''}`;

    const lines = [
      ...(kindLabel ? [`Type : ${kindLabel}`] : []),
      replyTo ? `Répondre à : ${replyTo}` : 'Répondre à : (non fourni)',
      '',
      message,
    ];
    const metaLines = [
      page && `Page : ${page}`,
      division && `Catégorie : ${division}`,
      team && `Équipe suivie : ${team}`,
      language && `Langue : ${language}`,
    ].filter(Boolean);
    if (metaLines.length > 0) {
      lines.push('', '---', ...metaLines);
    }

    try {
      await env.SEND_EMAIL.send({
        from: { email: env.FROM_EMAIL || 'contact@monvolley.ca', name: 'Mon Volley' },
        to: env.TO_EMAIL,
        ...(replyTo ? { replyTo } : {}),
        subject,
        text: lines.join('\n'),
      });
      return jsonResponse({ ok: true }, 200, cors);
    } catch (err) {
      console.error('Failed to send feedback email:', err);
      return jsonResponse({ error: 'Failed to send email' }, 502, cors);
    }
  },
};
