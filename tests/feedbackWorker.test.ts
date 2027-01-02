import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../workers/feedback/index.js';

interface SentEmail {
  from: { email: string; name: string };
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
}

function mockEnv() {
  const sent: SentEmail[] = [];
  return {
    sent,
    env: {
      TO_EMAIL: 'owner@example.com',
      FROM_EMAIL: 'contact@monvolley.ca',
      ALLOWED_ORIGINS: 'https://monvolley.ca',
      SEND_EMAIL: {
        async send(msg: SentEmail) {
          sent.push(msg);
        },
      },
    },
  };
}

function post(body: unknown, origin = 'https://monvolley.ca') {
  return new Request('https://feedback.monvolley.ca/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(origin ? { Origin: origin } : {}),
    },
    body: JSON.stringify(body),
  });
}

test('sends a formatted email with replyTo and context for a valid submission', async () => {
  const { env, sent } = mockEnv();
  const res = await worker.fetch(
    post({
      message: 'Le score du 2e set semble inversé.',
      email: 'parent@example.com',
      context: {
        page: 'https://monvolley.ca/benjamin-feminin-d3/tournois',
        division: 'Benjamin Féminin D3',
        team: "L'Avalanche",
        language: 'fr',
      },
    }),
    env
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://monvolley.ca');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'owner@example.com');
  assert.equal(sent[0].from.email, 'contact@monvolley.ca');
  assert.equal(sent[0].replyTo, 'parent@example.com');
  assert.match(sent[0].subject, /^\[Mon Volley\] Le score du 2e set/);
  assert.match(sent[0].text, /Benjamin Féminin D3/);
  assert.match(sent[0].text, /L'Avalanche/);
});

test('silently drops honeypot submissions without sending email', async () => {
  const { env, sent } = mockEnv();
  const res = await worker.fetch(
    post({ kind: 'idea', message: 'Buy cheap watches now', website: 'https://spam.example' }),
    env
  );
  assert.equal(res.status, 200);
  assert.equal(sent.length, 0);
});

test('rejects disallowed origins and invalid inputs', async () => {
  const { env, sent } = mockEnv();

  const badOrigin = await worker.fetch(
    post({ kind: 'idea', message: 'Bonne idée ici' }, 'https://evil.example'),
    env
  );
  assert.equal(badOrigin.status, 403);

  const tooShort = await worker.fetch(post({ kind: 'bug', message: 'abc' }), env);
  assert.equal(tooShort.status, 400);

  const badEmail = await worker.fetch(
    post({ kind: 'idea', message: 'Une vraie suggestion', email: 'not-an-email' }),
    env
  );
  assert.equal(badEmail.status, 400);
  assert.equal(sent.length, 0);
});

test('handles CORS preflight cleanly', async () => {
  const { env } = mockEnv();
  const req = new Request('https://feedback.monvolley.ca/', {
    method: 'OPTIONS',
    headers: { Origin: 'https://monvolley.ca' },
  });
  const res = await worker.fetch(req, env);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://monvolley.ca');
});
