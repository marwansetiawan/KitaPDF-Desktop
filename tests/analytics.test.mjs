import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import test from 'node:test';
import worker from '../analytics/worker.js';
import { createAnalyticsTracker } from '../src/js/tracker.js';

function createDatabase() {
  const statements = [];
  return {
    statements,
    prepare(sql) {
      return {
        bind(...values) {
          return {
            run: async () => {
              statements.push({ sql, values });
              return { success: true };
            },
            first: async () => ({ total: 4 }),
            all: async () => ({
              results: sql.includes('GROUP BY country')
                ? [{ country: 'ID', events: 3 }]
                : sql.includes('GROUP BY tool')
                  ? [{ tool: 'merge', events: 2 }]
                  : sql.includes('GROUP BY day')
                    ? [{ day: '2026-12-04', events: 4 }]
                    : sql.includes('GROUP BY version')
                      ? [{ version: '6.0.0', last_seen: '2026-12-04' }]
                  : [{ event: 'tool_used', events: 4 }]
            })
          };
        }
      };
    }
  };
}

function createTokenSegment(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

async function createAccessToken(privateKey, audience) {
  const header = createTokenSegment({ alg: 'RS256', kid: 'test-key' });
  const payload = createTokenSegment({
    iss: 'https://team.cloudflareaccess.com',
    aud: [audience],
    exp: Math.floor(Date.now() / 1000) + 60,
    nbf: Math.floor(Date.now() / 1000) - 5
  });
  const message = `${header}.${payload}`;
  const signature = await webcrypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(message)
  );
  return `${message}.${Buffer.from(signature).toString('base64url')}`;
}

test('analytics tracker sends nothing before opt-in and only minimal fields after consent', async () => {
  const values = new Map();
  const requests = [];
  const tracker = createAnalyticsTracker({
    endpoint: 'https://analytics.example/api/events',
    storage: () => ({
      getItem: key => values.get(key) || null,
      setItem: (key, value) => values.set(key, value)
    }),
    fetchRequest: async (...args) => { requests.push(args); },
    userAgent: () => 'Windows NT'
  });

  tracker.trackEvent('app_launched');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length, 0);

  tracker.setConsent('granted');
  tracker.trackEvent('tool_used', 'merge');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length, 2);
  assert.deepEqual(JSON.parse(requests[0][1].body), {
    event: 'app_launched',
    tool: '-',
    os: 'Windows',
    version: '6.0.0'
  });
  assert.deepEqual(JSON.parse(requests[1][1].body), {
    event: 'tool_used',
    tool: 'merge',
    os: 'Windows',
    version: '6.0.0'
  });
  assert.equal(values.get('kitapdf_analytics_consent_v1'), 'granted');

  tracker.setConsent('denied');
  tracker.trackEvent('tool_used', 'merge');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length, 2);
  assert.equal(values.get('kitapdf_analytics_consent_v1'), 'denied');
  assert.throws(() => tracker.setConsent('unknown'), /Choose whether to allow/);
});

test('analytics tracker remains silent when the backend endpoint is not configured', async () => {
  let requests = 0;
  const tracker = createAnalyticsTracker({
    endpoint: '',
    storage: () => ({
      getItem: () => 'granted',
      setItem: () => {}
    }),
    fetchRequest: async () => { requests += 1; }
  });

  assert.equal(tracker.isConfigured(), false);
  tracker.trackEvent('app_launched');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests, 0);
});

test('analytics Worker stores event aggregates by country without storing request IP or device ID', async () => {
  const db = createDatabase();
  const request = new Request('https://analytics.example/api/events', {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
      'CF-Connecting-IP': '203.0.113.10'
    },
    body: JSON.stringify({
      event: 'tool_used',
      tool: 'pdf2pptx',
      os: 'Windows',
      version: '6.0.0'
    })
  });
  Object.defineProperty(request, 'cf', { value: { country: 'ID' } });

  const response = await worker.fetch(request, { DB: db });
  assert.equal(response.status, 204);
  assert.equal(db.statements.length, 1);
  assert.match(db.statements[0].sql, /ON CONFLICT/);
  assert.equal(db.statements[0].values[1], 'ID');
  assert.equal(db.statements[0].values[2], 'tool_used');
  assert.equal(db.statements[0].values[3], 'pdf2pptx');
  assert.ok(!db.statements[0].values.includes('203.0.113.10'));
  assert.ok(!db.statements[0].values.includes('uid'));
});

test('analytics Worker rejects invalid events and protects dashboard routes with Access JWT', async () => {
  const invalidRequest = new Request('https://analytics.example/api/events', {
    method: 'POST',
    body: JSON.stringify({ event: 'heartbeat', tool: '-', os: 'Unknown', version: '6.0.0' })
  });
  const invalidResponse = await worker.fetch(invalidRequest, { DB: createDatabase() });
  assert.equal(invalidResponse.status, 400);

  const unauthorized = await worker.fetch(
    new Request('https://analytics.example/api/dashboard'),
    { DB: createDatabase(), ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com', ACCESS_AUD: 'test-aud' }
  );
  assert.equal(unauthorized.status, 401);

  const keys = await webcrypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: Uint8Array.of(1, 0, 1),
      hash: 'SHA-256'
    },
    true,
    ['sign', 'verify']
  );
  const publicJwk = await webcrypto.subtle.exportKey('jwk', keys.publicKey);
  publicJwk.kid = 'test-key';
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.equal(url, 'https://team.cloudflareaccess.com/cdn-cgi/access/certs');
    return new Response(JSON.stringify({ keys: [publicJwk] }), {
      headers: { 'Content-Type': 'application/json' }
    });
  };

  try {
    const token = await createAccessToken(keys.privateKey, 'test-aud');
    const db = createDatabase();
    const dashboardResponse = await worker.fetch(
      new Request('https://analytics.example/api/dashboard?days=30', {
        headers: { 'Cf-Access-Jwt-Assertion': token }
      }),
      { DB: db, ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com', ACCESS_AUD: 'test-aud' }
    );
    assert.equal(dashboardResponse.status, 200);
    const data = await dashboardResponse.json();
    assert.equal(data.totalEvents, 4);
    assert.deepEqual(data.countries, [{ country: 'ID', events: 3 }]);
    assert.deepEqual(data.tools, [{ tool: 'merge', events: 2 }]);
    assert.deepEqual(data.dailyTrend, [{ day: '2026-12-04', events: 4 }]);
    assert.deepEqual(data.versions, [{ version: '6.0.0', last_seen: '2026-12-04' }]);

    const adminResponse = await worker.fetch(
      new Request('https://analytics.example/admin', {
        headers: { 'Cf-Access-Jwt-Assertion': token }
      }),
      { DB: createDatabase(), ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com', ACCESS_AUD: 'test-aud' }
    );
    assert.equal(adminResponse.status, 200);
    const dashboard = await adminResponse.text();
    assert.match(dashboard, /<html lang="id">/);
    assert.match(dashboard, /id="trend-chart"/);
    assert.match(dashboard, /Penggunaan menurut negara/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
