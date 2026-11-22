const PageAnggaran = {
  month: currentMonthKey(),

  async render(container) {
    const budgets = (await DB.getAll('budgets')).filter(b => b.month === this.month);
    const categories = await DB.getAll('categories');
    const catMap = Object.fromEntries(categories.map(c => [c.id, c]));
    const groups = (await DB.getAll('budgetGroups')).sort((a, b) => a.order - b.order);
    const txs = (await DB.getAll('transactions')).filter(t => t.type === 'expense' && monthKeyOf(t.date) === this.month);

    const spentByCat = {};
    txs.forEach(t => { spentByCat[t.categoryId] = (spentByCat[t.categoryId] || 0) + t.amount; });

    const totalBudget = budgets.reduce((s, b) => s + b.amount, 0);
    const totalSpent = budgets.reduce((s, b) => s + (spentByCat[b.categoryId] || 0), 0);

    const byGroup = {};
    budgets.forEach(b => {
      const cat = catMap[b.categoryId];
      const gid = cat ? cat.budgetGroupId : null;
      (byGroup[gid] = byGroup[gid] || []).push(b);
    });

    container.innerHTML = `
      <div class="page-head">
        <div class="month-switch">
          <button class="icon-btn" id="prevMonth">‹</button>
          <strong>${formatMonthLabel(this.month)}</strong>
          <button class="icon-btn" id="nextMonth">›</button>
        </div>
        <button class="btn primary small" id="btnAddBudget">+ Anggaran</button>
      </div>
      ${budgets.length ? (() => {
        const overallPct = totalBudget ? (totalSpent / totalBudget * 100) : 0;
        const ringColor = overallPct > 100 ? '#ef4444' : (overallPct > 85 ? '#f97316' : '#22c55e');
        return `
      <div class="ring-header">
        ${progressRingHtml(overallPct, ringColor)}
        <div class="ring-header-text">
          <div class="ring-title">Total Anggaran Terpakai Bulan Ini</div>
          <div class="ring-value">${formatMoney(totalSpent)} <span style="font-weight:400;color:var(--text-muted);font-size:12.5px">/ ${formatMoney(totalBudget)}</span></div>
        </div>
      </div>`;
      })() : ''}
      <div class="budget-list">
        ${budgets.length === 0 ? `<div class="empty-state"><span class="empty-icon">📊</span>Belum ada anggaran bulan ini.<br>Tap "+ Anggaran" untuk membuat per pos (Living, Investing, Playing, Giving, Liability).</div>` : groups.filter(g => byGroup[g.id]).map(g => {
          const groupBudgets = byGroup[g.id];
          const groupSpent = groupBudgets.reduce((s, b) => s + (spentByCat[b.categoryId] || 0), 0);
          const groupTotal = groupBudgets.reduce((s, b) => s + b.amount, 0);
          return `
          <div class="budget-group-section">
            <div class="budget-section-head" style="color:${g.color}">
              <span>${g.icon} ${g.name}</span>
              <strong>${formatMoney(groupSpent)} / ${formatMoney(groupTotal)}</strong>
            </div>
            ${groupBudgets.map(b => {
              const cat = catMap[b.categoryId];
              const spent = spentByCat[b.categoryId] || 0;
              const pct = b.amount ? Math.min(100, (spent / b.amount) * 100) : 0;
              const over = spent > b.amount;
              return `
              <div class="budget-row" data-id="${b.id}">
                <div class="recap-row" style="padding:0">
                  <div class="tx-icon" style="background:${cat ? cat.color : '#94a3b8'}22;color:${cat ? cat.color : '#94a3b8'}">${cat ? cat.icon : '•'}</div>
                  <div class="recap-info">
                    <div class="recap-top"><span>${cat ? cat.name : '-'}</span><strong class="${over ? 'amt-out' : ''}">${formatMoney(spent)} / ${formatMoney(b.amount)}</strong></div>
                    <div class="bar-track"><div class="bar-fill ${over ? 'over' : ''}" style="width:${pct}%;background:${over ? '#ef4444' : g.color}"></div></div>
                    <small>${over ? 'Melebihi anggaran!' : pct.toFixed(0) + '% terpakai'}</small>
                  </div>
                </div>
              </div>`;
            }).join('')}
          </div>`;
        }).join('')}
      </div>
    `;

    container.querySelector('#prevMonth').onclick = () => { this.month = shiftMonthKey(this.month, -1); this.render(container); };
    container.querySelector('#nextMonth').onclick = () => { this.month = shiftMonthKey(this.month, 1); this.render(container); };
    container.querySelector('#btnAddBudget').onclick = () => this.openForm();
    container.querySelectorAll('.budget-row').forEach(row => {
      row.addEventListener('click', () => this.openForm(Number(row.dataset.id)));
    });
  },

  async openForm(editId = null) {
    let editing = editId ? await DB.get('budgets', editId) : null;
    const groups = (await DB.getAll('budgetGroups')).sort((a, b) => a.order - b.order);
    const categories = (await DB.getAll('categories')).filter(c => c.type === 'expense');
    const existing = (await DB.getAll('budgets')).filter(b => b.month === this.month);
    const editingCat = editing ? categories.find(c => c.id === editing.categoryId) : null;

    let state = {
      budgetGroupId: editingCat ? editingCat.budgetGroupId : (groups[0] ? groups[0].id : null),
      categoryId: editing ? editing.categoryId : null,
      amount: editing ? editing.amount : 0,
    };
    const html = `
      <div class="tx-form">
        <div class="field">
          <label>Anggaran (Pos)</label>
          <select id="fGroup">${groups.map(g => `<option value="${g.id}">${g.icon} ${g.name}</option>`).join('')}</select>
        </div>
        <div class="field">
          <label>Kategori</label>
          <select id="fCategory"></select>
        </div>
        <div class="field">
          <label>Batas Anggaran (${formatMonthLabel(this.month)})</label>
          <input type="text" id="fAmountDisplay" readonly value="${formatMoney(state.amount)}">
        </div>
        <div id="numpadHost"></div>
        <button class="btn primary btn-save" id="btnSave">${editing ? 'Simpan Perubahan' : 'Simpan Anggaran'}</button>
        ${editing ? `<button class="btn danger btn-save" id="btnDelete" style="margin-top:8px">Hapus Anggaran</button>` : ''}
      </div>
    `;
    const sheet = Sheet.open(html, { title: editing ? 'Edit Anggaran' : 'Tambah Anggaran' });
    const body = sheet.querySelector('.sheet-body');
    const groupSel = body.querySelector('#fGroup');
    groupSel.value = state.budgetGroupId;

    function refreshCategorySelect() {
      const relevant = categories.filter(c => c.budgetGroupId === state.budgetGroupId);
      const catSelect = body.querySelector('#fCategory');
      catSelect.innerHTML = relevant.length
        ? relevant.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('')
        : `<option value="">(belum ada kategori di pos ini)</option>`;
      if (!state.categoryId || !relevant.find(c => c.id === state.categoryId)) {
        state.categoryId = relevant[0] ? relevant[0].id : null;
      }
      if (state.categoryId) catSelect.value = state.categoryId;
    }
    refreshCategorySelect();

    groupSel.addEventListener('change', (e) => {
      state.budgetGroupId = Number(e.target.value);
      state.categoryId = null;
      refreshCategorySelect();
    });
    body.querySelector('#fCategory').addEventListener('change', (e) => { state.categoryId = e.target.value ? Number(e.target.value) : null; });

    const numpad = createNumpad({
      initial: state.amount,
      onChange: (v) => { state.amount = v; body.querySelector('#fAmountDisplay').value = formatMoney(v); }
    });
    body.querySelector('#numpadHost').appendChild(numpad);

    body.querySelector('#btnSave').addEventListener('click', async () => {
      if (!state.categoryId) { toast('Pilih kategori', 'error'); return; }
      if (!state.amount || state.amount <= 0) { toast('Isi nominal anggaran', 'error'); return; }
      const dup = existing.find(b => b.categoryId === state.categoryId && (!editing || b.id !== editing.id));
      if (dup) { toast('Kategori ini sudah punya anggaran bulan ini', 'error'); return; }
      const record = { categoryId: Number(state.categoryId), amount: Math.round(state.amount), month: this.month };
      if (editing) { record.id = editing.id; await DB.put('budgets', record); toast('Anggaran diperbarui'); }
      else { await DB.add('budgets', record); toast('Anggaran ditambahkan'); }
      sheet.close();
      App.refreshCurrentPage();
    });

    if (editing) {
      body.querySelector('#btnDelete').addEventListener('click', async () => {
        const ok = await confirmDialog('Hapus anggaran ini?');
        if (!ok) return;
        await DB.delete('budgets', editing.id);
        sheet.close();
        toast('Anggaran dihapus');
        App.refreshCurrentPage();
      });
    }
  }
};
