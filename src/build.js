/**
 * TanklessGPMMatrix — 241-Page Static Site Generator (Cloudflare Workers / Pages Ready)
 * Compiles 241 indexable HTML pages + 404.html + sitemap.xml + robots.txt + ads.txt + edge assets
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const SRC_DIR = path.join(ROOT, 'src');
const DIST_DIR = path.join(ROOT, 'dist');

const SITE_NAME = 'TanklessGPMMatrix';
const SITE_URL = 'https://tanklessgpmmatrix.com';
const TODAY = '2026-12-17';

const gpmPages = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'gpm.json'), 'utf8'));
const statePages = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'states.json'), 'utf8'));
const electricPages = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'electric.json'), 'utf8'));
const gasPages = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'gas.json'), 'utf8'));

if (fs.existsSync(DIST_DIR)) fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST_DIR, 'assets'), { recursive: true });

// Hash external CSS and JS assets
const cssRaw = fs.readFileSync(path.join(SRC_DIR, 'styles.css'), 'utf8');
const jsRaw = fs.readFileSync(path.join(SRC_DIR, 'app.js'), 'utf8');
const cssHash = crypto.createHash('md5').update(cssRaw).digest('hex').slice(0, 8);
const jsHash = crypto.createHash('md5').update(jsRaw).digest('hex').slice(0, 8);

const CSS_PATH = `/assets/styles.${cssHash}.css`;
const JS_PATH = `/assets/app.${jsHash}.js`;
fs.writeFileSync(path.join(DIST_DIR, `assets/styles.${cssHash}.css`), cssRaw);
fs.writeFileSync(path.join(DIST_DIR, `assets/app.${jsHash}.js`), jsRaw);

// Lazy-loaded Quick-Jump Index
const jumpIndex = [
  ...gpmPages.map(p => ({ label: p.shortLabel, url: `/gpm/${p.slug}/` })),
  ...statePages.map(s => ({ label: s.shortLabel, url: `/states/${s.slug}/` })),
  ...electricPages.map(e => ({ label: e.shortLabel, url: `/electric-tankless/${e.slug}/` })),
  ...gasPages.map(g => ({ label: g.shortLabel, url: `/gas-tankless/${g.slug}/` }))
];
fs.writeFileSync(path.join(DIST_DIR, 'assets/gpm-jump.json'), JSON.stringify(jumpIndex));

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escapeAttr(s) {
  return escapeHtml(s).replace(/"/g, '&quot;');
}

function writePage(relPath, html) {
  const full = path.join(DIST_DIR, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html);
}

// Track uniqueness across all built pages
const seenTitles = new Set();
const seenH1s = new Set();
const seenDescs = new Set();
const sitemapUrls = [];

function buildWebAppSchema(url, name, desc) {
  return {
    '@type': 'WebApplication',
    name,
    description: desc,
    url: `${SITE_URL}${url}`,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'All',
    browserRequirements: 'Requires JavaScript for interactive fixture & ΔT calculator',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    creator: { '@type': 'Organization', name: SITE_NAME, url: `${SITE_URL}/` },
    dateModified: TODAY
  };
}

function buildDatasetSchema(name, desc, url) {
  return {
    '@type': 'Dataset',
    name,
    description: desc,
    url: `${SITE_URL}${url}`,
    isAccessibleForFree: true,
    license: 'https://creativecommons.org/licenses/by/4.0/',
    creator: { '@type': 'Organization', name: SITE_NAME, url: `${SITE_URL}/` },
    dateModified: TODAY
  };
}

function buildBreadcrumbSchema(breadcrumbs) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbs.map((b, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: b.name,
      item: `${SITE_URL}${b.url}`
    }))
  };
}

function buildFaqSchema(faqs) {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map(f => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a }
    }))
  };
}

function renderFaqSection(faqs) {
  if (!faqs || !faqs.length) return '';
  return `<section class="deferred-section" aria-label="Frequently Asked Questions">
    <h2>Engineering FAQ</h2>
    <div class="faq-list">
      ${faqs.map(f => `<article class="faq-item"><h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p></article>`).join('')}
    </div>
  </section>`;
}

function renderCalculator({ defaultInlet = 55, defaultFixtures = ['sh1', 'sh2'], defaultPanel = 200, heading = 'Interactive Simultaneous Fixture Stacker & Winter ΔT Calculator' }) {
  const activeSet = new Set(defaultFixtures);
  const fixtures = [
    ['sh1', 'Shower #1 (Standard)', 2.0],
    ['sh2', 'Shower #2 (Standard)', 2.0],
    ['sh3', 'Shower #3 (Standard)', 2.0],
    ['rain', 'Rain Showerhead', 2.5],
    ['tub', 'Soaking Tub Filler', 4.0],
    ['ksink', 'Kitchen Sink', 1.5],
    ['bsink', 'Bathroom Faucet', 1.0],
    ['dw', 'Dishwasher', 1.5],
    ['wash', 'Washing Machine', 2.0]
  ];
  const initGpm = fixtures.reduce((s, [k, , g]) => s + (activeSet.has(k) ? g : 0), 0) || 2.0;
  const initDt = 120 - defaultInlet;
  const initBtu = Math.ceil((initGpm * 500 * initDt) / 0.96);
  const initKw = Math.round(((initGpm * initDt) / 6.83) * 10) / 10;

  return `<section class="calc-panel" id="gpm-calculator" aria-label="Interactive Tankless GPM and Breaker Calculator">
    <div class="calc-header">
      <h2>⚙️ ${escapeHtml(heading)}</h2>
      <span class="badge badge-cold">Live Thermal + NEC 220 Check</span>
    </div>
    <p style="margin:0 0 8px;font-size:0.86rem;color:var(--text-muted)">Toggle every fixture that runs simultaneously during peak demand, then dial your winter incoming groundwater temperature and main electrical panel rating.</p>
    <div class="fixture-grid">
      ${fixtures.map(([k, label, gpm]) => `
        <label class="fixture-item">
          <input class="fixture-cb" type="checkbox" data-key="${k}" data-name="${escapeAttr(label)}" value="${gpm}"${activeSet.has(k) ? ' checked' : ''}>
          <span>${escapeHtml(label)}</span>
          <span class="fixture-gpm">${gpm.toFixed(1)} GPM</span>
        </label>
      `).join('')}
    </div>
    <div class="slider-grid">
      <div class="field">
        <label for="calc-inlet-temp"><span>Winter Groundwater Inlet Temp</span><span class="mono" id="inlet-temp-readout">${defaultInlet}°F (ΔT ${initDt}°F)</span></label>
        <input id="calc-inlet-temp" type="range" min="37" max="76" step="1" value="${defaultInlet}">
      </div>
      <div class="field">
        <label for="calc-target-temp"><span>Hot Water Setpoint</span></label>
        <select id="calc-target-temp">
          <option value="115">115°F (Mild / Eco)</option>
          <option value="120" selected>120°F (Standard Code Default)</option>
          <option value="125">125°F (Hot / Long Pipe Runs)</option>
        </select>
      </div>
      <div class="field">
        <label for="calc-panel-amps"><span>Main Electrical Service Panel</span></label>
        <select id="calc-panel-amps">
          <option value="100"${defaultPanel === 100 ? ' selected' : ''}>100A Service Panel</option>
          <option value="150"${defaultPanel === 150 ? ' selected' : ''}>150A Service Panel</option>
          <option value="200"${defaultPanel === 200 ? ' selected' : ''}>200A Service Panel</option>
          <option value="320"${defaultPanel === 320 ? ' selected' : ''}>320A / 400A Service Panel</option>
        </select>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box"><div class="kpi-label">Peak Flow Rate</div><div class="kpi-val brand" id="out-gpm">${initGpm.toFixed(1)} GPM</div></div>
      <div class="kpi-box"><div class="kpi-label">Condensing Gas BTU</div><div class="kpi-val hot" id="out-btu">${initBtu.toLocaleString()} BTU/hr</div></div>
      <div class="kpi-box"><div class="kpi-label">Electric Tankless kW</div><div class="kpi-val" id="out-kw">${initKw.toFixed(1)} kW</div></div>
      <div class="kpi-box"><div class="kpi-label">NEC Breaker Array</div><div class="kpi-val" id="out-breakers">--</div></div>
      <div class="kpi-box"><div class="kpi-label">Recommended Gas Unit</div><div class="kpi-val" style="font-size:0.9rem" id="out-gas-rec">--</div></div>
      <div class="kpi-box"><div class="kpi-label">Copper Wire Gauge</div><div class="kpi-val" style="font-size:0.95rem" id="out-wire-rec">--</div></div>
    </div>

    <div class="svg-blueprint-wrap">
      <svg viewBox="0 0 680 185" role="img" aria-label="Live thermal water flow and NEC electrical panel load schematic">
        <!-- Cold Inlet Pipe -->
        <line x1="24" y1="92" x2="185" y2="92" stroke="#0284c7" stroke-width="10" stroke-linecap="round"/>
        <polygon points="175,84 192,92 175,100" fill="#0284c7"/>
        <text id="svg-cold-label" x="24" y="74" fill="#0284c7" font-family="monospace" font-size="12" font-weight="700">COLD IN: ${defaultInlet}°F</text>
        <text x="24" y="116" fill="currentColor" opacity="0.72" font-family="monospace" font-size="10">3/4" Supply + Isolation Valve</text>

        <!-- Tankless Heat Exchanger Box -->
        <rect x="195" y="42" width="165" height="102" rx="10" fill="none" stroke="currentColor" stroke-width="2"/>
        <path d="M 215 92 Q 232 62 248 92 T 281 92 T 314 92 T 342 92" fill="none" stroke="#dc2626" stroke-width="3"/>
        <text x="277" y="32" text-anchor="middle" fill="currentColor" font-family="monospace" font-size="11" font-weight="700">HEAT EXCHANGER</text>
        <text id="svg-hx-btu" x="277" y="130" text-anchor="middle" fill="#dc2626" font-family="monospace" font-size="11" font-weight="700">${Math.round(initBtu / 1000)}k BTU / ${initKw.toFixed(1)} kW</text>
        <text id="svg-dt-label" x="277" y="160" text-anchor="middle" fill="currentColor" opacity="0.78" font-family="monospace" font-size="11">ΔT ${initDt}°F Rise</text>

        <!-- Hot Outlet Pipe -->
        <line x1="360" y1="92" x2="480" y2="92" stroke="#dc2626" stroke-width="10" stroke-linecap="round"/>
        <polygon points="472,84 489,92 472,100" fill="#dc2626"/>
        <text id="svg-hot-label" x="366" y="74" fill="#dc2626" font-family="monospace" font-size="11" font-weight="700">HOT OUT: 120°F @ ${initGpm.toFixed(1)} GPM</text>

        <!-- NEC Electrical Panel Load Meter -->
        <rect x="498" y="38" width="166" height="108" rx="8" fill="none" stroke="#0284c7" stroke-width="2"/>
        <text id="svg-panel-title" x="581" y="58" text-anchor="middle" fill="currentColor" font-family="monospace" font-size="11" font-weight="700">${defaultPanel}A PANEL LOAD</text>
        <rect x="507" y="72" width="148" height="22" rx="4" fill="none" stroke="currentColor" stroke-opacity="0.35"/>
        <rect id="svg-panel-bar" x="507" y="72" width="74" height="22" rx="4" fill="#0284c7"/>
        <text id="svg-panel-sub" x="581" y="114" text-anchor="middle" fill="currentColor" font-family="monospace" font-size="10">NEC 220 Check</text>
        <text x="581" y="132" text-anchor="middle" fill="currentColor" opacity="0.7" font-family="monospace" font-size="9.5">vs 30A HPWH / Gas</text>
      </svg>
    </div>

    <div id="calc-panel-verdict" class="verdict-banner">Calculating thermal &amp; NEC service panel verdict...</div>
  </section>`;
}

function renderActionAndBom({ mode = 'gas', unitLabel = '199,000 BTU Condensing Tankless', unitPrice = 1550, accessoryLabel = '3/4" Isolation Service Valves + PRV Relief Valve', lineLabel = '3/4" Gas Flex + Sediment Trap OR 2" Schedule 40 PVC Vent Kit', extraLabel = 'Condensate Neutralizer + Scale-Inhibitor Pre-Filter' }) {
  return `<div class="action-bar">
    <button type="button" id="btn-save-sizing" class="binder-btn">📌 Save Sizing to Binder</button>
    <button type="button" id="btn-copy-link" class="action-pill">🔗 Copy Shareable Link</button>
    <button type="button" id="btn-print-sheet" class="action-pill">⎙ Print Spec Sheet</button>
  </div>

  <div class="bom-checklist" id="tankless-bom-checklist">
    <h3 style="margin:0 0 6px;font-size:0.98rem">🛠️ Tankless Install BOM Checklist (Auto-Saved)</h3>
    <p style="margin:0 0 10px;font-size:0.82rem;color:var(--text-muted)">Check off hardware &amp; adjust local supplier pricing to estimate your material bill.</p>
    <div class="bom-row" data-bom-id="unit"><input type="checkbox" id="bom-unit"><label for="bom-unit"><strong>${escapeHtml(unitLabel)}</strong></label><input class="bom-price-input" type="number" value="${unitPrice}"></div>
    <div class="bom-row" data-bom-id="valves"><input type="checkbox" id="bom-valves"><label for="bom-valves">${escapeHtml(accessoryLabel)}</label><input class="bom-price-input" type="number" value="95"></div>
    <div class="bom-row" data-bom-id="supply"><input type="checkbox" id="bom-supply"><label for="bom-supply">${escapeHtml(lineLabel)}</label><input class="bom-price-input" type="number" value="${mode === 'electric' ? 210 : 145}"></div>
    <div class="bom-row" data-bom-id="prot"><input type="checkbox" id="bom-prot"><label for="bom-prot">${escapeHtml(extraLabel)}</label><input class="bom-price-input" type="number" value="110"></div>
    <div class="bom-total-bar"><span id="bom-progress-txt">0 / 4 Checked</span><span>Selected BOM: <strong id="bom-grand-total">$0</strong></span></div>
  </div>`;
}

function renderLayout({ title, h1, description, canonicalPath, breadcrumbs, jsonLdGraph, mainHtml, sidebarLinks, noindex = false }) {
  if (!noindex) {
    if (seenTitles.has(title)) throw new Error(`Duplicate <title>: ${title}`);
    if (seenH1s.has(h1)) throw new Error(`Duplicate <h1>: ${h1}`);
    if (seenDescs.has(description)) throw new Error(`Duplicate meta description: ${description}`);
    seenTitles.add(title);
    seenH1s.add(h1);
    seenDescs.add(description);
    sitemapUrls.push(`${SITE_URL}${canonicalPath}`);
  }

  const canonicalUrl = `${SITE_URL}${canonicalPath}`;
  const schemaScript = JSON.stringify({ '@context': 'https://schema.org', '@graph': jsonLdGraph });
  const bcHtml = breadcrumbs.map((b, i) =>
    i < breadcrumbs.length - 1
      ? `<a href="${b.url}">${escapeHtml(b.name)}</a><span>/</span>`
      : `<span>${escapeHtml(b.name)}</span>`
  ).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeAttr(description)}">
  <meta name="application-name" content="${SITE_NAME}">
  <meta property="og:site_name" content="${SITE_NAME}">
  <meta property="og:title" content="${escapeAttr(title)}">
  <meta property="og:description" content="${escapeAttr(description)}">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:type" content="website">
  <meta property="article:modified_time" content="${TODAY}">${noindex ? '\n  <meta name="robots" content="noindex">' : ''}
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="manifest" href="/manifest.json">
  <link rel="canonical" href="${canonicalUrl}">
  <link rel="stylesheet" href="${CSS_PATH}">
  <script type="application/ld+json">${schemaScript}</script>
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/">
        <span class="brand-badge">GPM</span>
        <span>${SITE_NAME}</span>
      </a>
      <nav class="nav-links" aria-label="Primary Navigation">
        <a href="/#gpm-scenarios">Fixture GPM</a>
        <a href="/#us-states">50-State ΔT</a>
        <a href="/#electric-panel">Electric &amp; Panels</a>
        <a href="/#gas-sizing">Gas BTU &amp; Pipes</a>
      </nav>
      <search class="search-bar">
        <input id="quick-jump" type="search" list="gpm-pages-list" placeholder="Jump to 2 Showers, Texas, 27kW, Navien..." aria-label="Search tankless water heater sizing pages">
        <datalist id="gpm-pages-list"></datalist>
      </search>
      <button id="btn-open-binder" class="binder-btn" type="button" aria-label="Open saved sizing binder">📌 Binder (<span id="binder-count">0</span>)</button>
      <button id="theme-toggle" class="theme-btn" type="button" aria-label="Toggle color theme">🌙 Dark</button>
    </div>
  </header>

  <div class="container">
    <div class="ad-slot ad-leaderboard" data-ad-slot="top-leaderboard" aria-hidden="true"></div>
    <div class="layout-grid">
      <main>
        <nav class="breadcrumb" aria-label="Breadcrumb">${bcHtml}</nav>
        <h1>${escapeHtml(h1)}</h1>
        <div class="eeat-stamp">
          <span>✓ <strong>IPC / NFPA 54 / NEC 220 Verified</strong></span>
          <span>•</span>
          <time datetime="${TODAY}">Updated Dec 2026</time>
          <span>•</span>
          <a href="/about/">Thermal &amp; GPM Methodology →</a>
        </div>
        ${mainHtml}
        <section class="sister-widget deferred-section" aria-label="Sister Engineering Calculators">
          <h3 style="margin:0;font-size:0.98rem">🔗 Complete Your Home Mechanical Upgrade — Sister Engineering Calculators</h3>
          <div class="sister-grid">
            <a class="sister-card" href="https://wiresizematrix.com" rel="noopener"><strong>⚡ WireSizeMatrix.com</strong>Verify exact copper AWG, conduit fill &amp; 240V breaker sizing for electric tankless or subpanels →</a>
            <a class="sister-card" href="https://minisplitbtumatrix.com" rel="noopener"><strong>❄️ MiniSplitBTUMatrix.com</strong>Pairing your water heater retrofit with a heat-pump mini-split? Size exact BTU &amp; SEER2 loads →</a>
            <a class="sister-card" href="https://wattsurgematrix.com" rel="noopener"><strong>🔋 WattSurgeMatrix.com</strong>Sizing a backup generator or inverter battery for gas tankless ignition &amp; freeze protection? →</a>
            <a class="sister-card" href="https://slabyardmatrix.com" rel="noopener"><strong>🧱 SlabYardMatrix.com</strong>Pouring an outdoor mechanical pad, propane tank slab, or utility room concrete base? →</a>
          </div>
        </section>
      </main>
      <aside class="sidebar-col">
        <div class="ad-slot ad-sidebar" data-ad-slot="sidebar-skyscraper" aria-hidden="true"></div>
        <div class="card">
          <h3 style="margin-top:0;font-size:1rem">High-Demand Sizing Shortcuts</h3>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${sidebarLinks.map(l => `<a class="link-chip" href="${l.url}">${escapeHtml(l.label)}</a>`).join('')}
          </div>
        </div>
      </aside>
    </div>
  </div>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-links">
        <a href="/">Home</a>
        <a href="/about/">Thermal Methodology</a>
        <a href="/privacy-policy/">Privacy Policy</a>
        <a href="/terms/">Terms of Use</a>
        <a href="/contact/">Contact</a>
        <a href="/sitemap.xml">XML Sitemap</a>
      </div>
      <p>&copy; 2026 ${SITE_NAME}. Thermal flow equations apply standard water heating constants (BTU/hr = GPM × 500 × ΔT ÷ efficiency; Electric kW = GPM × ΔT ÷ 6.83), USGS groundwater inlet temperatures, NFPA 54 gas pipe drop tables, and NEC Article 220 residential service limits. Verify final equipment specs with a licensed plumber or master electrician.</p>
    </div>
  </footer>

  <div class="binder-backdrop" id="binder-backdrop"></div>
  <aside class="binder-drawer" id="project-binder-drawer" aria-label="Saved Tankless Sizing Binder">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid var(--brand);padding-bottom:10px;margin-bottom:12px">
      <strong class="mono">📌 Saved Sizing Binder</strong>
      <button id="btn-close-binder" class="theme-btn" type="button">✕ Close</button>
    </div>
    <p style="font-size:0.82rem;color:var(--text-muted);margin-top:0">Saved locally in your browser so you can compare GPM flow, gas BTU pipe sizing, and electrical panel loads with your contractor.</p>
    <div id="binder-items-list"></div>
  </aside>

  <script src="${JS_PATH}" defer></script>
</body>
</html>`;
}

const defaultSidebar = [
  { label: '2 Showers + Dishwasher (Cold 42°F)', url: '/gpm/2-showers-dishwasher-cold-climate-tankless-sizing/' },
  { label: '3 Showers Simultaneously (Cold 42°F)', url: '/gpm/3-showers-cold-climate-tankless-sizing/' },
  { label: '27kW Tankless on 150A Panel (Trap!)', url: '/electric-tankless/27kw-tankless-on-150a-service-panel/' },
  { label: '36kW Tankless on 200A Panel (Trap!)', url: '/electric-tankless/36kw-tankless-on-200a-service-panel/' },
  { label: '65-Gal 240V 30A Hybrid HPWH Saver', url: '/electric-tankless/65-gallon-hybrid-heat-pump-240v-30a-standard/' },
  { label: 'Navien NPE-240A2 vs Rinnai RU199iN', url: '/gas-tankless/navien-npe-240a2-vs-rinnai-ru199in/' },
  { label: '3/4" Black Iron Pipe for 199k BTU', url: '/gas-tankless/three-quarter-inch-black-iron-pipe-for-199k-btu-tankless/' },
  { label: 'Texas Winter Groundwater & GPM', url: '/states/texas-tankless-water-heater-sizing/' },
  { label: 'Minnesota 40°F Winter GPM Collapse', url: '/states/minnesota-tankless-water-heater-sizing/' }
];

// =========================================================================
// 1. HOMEPAGE (/) — Links ALL 60 gpm + 50 states + 66 electric + 60 gas (0 orphans!)
// =========================================================================
{
  const homeTitle = 'TanklessGPMMatrix — Tankless Water Heater GPM, Winter ΔT, Gas BTU & Electric Panel Sizing Calculator';
  const homeH1 = 'Tankless Water Heater GPM, Winter ΔT, Gas BTU & NEC Breaker Matrix';
  const homeDesc = 'Free 241-page tankless water heater engineering matrix: simultaneous fixture GPM stacker, 50-state winter groundwater ΔT derating, 120k–199k BTU gas pipe charts, and 8kW–36kW electric panel trap audits.';
  const homeFaqs = [
    {
      q: 'Why does a tankless water heater deliver much less GPM in winter than the box advertises?',
      a: 'Manufacturers often advertise "11 GPM" at a mild 35°F–45°F temperature rise. In northern winters, incoming groundwater drops to 40°F–44°F (requiring a 76°F–80°F rise to reach 120°F), cutting real output of a 199,000 BTU condensing gas unit to 4.8–5.0 GPM and a 27kW electric unit to just 2.3 GPM.'
    },
    {
      q: 'What is the electric tankless panel trap on 100A, 150A, and 200A homes?',
      a: 'Whole-house electric tankless heaters demand massive instantaneous power: 27kW requires 3× 40A breakers (120A total, 113A draw) and 36kW requires 4× 40A breakers (160A total, 150A draw). That fails 100A and 150A panels outright and often forces a $3,500–$6,000 service upgrade on 200A all-electric homes—whereas a 240V 30A Hybrid Heat-Pump tank uses just 1× 30A breaker.'
    },
    {
      q: 'Can I reuse my old 40-gallon tank water heater 1/2-inch gas line for a 199,000 BTU tankless?',
      a: 'Usually no—a 40-gallon tank only draws 40,000 BTU/hr, while a 199,000 BTU tankless needs 5× that volume (199 CFH). Under NFPA 54 tables, 1/2" black iron maxes out around 118k BTU at 20 ft; upgrade to 3/4" (≤30 ft) or 1" black iron, unless using a negative-pressure valve unit like Navien NPE-A2 on a short ≤24 ft run.'
    }
  ];

  const mainHtml = `
    <div class="snippet-box">
      <h2>How do you size a tankless water heater accurately?</h2>
      <p>Add the simultaneous flow rate (GPM) of every fixture running at once (2.0 GPM per shower, 1.5 GPM per dishwasher/kitchen sink), subtract your state’s winter groundwater temperature from 120°F to get ΔT, then calculate Gas BTU = GPM × 500 × ΔT ÷ 0.96 or Electric kW = GPM × ΔT ÷ 6.83.</p>
    </div>

    ${renderCalculator({ defaultInlet: 45, defaultFixtures: ['sh1', 'sh2', 'dw'], defaultPanel: 200 })}

    ${renderActionAndBom({ mode: 'gas', unitLabel: '199,000 BTU Condensing Tankless (0.96 UEF)', unitPrice: 1595 })}

    <section class="card" id="gpm-scenarios">
      <h2 style="margin-top:0">🚿 60 Simultaneous Fixture GPM Scenarios (Cold 42°F / Moderate 55°F / Warm 68°F)</h2>
      <p style="font-size:0.88rem;color:var(--text-muted)">Every multi-fixture combination calculated across all three North American groundwater temperature bands.</p>
      <div class="dir-grid">
        ${gpmPages.map(p => `<a class="link-chip" href="/gpm/${p.slug}/">${escapeHtml(p.scenarioName)} — ${escapeHtml(p.shortZone)}<small>${p.gpm.toFixed(1)} GPM • ${(p.btuCond / 1000).toFixed(0)}k BTU Gas / ${p.kwReq} kW Elec</small></a>`).join('')}
      </div>
    </section>

    <section class="card deferred-section" id="us-states">
      <h2 style="margin-top:0">🗺️ All 50 US States Winter Groundwater Temperature &amp; GPM Derating</h2>
      <p style="font-size:0.88rem;color:var(--text-muted)">Real USGS winter inlet water temperatures, ΔT to 120°F, 199k BTU gas vs 27kW/36kW electric winter output, and freeze-protection rules.</p>
      <div class="dir-grid">
        ${statePages.map(s => `<a class="link-chip" href="/states/${s.slug}/">${escapeHtml(s.name)} (${s.abbr}) — ${s.winterF}°F Water<small>ΔT ${s.deltaT}°F • 199k Gas: ${s.gas199CondGpm} GPM • 27kW: ${s.elec27Gpm} GPM</small></a>`).join('')}
      </div>
    </section>

    <section class="card deferred-section" id="electric-panel">
      <h2 style="margin-top:0">⚡ 66 Electric Tankless (8kW–36kW), Panel Trap Audits &amp; Hybrid HPWH Guides</h2>
      <p style="font-size:0.88rem;color:var(--text-muted)">Exact NEC breaker counts (3× 40A = 120A, 4× 40A = 160A), copper AWG wire sizes, 100A/150A/200A panel trap verdicts, and 30A hybrid heat-pump water heaters.</p>
      <div class="dir-grid">
        ${electricPages.map(e => `<a class="link-chip" href="/electric-tankless/${e.slug}/">${escapeHtml(e.shortLabel)}<small>${escapeHtml(e.category)} • ${escapeHtml(e.wire)} • Min ${escapeHtml(e.minPanel)}</small></a>`).join('')}
      </div>
    </section>

    <section class="card deferred-section" id="gas-sizing">
      <h2 style="margin-top:0">🔥 60 Gas Tankless BTU, Pipe Sizing (1/2"–1"), Venting &amp; Brand Comparisons</h2>
      <p style="font-size:0.88rem;color:var(--text-muted)">120k–199k BTU natural gas &amp; propane charts, NFPA 54 black iron vs CSST pipe capacities, Category III vs IV PVC venting, and Navien/Rinnai/Rheem/Takagi specs.</p>
      <div class="dir-grid">
        ${gasPages.map(g => `<a class="link-chip" href="/gas-tankless/${g.slug}/">${escapeHtml(g.shortLabel)}<small>${escapeHtml(g.category)} • ${g.gpm42}–${g.gpm68} GPM</small></a>`).join('')}
      </div>
    </section>

    ${renderFaqSection(homeFaqs)}
  `;

  const html = renderLayout({
    title: homeTitle,
    h1: homeH1,
    description: homeDesc,
    canonicalPath: '/',
    breadcrumbs: [{ name: 'Home', url: '/' }],
    jsonLdGraph: [
      buildWebAppSchema('/', SITE_NAME, homeDesc),
      buildDatasetSchema('TanklessGPMMatrix Complete Plumbing, Thermal & NEC Sizing Dataset', homeDesc, '/'),
      buildBreadcrumbSchema([{ name: 'Home', url: '/' }]),
      buildFaqSchema(homeFaqs)
    ],
    mainHtml,
    sidebarLinks: defaultSidebar
  });
  writePage('index.html', html);
}

// =========================================================================
// 2. 60 /gpm/<slug>/ PAGES
// =========================================================================
for (const p of gpmPages) {
  const canonicalPath = `/gpm/${p.slug}/`;
  const siblingsSameScenario = gpmPages.filter(x => x.scenarioKey === p.scenarioKey && x.slug !== p.slug);
  const relatedGpm = gpmPages.filter(x => x.zoneKey === p.zoneKey && x.slug !== p.slug).slice(0, 6);
  const matchingStates = statePages.filter(s => Math.abs(s.winterF - p.inletF) <= 6).slice(0, 5);

  const defaultFix = p.gpm <= 2.5 ? ['sh1'] : p.gpm <= 4.5 ? ['sh1', 'sh2'] : p.gpm <= 6.5 ? ['sh1', 'sh2', 'wash'] : ['sh1', 'sh2', 'sh3', 'dw'];
  const gasRowData = [
    ['120,000 BTU Condensing (0.96 UEF)', 120000, 0.96],
    ['150,000 BTU Condensing (0.96 UEF)', 150000, 0.96],
    ['160,000 BTU Condensing (0.96 UEF)', 160000, 0.96],
    ['180,000 BTU Condensing (0.96 UEF)', 180000, 0.96],
    ['199,000 BTU Non-Condensing (0.82 UEF)', 199000, 0.82],
    ['199,000 BTU Condensing (0.96 UEF)', 199000, 0.96],
    ['Dual Cascaded 199k BTU (398k Total)', 398000, 0.96]
  ];
  const elecRowData = [
    ['18 kW Electric (2× 40A = 80A)', 18, '150A'],
    ['24 kW Electric (3× 40A = 120A)', 24, '200A'],
    ['27 kW Electric (3× 40A = 120A)', 27, '200A'],
    ['36 kW Electric (4× 40A = 160A)', 36, '200A–320A']
  ];

  const mainHtml = `
    <div class="snippet-box">
      <h2>${escapeHtml(p.snippetQuestion)}</h2>
      <p>${escapeHtml(p.snippetAnswer)}</p>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box"><div class="kpi-label">Simultaneous Demand</div><div class="kpi-val brand">${p.gpm.toFixed(1)} GPM</div></div>
      <div class="kpi-box"><div class="kpi-label">Temp Rise (ΔT)</div><div class="kpi-val hot">${p.deltaT}°F (${p.inletF}°→120°F)</div></div>
      <div class="kpi-box"><div class="kpi-label">Condensing Gas BTU</div><div class="kpi-val">${p.btuCond.toLocaleString()} BTU</div></div>
      <div class="kpi-box"><div class="kpi-label">Electric Tankless kW</div><div class="kpi-val">${p.kwReq} kW</div></div>
      <div class="kpi-box"><div class="kpi-label">NEC Breaker Array</div><div class="kpi-val" style="font-size:0.95rem">${escapeHtml(p.elecRec.breakers)}</div></div>
      <div class="kpi-box"><div class="kpi-label">Min Service Panel</div><div class="kpi-val" style="font-size:0.95rem">${escapeHtml(p.elecRec.minPanel)}</div></div>
    </div>

    <section class="card">
      <h2 style="margin-top:0">Fixture Stack &amp; Thermal Formula Breakdown</h2>
      <p><strong>Scenario Context:</strong> ${escapeHtml(p.context)} Typical geography: ${escapeHtml(p.region)}.</p>
      <ul>
        ${p.fixtures.map(fx => `<li>${escapeHtml(fx)}</li>`).join('')}
      </ul>
      <p class="mono" style="font-size:0.84rem;background:var(--surface-alt);padding:10px;border-radius:6px">
        Condensing Gas BTU/hr = ${p.gpm.toFixed(1)} GPM × 500 × ${p.deltaT}°F ÷ 0.96 = <strong>${p.btuCond.toLocaleString()} BTU/hr</strong><br>
        Non-Condensing Gas BTU/hr = ${p.gpm.toFixed(1)} GPM × 500 × ${p.deltaT}°F ÷ 0.82 = <strong>${p.btuNonCond.toLocaleString()} BTU/hr</strong><br>
        Electric Input kW = ${p.gpm.toFixed(1)} GPM × ${p.deltaT}°F ÷ 6.83 = <strong>${p.kwReq} kW</strong> → Recommended: <strong>${escapeHtml(p.gasRec.label)}</strong>
      </p>
      <div class="verdict-banner ${p.singleElecPasses ? 'ok' : 'warn'}">
        <strong>Electric Panel Verdict:</strong> ${escapeHtml(p.elecRec.verdict)}. Gas Pipe Sizing: ${escapeHtml(p.gasRec.pipe)}.
      </div>
    </section>

    <section class="card">
      <h2 style="margin-top:0">Pass / Fail Tankless Capacity Table at ${p.inletF}°F Inlet Water (ΔT ${p.deltaT}°F)</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th data-sort="text">Tankless Class</th><th data-sort="num">Max GPM @ ${p.inletF}°F</th><th data-sort="num">Reserve / Deficit</th><th data-sort="text">Verdict for ${p.gpm.toFixed(1)} GPM</th></tr></thead>
          <tbody>
            ${gasRowData.map(([lbl, btu, eff]) => {
              const out = Math.round(((btu * eff) / (500 * p.deltaT)) * 100) / 100;
              const diff = Math.round((out - p.gpm) * 100) / 100;
              const ok = diff >= 0;
              return `<tr><td>${escapeHtml(lbl)}</td><td class="mono">${out.toFixed(2)} GPM</td><td class="mono">${diff >= 0 ? '+' : ''}${diff.toFixed(2)} GPM</td><td><span class="badge ${ok ? 'badge-ok' : 'badge-hot'}">${ok ? 'PASS' : 'UNDERSIZED'}</span></td></tr>`;
            }).join('')}
            ${elecRowData.map(([lbl, kw, pan]) => {
              const out = Math.round(((kw * 6.83) / p.deltaT) * 100) / 100;
              const diff = Math.round((out - p.gpm) * 100) / 100;
              const ok = diff >= 0;
              return `<tr><td>${escapeHtml(lbl)} (Min ${pan})</td><td class="mono">${out.toFixed(2)} GPM</td><td class="mono">${diff >= 0 ? '+' : ''}${diff.toFixed(2)} GPM</td><td><span class="badge ${ok ? 'badge-ok' : 'badge-hot'}">${ok ? 'PASS (Check Panel)' : 'UNDERSIZED'}</span></td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>

    ${renderCalculator({ defaultInlet: p.inletF, defaultFixtures: defaultFix, defaultPanel: 200, heading: `Customize ${p.scenarioName} (${p.shortZone}) Sizing` })}

    ${renderActionAndBom({ mode: 'gas', unitLabel: p.gasRec.label, unitPrice: p.gasRec.btu > 200000 ? 3100 : p.gasRec.btu >= 199000 ? 1595 : 1295, lineLabel: `${p.gasRec.pipe} + 2" Schedule 40 PVC Vent Kit` })}

    <section class="card deferred-section">
      <h2 style="margin-top:0">Compare Other Groundwater Zones &amp; Related Scenarios</h2>
      <div class="dir-grid">
        ${siblingsSameScenario.map(x => `<a class="link-chip" href="/gpm/${x.slug}/">${escapeHtml(x.shortLabel)}<small>${(x.btuCond / 1000).toFixed(0)}k BTU Gas / ${x.kwReq} kW Elec</small></a>`).join('')}
        ${relatedGpm.map(x => `<a class="link-chip" href="/gpm/${x.slug}/">${escapeHtml(x.shortLabel)}<small>${x.gpm.toFixed(1)} GPM • ${(x.btuCond / 1000).toFixed(0)}k BTU</small></a>`).join('')}
        ${matchingStates.map(s => `<a class="link-chip" href="/states/${s.slug}/">${escapeHtml(s.name)} Winter Water (${s.winterF}°F)<small>199k Gas: ${s.gas199CondGpm} GPM</small></a>`).join('')}
      </div>
    </section>

    ${renderFaqSection(p.faqs)}
  `;

  const breadcrumbs = [
    { name: 'Home', url: '/' },
    { name: 'Fixture GPM', url: '/#gpm-scenarios' },
    { name: `${p.scenarioName} (${p.shortZone})`, url: canonicalPath }
  ];

  writePage(`gpm/${p.slug}/index.html`, renderLayout({
    title: p.title,
    h1: p.h1,
    description: p.metaDescription,
    canonicalPath,
    breadcrumbs,
    jsonLdGraph: [
      buildWebAppSchema(canonicalPath, p.h1, p.metaDescription),
      buildDatasetSchema(`${p.h1} Thermal Dataset`, p.metaDescription, canonicalPath),
      buildBreadcrumbSchema(breadcrumbs),
      buildFaqSchema(p.faqs)
    ],
    mainHtml,
    sidebarLinks: [
      ...siblingsSameScenario.map(x => ({ label: x.shortLabel, url: `/gpm/${x.slug}/` })),
      ...defaultSidebar.slice(0, 6)
    ]
  }));
}

// =========================================================================
// 3. 50 /states/<slug>/ PAGES
// =========================================================================
for (const s of statePages) {
  const canonicalPath = `/states/${s.slug}/`;
  const nearStates = statePages.filter(x => x.slug !== s.slug && Math.abs(x.winterF - s.winterF) <= 3).slice(0, 8);
  const summerDt = Math.max(30, 120 - s.summerF);
  const gas199Summer = Math.round(((199000 * 0.96) / (500 * summerDt)) * 100) / 100;
  const elec36Summer = Math.round(((36 * 6.83) / summerDt) * 100) / 100;
  const elec27Summer = Math.round(((27 * 6.83) / summerDt) * 100) / 100;

  const mainHtml = `
    <div class="snippet-box">
      <h2>${escapeHtml(s.snippetQuestion)}</h2>
      <p>${escapeHtml(s.snippetAnswer)}</p>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box"><div class="kpi-label">Winter Groundwater</div><div class="kpi-val brand">${s.winterF}°F</div></div>
      <div class="kpi-box"><div class="kpi-label">Winter ΔT to 120°F</div><div class="kpi-val hot">${s.deltaT}°F Rise</div></div>
      <div class="kpi-box"><div class="kpi-label">199k Gas (Condensing)</div><div class="kpi-val ok">${s.gas199CondGpm} GPM</div></div>
      <div class="kpi-box"><div class="kpi-label">36kW Electric (160A)</div><div class="kpi-val">${s.elec36Gpm} GPM</div></div>
      <div class="kpi-box"><div class="kpi-label">27kW Electric (120A)</div><div class="kpi-val">${s.elec27Gpm} GPM</div></div>
      <div class="kpi-box"><div class="kpi-label">Climate Band</div><div class="kpi-val" style="font-size:0.9rem">${escapeHtml(s.climateBand)}</div></div>
    </div>

    <section class="card">
      <h2 style="margin-top:0">${escapeHtml(s.name)} Winter vs Summer Tankless GPM Derating Chart</h2>
      <p><strong>Electric Viability in ${escapeHtml(s.name)}:</strong> ${escapeHtml(s.elecViable)}. <strong>Freeze-Protection &amp; Code Notes:</strong> ${escapeHtml(s.freezeNotes)}</p>
      <div class="table-wrap">
        <table>
          <thead><tr><th data-sort="text">Tankless Unit Class</th><th data-sort="num">Winter GPM (${s.winterF}°F / ΔT ${s.deltaT}°F)</th><th data-sort="num">Summer GPM (${s.summerF}°F / ΔT ${summerDt}°F)</th><th data-sort="num">Winter 2.0 GPM Showers</th><th data-sort="text">Supply / Panel Req</th></tr></thead>
          <tbody>
            <tr><td>199,000 BTU Condensing Gas (0.96 UEF)</td><td class="mono"><strong>${s.gas199CondGpm} GPM</strong></td><td class="mono">${gas199Summer} GPM</td><td class="mono">${s.gasShowers} showers</td><td>3/4"–1" Gas + 2" PVC</td></tr>
            <tr><td>199,000 BTU Non-Condensing Gas (0.82 UEF)</td><td class="mono">${s.gas199NonCondGpm} GPM</td><td class="mono">${Math.round(((199000 * 0.82) / (500 * summerDt)) * 100) / 100} GPM</td><td class="mono">${Math.round((s.gas199NonCondGpm / 2) * 10) / 10} showers</td><td>3/4"–1" Gas + Cat III SS</td></tr>
            <tr><td>160,000 BTU Condensing Gas (0.96 UEF)</td><td class="mono">${s.gas160CondGpm} GPM</td><td class="mono">${Math.round(((160000 * 0.96) / (500 * summerDt)) * 100) / 100} GPM</td><td class="mono">${Math.round((s.gas160CondGpm / 2) * 10) / 10} showers</td><td>3/4" Gas + 2" PVC</td></tr>
            <tr><td>36 kW Electric Tankless (150A)</td><td class="mono">${s.elec36Gpm} GPM</td><td class="mono">${elec36Summer} GPM</td><td class="mono">${s.elec36Showers} showers</td><td>4× 40A (160A) • 200A–320A</td></tr>
            <tr><td>27 kW Electric Tankless (113A)</td><td class="mono">${s.elec27Gpm} GPM</td><td class="mono">${elec27Summer} GPM</td><td class="mono">${s.elec27Showers} showers</td><td>3× 40A (120A) • 200A Min</td></tr>
            <tr><td>18 kW Electric Tankless (75A)</td><td class="mono">${s.elec18Gpm} GPM</td><td class="mono">${Math.round(((18 * 6.83) / summerDt) * 100) / 100} GPM</td><td class="mono">${Math.round((s.elec18Gpm / 2) * 10) / 10} showers</td><td>2× 40A (80A) • 150A Min</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    ${renderCalculator({ defaultInlet: s.winterF, defaultFixtures: ['sh1', 'sh2'], defaultPanel: 200, heading: `${s.name} (${s.winterF}°F Inlet) Live Tankless Sizing Calculator` })}

    ${renderActionAndBom({ mode: 'gas', unitLabel: `199,000 BTU Condensing Tankless (${s.name} Winter-Rated)`, unitPrice: 1595, extraLabel: s.winterF <= 48 ? 'Indoor Condensate Neutralizer + Check Valve Freeze Kit' : 'Scale-Inhibitor Pre-Filter + Isolation Flush Valves' })}

    <section class="card deferred-section">
      <h2 style="margin-top:0">Neighboring Groundwater Climates &amp; Relevant Sizing Guides</h2>
      <div class="dir-grid">
        ${nearStates.map(x => `<a class="link-chip" href="/states/${x.slug}/">${escapeHtml(x.name)} (${x.abbr}) — ${x.winterF}°F<small>199k Gas: ${x.gas199CondGpm} GPM • 27kW: ${x.elec27Gpm} GPM</small></a>`).join('')}
      </div>
    </section>

    ${renderFaqSection(s.faqs)}
  `;

  const breadcrumbs = [
    { name: 'Home', url: '/' },
    { name: '50-State ΔT Matrix', url: '/#us-states' },
    { name: `${s.name} (${s.abbr})`, url: canonicalPath }
  ];

  writePage(`states/${s.slug}/index.html`, renderLayout({
    title: s.title,
    h1: s.h1,
    description: s.metaDescription,
    canonicalPath,
    breadcrumbs,
    jsonLdGraph: [
      buildWebAppSchema(canonicalPath, s.h1, s.metaDescription),
      buildDatasetSchema(`${s.name} Winter Groundwater & Tankless Derating Dataset`, s.metaDescription, canonicalPath),
      buildBreadcrumbSchema(breadcrumbs),
      buildFaqSchema(s.faqs)
    ],
    mainHtml,
    sidebarLinks: [
      ...nearStates.slice(0, 4).map(x => ({ label: `${x.name} (${x.winterF}°F Winter)`, url: `/states/${x.slug}/` })),
      ...defaultSidebar.slice(0, 5)
    ]
  }));
}

// =========================================================================
// 4. 66 /electric-tankless/<slug>/ PAGES
// =========================================================================
for (const e of electricPages) {
  const canonicalPath = `/electric-tankless/${e.slug}/`;
  const relatedElec = electricPages.filter(x => x.slug !== e.slug && (x.category === e.category || Math.abs(x.kw - e.kw) <= 6)).slice(0, 8);
  const isHpwh = e.category === 'Hybrid Heat-Pump Alternative';
  const isTrap = e.verdict.includes('FAIL') || e.verdict.includes('Trap') || e.verdict.includes('TRAP');

  const panelRows = [100, 150, 200, 320].map(pAmp => {
    const pct = Math.round((e.amps / pAmp) * 100);
    const ok = isHpwh ? true : (pAmp === 100 ? e.amps <= 46 : pAmp === 150 ? e.amps <= 75 : pAmp === 200 ? e.amps <= 121 : true);
    return `<tr><td class="mono">${pAmp}A Service Panel</td><td class="mono">${e.amps}A (${pct}% of Main)</td><td class="mono">${Math.max(0, pAmp - e.amps)}A Left for Home</td><td><span class="badge ${ok ? 'badge-ok' : 'badge-hot'}">${ok ? 'PASS (Verify NEC 220)' : 'FAIL — Panel Trap'}</span></td></tr>`;
  }).join('');

  const mainHtml = `
    <div class="snippet-box">
      <h2>${escapeHtml(e.snippetQuestion)}</h2>
      <p>${escapeHtml(e.snippetAnswer)}</p>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box"><div class="kpi-label">Rated Power</div><div class="kpi-val brand">${e.kw} kW</div></div>
      <div class="kpi-box"><div class="kpi-label">Max Amp Draw</div><div class="kpi-val hot">${e.amps} Amps</div></div>
      <div class="kpi-box"><div class="kpi-label">NEC Breaker Array</div><div class="kpi-val" style="font-size:0.95rem">${escapeHtml(e.breakers)}</div></div>
      <div class="kpi-box"><div class="kpi-label">Copper Wire Gauge</div><div class="kpi-val" style="font-size:0.95rem">${escapeHtml(e.wire)}</div></div>
      <div class="kpi-box"><div class="kpi-label">Min Service Panel</div><div class="kpi-val" style="font-size:0.9rem">${escapeHtml(e.minPanel)}</div></div>
      <div class="kpi-box"><div class="kpi-label">GPM Range (42°–68°F)</div><div class="kpi-val">${e.gpm42}–${e.gpm68} GPM</div></div>
    </div>

    <div class="verdict-banner ${isTrap ? 'warn' : 'ok'}">
      <strong>NEC Service Panel Verdict:</strong> ${escapeHtml(e.verdict)}
    </div>

    <section class="card" style="margin-top:16px">
      <h2 style="margin-top:0">Electrical Service Panel Compatibility &amp; Real-World GPM</h2>
      <p><strong>Application Engineering Notes:</strong> ${escapeHtml(e.useCase)}</p>
      <div class="table-wrap">
        <table>
          <thead><tr><th data-sort="num">Main Service Panel</th><th data-sort="num">Heater Load (% of Main)</th><th data-sort="num">Remaining Capacity</th><th data-sort="text">NEC 220 Verdict</th></tr></thead>
          <tbody>${panelRows}</tbody>
        </table>
      </div>
      <h3>Groundwater Temperature Output Breakdown (120°F Target)</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Climate Zone</th><th>Inlet Water</th><th>Temp Rise (ΔT)</th><th>Output Flow</th><th>2.0 GPM Showers</th></tr></thead>
          <tbody>
            <tr><td>Cold Northern Winter (MN, MI, NY, ME)</td><td class="mono">42°F</td><td class="mono">78°F</td><td class="mono">${e.gpm42} GPM</td><td class="mono">${Math.round((e.gpm42 / 2) * 10) / 10}</td></tr>
            <tr><td>Moderate Mid-Latitude (VA, WA, TN, PA)</td><td class="mono">55°F</td><td class="mono">65°F</td><td class="mono">${e.gpm55} GPM</td><td class="mono">${Math.round((e.gpm55 / 2) * 10) / 10}</td></tr>
            <tr><td>Warm Sunbelt / Gulf (FL, TX, AZ, HI)</td><td class="mono">68°F</td><td class="mono">52°F</td><td class="mono">${e.gpm68} GPM</td><td class="mono">${Math.round((e.gpm68 / 2) * 10) / 10}</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    ${renderCalculator({ defaultInlet: 55, defaultFixtures: e.kw >= 27 ? ['sh1', 'sh2'] : ['sh1', 'bsink'], defaultPanel: e.slug.includes('100a') ? 100 : e.slug.includes('150a') ? 150 : 200, heading: `Test ${e.shortLabel} Against Your Panel & Fixtures` })}

    ${renderActionAndBom({ mode: 'electric', unitLabel: e.shortLabel, unitPrice: isHpwh ? 1850 : (e.kw >= 27 ? 680 : e.kw >= 18 ? 495 : 295), accessoryLabel: `NEC Breakers: ${e.breakers}`, lineLabel: `Copper Conductors: ${e.wire} + 3/4" Isolation Valves`, extraLabel: 'Thermal Expansion Tank + Surge / Disconnect Kit' })}

    <section class="card deferred-section">
      <h2 style="margin-top:0">Related Electric Tankless, Panel Traps &amp; Hybrid HPWH Guides</h2>
      <div class="dir-grid">
        ${relatedElec.map(x => `<a class="link-chip" href="/electric-tankless/${x.slug}/">${escapeHtml(x.shortLabel)}<small>${escapeHtml(x.wire)} • ${escapeHtml(x.minPanel)}</small></a>`).join('')}
      </div>
    </section>

    ${renderFaqSection(e.faqs)}
  `;

  const breadcrumbs = [
    { name: 'Home', url: '/' },
    { name: 'Electric & Hybrid Panels', url: '/#electric-panel' },
    { name: e.shortLabel, url: canonicalPath }
  ];

  writePage(`electric-tankless/${e.slug}/index.html`, renderLayout({
    title: e.title,
    h1: e.h1,
    description: e.metaDescription,
    canonicalPath,
    breadcrumbs,
    jsonLdGraph: [
      buildWebAppSchema(canonicalPath, e.h1, e.metaDescription),
      buildDatasetSchema(`${e.shortLabel} NEC Electrical & GPM Dataset`, e.metaDescription, canonicalPath),
      buildBreadcrumbSchema(breadcrumbs),
      buildFaqSchema(e.faqs)
    ],
    mainHtml,
    sidebarLinks: [
      ...relatedElec.slice(0, 4).map(x => ({ label: x.shortLabel, url: `/electric-tankless/${x.slug}/` })),
      ...defaultSidebar.slice(0, 5)
    ]
  }));
}

// =========================================================================
// 5. 60 /gas-tankless/<slug>/ PAGES
// =========================================================================
for (const g of gasPages) {
  const canonicalPath = `/gas-tankless/${g.slug}/`;
  const relatedGas = gasPages.filter(x => x.slug !== g.slug && (x.category === g.category || x.btu === g.btu)).slice(0, 8);

  const mainHtml = `
    <div class="snippet-box">
      <h2>${escapeHtml(g.snippetQuestion)}</h2>
      <p>${escapeHtml(g.snippetAnswer)}</p>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box"><div class="kpi-label">Input Rating</div><div class="kpi-val hot">${g.btu.toLocaleString()} BTU</div></div>
      <div class="kpi-box"><div class="kpi-label">Fuel Demand</div><div class="kpi-val brand">${escapeHtml(g.cfhDisplay)}</div></div>
      <div class="kpi-box"><div class="kpi-label">42°F Winter GPM</div><div class="kpi-val">${g.gpm42} GPM</div></div>
      <div class="kpi-box"><div class="kpi-label">55°F Moderate GPM</div><div class="kpi-val">${g.gpm55} GPM</div></div>
      <div class="kpi-box"><div class="kpi-label">68°F Warm GPM</div><div class="kpi-val ok">${g.gpm68} GPM</div></div>
      <div class="kpi-box"><div class="kpi-label">Thermal Class</div><div class="kpi-val" style="font-size:0.86rem">${escapeHtml(g.category)}</div></div>
    </div>

    <section class="card">
      <h2 style="margin-top:0">Gas Supply Pipe, Venting &amp; Engineering Specification</h2>
      <p>${escapeHtml(g.notes)}</p>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Engineering Parameter</th><th>Verified Specification</th></tr></thead>
          <tbody>
            <tr><td>Fuel &amp; Input Rating</td><td class="mono">${escapeHtml(g.fuel)} — ${g.btu.toLocaleString()} BTU/hr (${escapeHtml(g.cfhDisplay)})</td></tr>
            <tr><td>Thermal Efficiency / UEF</td><td>${escapeHtml(g.eff)}</td></tr>
            <tr><td>Gas Pipe Sizing (NFPA 54 / IFGC)</td><td class="mono">${escapeHtml(g.pipeSpec)}</td></tr>
            <tr><td>Exhaust &amp; Intake Venting</td><td>${escapeHtml(g.ventSpec)}</td></tr>
            <tr><td>Real Winter Flow (42°F → 120°F, ΔT 78°F)</td><td class="mono">${g.gpm42} GPM (${Math.round((g.gpm42 / 2) * 10) / 10} standard 2.0 GPM showers)</td></tr>
            <tr><td>Real Warm Flow (68°F → 120°F, ΔT 52°F)</td><td class="mono">${g.gpm68} GPM (${Math.round((g.gpm68 / 2) * 10) / 10} standard 2.0 GPM showers)</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2 style="margin-top:0">NFPA 54 Schedule 40 Black Iron vs CSST Quick Reference (0.5" WC Drop, Natural Gas)</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th data-sort="text">Pipe Size &amp; Material</th><th data-sort="num">10 ft Max CFH</th><th data-sort="num">20 ft Max CFH</th><th data-sort="num">30 ft Max CFH</th><th data-sort="num">50 ft Max CFH</th><th data-sort="num">80 ft Max CFH</th></tr></thead>
          <tbody>
            <tr><td>1/2" Black Iron (Sch 40)</td><td class="mono">172</td><td class="mono">118</td><td class="mono">95</td><td class="mono">73</td><td class="mono">57</td></tr>
            <tr><td>3/4" Black Iron (Sch 40)</td><td class="mono">360</td><td class="mono">247</td><td class="mono">199</td><td class="mono">151</td><td class="mono">118</td></tr>
            <tr><td>1" Black Iron (Sch 40)</td><td class="mono">678</td><td class="mono">466</td><td class="mono">374</td><td class="mono">285</td><td class="mono">222</td></tr>
            <tr><td>1/2" CSST (EHD 18/19)</td><td class="mono">120</td><td class="mono">85</td><td class="mono">69</td><td class="mono">53</td><td class="mono">42</td></tr>
            <tr><td>3/4" CSST (EHD 23/25)</td><td class="mono">255</td><td class="mono">180</td><td class="mono">145</td><td class="mono">112</td><td class="mono">88</td></tr>
            <tr><td>1" CSST (EHD 30/31)</td><td class="mono">550</td><td class="mono">390</td><td class="mono">315</td><td class="mono">240</td><td class="mono">190</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    ${renderCalculator({ defaultInlet: 45, defaultFixtures: g.btu >= 199000 ? ['sh1', 'sh2', 'dw'] : ['sh1', 'sh2'], defaultPanel: 200, heading: `Verify ${g.shortLabel} Against Your Simultaneous Fixtures` })}

    ${renderActionAndBom({ mode: 'gas', unitLabel: g.shortLabel, unitPrice: g.btu > 200000 ? 3200 : g.btu >= 199000 ? 1650 : 1320, lineLabel: `${g.pipeSpec.slice(0, 60)} + Vent Kit`, extraLabel: 'Condensate Neutralizer Tube + Scale Cartridge' })}

    <section class="card deferred-section">
      <h2 style="margin-top:0">Related Gas Tankless BTU, Pipe &amp; Brand Guides</h2>
      <div class="dir-grid">
        ${relatedGas.map(x => `<a class="link-chip" href="/gas-tankless/${x.slug}/">${escapeHtml(x.shortLabel)}<small>${escapeHtml(x.category)} • ${x.gpm42}–${x.gpm68} GPM</small></a>`).join('')}
      </div>
    </section>

    ${renderFaqSection(g.faqs)}
  `;

  const breadcrumbs = [
    { name: 'Home', url: '/' },
    { name: 'Gas Tankless BTU & Pipes', url: '/#gas-sizing' },
    { name: g.shortLabel, url: canonicalPath }
  ];

  writePage(`gas-tankless/${g.slug}/index.html`, renderLayout({
    title: g.title,
    h1: g.h1,
    description: g.metaDescription,
    canonicalPath,
    breadcrumbs,
    jsonLdGraph: [
      buildWebAppSchema(canonicalPath, g.h1, g.metaDescription),
      buildDatasetSchema(`${g.shortLabel} Gas Thermal & Pipe Dataset`, g.metaDescription, canonicalPath),
      buildBreadcrumbSchema(breadcrumbs),
      buildFaqSchema(g.faqs)
    ],
    mainHtml,
    sidebarLinks: [
      ...relatedGas.slice(0, 4).map(x => ({ label: x.shortLabel, url: `/gas-tankless/${x.slug}/` })),
      ...defaultSidebar.slice(0, 5)
    ]
  }));
}

// =========================================================================
// 6. 4 COMPLIANCE PAGES (/about/, /privacy-policy/, /terms/, /contact/)
// =========================================================================
const compliancePages = [
  {
    slug: 'about',
    title: 'About TanklessGPMMatrix — Thermal, GPM, NFPA 54 & NEC 220 Methodology',
    h1: 'About TanklessGPMMatrix & Thermal Engineering Methodology',
    description: 'How TanklessGPMMatrix computes exact simultaneous fixture GPM, winter groundwater ΔT derating, NFPA 54 gas pipe sizing, and NEC Article 220 electric tankless panel loads.',
    snippetQ: 'What engineering formulas power TanklessGPMMatrix?',
    snippetA: 'Every calculation uses fundamental water thermodynamics (BTU/hr = GPM × 500 × ΔT ÷ efficiency; Electric kW = GPM × ΔT ÷ 6.83), USGS winter groundwater temperatures, NFPA 54 Schedule 40/CSST 0.5" WC drop tables, and NEC 220 residential service limits.',
    body: `<section class="card">
      <h2 style="margin-top:0">Core Engineering Standards</h2>
      <ul>
        <li><strong>Water Thermal Constant (500 BTU/hr per GPM·°F):</strong> Derived from 8.34 lb/gal × 60 min/hr × 1.0 BTU/(lb·°F) = 500.4 BTU/(hr·GPM·°F). Condensing gas units apply 0.96 UEF; non-condensing copper units apply 0.82 UEF.</li>
        <li><strong>Electric Instantaneous Conversion (6.83):</strong> 1 kW = 3,412.14 BTU/hr; dividing 3,412.14 by 500.4 yields 6.82–6.83 GPM·°F per kW at ~99% immersion-element efficiency.</li>
        <li><strong>Winter Groundwater Baseline:</strong> Sizing is anchored to worst-case winter inlet water (37°F in Alaska to 74°F in Hawaii) rather than summer averages, preventing cold-shower complaints in January.</li>
        <li><strong>NEC Article 220 &amp; NFPA 54 Alignment:</strong> Multi-element electric breakers (2× 40A, 3× 40A = 120A, 4× 40A = 160A) are audited against 100A, 150A, and 200A residential main panels alongside 30A hybrid heat-pump alternatives.</li>
      </ul>
    </section>`
  },
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy — TanklessGPMMatrix',
    h1: 'TanklessGPMMatrix Privacy Policy',
    description: 'TanklessGPMMatrix privacy policy: zero server-side tracking of your sizing binder, BOM checklist, or fixture calculator inputs—all preferences stay locally in your browser.',
    snippetQ: 'How does TanklessGPMMatrix handle your calculator inputs and saved binder data?',
    snippetA: 'All interactive fixture calculations, saved sizing binder records, theme choices, and install BOM checklists execute 100% client-side in your browser using localStorage. TanklessGPMMatrix does not collect, sell, or store personal home sizing inputs on any backend server.',
    body: `<section class="card">
      <h2 style="margin-top:0">Data &amp; Local Storage Transparency</h2>
      <p>TanklessGPMMatrix is delivered as a static engineering reference site over Cloudflare global edge servers. When you save a tankless calculation to your Sizing Binder or check off BOM items, those items are stored exclusively inside your browser’s <code>localStorage</code> and never transmitted to our servers.</p>
      <p>Standard server access logs (anonymized edge analytics) and optional third-party advertising networks (if enabled via <code>ads.txt</code>) may process standard HTTP headers or cookies according to their respective privacy policies. You can clear all site preferences anytime via your browser settings.</p>
    </section>`
  },
  {
    slug: 'terms',
    title: 'Terms of Use & Engineering Disclaimer — TanklessGPMMatrix',
    h1: 'Terms of Use & Plumbing / Electrical Engineering Disclaimer',
    description: 'Terms of use and professional licensing disclaimer for TanklessGPMMatrix tankless water heater sizing charts, NFPA 54 gas pipe tables, and NEC breaker calculations.',
    snippetQ: 'Can TanklessGPMMatrix tables replace a licensed plumber or electrician inspection?',
    snippetA: 'No. TanklessGPMMatrix provides free educational engineering estimates for pre-project planning and quote verification. Gas piping, Category III/IV exhaust venting, and 240V high-amperage electrical circuits carry life-safety risks and must be verified against local code by licensed professionals.',
    body: `<section class="card">
      <h2 style="margin-top:0">Engineering &amp; Safety Notice</h2>
      <p>All GPM calculations, BTU ratings, pipe sizing tables, and NEC breaker matrices on TanklessGPMMatrix are provided "as is" for informational and planning purposes under CC BY 4.0 dataset licensing. Local Amendments to the IPC, UPC, IFGC, NFPA 54, and National Electrical Code (NEC) supersede generic reference charts.</p>
      <p>Always verify appliance nameplate specifications, manufacturer installation manuals, dynamic gas manifold pressures, combustion air clearances, and formal NEC Article 220 load calculations with a licensed plumbing or electrical contractor prior to purchasing or installing equipment.</p>
    </section>`
  },
  {
    slug: 'contact',
    title: 'Contact TanklessGPMMatrix Engineering Editorial Team',
    h1: 'Contact TanklessGPMMatrix Engineering',
    description: 'Report updated manufacturer UEF ratings, local groundwater temperature data, or code errata to the TanklessGPMMatrix plumbing and electrical engineering team.',
    snippetQ: 'How can contractors or homeowners submit data corrections to TanklessGPMMatrix?',
    snippetA: 'Plumbers, electricians, and mechanical engineers can submit OEM spec-sheet updates, municipal groundwater readings, or NFPA 54 / NEC errata by emailing engineering@tanklessgpmmatrix.com with the exact page URL and reference manual citation.',
    body: `<section class="card">
      <h2 style="margin-top:0">Editorial &amp; Technical Corrections</h2>
      <p>We review every manufacturer specification update (Navien, Rinnai, Rheem, Takagi, Noritz, EcoSmart, Stiebel Eltron) and municipal groundwater dataset submission.</p>
      <ul>
        <li><strong>Technical Errata &amp; Spec Updates:</strong> <code>engineering@tanklessgpmmatrix.com</code></li>
        <li><strong>Code &amp; Licensing Inquiries:</strong> Reference the exact URL path (e.g., <code>/gas-tankless/navien-npe-240a2-gpm-pipe-specs/</code>) and edition year of the applicable manual or code table.</li>
      </ul>
    </section>`
  }
];

for (const c of compliancePages) {
  const canonicalPath = `/${c.slug}/`;
  const breadcrumbs = [{ name: 'Home', url: '/' }, { name: c.h1, url: canonicalPath }];
  const mainHtml = `
    <div class="snippet-box">
      <h2>${escapeHtml(c.snippetQ)}</h2>
      <p>${escapeHtml(c.snippetA)}</p>
    </div>
    ${c.body}
  `;
  writePage(`${c.slug}/index.html`, renderLayout({
    title: c.title,
    h1: c.h1,
    description: c.description,
    canonicalPath,
    breadcrumbs,
    jsonLdGraph: [
      buildWebAppSchema(canonicalPath, c.h1, c.description),
      buildDatasetSchema(`${c.h1} Reference`, c.description, canonicalPath),
      buildBreadcrumbSchema(breadcrumbs)
    ],
    mainHtml,
    sidebarLinks: defaultSidebar
  }));
}

// =========================================================================
// 7. 404.HTML (noindex, excluded from sitemap)
// =========================================================================
{
  const canonicalPath = '/404.html';
  const breadcrumbs = [{ name: 'Home', url: '/' }, { name: '404 Not Found', url: canonicalPath }];
  const mainHtml = `
    <div class="snippet-box">
      <h2>Page not found on TanklessGPMMatrix</h2>
      <p>The tankless water heater sizing page you requested may have moved or the URL has a typo. Use the quick-jump search bar above or jump directly to our core sizing matrices below.</p>
    </div>
    <section class="card">
      <h2 style="margin-top:0">Popular Tankless Sizing Entry Points</h2>
      <div class="dir-grid">
        <a class="link-chip" href="/">🏠 TanklessGPMMatrix Homepage<small>Interactive Fixture Stacker + All 241 Pages</small></a>
        <a class="link-chip" href="/#gpm-scenarios">🚿 60 Simultaneous Fixture GPM Scenarios<small>Cold, Moderate &amp; Warm groundwater zones</small></a>
        <a class="link-chip" href="/#us-states">🗺️ 50-State Winter Groundwater ΔT<small>USGS inlet temps &amp; winter derating</small></a>
        <a class="link-chip" href="/#electric-panel">⚡ 66 Electric Tankless &amp; Panel Traps<small>8kW–36kW breakers &amp; 30A Hybrid HPWH</small></a>
        <a class="link-chip" href="/#gas-sizing">🔥 60 Gas Tankless BTU &amp; Pipe Charts<small>120k–199k BTU, 1/2"–1" pipes &amp; venting</small></a>
      </div>
    </section>
  `;
  writePage('404.html', renderLayout({
    title: '404 Page Not Found — TanklessGPMMatrix',
    h1: '404 — Tankless Sizing Page Not Found',
    description: 'The requested tankless water heater sizing page was not found. Explore our 241 GPM, winter ΔT, gas BTU, and NEC electrical panel guides.',
    canonicalPath,
    breadcrumbs,
    jsonLdGraph: [
      buildWebAppSchema('/', SITE_NAME, 'Tankless Water Heater Sizing Matrix'),
      buildDatasetSchema('TanklessGPMMatrix Dataset', 'Tankless Water Heater Sizing Dataset', '/'),
      buildBreadcrumbSchema(breadcrumbs)
    ],
    mainHtml,
    sidebarLinks: defaultSidebar,
    noindex: true
  }));
}

// =========================================================================
// 8. EDGE & DEPLOYMENT FILES IN dist/
// =========================================================================
// sitemap.xml
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map(u => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml);

// robots.txt
fs.writeFileSync(path.join(DIST_DIR, 'robots.txt'), `User-agent: *
Allow: /
Disallow: /*?*
Sitemap: ${SITE_URL}/sitemap.xml
`);

// ads.txt
fs.writeFileSync(path.join(DIST_DIR, 'ads.txt'), `# Replace pub-0000000000000000 with your Google AdSense Publisher ID
google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0
`);

// favicon.svg
fs.writeFileSync(path.join(DIST_DIR, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="tg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#dc2626"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#tg)"/>
  <path d="M32 11 C23 24 17 31 17 40 a15 15 0 0 0 30 0 C47 31 41 24 32 11 Z" fill="#ffffff" fill-opacity="0.94"/>
  <text x="32" y="45" text-anchor="middle" font-family="monospace" font-size="11" font-weight="800" fill="#0f172a">GPM</text>
</svg>
`);

// manifest.json
fs.writeFileSync(path.join(DIST_DIR, 'manifest.json'), JSON.stringify({
  name: 'TanklessGPMMatrix — Tankless Water Heater GPM, BTU & NEC Panel Matrix',
  short_name: 'TanklessGPM',
  start_url: '/',
  display: 'standalone',
  background_color: '#0b1120',
  theme_color: '#0284c7',
  icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }]
}, null, 2));

// _headers
fs.writeFileSync(path.join(DIST_DIR, '_headers'), `/assets/*
  Cache-Control: public, max-age=31536000, immutable
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
`);

// _redirects
fs.writeFileSync(path.join(DIST_DIR, '_redirects'), `/index.html / 301\n`);

// .assetsignore
fs.writeFileSync(path.join(DIST_DIR, '.assetsignore'), `wrangler.jsonc\nsrc/\n`);

// dist/wrangler.jsonc
fs.writeFileSync(path.join(DIST_DIR, 'wrangler.jsonc'), JSON.stringify({
  name: 'tanklessgpm-matrix',
  compatibility_date: '2025-09-27',
  assets: {
    directory: './',
    html_handling: 'force-trailing-slash',
    not_found_handling: '404-page'
  }
}, null, 2));

// dist/src/build.js fallback
fs.mkdirSync(path.join(DIST_DIR, 'src'), { recursive: true });
fs.writeFileSync(path.join(DIST_DIR, 'src', 'build.js'), `console.log('[TanklessGPMMatrix] Pre-built static dist assets ready for Cloudflare deployment.');\n`);

if (sitemapUrls.length !== 241) {
  throw new Error(`Expected exactly 241 indexed pages in sitemap.xml, got ${sitemapUrls.length}`);
}

console.log(`[TanklessGPMMatrix] Build complete: ${sitemapUrls.length} indexed HTML pages (+ 404.html = ${sitemapUrls.length + 1} HTML files), CSS=${CSS_PATH}, JS=${JS_PATH}, jumpIndex=${jumpIndex.length} entries.`);
