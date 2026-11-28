const PageTransaksi = {
  filterMonth: currentMonthKey(),

  async getQuickTitles() {
    const txs = await DB.getAll('transactions');
    const map = {};
    txs.forEach(t => {
      if (!t.title || t.type === 'transfer') return;
      const entry = map[t.title] || { title: t.title, count: 0, date: '', amount: 0, categoryId: null, subCategoryId: null, type: t.type };
      entry.count++;
      if (t.date >= entry.date) { entry.date = t.date; entry.amount = t.amount; entry.categoryId = t.categoryId; entry.subCategoryId = t.subCategoryId; entry.type = t.type; }
      map[t.title] = entry;
    });
    return Object.values(map).sort((a, b) => b.count - a.count).slice(0, 8);
  },

  async render(container) {
    const txs = await DB.getAll('transactions');
    const accounts = (await DB.getAll('accounts')).sort((a, b) => a.order - b.order);
    const categories = await DB.getAll('categories');
    const groups = await DB.getAll('budgetGroups');
    const accMap = Object.fromEntries(accounts.map(a => [a.id, a]));
    const catMap = Object.fromEntries(categories.map(c => [c.id, c]));
    const groupMap = Object.fromEntries(groups.map(g => [g.id, g]));
    const quickTitles = await this.getQuickTitles();

    let totalBalance = 0;
    const accBalances = {};
    for (const acc of accounts) {
      const bal = await PageRekening.computeBalance(acc.id, txs);
      accBalances[acc.id] = bal;
      totalBalance += bal;
    }

    const monthTxs = txs.filter(t => monthKeyOf(t.date) === this.filterMonth)
      .sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
    const prevMonthKey = shiftMonthKey(this.filterMonth, -1);
    const prevTxs = txs.filter(t => monthKeyOf(t.date) === prevMonthKey);

    const income = monthTxs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = monthTxs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const prevIncome = prevTxs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const prevExpense = prevTxs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

    const dateGroups = {};
    monthTxs.forEach(t => {
      (dateGroups[t.date] = dateGroups[t.date] || []).push(t);
    });
    const dateKeys = Object.keys(dateGroups).sort().reverse();

    container.innerHTML = `
      <div class="page-head">
        <div class="month-switch">
          <button class="icon-btn" id="prevMonth">‹</button>
          <strong>${formatMonthLabel(this.filterMonth)}</strong>
          <button class="icon-btn" id="nextMonth">›</button>
        </div>
      </div>
      <div class="summary-row">
        ${summaryCardHtml({ icon: '↓', iconBg: 'color-mix(in srgb, var(--income) 18%, transparent)', label: 'Pemasukan', value: formatMoney(income), cls: 'income', delta: deltaBadge(income, prevIncome, 'up') })}
        ${summaryCardHtml({ icon: '↑', iconBg: 'color-mix(in srgb, var(--expense) 18%, transparent)', label: 'Pengeluaran', value: formatMoney(expense), cls: 'expense', delta: deltaBadge(expense, prevExpense, 'down') })}
      </div>

      ${accounts.length > 0 ? `
      <div class="section-title-row">
        <h4 class="section-title" style="margin:4px 0 10px">Rekening · ${formatMoney(totalBalance)}</h4>
        <button class="link-btn-plain" id="goRekening">Lihat Semua</button>
      </div>
      <div class="mini-card-scroll">
        ${accounts.map(acc => `
          <div class="mini-card" data-id="${acc.id}" style="background:linear-gradient(135deg, ${acc.color}, color-mix(in srgb, ${acc.color} 55%, #0f172a))">
            <span class="mini-card-icon">${acc.icon}</span>
            <strong>${formatMoney(accBalances[acc.id])}</strong>
            <span class="mini-card-name">${acc.name}</span>
          </div>`).join('')}
      </div>` : ''}

      ${quickTitles.length > 0 ? `
      <h4 class="section-title">Tambah Cepat</h4>
      <div class="quick-add-scroll">
        ${quickTitles.map((q, i) => {
          const cat = catMap[q.categoryId];
          return `
          <button type="button" class="quick-add-item" data-idx="${i}">
            <span class="quick-add-avatar" style="background:${cat ? cat.color : '#94a3b8'}22;color:${cat ? cat.color : '#94a3b8'}">${cat ? cat.icon : '🏷️'}</span>
            <span class="quick-add-label">${q.title}</span>
          </button>`;
        }).join('')}
      </div>` : ''}

      <h4 class="section-title">Transaksi Terbaru</h4>
      <div class="tx-list">
        ${dateKeys.length === 0 ? `<div class="empty-state"><span class="empty-icon">🧾</span>Belum ada transaksi bulan ini.<br>Tap tombol + untuk menambah.<button class="btn primary small" id="emptyAddBtn">+ Tambah Transaksi</button></div>` : ''}
        ${dateKeys.map(date => `
          <div class="tx-date-label">${formatDateHuman(date)}</div>
          ${dateGroups[date].map(t => this.rowHtml(t, accMap, catMap, groupMap)).join('')}
        `).join('')}
      </div>
    `;

    container.querySelector('#prevMonth').onclick = () => { this.filterMonth = shiftMonthKey(this.filterMonth, -1); this.render(container); };
    container.querySelector('#nextMonth').onclick = () => { this.filterMonth = shiftMonthKey(this.filterMonth, 1); this.render(container); };
    container.querySelectorAll('.tx-row').forEach(row => {
      row.addEventListener('click', () => this.openForm(Number(row.dataset.id)));
    });
    const goRekening = container.querySelector('#goRekening');
    if (goRekening) goRekening.onclick = () => App.navigate('rekening');
    container.querySelectorAll('.mini-card').forEach(card => {
      card.addEventListener('click', () => PageRekening.openForm(Number(card.dataset.id)));
    });
    container.querySelectorAll('.quick-add-item').forEach(btn => {
      btn.addEventListener('click', () => this.openForm(null, quickTitles[Number(btn.dataset.idx)]));
    });
    const emptyAddBtn = container.querySelector('#emptyAddBtn');
    if (emptyAddBtn) emptyAddBtn.onclick = () => this.openForm();
  },

  rowHtml(t, accMap, catMap, groupMap) {
    const cat = catMap[t.categoryId];
    const group = cat && cat.budgetGroupId ? groupMap[cat.budgetGroupId] : null;
    const acc = accMap[t.accountId];
    const isTransfer = t.type === 'transfer';
    const sign = t.type === 'income' ? '+' : (t.type === 'expense' ? '-' : '');
    const colorClass = t.type === 'income' ? 'amt-in' : (t.type === 'expense' ? 'amt-out' : 'amt-transfer');
    const subParts = isTransfer
      ? [`${acc ? acc.name : '-'} → ${accMap[t.toAccountId] ? accMap[t.toAccountId].name : '-'}`]
      : [group ? `${group.icon} ${group.name}` : null, cat ? cat.name : null, acc ? acc.name : null].filter(Boolean);
    return `
      <div class="tx-row" data-id="${t.id}">
        <div class="tx-icon" style="background:${cat ? cat.color : '#94a3b8'}22;color:${cat ? cat.color : '#94a3b8'}">${isTransfer ? '🔁' : (cat ? cat.icon : '•')}</div>
        <div class="tx-main">
          <div class="tx-title">${t.title || (cat ? cat.name : 'Transaksi')}</div>
          <div class="tx-sub">${subParts.join(' · ')}</div>
        </div>
        <div class="tx-amount ${colorClass}">${sign}${formatMoney(Math.abs(t.amount)).replace(/^-/, '')}</div>
      </div>`;
  },

  async openForm(editId = null, prefill = null) {
    const accounts = (await DB.getAll('accounts')).sort((a, b) => a.order - b.order);
    const groups = (await DB.getAll('budgetGroups')).sort((a, b) => a.order - b.order);
    const allTx = await DB.getAll('transactions');
    let editing = null;
    if (editId) editing = await DB.get('transactions', editId);

    let categories = await DB.getAll('categories');
    const refCatId = editing ? editing.categoryId : (prefill ? prefill.categoryId : null);
    let catById = refCatId ? categories.find(c => c.id === refCatId) : null;

    let state = {
      type: editing ? editing.type : (prefill ? prefill.type : 'expense'),
      date: editing ? editing.date : todayISO(),
      accountId: editing ? editing.accountId : (accounts[0] ? accounts[0].id : null),
      toAccountId: editing ? editing.toAccountId : null,
      budgetGroupId: catById ? catById.budgetGroupId : (groups[0] ? groups[0].id : null),
      categoryId: editing ? editing.categoryId : (prefill ? prefill.categoryId : null),
      subCategoryId: editing ? editing.subCategoryId : (prefill ? prefill.subCategoryId : null),
      title: editing ? (editing.title || '') : (prefill ? prefill.title : ''),
      note: editing ? (editing.note || '') : '',
      amount: editing ? editing.amount : (prefill ? prefill.amount : 0),
    };

    const html = `
      <div class="tx-form">
        <div class="seg-group" id="typeSeg"></div>
        <div class="field">
          <label>Tanggal</label>
          <input type="date" id="fDate" value="${state.date}">
        </div>
        <div class="field" id="accountField">
          <label id="accountLabel">Rekening</label>
          <select id="fAccount"></select>
        </div>
        <div class="field" id="toAccountField" style="display:none">
          <label>Ke Rekening</label>
          <select id="fToAccount"></select>
        </div>
        <div class="field" style="position:relative" id="titleField">
          <label>Judul</label>
          <input type="text" id="fTitle" placeholder="cth: Kebutuhan Suami, Ngopi Suami..." autocomplete="off" value="${state.title}">
          <small class="field-hint">Ketik judul yang pernah dipakai → Anggaran, Kategori & Sub Kategori terisi otomatis.</small>
        </div>
        <div class="history-chips" id="historyChips"></div>
        <div class="field" id="groupField">
          <label>Anggaran</label>
          <select id="fGroup"></select>
        </div>
        <div class="field" id="categoryField">
          <label>Kategori</label>
          <select id="fCategory"></select>
        </div>
        <div class="field" id="subCategoryField">
          <label>Sub Kategori</label>
          <select id="fSubCategory"></select>
        </div>
        <div class="field">
          <label>Catatan (opsional)</label>
          <input type="text" id="fNote" placeholder="Catatan tambahan" value="${state.note || ''}">
        </div>
        <div id="numpadHost"></div>
        <button class="btn primary btn-save" id="btnSave">${editing ? 'Simpan Perubahan' : 'Simpan Transaksi'}</button>
        ${editing ? `<button class="btn danger btn-save" id="btnDelete" style="margin-top:8px">Hapus Transaksi</button>` : ''}
      </div>
    `;

    const sheet = Sheet.open(html, { title: editing ? 'Edit Transaksi' : 'Tambah Transaksi' });
    const body = sheet.querySelector('.sheet-body');

    const typeOptions = [
      { value: 'expense', label: 'Keluar', color: '#ef4444' },
      { value: 'income', label: 'Masuk', color: '#22c55e' },
      { value: 'transfer', label: 'Transfer', color: '#3b82f6' },
    ];
    function onTypeChange(v) {
      state.type = v;
      state.categoryId = null;
      state.subCategoryId = null;
      segmented(body.querySelector('#typeSeg'), typeOptions, state.type, onTypeChange);
      refreshForType();
    }
    segmented(body.querySelector('#typeSeg'), typeOptions, state.type, onTypeChange);

    function fillAccountSelect(select, excludeId) {
      select.innerHTML = accounts.filter(a => a.id !== excludeId).map(a =>
        `<option value="${a.id}">${a.icon} ${a.name}</option>`).join('');
    }
    fillAccountSelect(body.querySelector('#fAccount'));
    fillAccountSelect(body.querySelector('#fToAccount'));
    if (state.accountId) body.querySelector('#fAccount').value = state.accountId;

    function refreshGroupSelect() {
      const groupSelect = body.querySelector('#fGroup');
      groupSelect.innerHTML = groups.map(g => `<option value="${g.id}">${g.icon} ${g.name}</option>`).join('');
      if (!state.budgetGroupId && groups[0]) state.budgetGroupId = groups[0].id;
      groupSelect.value = state.budgetGroupId;
    }

    function refreshCategorySelect() {
      let relevant;
      if (state.type === 'income') {
        relevant = categories.filter(c => c.type === 'income');
      } else {
        relevant = categories.filter(c => c.type === 'expense' && c.budgetGroupId === state.budgetGroupId);
      }
      const catSelect = body.querySelector('#fCategory');
      catSelect.innerHTML = relevant.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('')
        + `<option value="__new__">➕ Tambah Kategori Baru...</option>`;
      if (!state.categoryId || !relevant.find(c => c.id === state.categoryId)) {
        state.categoryId = relevant[0] ? relevant[0].id : null;
      }
      if (state.categoryId) catSelect.value = state.categoryId;
      refreshSubCategorySelect();
    }

    async function refreshSubCategorySelect() {
      const subs = state.categoryId ? await DB.getByIndex('subcategories', 'categoryId', state.categoryId) : [];
      const subSelect = body.querySelector('#fSubCategory');
      subSelect.innerHTML = subs.map(s => `<option value="${s.id}">${s.name}</option>`).join('')
        + `<option value="__new__">➕ Tambah Sub Kategori Baru...</option>`;
      if (state.subCategoryId && subs.find(s => s.id === state.subCategoryId)) {
        subSelect.value = state.subCategoryId;
      } else if (subs[0]) {
        state.subCategoryId = subs[0].id;
        subSelect.value = subs[0].id;
      } else {
        state.subCategoryId = null;
      }
    }

    function refreshForType() {
      const isTransfer = state.type === 'transfer';
      const isExpense = state.type === 'expense';
      body.querySelector('#toAccountField').style.display = isTransfer ? '' : 'none';
      body.querySelector('#groupField').style.display = (isTransfer || !isExpense) ? 'none' : '';
      body.querySelector('#categoryField').style.display = isTransfer ? 'none' : '';
      body.querySelector('#subCategoryField').style.display = isTransfer ? 'none' : '';
      body.querySelector('#titleField').style.display = isTransfer ? 'none' : '';
      body.querySelector('#historyChips').style.display = isTransfer ? 'none' : '';
      body.querySelector('#accountLabel').textContent = isTransfer ? 'Dari Rekening' : 'Rekening';
      if (!isTransfer) {
        if (isExpense) refreshGroupSelect();
        refreshCategorySelect();
      }
    }
    refreshForType();

    body.querySelector('#fAccount').addEventListener('change', (e) => { state.accountId = Number(e.target.value); });
    body.querySelector('#fToAccount').addEventListener('change', (e) => { state.toAccountId = Number(e.target.value); });
    body.querySelector('#fGroup').addEventListener('change', (e) => {
      state.budgetGroupId = Number(e.target.value);
      state.categoryId = null;
      refreshCategorySelect();
    });
    body.querySelector('#fCategory').addEventListener('change', async (e) => {
      if (e.target.value === '__new__') {
        const created = await openQuickCategoryForm(state.type, state.budgetGroupId);
        if (created) {
          categories = await DB.getAll('categories');
          state.categoryId = created.id;
          refreshCategorySelect();
        } else {
          e.target.value = state.categoryId || '';
        }
        return;
      }
      state.categoryId = Number(e.target.value);
      refreshSubCategorySelect();
    });
    body.querySelector('#fSubCategory').addEventListener('change', async (e) => {
      if (e.target.value === '__new__') {
        const created = await openQuickSubCategoryForm(state.categoryId);
        if (created) {
          state.subCategoryId = created.id;
          await refreshSubCategorySelect();
        } else {
          e.target.value = state.subCategoryId || '';
        }
        return;
      }
      state.subCategoryId = Number(e.target.value);
    });
    body.querySelector('#fDate').addEventListener('change', (e) => { state.date = e.target.value; });
    body.querySelector('#fNote').addEventListener('input', (e) => { state.note = e.target.value; });

    const titleInput = body.querySelector('#fTitle');
    const historyChips = body.querySelector('#historyChips');

    function renderHistoryChips(query) {
      const matches = allTx.filter(t => t.title && t.title.toLowerCase() === query.toLowerCase() && t.id !== editId);
      const amounts = [...new Set(matches.map(t => t.amount))].slice(0, 5);
      if (amounts.length === 0) { historyChips.innerHTML = ''; return; }
      historyChips.innerHTML = `<small class="chips-label">Riwayat nominal "${query}"</small><div class="chips-row">${
        amounts.map(a => `<button type="button" class="chip" data-a="${a}">${formatMoney(a)}</button>`).join('')
      }</div>`;
      historyChips.querySelectorAll('.chip').forEach(c => {
        c.addEventListener('click', () => {
          const val = Number(c.dataset.a);
          state.amount = val;
          numpad.setValue(val);
        });
      });
    }

    attachAutocomplete(
      titleInput,
      (query) => {
        if (!query) return [];
        const seen = new Set();
        const out = [];
        for (const t of allTx) {
          if (!t.title || t.type !== state.type) continue;
          const key = t.title.toLowerCase();
          if (!key.includes(query.toLowerCase()) || seen.has(key)) continue;
          seen.add(key);
          out.push({ label: t.title, value: t.title, meta: formatMoney(t.amount), categoryId: t.categoryId, subCategoryId: t.subCategoryId });
          if (out.length >= 8) break;
        }
        return out;
      },
      (item) => {
        titleInput.value = item.value;
        state.title = item.value;
        const cat = categories.find(c => c.id === item.categoryId);
        if (cat) {
          if (cat.type === 'expense' && cat.budgetGroupId) {
            state.budgetGroupId = cat.budgetGroupId;
            refreshGroupSelect();
          }
          state.categoryId = cat.id;
          refreshCategorySelect();
          body.querySelector('#fCategory').value = state.categoryId;
          if (item.subCategoryId) {
            state.subCategoryId = item.subCategoryId;
            refreshSubCategorySelect().then(() => { body.querySelector('#fSubCategory').value = state.subCategoryId; });
          }
        }
        renderHistoryChips(item.value);
      }
    );
    titleInput.addEventListener('input', () => {
      state.title = titleInput.value;
      renderHistoryChips(titleInput.value);
    });
    if (state.title) renderHistoryChips(state.title);

    const numpad = createNumpad({
      initial: state.amount,
      onChange: (v) => { state.amount = v; }
    });
    body.querySelector('#numpadHost').appendChild(numpad);

    body.querySelector('#btnSave').addEventListener('click', async () => {
      if (!state.amount || state.amount <= 0) { toast('Nominal belum diisi', 'error'); return; }
      if (state.type === 'transfer') {
        if (!state.accountId || !state.toAccountId) { toast('Pilih rekening asal & tujuan', 'error'); return; }
        if (state.accountId === state.toAccountId) { toast('Rekening asal dan tujuan tidak boleh sama', 'error'); return; }
      } else if (!state.categoryId) {
        toast('Pilih kategori', 'error'); return;
      }
      const record = {
        type: state.type,
        date: state.date,
        accountId: Number(state.accountId),
        toAccountId: state.type === 'transfer' ? Number(state.toAccountId) : null,
        categoryId: state.type === 'transfer' ? null : state.categoryId,
        subCategoryId: state.type === 'transfer' ? null : state.subCategoryId,
        title: state.type === 'transfer' ? 'Transfer Antar Rekening' : (state.title || ''),
        note: state.note || '',
        amount: Math.round(state.amount),
      };
      if (editing) {
        record.id = editing.id;
        await DB.put('transactions', record);
        toast('Transaksi diperbarui');
      } else {
        await DB.add('transactions', record);
        toast('Transaksi disimpan');
      }
      sheet.close();
      App.refreshCurrentPage();
    });

    if (editing) {
      body.querySelector('#btnDelete').addEventListener('click', async () => {
        const ok = await confirmDialog('Hapus transaksi ini? Tindakan tidak dapat dibatalkan.');
        if (!ok) return;
        await DB.delete('transactions', editing.id);
        sheet.close();
        toast('Transaksi dihapus');
        App.refreshCurrentPage();
      });
    }
  }
};

