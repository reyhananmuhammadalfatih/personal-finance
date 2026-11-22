function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function toast(message, type = '') {
  const host = document.getElementById('toastHost');
  const node = el(`<div class="toast ${type}">${message}</div>`);
  host.appendChild(node);
  requestAnimationFrame(() => node.classList.add('show'));
  setTimeout(() => {
    node.classList.remove('show');
    setTimeout(() => node.remove(), 250);
  }, 2600);
}

function confirmDialog(message, okLabel = 'Hapus', okClass = 'danger') {
  return new Promise((resolve) => {
    const backdrop = el(`
      <div class="sheet-backdrop">
        <div class="confirm-box">
          <p>${message}</p>
          <div class="confirm-actions">
            <button class="btn ghost" data-act="cancel">Batal</button>
            <button class="btn ${okClass}" data-act="ok">${okLabel}</button>
          </div>
        </div>
      </div>`);
    document.body.appendChild(backdrop);
    requestAnimationFrame(() => backdrop.classList.add('show'));
    function close(result) {
      backdrop.classList.remove('show');
      setTimeout(() => backdrop.remove(), 200);
      resolve(result);
    }
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close(false);
      const act = e.target.closest('[data-act]');
      if (act) close(act.dataset.act === 'ok');
    });
  });
}

const Sheet = {
  _stack: [],
  open(contentHtml, { title = '', onClose = null, wide = false } = {}) {
    const backdrop = el(`
      <div class="sheet-backdrop">
        <div class="sheet ${wide ? 'wide' : ''}">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3>${title}</h3>
            <button class="icon-btn" data-act="close" aria-label="Tutup">✕</button>
          </div>
          <div class="sheet-body">${contentHtml}</div>
        </div>
      </div>`);
    document.body.appendChild(backdrop);
    requestAnimationFrame(() => backdrop.classList.add('show'));
    const close = () => {
      backdrop.classList.remove('show');
      setTimeout(() => backdrop.remove(), 200);
      if (onClose) onClose();
      Sheet._stack = Sheet._stack.filter(b => b !== backdrop);
    };
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop || e.target.closest('[data-act="close"]')) close();
    });
    backdrop.close = close;
    Sheet._stack.push(backdrop);
    return backdrop;
  },
  closeTop() {
    const top = Sheet._stack[Sheet._stack.length - 1];
    if (top) top.close();
  }
};

/* Numpad: renders a display + 000/0-9/backspace keypad.
   opts.onChange(valueNumber) fires on every keystroke. Returns the root element with .getValue()/.setValue(). */
function createNumpad(opts = {}) {
  let raw = opts.initial ? String(Math.round(opts.initial)) : '';
  const root = el(`
    <div class="numpad-wrap">
      <div class="numpad-display"><span class="currency">${CURRENCY_PREFIX}</span><span class="amount">0</span></div>
      <div class="numpad-grid">
        <button type="button" data-k="1">1</button>
        <button type="button" data-k="2">2</button>
        <button type="button" data-k="3">3</button>
        <button type="button" data-k="4">4</button>
        <button type="button" data-k="5">5</button>
        <button type="button" data-k="6">6</button>
        <button type="button" data-k="7">7</button>
        <button type="button" data-k="8">8</button>
        <button type="button" data-k="9">9</button>
        <button type="button" data-k="000" class="k-triple">000</button>
        <button type="button" data-k="0">0</button>
        <button type="button" data-k="back" class="k-back">⌫</button>
      </div>
    </div>`);
  const amountSpan = root.querySelector('.amount');
  function render() {
    const n = raw === '' ? 0 : parseInt(raw, 10);
    amountSpan.textContent = formatNumber(n);
    if (opts.onChange) opts.onChange(n);
  }
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-k]');
    if (!btn) return;
    const k = btn.dataset.k;
    if (k === 'back') {
      raw = raw.slice(0, -1);
    } else if (k === '000') {
      if (raw !== '' && raw !== '0') raw += '000';
    } else {
      if (raw === '0') raw = k;
      else raw += k;
    }
    raw = raw.replace(/^0+(?=\d)/, '');
    if (raw.length > 12) raw = raw.slice(0, 12);
    render();
  });
  render();
  root.getValue = () => (raw === '' ? 0 : parseInt(raw, 10));
  root.setValue = (v) => { raw = v ? String(Math.round(v)) : ''; render(); };
  return root;
}

/* Autocomplete: attaches a dropdown of suggestions below `input`.
   getSuggestions(query) -> array of {label, value, meta} ; onSelect(item) */
