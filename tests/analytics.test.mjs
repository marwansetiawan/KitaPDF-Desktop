import assert from 'node:assert/strict';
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

function getCookiePair(response, name) {
  const headers = response.headers.getSetCookie
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie') || ''];
  const header = headers.find(value => value.startsWith(`${name}=`));
  assert.ok(header, `Expected ${name} cookie`);
  return header.split(';', 1)[0];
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

test('analytics Worker restricts the dashboard to the verified GitHub admin email', async () => {
  const invalidRequest = new Request('https://analytics.example/api/events', {
    method: 'POST',
    body: JSON.stringify({ event: 'heartbeat', tool: '-', os: 'Unknown', version: '6.0.0' })
  });
  const invalidResponse = await worker.fetch(invalidRequest, { DB: createDatabase() });
  assert.equal(invalidResponse.status, 400);

  const env = {
    DB: createDatabase(),
    GITHUB_OAUTH_CLIENT_ID: 'test-client-id',
    GITHUB_OAUTH_CLIENT_SECRET: 'test-client-secret',
    DASHBOARD_ADMIN_EMAIL: 'admin@example.com',
    DASHBOARD_SESSION_SECRET: 'test-session-secret-that-is-long-enough-123456'
  };
  const unconfigured = await worker.fetch(new Request('https://analytics.example/admin'), { DB: createDatabase() });
  assert.equal(unconfigured.status, 200);
  assert.match(await unconfigured.text(), /Login GitHub belum dikonfigurasi/);

  const unauthorized = await worker.fetch(
    new Request('https://analytics.example/api/dashboard'),
    env
  );
  assert.equal(unauthorized.status, 401);

  const loginPage = await worker.fetch(new Request('https://analytics.example/admin'), env);
  assert.match(await loginPage.text(), /href="\/auth\/login"/);

  const originalFetch = globalThis.fetch;
  let githubEmails = [{ email: 'admin@example.com', primary: true, verified: false }];
  let tokenExchangeRequests = 0;
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input);
    if (url === 'https://github.com/login/oauth/access_token') {
      tokenExchangeRequests += 1;
      const body = JSON.parse(options.body);
      assert.equal(body.client_id, env.GITHUB_OAUTH_CLIENT_ID);
      assert.equal(body.client_secret, env.GITHUB_OAUTH_CLIENT_SECRET);
      assert.equal(body.redirect_uri, 'https://analytics.example/auth/callback');
      return new Response(JSON.stringify({ access_token: 'github-test-token' }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (url === 'https://api.github.com/user/emails') {
      assert.equal(options.headers.Authorization, 'Bearer github-test-token');
      return new Response(JSON.stringify(githubEmails), {
        headers: { 'Content-Type': 'application/json' }
      });
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  try {
    const firstLogin = await worker.fetch(new Request('https://analytics.example/auth/login'), env);
    assert.equal(firstLogin.status, 302);
    const firstStateCookie = getCookiePair(firstLogin, 'kitapdf_oauth_state');
    const firstState = new URL(firstLogin.headers.get('Location')).searchParams.get('state');
    assert.equal(firstStateCookie, `kitapdf_oauth_state=${firstState}`);

    const invalidStateResponse = await worker.fetch(
      new Request('https://analytics.example/auth/callback?code=auth-code&state=attacker-state', {
        headers: { Cookie: firstStateCookie }
      }),
      env
    );
    assert.equal(invalidStateResponse.status, 400);
    assert.equal(tokenExchangeRequests, 0);

    const rejectedLogin = await worker.fetch(
      new Request(`https://analytics.example/auth/callback?code=auth-code&state=${firstState}`, {
        headers: { Cookie: firstStateCookie }
      }),
      env
    );
    assert.equal(rejectedLogin.status, 403);
    assert.equal(rejectedLogin.headers.get('set-cookie').includes('kitapdf_dashboard_session='), false);

    githubEmails = [{ email: 'ADMIN@example.com', primary: true, verified: true }];
    const secondLogin = await worker.fetch(new Request('https://analytics.example/auth/login'), env);
    const stateCookie = getCookiePair(secondLogin, 'kitapdf_oauth_state');
    const state = new URL(secondLogin.headers.get('Location')).searchParams.get('state');
    const callbackResponse = await worker.fetch(
      new Request(`https://analytics.example/auth/callback?code=auth-code&state=${state}`, {
        headers: { Cookie: stateCookie }
      }),
      env
    );
    assert.equal(callbackResponse.status, 303);
    assert.equal(new URL(callbackResponse.headers.get('Location')).pathname, '/admin');
    const sessionCookie = getCookiePair(callbackResponse, 'kitapdf_dashboard_session');
    assert.match(sessionCookie, /^kitapdf_dashboard_session=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);

    const dashboardResponse = await worker.fetch(
      new Request('https://analytics.example/api/dashboard?days=30', { headers: { Cookie: sessionCookie } }),
      { ...env, DB: createDatabase() }
    );
    assert.equal(dashboardResponse.status, 200);
    const data = await dashboardResponse.json();
    assert.equal(data.totalEvents, 4);
    assert.deepEqual(data.countries, [{ country: 'ID', events: 3 }]);
    assert.deepEqual(data.tools, [{ tool: 'merge', events: 2 }]);
    assert.deepEqual(data.dailyTrend, [{ day: '2026-12-04', events: 4 }]);
    assert.deepEqual(data.versions, [{ version: '6.0.0', last_seen: '2026-12-04' }]);

    const adminResponse = await worker.fetch(
      new Request('https://analytics.example/admin', { headers: { Cookie: sessionCookie } }),
      env
    );
    assert.equal(adminResponse.status, 200);
    const dashboard = await adminResponse.text();
    assert.match(dashboard, /<html lang="id">/);
    assert.match(dashboard, /id="trend-chart"/);
    assert.match(dashboard, /Penggunaan menurut negara/);

    const [cookieName, token] = sessionCookie.split('=');
    const [payload, signature] = token.split('.');
    const tamperedSignature = `${signature[0] === 'a' ? 'b' : 'a'}${signature.slice(1)}`;
    const tamperedSession = `${cookieName}=${payload}.${tamperedSignature}`;
    const tamperedResponse = await worker.fetch(
      new Request('https://analytics.example/api/dashboard', { headers: { Cookie: tamperedSession } }),
      env
    );
    assert.equal(tamperedResponse.status, 401);

    const logout = await worker.fetch(new Request('https://analytics.example/auth/logout', { method: 'POST' }), env);
    assert.equal(logout.status, 303);
    assert.ok(logout.headers.get('set-cookie').includes('Max-Age=0'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