/* Quick-add used from inside the transaction form. Resolves to the created
   category/subcategory record, or null if the user cancelled. */
function openQuickCategoryForm(type, budgetGroupId) {
  return new Promise((resolve) => {
    const colors = ['#22c55e', '#3b82f6', '#a855f7', '#f97316', '#ef4444', '#06b6d4', '#eab308', '#64748b', '#ec4899', '#16a34a'];
    const icons = ['🏷️','🍔','🚗','🏠','💊','📚','🎬','🤝','💰','📈','➕','➖','🛒','👕','🐾','✈️','🎁','☕'];
    let picked = { icon: icons[0], color: colors[0] };
    const html = `
      <div class="tx-form">
        <div class="field"><label>Nama Kategori</label><input type="text" id="qName" placeholder="cth: Kebutuhan Suami"></div>
        <div class="field"><label>Icon</label><div class="icon-picker" id="qIcons">${icons.map(i => `<button type="button" class="icon-opt ${i === picked.icon ? 'active' : ''}" data-i="${i}">${i}</button>`).join('')}</div></div>
        <div class="field"><label>Warna</label><div class="color-picker" id="qColors">${colors.map(c => `<button type="button" class="color-opt ${c === picked.color ? 'active' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div></div>
        <button class="btn primary btn-save" id="qSave">Tambah Kategori</button>
      </div>`;
    let resolved = false;
    const sheet = Sheet.open(html, {
      title: 'Kategori Baru',
      onClose: () => { if (!resolved) resolve(null); }
    });
    const body = sheet.querySelector('.sheet-body');
    body.querySelector('#qIcons').addEventListener('click', (e) => {
      const btn = e.target.closest('.icon-opt'); if (!btn) return;
      picked.icon = btn.dataset.i;
      body.querySelectorAll('.icon-opt').forEach(b => b.classList.toggle('active', b === btn));
    });
    body.querySelector('#qColors').addEventListener('click', (e) => {
      const btn = e.target.closest('.color-opt'); if (!btn) return;
      picked.color = btn.dataset.c;
      body.querySelectorAll('.color-opt').forEach(b => b.classList.toggle('active', b === btn));
    });
    body.querySelector('#qSave').addEventListener('click', async () => {
      const name = body.querySelector('#qName').value.trim();
      if (!name) { toast('Nama kategori wajib diisi', 'error'); return; }
      const id = await addCategoryWithSubs(name, type, type === 'expense' ? budgetGroupId : null, picked.icon, picked.color);
      resolved = true;
      toast('Kategori ditambahkan');
      sheet.close();
      resolve({ id });
    });
  });
}

function openQuickSubCategoryForm(categoryId) {
  return new Promise((resolve) => {
    const html = `
      <div class="tx-form">
        <div class="field"><label>Nama Sub Kategori</label><input type="text" id="qSubName" placeholder="cth: Belanja Bulanan"></div>
        <button class="btn primary btn-save" id="qSave">Tambah Sub Kategori</button>
      </div>`;
    let resolved = false;
    const sheet = Sheet.open(html, {
      title: 'Sub Kategori Baru',
      onClose: () => { if (!resolved) resolve(null); }
    });
    const body = sheet.querySelector('.sheet-body');
    body.querySelector('#qSave').addEventListener('click', async () => {
      const name = body.querySelector('#qSubName').value.trim();
      if (!name) { toast('Nama wajib diisi', 'error'); return; }
      const id = await DB.add('subcategories', { categoryId, name });
      resolved = true;
      toast('Sub kategori ditambahkan');
      sheet.close();
      resolve({ id, name });
    });
  });
}
