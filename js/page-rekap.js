const PERIOD_OPTIONS = [
  { key: 'today', label: 'Hari Ini' },
  { key: 'week', label: 'Minggu Ini' },
  { key: 'month', label: 'Bulan Ini' },
  { key: '3months', label: '3 Bulan' },
  { key: 'year', label: 'Tahun Ini' },
  { key: 'custom', label: 'Pilih Tanggal' },
];

const PageRekap = {
  periodKey: 'month',
  customStart: null,
  customEnd: null,
  tab: 'expense',

  getRange() {
    const now = new Date();
    const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    if (this.periodKey === 'today') {
      const iso = toISO(now);
      return { start: iso, end: iso, label: `Hari Ini · ${formatDateShort(iso)}` };
    }
    if (this.periodKey === 'week') {
      const day = now.getDay();
      const diffToMonday = day === 0 ? -6 : 1 - day;
      const monday = new Date(now); monday.setDate(now.getDate() + diffToMonday);
      const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
      return { start: toISO(monday), end: toISO(sunday), label: `Minggu Ini · ${formatDateShort(toISO(monday))} - ${formatDateShort(toISO(sunday))}` };
    }
    if (this.periodKey === '3months') {
      const mk = currentMonthKey();
      const startMk = shiftMonthKey(mk, -2);
      const [ey, em] = mk.split('-').map(Number);
      const lastDay = new Date(ey, em, 0).getDate();
      return { start: `${startMk}-01`, end: `${mk}-${String(lastDay).padStart(2, '0')}`, label: `3 Bulan · ${MONTHS_SHORT_ID[Number(startMk.split('-')[1]) - 1]} - ${formatMonthLabel(mk)}` };
    }
    if (this.periodKey === 'year') {
      const y = now.getFullYear();
      return { start: `${y}-01-01`, end: `${y}-12-31`, label: `Tahun ${y}` };
    }
    if (this.periodKey === 'custom' && this.customStart && this.customEnd) {
      return { start: this.customStart, end: this.customEnd, label: `${formatDateShort(this.customStart)} - ${formatDateShort(this.customEnd)}` };
    }
    this.periodKey = 'month';
    const mk = currentMonthKey();
    const [y, m] = mk.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    return { start: `${mk}-01`, end: `${mk}-${String(lastDay).padStart(2, '0')}`, label: formatMonthLabel(mk) };
  },

  computeHealth(allTxs) {
    const curMonth = currentMonthKey();
    const prevMonth = shiftMonthKey(curMonth, -1);
    const sum = (mk, type) => allTxs.filter(t => t.type === type && monthKeyOf(t.date) === mk).reduce((s, t) => s + t.amount, 0);
    const income = sum(curMonth, 'income');
    const expense = sum(curMonth, 'expense');
    const prevIncome = sum(prevMonth, 'income');
    const prevExpense = sum(prevMonth, 'expense');
    const net = income - expense;
    const savingsRate = income > 0 ? net / income : (net >= 0 ? 0 : -1);
    const score = Math.max(0, Math.min(100, Math.round(50 + savingsRate * 50)));

    let status = 'Waspada', color = 'var(--expense)';
    if (score >= 80) { status = 'Sangat Baik'; color = 'var(--income)'; }
    else if (score >= 60) { status = 'Baik'; color = 'var(--income)'; }
    else if (score >= 40) { status = 'Cukup'; color = '#f59e0b'; }

    const incomeStatus = !prevIncome ? 'Baru' : (income >= prevIncome ? 'Meningkat' : 'Menurun');
    const expenseStatus = !prevExpense ? 'Baru' : (expense <= prevExpense ? 'Terkendali' : 'Meningkat');
    const savingsStatus = net < 0 ? 'Waspada' : (savingsRate >= 0.2 ? 'Sangat Baik' : 'Baik');

    return { score, status, color, income, expense, incomeStatus, expenseStatus, savingsStatus, curMonth };
  },

  async render(container) {
    const range = this.getRange();
    const allTxs = await DB.getAll('transactions');
    const txs = allTxs.filter(t => t.date >= range.start && t.date <= range.end);
    const categories = await DB.getAll('categories');
    const catMap = Object.fromEntries(categories.map(c => [c.id, c]));
    const groups = (await DB.getAll('budgetGroups')).sort((a, b) => a.order - b.order);
    const health = this.computeHealth(allTxs);

    const trendMonths = [];
    for (let i = 5; i >= 0; i--) trendMonths.push(shiftMonthKey(currentMonthKey(), -i));
    const trendIncome = trendMonths.map(mk => allTxs.filter(t => t.type === 'income' && monthKeyOf(t.date) === mk).reduce((s, t) => s + t.amount, 0));
    const trendExpense = trendMonths.map(mk => allTxs.filter(t => t.type === 'expense' && monthKeyOf(t.date) === mk).reduce((s, t) => s + t.amount, 0));
    const trendLabels = trendMonths.map(mk => MONTHS_SHORT_ID[Number(mk.split('-')[1]) - 1]);
    const maxHealthBar = Math.max(health.income, health.expense, 1);

    const income = txs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = txs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const net = income - expense;

    const byCat = {};
    txs.filter(t => t.type === this.tab).forEach(t => {
      byCat[t.categoryId] = (byCat[t.categoryId] || 0) + t.amount;
    });
    const rows = Object.entries(byCat)
      .map(([catId, amt]) => ({ cat: catMap[catId], amt }))
      .sort((a, b) => b.amt - a.amt);
    const maxAmt = rows.length ? rows[0].amt : 1;
    const tabTotal = rows.reduce((s, r) => s + r.amt, 0);

    let groupRows = [];
    if (this.tab === 'expense') {
      const byGroup = {};
      txs.filter(t => t.type === 'expense').forEach(t => {
        const cat = catMap[t.categoryId];
        const gid = (cat && cat.budgetGroupId) ? cat.budgetGroupId : 'none';
        byGroup[gid] = (byGroup[gid] || 0) + t.amount;
      });
      groupRows = groups.filter(g => byGroup[g.id]).map(g => ({ group: g, amt: byGroup[g.id] }));
      if (byGroup.none) groupRows.push({ group: { id: 'none', name: 'Lainnya', icon: '🔖', color: '#94a3b8' }, amt: byGroup.none });
      groupRows.sort((a, b) => b.amt - a.amt);
    }
    const maxGroupAmt = groupRows.length ? groupRows[0].amt : 1;

    container.innerHTML = `
      <div class="page-head">
        <button type="button" class="period-filter-btn" id="btnPeriod">
          <span>${range.label}</span>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </button>
      </div>
      <div class="health-card">
        <h4 class="section-title" style="margin-top:0">Cash Flow Health · ${formatMonthLabel(health.curMonth)}</h4>
        ${buildGaugeHtml(health.score, health.color, health.status)}
        <div class="health-badges">
          <div class="health-badge">
            <div class="health-badge-icon">💰</div>
            <span class="health-badge-label">Pemasukan</span>
            <span class="health-badge-value" style="color:${health.incomeStatus === 'Menurun' ? 'var(--expense)' : 'var(--income)'}">${health.incomeStatus}</span>
          </div>
          <div class="health-badge">
            <div class="health-badge-icon">🧾</div>
            <span class="health-badge-label">Pengeluaran</span>
            <span class="health-badge-value" style="color:${health.expenseStatus === 'Meningkat' ? 'var(--expense)' : 'var(--income)'}">${health.expenseStatus}</span>
          </div>
          <div class="health-badge">
            <div class="health-badge-icon">🐷</div>
            <span class="health-badge-label">Tabungan</span>
            <span class="health-badge-value" style="color:${health.savingsStatus === 'Waspada' ? 'var(--expense)' : 'var(--income)'}">${health.savingsStatus}</span>
          </div>
        </div>
        <div class="health-compare-row">
          <span class="hc-label">Pemasukan</span>
          <div class="hc-bar-track"><div class="hc-bar-fill" style="width:${(health.income / maxHealthBar * 100).toFixed(1)}%;background:var(--income)"></div></div>
          <span class="hc-value">${formatMoney(health.income)}</span>
        </div>
        <div class="health-compare-row">
          <span class="hc-label">Pengeluaran</span>
          <div class="hc-bar-track"><div class="hc-bar-fill" style="width:${(health.expense / maxHealthBar * 100).toFixed(1)}%;background:var(--expense)"></div></div>
          <span class="hc-value">${formatMoney(health.expense)}</span>
        </div>
      </div>

      <h4 class="section-title">Tren 6 Bulan Terakhir</h4>
      ${buildTrendChartHtml(trendLabels, [
        { name: 'Pemasukan', color: 'var(--income)', values: trendIncome, area: true },
        { name: 'Pengeluaran', color: 'var(--expense)', values: trendExpense },
      ])}

      <div class="summary-row triple">
        <div class="summary-card income"><span>Masuk</span><strong>${formatMoney(income)}</strong></div>
        <div class="summary-card expense"><span>Keluar</span><strong>${formatMoney(expense)}</strong></div>
        <div class="summary-card ${net >= 0 ? 'income' : 'expense'}"><span>Selisih</span><strong>${formatMoney(net, true)}</strong></div>
      </div>
      <div class="seg-group" id="tabSeg"></div>
      ${this.tab === 'expense'
        ? (groupRows.length > 0 ? buildDonutHtml(groupRows.map(r => ({ label: r.group.name, amount: r.amt, color: r.group.color })), 'keluar', expense) : '')
        : (rows.length > 0 ? buildDonutHtml(rows.map(r => ({ label: r.cat ? r.cat.name : 'Tanpa kategori', amount: r.amt, color: r.cat ? r.cat.color : '#94a3b8' })), 'masuk', tabTotal) : '')}

      ${this.tab === 'expense' && groupRows.length > 0 ? `
      <h4 class="section-title">Berdasarkan Anggaran</h4>
      <div class="recap-list">
        ${groupRows.map(r => `
          <div class="recap-row clickable" data-group="${r.group.id}">
            <div class="tx-icon" style="background:${r.group.color}22;color:${r.group.color}">${r.group.icon}</div>
            <div class="recap-info">
              <div class="recap-top"><span>${r.group.name}</span><strong>${formatMoney(r.amt)}</strong></div>
              <div class="bar-track"><div class="bar-fill" style="width:${(r.amt / maxGroupAmt * 100).toFixed(1)}%;background:${r.group.color}"></div></div>
              <small>${expense ? (r.amt / expense * 100).toFixed(1) : 0}% dari total pengeluaran</small>
            </div>
            <div class="chev">›</div>
          </div>
        `).join('')}
      </div>` : ''}

      <h4 class="section-title">Rincian per Kategori</h4>
      ${rows.length > 0 ? buildBarChartHtml(rows.map(r => ({ label: r.cat ? r.cat.name : 'Lainnya', amount: r.amt, color: r.cat ? r.cat.color : '#94a3b8', key: r.cat ? r.cat.id : '' }))) : ''}
      <div class="recap-list">
        ${rows.length === 0 ? `<div class="empty-state"><span class="empty-icon">📊</span>Belum ada data untuk periode ini.</div>` : rows.map(r => `
          <div class="recap-row clickable" data-cat="${r.cat ? r.cat.id : ''}">
            <div class="tx-icon" style="background:${r.cat ? r.cat.color : '#94a3b8'}22;color:${r.cat ? r.cat.color : '#94a3b8'}">${r.cat ? r.cat.icon : '•'}</div>
            <div class="recap-info">
              <div class="recap-top"><span>${r.cat ? r.cat.name : 'Tanpa kategori'}</span><strong>${formatMoney(r.amt)}</strong></div>
              <div class="bar-track"><div class="bar-fill" style="width:${(r.amt / maxAmt * 100).toFixed(1)}%;background:${r.cat ? r.cat.color : '#94a3b8'}"></div></div>
              <small>${tabTotal ? (r.amt / tabTotal * 100).toFixed(1) : 0}% dari total</small>
            </div>
            <div class="chev">›</div>
          </div>
        `).join('')}
      </div>
    `;

    container.querySelector('#btnPeriod').onclick = () => this.openPeriodPicker(container);
    segmented(container.querySelector('#tabSeg'), [
      { value: 'expense', label: 'Pengeluaran', color: '#ef4444' },
      { value: 'income', label: 'Pemasukan', color: '#22c55e' },
    ], this.tab, (v) => { this.tab = v; this.render(container); });

    container.querySelectorAll('[data-group]').forEach(row => {
      const raw = row.dataset.group;
      row.addEventListener('click', () => this.openGroupDetail(raw === 'none' ? 'none' : Number(raw), range));
    });
    container.querySelectorAll('[data-cat]').forEach(row => {
      row.addEventListener('click', () => this.openCategoryDetail(row.dataset.cat ? Number(row.dataset.cat) : null, range));
    });
    container.querySelectorAll('.bar-chart-col[data-key]').forEach(col => {
      col.addEventListener('click', () => this.openCategoryDetail(col.dataset.key ? Number(col.dataset.key) : null, range));
    });
  },

  openPeriodPicker(container) {
    const html = `
      <div class="period-options">
        ${PERIOD_OPTIONS.map(o => `<button type="button" class="period-opt ${this.periodKey === o.key ? 'active' : ''}" data-k="${o.key}">${o.label}</button>`).join('')}
      </div>
      <div id="customRange" style="${this.periodKey === 'custom' ? '' : 'display:none'}">
        <div class="field"><label>Tanggal Awal</label><input type="date" id="fStart" value="${this.customStart || todayISO()}"></div>
        <div class="field"><label>Tanggal Akhir</label><input type="date" id="fEnd" value="${this.customEnd || todayISO()}"></div>
        <button class="btn primary btn-save" id="btnApplyCustom">Terapkan</button>
      </div>
    `;
    const sheet = Sheet.open(html, { title: 'Pilih Periode' });
    const body = sheet.querySelector('.sheet-body');
    body.querySelectorAll('.period-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        body.querySelectorAll('.period-opt').forEach(b => b.classList.toggle('active', b === btn));
        if (btn.dataset.k === 'custom') {
          body.querySelector('#customRange').style.display = '';
          return;
        }
        this.periodKey = btn.dataset.k;
        sheet.close();
        this.render(container);
      });
    });
    const applyBtn = body.querySelector('#btnApplyCustom');
    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        const s = body.querySelector('#fStart').value;
        const e = body.querySelector('#fEnd').value;
        if (!s || !e) { toast('Pilih tanggal awal dan akhir', 'error'); return; }
        if (s > e) { toast('Tanggal awal harus sebelum tanggal akhir', 'error'); return; }
        this.periodKey = 'custom';
        this.customStart = s;
        this.customEnd = e;
        sheet.close();
        this.render(container);
      });
    }
  },

  async openGroupDetail(groupId, range) {
    const isUngrouped = groupId === 'none';
    const group = isUngrouped ? { name: 'Lainnya', icon: '🔖', color: '#94a3b8' } : await DB.get('budgetGroups', groupId);
    const categories = (await DB.getAll('categories')).filter(c => c.type === 'expense' && (isUngrouped ? !c.budgetGroupId : c.budgetGroupId === groupId));
    const catIds = new Set(categories.map(c => c.id));
    const txs = (await DB.getAll('transactions')).filter(t => t.type === 'expense' && t.date >= range.start && t.date <= range.end && catIds.has(t.categoryId));
    const byCat = {};
    txs.forEach(t => { byCat[t.categoryId] = (byCat[t.categoryId] || 0) + t.amount; });
    const rows = categories.filter(c => byCat[c.id]).map(c => ({ cat: c, amt: byCat[c.id] })).sort((a, b) => b.amt - a.amt);
    const total = rows.reduce((s, r) => s + r.amt, 0);
    const maxAmt = rows.length ? rows[0].amt : 1;

    const html = `
      <div class="total-balance-card" style="background:linear-gradient(135deg, ${group.color}, ${group.color})">
        <span>${group.icon} ${group.name} · ${range.label}</span>
        <strong>${formatMoney(total)}</strong>
      </div>
      <div class="recap-list">
        ${rows.length === 0 ? `<div class="empty-state">Belum ada transaksi pada pos ini.</div>` : rows.map(r => `
          <div class="recap-row clickable" data-cat="${r.cat.id}">
            <div class="tx-icon" style="background:${r.cat.color}22;color:${r.cat.color}">${r.cat.icon}</div>
            <div class="recap-info">
              <div class="recap-top"><span>${r.cat.name}</span><strong>${formatMoney(r.amt)}</strong></div>
              <div class="bar-track"><div class="bar-fill" style="width:${(r.amt / maxAmt * 100).toFixed(1)}%;background:${r.cat.color}"></div></div>
              <small>${total ? (r.amt / total * 100).toFixed(1) : 0}% dari pos ini</small>
            </div>
            <div class="chev">›</div>
          </div>
        `).join('')}
      </div>
    `;
    const sheet = Sheet.open(html, { title: 'Detail Anggaran' });
    const body = sheet.querySelector('.sheet-body');
    body.querySelectorAll('[data-cat]').forEach(row => {
      row.addEventListener('click', () => this.openCategoryDetail(Number(row.dataset.cat), range));
    });
  },

  async openCategoryDetail(catId, range) {
    const cat = catId ? await DB.get('categories', catId) : null;
    const type = cat ? cat.type : this.tab;
    const txs = (await DB.getAll('transactions')).filter(t =>
      t.date >= range.start && t.date <= range.end && t.type === type &&
      (catId ? t.categoryId === catId : !t.categoryId)
    );
    const total = txs.reduce((s, t) => s + t.amount, 0);
    const allSubs = cat ? await DB.getByIndex('subcategories', 'categoryId', cat.id) : [];
    const subMap = {};
    txs.forEach(t => {
      const key = t.subCategoryId || 'none';
      subMap[key] = (subMap[key] || 0) + t.amount;
    });
    const subRows = Object.entries(subMap).map(([k, amt]) => {
      const sub = k === 'none' ? null : allSubs.find(s => s.id === Number(k));
      return { label: sub ? sub.name : '(Tanpa sub kategori)', amt };
    }).sort((a, b) => b.amt - a.amt);

    const titleMap = {};
    txs.forEach(t => {
      const key = t.title || '(Tanpa judul)';
      titleMap[key] = (titleMap[key] || 0) + t.amount;
    });
    const titleRows = Object.entries(titleMap).map(([label, amt]) => ({ label, amt })).sort((a, b) => b.amt - a.amt);

    const barColor = cat ? cat.color : '#94a3b8';
    const listHtml = (rowsArr) => {
      if (rowsArr.length === 0) return `<div class="empty-state">Tidak ada data.</div>`;
      const max = rowsArr[0].amt || 1;
      return rowsArr.map(r => `
        <div class="recap-row">
          <div class="recap-info">
            <div class="recap-top"><span>${r.label}</span><strong>${formatMoney(r.amt)}</strong></div>
            <div class="bar-track"><div class="bar-fill" style="width:${(r.amt / max * 100).toFixed(1)}%;background:${barColor}"></div></div>
          </div>
        </div>`).join('');
    };

    const html = `
      <div class="total-balance-card">
        <span>${cat ? cat.icon + ' ' + cat.name : 'Tanpa Kategori'} · ${range.label}</span>
        <strong>${formatMoney(total)}</strong>
      </div>
      <h4 class="section-title">Berdasarkan Sub Kategori</h4>
      <div class="recap-list">${listHtml(subRows)}</div>
      <h4 class="section-title">Berdasarkan Judul</h4>
      <div class="recap-list">${listHtml(titleRows)}</div>
    `;
    Sheet.open(html, { title: 'Detail Kategori' });
  }
};
