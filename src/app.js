(() => {
  'use strict';

  // 1. Theme Toggle
  const root = document.documentElement;
  const themeBtn = document.getElementById('theme-toggle');
  const savedTheme = localStorage.getItem('tgpm_theme');
  if (savedTheme === 'dark' || savedTheme === 'light') {
    root.setAttribute('data-theme', savedTheme);
  }
  function syncThemeLabel() {
    if (!themeBtn) return;
    const isDark =
      root.getAttribute('data-theme') === 'dark' ||
      (!root.getAttribute('data-theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    themeBtn.textContent = isDark ? '☀️ Light' : '🌙 Dark';
  }
  syncThemeLabel();
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const curDark =
        root.getAttribute('data-theme') === 'dark' ||
        (!root.getAttribute('data-theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
      const next = curDark ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      localStorage.setItem('tgpm_theme', next);
      syncThemeLabel();
    });
  }

  // 2. Lazy-Hydrated Quick-Jump from /assets/gpm-jump.json
  const jumpInput = document.getElementById('quick-jump');
  const jumpList = document.getElementById('gpm-pages-list');
  let jumpEntries = null;
  let jumpLoading = false;

  async function hydrateJump() {
    if (jumpEntries || jumpLoading || !jumpList) return;
    jumpLoading = true;
    try {
      const res = await fetch('/assets/gpm-jump.json');
      if (!res.ok) return;
      jumpEntries = await res.json();
      const frag = document.createDocumentFragment();
      for (const item of jumpEntries) {
        const opt = document.createElement('option');
        opt.value = item.label;
        frag.appendChild(opt);
      }
      jumpList.appendChild(frag);
    } catch (_) {
      // Ignore network errors offline
    } finally {
      jumpLoading = false;
    }
  }

  if (jumpInput) {
    jumpInput.addEventListener('focus', hydrateJump, { once: true });
    jumpInput.addEventListener('input', () => {
      if (!jumpEntries) {
        hydrateJump();
        return;
      }
      const val = jumpInput.value.trim().toLowerCase();
      const hit = jumpEntries.find(e => e.label.toLowerCase() === val);
      if (hit) window.location.href = hit.url;
    });
    jumpInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && jumpEntries) {
        const val = jumpInput.value.trim().toLowerCase();
        const hit =
          jumpEntries.find(item => item.label.toLowerCase() === val) ||
          jumpEntries.find(item => item.label.toLowerCase().includes(val));
        if (hit) window.location.href = hit.url;
      }
    });
  }

  // 3. Interactive Simultaneous Fixture Stacker + Winter Groundwater ΔT & Breaker/BTU Calculator
  const calcEl = document.getElementById('gpm-calculator');
  const fixtureChecks = calcEl ? Array.from(calcEl.querySelectorAll('.fixture-cb')) : [];
  const inletSlider = document.getElementById('calc-inlet-temp');
  const targetSelect = document.getElementById('calc-target-temp');
  const panelSelect = document.getElementById('calc-panel-amps');

  function getElectricRec(kw) {
    if (kw <= 8) return { cls: '8 kW', amps: 33, breakers: '1× 40A (40A)', wire: '8 AWG Cu', breakerTotal: 40 };
    if (kw <= 11) return { cls: '11 kW', amps: 46, breakers: '1× 60A (60A)', wire: '6 AWG Cu', breakerTotal: 60 };
    if (kw <= 13) return { cls: '13 kW', amps: 54, breakers: '1× 60A (60A)', wire: '6 AWG Cu', breakerTotal: 60 };
    if (kw <= 18) return { cls: '18 kW', amps: 75, breakers: '2× 40A (80A)', wire: '2× 8 AWG Cu', breakerTotal: 80 };
    if (kw <= 24) return { cls: '24 kW', amps: 100, breakers: '3× 40A (120A)', wire: '3× 8 AWG Cu', breakerTotal: 120 };
    if (kw <= 27) return { cls: '27 kW', amps: 113, breakers: '3× 40A (120A)', wire: '3× 8 AWG Cu', breakerTotal: 120 };
    if (kw <= 36) return { cls: '36 kW', amps: 150, breakers: '4× 40A (160A)', wire: '4× 8 AWG Cu', breakerTotal: 160 };
    return { cls: '>36 kW (Over Max)', amps: Math.ceil((kw * 1000) / 240), breakers: 'Exceeds 4× 40A Max', wire: 'Gas / HPWH Required', breakerTotal: 200 };
  }

  function getGasRec(btu) {
    if (btu <= 120000) return '120k BTU Condensing (1/2"–3/4" Line)';
    if (btu <= 150000) return '150k BTU Condensing (3/4" Line)';
    if (btu <= 160000) return '160k BTU Condensing (3/4" Line)';
    if (btu <= 180000) return '180k BTU Condensing (3/4"–1" Line)';
    if (btu <= 199000) return '199k BTU Condensing (3/4"–1" Line)';
    return 'Dual Cascaded 199k BTU (398k Total)';
  }

  function restoreHashState() {
    if (!calcEl || !window.location.hash || !window.location.hash.startsWith('#calc=')) return;
    try {
      const payload = decodeURIComponent(window.location.hash.slice(6));
      const parts = Object.fromEntries(payload.split('&').map(kv => kv.split('=')));
      if (parts.in && inletSlider) inletSlider.value = String(Math.max(37, Math.min(76, Number(parts.in) || 55)));
      if (parts.tg && targetSelect) targetSelect.value = String(parts.tg);
      if (parts.pa && panelSelect) panelSelect.value = String(parts.pa);
      if (parts.fx !== undefined && fixtureChecks.length) {
        const active = new Set(parts.fx.split(',').filter(Boolean));
        fixtureChecks.forEach(cb => { cb.checked = active.has(cb.dataset.key); });
      }
    } catch (_) {
      // Ignore malformed hash
    }
  }

  function buildHashState() {
    if (!calcEl) return '#calc=default';
    const fx = fixtureChecks.filter(cb => cb.checked).map(cb => cb.dataset.key).join(',');
    const inlet = inletSlider ? inletSlider.value : '55';
    const target = targetSelect ? targetSelect.value : '120';
    const panel = panelSelect ? panelSelect.value : '200';
    return `#calc=${encodeURIComponent(`in=${inlet}&tg=${target}&pa=${panel}&fx=${fx}`)}`;
  }

  let latestCalcSnapshot = null;

  function runCalc() {
    if (!calcEl) return;
    let totalGpm = 0;
    const activeNames = [];
    fixtureChecks.forEach(cb => {
      if (cb.checked) {
        totalGpm += parseFloat(cb.value) || 0;
        activeNames.push(cb.dataset.name || cb.dataset.key);
      }
    });
    if (totalGpm <= 0) totalGpm = 2.0;

    const inletF = inletSlider ? parseInt(inletSlider.value, 10) : 55;
    const targetF = targetSelect ? parseInt(targetSelect.value, 10) : 120;
    const panelAmps = panelSelect ? parseInt(panelSelect.value, 10) : 200;
    const deltaT = Math.max(25, targetF - inletF);

    const btuCond = Math.ceil((totalGpm * 500 * deltaT) / 0.96);
    const btuNonCond = Math.ceil((totalGpm * 500 * deltaT) / 0.82);
    const kwReq = Math.round(((totalGpm * deltaT) / 6.83) * 100) / 100;
    const eRec = getElectricRec(kwReq);
    const gRec = getGasRec(btuCond);
    const panelPct = Math.min(130, Math.round((eRec.amps / panelAmps) * 100));

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('inlet-temp-readout', `${inletF}°F (ΔT ${deltaT}°F)`);
    setTxt('out-gpm', `${totalGpm.toFixed(1)} GPM`);
    setTxt('out-btu', `${btuCond.toLocaleString()} BTU/hr`);
    setTxt('out-kw', `${kwReq.toFixed(1)} kW (${eRec.amps}A)`);
    setTxt('out-breakers', `${eRec.breakers}`);
    setTxt('out-gas-rec', gRec);
    setTxt('out-wire-rec', `${eRec.wire}`);

    // Panel verdict banner
    const verdictEl = document.getElementById('calc-panel-verdict');
    if (verdictEl) {
      let msg = '';
      let isWarn = false;
      if (kwReq > 36) {
        isWarn = true;
        msg = `⚠️ Exceeds 36kW Residential Electric Limit (${kwReq.toFixed(1)} kW / ${eRec.amps}A): Use ${gRec} or an 80-Gal 30A Hybrid Heat-Pump Water Heater.`;
      } else if (panelPct > 65 || (panelAmps <= 150 && eRec.amps >= 75)) {
        isWarn = true;
        msg = `⚠️ Electric Panel Trap on ${panelAmps}A Service: ${eRec.cls} pulls ${eRec.amps}A (${panelPct}% of ${panelAmps}A main across ${eRec.breakers}). Choose ${gRec} or a 30A Hybrid HPWH to avoid a $3,500–$6,000 panel upgrade.`;
      } else {
        msg = `✓ ${panelAmps}A Panel Check: ${eRec.cls} pulls ${eRec.amps}A (${panelPct}% of main, ${eRec.breakers}, ${eRec.wire}). Condensing Gas alternative: ${gRec} (Non-condensing needs ${btuNonCond.toLocaleString()} BTU).`;
      }
      verdictEl.textContent = msg;
      verdictEl.className = `verdict-banner ${isWarn ? 'warn' : 'ok'}`;
    }

    // Update Live SVG Thermal Flow & Panel Load Blueprint
    setTxt('svg-cold-label', `COLD IN: ${inletF}°F`);
    setTxt('svg-hot-label', `HOT OUT: ${targetF}°F @ ${totalGpm.toFixed(1)} GPM`);
    setTxt('svg-hx-btu', `${(btuCond / 1000).toFixed(0)}k BTU / ${kwReq.toFixed(1)} kW`);
    setTxt('svg-dt-label', `ΔT ${deltaT}°F Rise`);
    setTxt('svg-panel-title', `${panelAmps}A PANEL LOAD (${panelPct}%)`);
    setTxt('svg-panel-sub', `${eRec.breakers} • ${eRec.wire}`);

    const barRect = document.getElementById('svg-panel-bar');
    if (barRect) {
      const maxBarW = 148;
      const barW = Math.max(10, Math.min(maxBarW, Math.round((Math.min(panelPct, 100) / 100) * maxBarW)));
      barRect.setAttribute('width', String(barW));
      barRect.setAttribute('fill', panelPct > 65 ? '#dc2626' : panelPct > 45 ? '#d97706' : '#16a34a');
    }

    latestCalcSnapshot = {
      title: document.querySelector('h1') ? document.querySelector('h1').textContent.trim() : document.title,
      url: window.location.pathname + buildHashState(),
      summary: `${totalGpm.toFixed(1)} GPM @ ${inletF}°F→${targetF}°F (ΔT ${deltaT}°F) | Gas: ${btuCond.toLocaleString()} BTU | Elec: ${kwReq.toFixed(1)} kW (${eRec.breakers} on ${panelAmps}A)`,
      fixtures: activeNames.join(', ') || 'Custom Load'
    };
  }

  if (calcEl) {
    restoreHashState();
    fixtureChecks.forEach(cb => cb.addEventListener('change', runCalc));
    if (inletSlider) inletSlider.addEventListener('input', runCalc);
    if (targetSelect) targetSelect.addEventListener('change', runCalc);
    if (panelSelect) panelSelect.addEventListener('change', runCalc);
    runCalc();
  }

  // 4. Sortable Tables
  document.querySelectorAll('table').forEach(table => {
    const headers = table.querySelectorAll('th[data-sort]');
    headers.forEach((th, colIdx) => {
      let asc = true;
      th.addEventListener('click', () => {
        const tbody = table.querySelector('tbody');
        if (!tbody) return;
        const rows = Array.from(tbody.querySelectorAll('tr'));
        const type = th.dataset.sort;
        rows.sort((a, b) => {
          const av = (a.children[colIdx] ? a.children[colIdx].textContent : '').trim();
          const bv = (b.children[colIdx] ? b.children[colIdx].textContent : '').trim();
          if (type === 'num') {
            const an = parseFloat(av.replace(/[^0-9.-]/g, '')) || 0;
            const bn = parseFloat(bv.replace(/[^0-9.-]/g, '')) || 0;
            return asc ? an - bn : bn - an;
          }
          return asc ? av.localeCompare(bv) : bv.localeCompare(av);
        });
        asc = !asc;
        rows.forEach(r => tbody.appendChild(r));
      });
    });
  });

  // 5. Saved Sizing Binder (localStorage)
  const BINDER_KEY = 'tgpm_sizing_binder_v1';
  const binderDrawer = document.getElementById('project-binder-drawer');
  const binderBackdrop = document.getElementById('binder-backdrop');
  const binderList = document.getElementById('binder-items-list');
  const binderCount = document.getElementById('binder-count');

  function getBinder() {
    try { return JSON.parse(localStorage.getItem(BINDER_KEY) || '[]'); }
    catch (_) { return []; }
  }
  function saveBinder(items) {
    localStorage.setItem(BINDER_KEY, JSON.stringify(items));
    renderBinder();
  }
  function renderBinder() {
    const items = getBinder();
    if (binderCount) binderCount.textContent = String(items.length);
    if (!binderList) return;
    if (!items.length) {
      binderList.innerHTML = '<p style="font-size:0.84rem;color:var(--text-muted)">No saved tankless sizings yet. Click <strong>📌 Save Sizing to Binder</strong> on any page to compare gas BTU &amp; electrical loads.</p>';
      return;
    }
    binderList.innerHTML = items.map((item, idx) => `
      <div class="binder-card">
        <div class="binder-card-top">
          <a href="${item.url}" style="font-weight:700">${item.title.replace(/</g, '&lt;')}</a>
          <button type="button" class="theme-btn" data-remove-binder="${idx}" style="padding:2px 6px;font-size:0.74rem">✕</button>
        </div>
        <div style="color:var(--text-muted);font-family:var(--font-mono);font-size:0.75rem">${item.summary.replace(/</g, '&lt;')}</div>
      </div>
    `).join('');
    binderList.querySelectorAll('[data-remove-binder]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = getBinder();
        next.splice(parseInt(btn.dataset.removeBinder, 10), 1);
        saveBinder(next);
      });
    });
  }
  function openBinder() {
    if (binderDrawer) binderDrawer.classList.add('open');
    if (binderBackdrop) binderBackdrop.classList.add('open');
    renderBinder();
  }
  function closeBinder() {
    if (binderDrawer) binderDrawer.classList.remove('open');
    if (binderBackdrop) binderBackdrop.classList.remove('open');
  }

  const openBtn = document.getElementById('btn-open-binder');
  const closeBtn = document.getElementById('btn-close-binder');
  const saveBtn = document.getElementById('btn-save-sizing');
  if (openBtn) openBtn.addEventListener('click', openBinder);
  if (closeBtn) closeBtn.addEventListener('click', closeBinder);
  if (binderBackdrop) binderBackdrop.addEventListener('click', closeBinder);
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      const items = getBinder();
      const entry = latestCalcSnapshot || {
        title: document.querySelector('h1') ? document.querySelector('h1').textContent.trim() : document.title,
        url: window.location.pathname,
        summary: document.querySelector('.snippet-box p') ? document.querySelector('.snippet-box p').textContent.slice(0, 120) : 'Saved tankless sizing'
      };
      items.unshift(entry);
      saveBinder(items.slice(0, 20));
      openBinder();
    });
  }
  renderBinder();

  // 6. Shareable #hash Link (hash-only state) & Print Button
  const copyBtn = document.getElementById('btn-copy-link');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const hash = calcEl ? buildHashState() : '#sizing-spec';
      window.history.replaceState(null, '', window.location.pathname + hash);
      const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        copyBtn.textContent = '✓ Shareable #Link Copied';
        setTimeout(() => { copyBtn.textContent = '🔗 Copy Shareable Link'; }, 2200);
      } catch (_) {
        window.prompt('Copy shareable sizing link:', shareUrl);
      }
    });
  }

  const printBtn = document.getElementById('btn-print-sheet');
  if (printBtn) {
    printBtn.addEventListener('click', () => window.print());
  }

  // 7. Auto-Saved Install BOM Checklist
  const bomWrap = document.getElementById('tankless-bom-checklist');
  if (bomWrap) {
    const bomKey = `tgpm_bom_${window.location.pathname}`;
    const rows = Array.from(bomWrap.querySelectorAll('.bom-row'));
    const progressEl = document.getElementById('bom-progress-txt');
    const totalEl = document.getElementById('bom-grand-total');

    function loadBom() {
      try {
        const saved = JSON.parse(localStorage.getItem(bomKey) || '{}');
        rows.forEach(r => {
          const id = r.dataset.bomId;
          const cb = r.querySelector('input[type="checkbox"]');
          const price = r.querySelector('.bom-price-input');
          if (saved[id]) {
            if (cb) cb.checked = Boolean(saved[id].checked);
            if (price && saved[id].price !== undefined) price.value = saved[id].price;
          }
        });
      } catch (_) { /* ignore */ }
    }

    function updateBom() {
      const state = {};
      let checked = 0;
      let total = 0;
      rows.forEach(r => {
        const id = r.dataset.bomId;
        const cb = r.querySelector('input[type="checkbox"]');
        const price = r.querySelector('.bom-price-input');
        const pVal = parseFloat(price ? price.value : 0) || 0;
        const isChecked = Boolean(cb && cb.checked);
        if (isChecked) {
          checked += 1;
          total += pVal;
        }
        state[id] = { checked: isChecked, price: pVal };
      });
      if (progressEl) progressEl.textContent = `${checked} / ${rows.length} Checked`;
      if (totalEl) totalEl.textContent = `$${total.toLocaleString()}`;
      try { localStorage.setItem(bomKey, JSON.stringify(state)); } catch (_) { /* ignore */ }
    }

    loadBom();
    rows.forEach(r => {
      const cb = r.querySelector('input[type="checkbox"]');
      const price = r.querySelector('.bom-price-input');
      if (cb) cb.addEventListener('change', updateBom);
      if (price) price.addEventListener('input', updateBom);
    });
    updateBom();
  }
})();