function attachAutocomplete(input, getSuggestions, onSelect) {
  const box = el(`<div class="autocomplete-box"></div>`);
  input.insertAdjacentElement('afterend', box);
  let items = [];
  function renderList() {
    if (items.length === 0) { box.classList.remove('show'); box.innerHTML = ''; return; }
    box.innerHTML = items.map((it, i) =>
      `<div class="ac-item" data-i="${i}"><span>${it.label}</span>${it.meta ? `<small>${it.meta}</small>` : ''}</div>`
    ).join('');
    box.classList.add('show');
  }
  input.addEventListener('input', () => {
    items = getSuggestions(input.value) || [];
    renderList();
  });
  input.addEventListener('focus', () => {
    items = getSuggestions(input.value) || [];
    renderList();
  });
  document.addEventListener('click', (e) => {
    if (!box.contains(e.target) && e.target !== input) { box.classList.remove('show'); }
  });
  box.addEventListener('click', (e) => {
    const row = e.target.closest('.ac-item');
    if (!row) return;
    const it = items[Number(row.dataset.i)];
    box.classList.remove('show');
    onSelect(it);
  });
  return box;
}

/* goodDirection: 'up' when a higher number is good (income), 'down' when a
   lower number is good (expense). Returns '' when there's no prior month to compare. */
function deltaBadge(current, previous, goodDirection) {
  if (!previous) return '';
  const diff = current - previous;
  if (diff === 0) return `<small class="delta">= bulan lalu</small>`;
  const pct = Math.abs(diff / previous * 100);
  const isUp = diff > 0;
  const isGood = goodDirection === 'up' ? isUp : !isUp;
  const arrow = isUp ? '▲' : '▼';
  return `<small class="delta ${isGood ? 'up' : 'down'}">${arrow} ${pct.toFixed(0)}% vs bulan lalu</small>`;
}

/* rows: [{label, amount, color}], sorted desc. Groups anything past the top 5
   into a "Lainnya" slice so the donut stays legible. centerLabel/centerValue
   are the text shown in the middle of the ring. */
function buildDonutHtml(rows, centerLabel, centerValue) {
  const total = rows.reduce((s, r) => s + r.amount, 0);
  if (total <= 0 || rows.length === 0) return '';
  const TOP_N = 5;
  let slices = rows.slice(0, TOP_N);
  const restSum = rows.slice(TOP_N).reduce((s, r) => s + r.amount, 0);
  if (restSum > 0) slices = slices.concat([{ label: 'Lainnya', amount: restSum, color: '#94a3b8' }]);

  let cursor = 0;
  const stops = slices.map(s => {
    const pct = s.amount / total * 100;
    const from = cursor;
    const to = cursor + pct;
    cursor = to;
    return `${s.color} ${from.toFixed(2)}% ${to.toFixed(2)}%`;
  }).join(', ');

  return `
    <div class="donut-wrap">
      <div class="donut" style="background: conic-gradient(${stops})">
        <div class="donut-center"><strong>${formatMoney(centerValue).replace(/^Rp\s?/, '')}</strong><span>${centerLabel}</span></div>
      </div>
      <div class="donut-legend">
        ${slices.map(s => `
          <div class="donut-legend-item">
            <span class="donut-legend-dot" style="background:${s.color}"></span>
            <span class="name">${s.label}</span>
            <strong>${(s.amount / total * 100).toFixed(0)}%</strong>
          </div>`).join('')}
      </div>
    </div>`;
}

/* Single progress ring (conic-gradient), e.g. for "% of budget used". */
function progressRingHtml(pct, color) {
  const clamped = Math.max(0, Math.min(100, pct));
  return `
    <div class="ring" style="background: conic-gradient(${color} ${clamped}%, var(--border) ${clamped}% 100%)">
      <div class="ring-inner">${pct.toFixed(0)}%</div>
    </div>`;
}

/* Vertical bar chart. rows: [{label, amount, color, key}]. `key` (optional) is
   exposed as data-key on each column so a caller can wire up click handlers
   for drill-down. Scrolls horizontally if there are many bars. */
function buildBarChartHtml(rows) {
  if (!rows || rows.length === 0) return '';
  const max = Math.max(...rows.map(r => r.amount), 1);
  return `
    <div class="bar-chart-scroll">
      <div class="bar-chart">
        ${rows.map(r => `
          <div class="bar-chart-col" ${r.key !== undefined ? `data-key="${r.key}"` : ''}>
            <div class="bar-chart-value">${formatCompactMoney(r.amount)}</div>
            <div class="bar-chart-bar" style="height:${Math.max(4, r.amount / max * 100)}%;background:${r.color}"></div>
            <div class="bar-chart-label">${r.label}</div>
          </div>
        `).join('')}
      </div>
    </div>`;
}

function segmented(container, options, activeValue, onChange) {
  container.innerHTML = options.map(o =>
    `<button type="button" class="seg-btn ${o.value === activeValue ? 'active' : ''}" data-v="${o.value}" style="${o.value === activeValue && o.color ? `background:${o.color};border-color:${o.color}` : ''}">${o.label}</button>`
  ).join('');
  container.querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', () => onChange(btn.dataset.v));
  });
}
