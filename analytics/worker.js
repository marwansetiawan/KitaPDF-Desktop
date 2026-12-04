const allowedEvents = new Set(['app_launched', 'tool_used', 'tool_success', 'tool_error']);
const allowedOperatingSystems = new Set(['Windows', 'MacOS', 'Linux', 'Unknown']);
const retentionDays = 90;
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

let cachedAccessKeys;
let cachedAccessKeysAt = 0;
let cachedAccessKeysUrl = '';

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders
    }
  });
}

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - base64.length % 4) % 4);
  return Uint8Array.from(atob(padded), character => character.charCodeAt(0));
}

function decodeJwtSegment(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

async function getAccessKeys(url) {
  if (cachedAccessKeys && cachedAccessKeysUrl === url && Date.now() - cachedAccessKeysAt < 3600000) {
    return cachedAccessKeys;
  }
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Access public keys could not be loaded.');
  const data = await response.json();
  if (!Array.isArray(data.keys)) throw new Error('Access public keys response is invalid.');
  cachedAccessKeys = data.keys;
  cachedAccessKeysAt = Date.now();
  cachedAccessKeysUrl = url;
  return cachedAccessKeys;
}

async function verifyAccessToken(request, env) {
  const teamDomain = env.ACCESS_TEAM_DOMAIN;
  const audience = env.ACCESS_AUD;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (
    typeof teamDomain !== 'string' ||
    !/^[a-z0-9.-]+$/i.test(teamDomain) ||
    typeof audience !== 'string' ||
    !audience ||
    !token
  ) {
    return false;
  }

  const parts = token.split('.');
  if (parts.length !== 3) return false;

  try {
    const header = decodeJwtSegment(parts[0]);
    const claims = decodeJwtSegment(parts[1]);
    const now = Math.floor(Date.now() / 1000);
    const issuer = `https://${teamDomain}`;
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (
      header.alg !== 'RS256' ||
      claims.iss !== issuer ||
      !aud.includes(audience) ||
      !Number.isFinite(claims.exp) ||
      claims.exp <= now ||
      (Number.isFinite(claims.nbf) && claims.nbf > now)
    ) {
      return false;
    }

    const keysUrl = `${issuer}/cdn-cgi/access/certs`;
    const key = (await getAccessKeys(keysUrl)).find(candidate =>
      candidate.kid === header.kid && candidate.kty === 'RSA'
    );
    if (!key) return false;

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      key,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    return crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
  } catch {
    return false;
  }
}

function getCountry(request) {
  const country = request.cf?.country;
  return typeof country === 'string' && /^[A-Z]{2}$/.test(country) ? country : 'XX';
}

async function recordEvent(request, env) {
  const contentLength = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(contentLength) && contentLength > 2048) {
    return jsonResponse({ error: 'Request is too large.' }, 413);
  }

  const body = await request.text();
  if (body.length > 2048) return jsonResponse({ error: 'Request is too large.' }, 413);

  let event;
  try {
    event = JSON.parse(body);
  } catch {
    return jsonResponse({ error: 'Invalid event payload.' }, 400);
  }

  if (
    !event ||
    typeof event !== 'object' ||
    !allowedEvents.has(event.event) ||
    typeof event.tool !== 'string' ||
    !/^(-|[a-z0-9-]{1,48})$/.test(event.tool) ||
    !allowedOperatingSystems.has(event.os) ||
    typeof event.version !== 'string' ||
    !/^[0-9A-Za-z.+-]{1,32}$/.test(event.version)
  ) {
    return jsonResponse({ error: 'Invalid event payload.' }, 400);
  }

  const day = new Date().toISOString().slice(0, 10);
  await env.DB.prepare(`
    INSERT INTO analytics_daily (day, country, event, tool, os, version, event_count)
    VALUES (?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT (day, country, event, tool, os, version)
    DO UPDATE SET event_count = event_count + 1
  `).bind(day, getCountry(request), event.event, event.tool, event.os, event.version).run();

  return new Response(null, { status: 204, headers: corsHeaders });
}

function getCutoff(days) {
  return new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function getDashboardData(request, env) {
  if (!await verifyAccessToken(request, env)) {
    return jsonResponse({ error: 'Dashboard authentication required.' }, 401);
  }

  const requestedDays = Number(new URL(request.url).searchParams.get('days') || 30);
  const days = [7, 30, 90].includes(requestedDays) ? requestedDays : 30;
  const cutoff = getCutoff(days);
  const [total, countries, tools, events, dailyTrend, versions] = await Promise.all([
    env.DB.prepare('SELECT COALESCE(SUM(event_count), 0) AS total FROM analytics_daily WHERE day >= ?')
      .bind(cutoff).first(),
    env.DB.prepare(`
      SELECT country, SUM(event_count) AS events
      FROM analytics_daily WHERE day >= ?
      GROUP BY country ORDER BY events DESC LIMIT 100
    `).bind(cutoff).all(),
    env.DB.prepare(`
      SELECT tool, SUM(event_count) AS events
      FROM analytics_daily WHERE day >= ? AND tool != '-'
      GROUP BY tool ORDER BY events DESC LIMIT 100
    `).bind(cutoff).all(),
    env.DB.prepare(`
      SELECT event, SUM(event_count) AS events
      FROM analytics_daily WHERE day >= ?
      GROUP BY event ORDER BY events DESC
    `).bind(cutoff).all(),
    env.DB.prepare(`
      SELECT day, SUM(event_count) AS events
      FROM analytics_daily WHERE day >= ?
      GROUP BY day ORDER BY day ASC
    `).bind(cutoff).all(),
    env.DB.prepare(`
      SELECT version, MAX(day) AS last_seen
      FROM analytics_daily WHERE day >= ?
      GROUP BY version ORDER BY last_seen DESC LIMIT 1
    `).bind(cutoff).all()
  ]);

  return jsonResponse({
    days,
    totalEvents: total?.total || 0,
    countries: countries.results || [],
    tools: tools.results || [],
    eventTypes: events.results || [],
    dailyTrend: dailyTrend.results || [],
    versions: versions.results || []
  });
}

const dashboardHtml = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>KitaPDF Usage Dashboard</title>
  <style>
    :root {
      color-scheme: light dark;
      font: 14px/1.5 Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
      --bg: #f4f7fb; --surface: #fff; --text: #152238; --muted: #65748b;
      --border: #e3e9f2; --accent: #2864dc; --accent-soft: #eaf1ff;
      --success: #16835d; --shadow: 0 8px 28px rgba(27, 49, 82, .055);
    }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; background: var(--bg); color: var(--text); }
    button, select { font: inherit; }
    .shell { max-width: 1180px; margin: 0 auto; padding: 36px 24px 52px; }
    .topbar { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-bottom: 28px; }
    .brand { display: flex; align-items: center; gap: 14px; }
    .brand-mark { display: grid; width: 44px; height: 44px; place-items: center; border-radius: 14px; background: var(--accent); color: white; font-weight: 800; font-size: 19px; box-shadow: 0 6px 16px rgba(40, 100, 220, .22); }
    h1, h2, p { margin: 0; }
    h1 { font-size: clamp(22px, 3vw, 29px); letter-spacing: -.04em; line-height: 1.2; }
    h2 { font-size: 15px; letter-spacing: -.01em; }
    .subtitle, .muted { color: var(--muted); }
    .subtitle { margin-top: 5px; font-size: 13px; }
    .period-control { display: flex; align-items: center; gap: 10px; color: var(--muted); font-weight: 600; }
    select { min-height: 40px; padding: 0 34px 0 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); color: var(--text); }
    .privacy-note { margin: 0 0 20px; padding: 12px 15px; border: 1px solid #cfe8dc; border-radius: 12px; background: #f0faf5; color: #276247; font-size: 12px; }
    #status { min-height: 20px; margin: 0 0 12px; color: #b42318; font-size: 13px; }
    #status:empty { display: none; }
    .stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 16px; }
    .card, .panel { border: 1px solid var(--border); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow); }
    .stat { min-height: 128px; padding: 19px 20px; }
    .stat-label { color: var(--muted); font-size: 12px; font-weight: 650; }
    .stat-value { display: block; margin-top: 9px; font-size: 28px; font-weight: 760; letter-spacing: -.045em; line-height: 1.15; }
    .stat-foot { margin-top: 8px; color: var(--muted); font-size: 11px; }
    .layout { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(280px, 1fr); gap: 16px; }
    .panel { min-width: 0; padding: 20px; }
    .panel-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 20px; }
    .panel-description { margin-top: 4px; color: var(--muted); font-size: 12px; }
    .chart-wrap { width: 100%; min-height: 250px; }
    #trend-chart { display: block; width: 100%; height: auto; overflow: visible; }
    .grid-line { stroke: var(--border); stroke-dasharray: 4 5; }
    .axis-label { fill: var(--muted); font-size: 11px; }
    .trend-area { fill: var(--accent-soft); }
    .trend-line { fill: none; stroke: var(--accent); stroke-linecap: round; stroke-linejoin: round; stroke-width: 3; }
    .trend-dot { fill: var(--surface); stroke: var(--accent); stroke-width: 2.5; }
    .empty { display: grid; min-height: 210px; place-items: center; color: var(--muted); text-align: center; font-size: 13px; }
    .rank-list { display: grid; gap: 17px; }
    .rank-item { min-width: 0; }
    .rank-meta { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 6px; font-size: 12px; }
    .rank-label { overflow: hidden; color: var(--text); font-weight: 620; text-overflow: ellipsis; white-space: nowrap; }
    .rank-count { flex: 0 0 auto; color: var(--muted); font-variant-numeric: tabular-nums; }
    .rank-track { height: 7px; overflow: hidden; border-radius: 99px; background: var(--bg); }
    .rank-fill { height: 100%; min-width: 3px; border-radius: inherit; background: linear-gradient(90deg, #2864dc, #68a0ff); }
    .lower { margin-top: 16px; }
    .event-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .event-item { padding: 13px; border-radius: 12px; background: var(--bg); }
    .event-name { color: var(--muted); font-size: 11px; }
    .event-count { display: block; margin-top: 3px; font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .footer { margin-top: 18px; color: var(--muted); font-size: 11px; text-align: center; }
    @media (max-width: 820px) {
      .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .layout { grid-template-columns: 1fr; }
    }
    @media (max-width: 520px) {
      .shell { padding: 24px 15px 36px; }
      .topbar { align-items: flex-start; flex-direction: column; }
      .period-control { width: 100%; justify-content: space-between; }
      .period-control select { flex: 1; max-width: 190px; }
      .stats { gap: 10px; }
      .stat { min-height: 112px; padding: 15px; }
      .stat-value { font-size: 24px; }
      .panel { padding: 16px; }
      .event-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0c1422; --surface: #131f31; --text: #edf3fc; --muted: #9aabc2;
        --border: #26364c; --accent: #79a8ff; --accent-soft: #1b3153;
        --success: #89d3b0; --shadow: 0 8px 28px rgba(0, 0, 0, .12);
      }
      .privacy-note { border-color: #275541; background: #132d25; color: #b2e4cc; }
    }
  </style>
</head>
<body>
  <main class="shell">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">K</div>
        <div><h1>Ringkasan penggunaan</h1><p class="subtitle">Analitik KitaPDF dari pengguna yang menyetujui pengiriman data.</p></div>
      </div>
      <label class="period-control" for="days">Periode
        <select id="days" aria-label="Pilih periode analitik">
          <option value="7">7 hari terakhir</option>
          <option value="30" selected>30 hari terakhir</option>
          <option value="90">90 hari terakhir</option>
        </select>
      </label>
    </header>
    <p class="privacy-note">Privasi: data yang ditampilkan adalah hitungan agregat. Ini bukan jumlah pengguna unik dan tidak mencakup isi atau nama dokumen.</p>
    <p id="status" role="status" aria-live="polite"></p>
    <section class="stats" aria-label="Statistik utama">
      <article class="card stat"><span class="stat-label">Total event</span><strong id="total-events" class="stat-value">—</strong><p class="stat-foot">Aktivitas yang tercatat</p></article>
      <article class="card stat"><span class="stat-label">Negara terjangkau</span><strong id="country-count" class="stat-value">—</strong><p id="top-country" class="stat-foot">Negara teratas</p></article>
      <article class="card stat"><span class="stat-label">Fungsi digunakan</span><strong id="tool-count" class="stat-value">—</strong><p id="top-tool" class="stat-foot">Fungsi teratas</p></article>
      <article class="card stat"><span class="stat-label">Versi aplikasi</span><strong id="app-version" class="stat-value">—</strong><p class="stat-foot">Versi dari event terbaru</p></article>
    </section>
    <div class="layout">
      <section class="panel" aria-labelledby="trend-title">
        <div class="panel-heading"><div><h2 id="trend-title">Tren aktivitas</h2><p class="panel-description">Jumlah event per hari</p></div></div>
        <div class="chart-wrap"><svg id="trend-chart" viewBox="0 0 760 250" role="img" aria-label="Grafik tren aktivitas harian"></svg><div id="trend-empty" class="empty" hidden>Belum ada aktivitas pada periode ini.</div></div>
      </section>
      <section class="panel" aria-labelledby="countries-title">
        <div class="panel-heading"><div><h2 id="countries-title">Penggunaan menurut negara</h2><p class="panel-description">Berdasarkan lokasi jaringan, bukan lokasi presisi</p></div></div>
        <div id="country-rankings" class="rank-list"></div>
      </section>
      <section class="panel" aria-labelledby="tools-title">
        <div class="panel-heading"><div><h2 id="tools-title">Fungsi populer</h2><p class="panel-description">Aktivitas tool pada periode terpilih</p></div></div>
        <div id="tool-rankings" class="rank-list"></div>
      </section>
      <section class="panel" aria-labelledby="events-title">
        <div class="panel-heading"><div><h2 id="events-title">Jenis aktivitas</h2><p class="panel-description">Rangkaian penggunaan dan hasil tool</p></div></div>
        <div id="event-types" class="event-grid"></div>
      </section>
    </div>
    <p class="footer">Data agregat disimpan maksimal 90 hari. Analitik hanya dikirim setelah pengguna memberi persetujuan.</p>
  </main>
  <script>
    const status = document.getElementById('status');
    const numberFormat = new Intl.NumberFormat('id-ID');
    const eventLabels = {
      app_launched: 'Aplikasi dibuka',
      tool_used: 'Tool digunakan',
      tool_success: 'Berhasil',
      tool_error: 'Mengalami error'
    };

    function formatNumber(value) {
      return numberFormat.format(Number(value) || 0);
    }

    function renderRankings(containerId, rows, labelKey) {
      const container = document.getElementById(containerId);
      container.replaceChildren();
      if (!rows.length) {
        const empty = document.createElement('p');
        empty.className = 'muted';
        empty.textContent = 'Belum ada data untuk periode ini.';
        container.append(empty);
        return;
      }

      const maximum = Math.max(...rows.map(row => Number(row.events) || 0), 1);
      for (const row of rows.slice(0, 8)) {
        const item = document.createElement('div');
        item.className = 'rank-item';
        const meta = document.createElement('div');
        meta.className = 'rank-meta';
        const label = document.createElement('span');
        label.className = 'rank-label';
        label.textContent = row[labelKey];
        const count = document.createElement('span');
        count.className = 'rank-count';
        count.textContent = formatNumber(row.events);
        meta.append(label, count);
        const track = document.createElement('div');
        track.className = 'rank-track';
        track.setAttribute('role', 'img');
        track.setAttribute('aria-label', row[labelKey] + ': ' + formatNumber(row.events) + ' event');
        const fill = document.createElement('div');
        fill.className = 'rank-fill';
        fill.style.width = Math.max(2, (Number(row.events) / maximum) * 100) + '%';
        track.append(fill);
        item.append(meta, track);
        container.append(item);
      }
    }

    function createSvgElement(name, attributes) {
      const element = document.createElementNS('http://www.w3.org/2000/svg', name);
      for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
      return element;
    }

    function formatDay(day) {
      return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' })
        .format(new Date(day + 'T00:00:00Z'));
    }

    function renderTrend(rows, days) {
      const chart = document.getElementById('trend-chart');
      const empty = document.getElementById('trend-empty');
      chart.replaceChildren();
      if (!rows.length || !rows.some(row => Number(row.events) > 0)) {
        chart.hidden = true;
        empty.hidden = false;
        return;
      }
      chart.hidden = false;
      empty.hidden = true;

      const countsByDay = new Map(rows.map(row => [row.day, Number(row.events) || 0]));
      const today = new Date();
      const dates = Array.from({ length: days }, (_, index) => {
        const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - days + 1 + index));
        return date.toISOString().slice(0, 10);
      });
      const values = dates.map(day => countsByDay.get(day) || 0);
      const maximum = Math.max(...values, 1);
      const left = 54, right = 744, top = 18, bottom = 202;
      const x = index => left + index * (right - left) / Math.max(dates.length - 1, 1);
      const y = value => bottom - value * (bottom - top) / maximum;

      for (let tick = 0; tick <= 2; tick += 1) {
        const value = maximum * (2 - tick) / 2;
        const position = top + tick * (bottom - top) / 2;
        chart.append(createSvgElement('line', { x1: left, y1: position, x2: right, y2: position, class: 'grid-line' }));
        const label = createSvgElement('text', { x: left - 10, y: position + 4, 'text-anchor': 'end', class: 'axis-label' });
        label.textContent = formatNumber(Math.round(value));
        chart.append(label);
      }

      const points = values.map((value, index) => x(index) + ',' + y(value)).join(' ');
      chart.append(createSvgElement('polygon', {
        points: left + ',' + bottom + ' ' + points + ' ' + right + ',' + bottom,
        class: 'trend-area'
      }));
      chart.append(createSvgElement('polyline', { points, class: 'trend-line' }));
      const visiblePoints = values.length <= 31 ? values.map((value, index) => index) :
        values.map((_, index) => index).filter(index => index % 7 === 0 || index === values.length - 1);
      for (const index of visiblePoints) {
        const dot = createSvgElement('circle', { cx: x(index), cy: y(values[index]), r: 3.5, class: 'trend-dot' });
        const title = createSvgElement('title', {});
        title.textContent = formatDay(dates[index]) + ': ' + formatNumber(values[index]) + ' event';
        dot.append(title);
        chart.append(dot);
      }
      for (const index of [0, Math.floor((dates.length - 1) / 2), dates.length - 1]) {
        const label = createSvgElement('text', {
          x: x(index), y: 232, 'text-anchor': index === 0 ? 'start' : index === dates.length - 1 ? 'end' : 'middle', class: 'axis-label'
        });
        label.textContent = formatDay(dates[index]);
        chart.append(label);
      }
    }

    function renderEventTypes(rows) {
      const container = document.getElementById('event-types');
      container.replaceChildren();
      const labels = Object.keys(eventLabels);
      for (const event of labels) {
        const item = document.createElement('div');
        item.className = 'event-item';
        const name = document.createElement('span');
        name.className = 'event-name';
        name.textContent = eventLabels[event];
        const count = document.createElement('strong');
        count.className = 'event-count';
        const row = rows.find(candidate => candidate.event === event);
        count.textContent = formatNumber(row ? row.events : 0);
        item.append(name, count);
        container.append(item);
      }
    }

    async function refresh() {
      const days = Number(document.getElementById('days').value);
      status.textContent = 'Memuat data analitik…';
      try {
        const response = await fetch('/api/dashboard?days=' + encodeURIComponent(days), { cache: 'no-store' });
        if (!response.ok) throw new Error(response.status === 401
          ? 'Sesi Cloudflare Access tidak tersedia. Masuk kembali untuk melihat dashboard.'
          : 'Data analitik gagal dimuat. Coba muat ulang halaman.');
        const data = await response.json();
        document.getElementById('total-events').textContent = formatNumber(data.totalEvents);
        document.getElementById('country-count').textContent = formatNumber(data.countries.length);
        document.getElementById('tool-count').textContent = formatNumber(data.tools.length);
        document.getElementById('top-country').textContent = data.countries.length
          ? 'Teratas: ' + data.countries[0].country + ' · ' + formatNumber(data.countries[0].events) + ' event'
          : 'Belum ada data negara';
        document.getElementById('top-tool').textContent = data.tools.length
          ? 'Teratas: ' + data.tools[0].tool + ' · ' + formatNumber(data.tools[0].events) + ' event'
          : 'Belum ada data fungsi';
        const latestVersion = data.versions && data.versions.length ? data.versions[0].version : '—';
        document.getElementById('app-version').textContent = latestVersion;
        renderTrend(data.dailyTrend || [], days);
        renderRankings('country-rankings', data.countries || [], 'country');
        renderRankings('tool-rankings', data.tools || [], 'tool');
        renderEventTypes(data.eventTypes || []);
        status.textContent = '';
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : 'Terjadi kesalahan saat memuat analitik.';
      }
    }
    document.getElementById('days').addEventListener('change', refresh);
    refresh();
  </script>
</body>
</html>`;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });

    if (pathname === '/api/events') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);
      return recordEvent(request, env);
    }

    if (pathname === '/api/dashboard') {
      if (request.method !== 'GET') return jsonResponse({ error: 'Method not allowed.' }, 405);
      return getDashboardData(request, env);
    }

    if (pathname === '/admin') {
      if (request.method !== 'GET') return jsonResponse({ error: 'Method not allowed.' }, 405);
      if (!await verifyAccessToken(request, env)) {
        return new Response('Dashboard authentication required.', {
          status: 401,
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
        });
      }
      return new Response(dashboardHtml, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"
        }
      });
    }

    return jsonResponse({ error: 'Not found.' }, 404);
  },

  async scheduled(_event, env) {
    const cutoff = getCutoff(retentionDays);
    await env.DB.prepare('DELETE FROM analytics_daily WHERE day < ?').bind(cutoff).run();
  }
};
