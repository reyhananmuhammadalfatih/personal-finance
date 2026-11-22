const PageHutang = {
  tab: 'hutang',

  async render(container) {
    const debts = (await DB.getAll('debts')).filter(d => d.type === this.tab)
      .sort((a, b) => (a.status === b.status ? 0 : (a.status === 'belum' ? -1 : 1)));

    const totalActive = debts.filter(d => d.status === 'belum').reduce((s, d) => s + (d.amount - (d.paid || 0)), 0);

    container.innerHTML = `
      <div class="page-head">
        <h2>Hutang / Piutang</h2>
        <button class="btn primary small" id="btnAdd">+ Tambah</button>
      </div>
      <div class="seg-group" id="tabSeg"></div>
      <div class="total-balance-card ${this.tab === 'hutang' ? 'expense' : 'income'}">
        <span>${this.tab === 'hutang' ? 'Total Hutang Belum Lunas' : 'Total Piutang Belum Lunas'}</span>
        <strong>${formatMoney(totalActive)}</strong>
      </div>
      <div class="debt-list">
        ${debts.length === 0 ? `<div class="empty-state"><span class="empty-icon">🤝</span>Belum ada data ${this.tab === 'hutang' ? 'hutang' : 'piutang'}.<button class="btn primary small" id="emptyAddDebtBtn">+ Tambah</button></div>` : debts.map(d => {
          const remaining = d.amount - (d.paid || 0);
          const pct = d.amount ? Math.min(100, (d.paid || 0) / d.amount * 100) : 0;
          const isOverdue = d.status === 'belum' && d.dueDate && d.dueDate < todayISO();
          const pill = d.status === 'lunas'
            ? `<span class="status-pill done">Lunas ✓</span>`
            : (isOverdue ? `<span class="status-pill overdue">Jatuh Tempo</span>` : `<span class="status-pill pending">Berjalan</span>`);
          return `
          <div class="debt-row ${d.status === 'lunas' ? 'is-done' : ''} ${isOverdue ? 'is-overdue' : ''}" data-id="${d.id}">
            <div class="tx-main">
              <div class="tx-title">${d.person}</div>
              <div class="tx-sub">${d.note ? d.note + ' · ' : ''}${d.dueDate ? 'Jatuh tempo ' + formatDateShort(d.dueDate) : formatDateShort(d.date)}</div>
              ${d.status !== 'lunas' ? `<div class="bar-track" style="margin-top:6px"><div class="bar-fill" style="width:${pct.toFixed(1)}%;background:${this.tab === 'hutang' ? 'var(--expense)' : 'var(--income)'}"></div></div>` : ''}
              ${pill}
            </div>
            <div class="debt-amt">
              <strong>${formatMoney(remaining)}</strong>
              <small>${d.status === 'lunas' ? 'Lunas' : 'dari ' + formatMoney(d.amount)}</small>
            </div>
          </div>`;
        }).join('')}
      </div>
    `;

    segmented(container.querySelector('#tabSeg'), [
      { value: 'hutang', label: 'Hutang (saya berhutang)', color: '#ef4444' },
      { value: 'piutang', label: 'Piutang (orang berhutang)', color: '#22c55e' },
    ], this.tab, (v) => { this.tab = v; this.render(container); });

    container.querySelector('#btnAdd').onclick = () => this.openForm();
    container.querySelectorAll('.debt-row').forEach(row => {
      row.addEventListener('click', () => this.openDetail(Number(row.dataset.id)));
    });
    const emptyBtn = container.querySelector('#emptyAddDebtBtn');
    if (emptyBtn) emptyBtn.onclick = () => this.openForm();
  },

  async openForm(editId = null) {
    let editing = editId ? await DB.get('debts', editId) : null;
    let state = {
      type: editing ? editing.type : this.tab,
      person: editing ? editing.person : '',
      amount: editing ? editing.amount : 0,
      date: editing ? editing.date : todayISO(),
      dueDate: editing ? (editing.dueDate || '') : '',
      note: editing ? (editing.note || '') : '',
    };
    const html = `
      <div class="tx-form">
        <div class="seg-group" id="typeSeg"></div>
        <div class="field">
          <label>Nama Orang / Pihak</label>
          <input type="text" id="fPerson" value="${state.person}" placeholder="cth: Budi, Koperasi RT">
        </div>
        <div class="field">
          <label>Tanggal</label>
          <input type="date" id="fDate" value="${state.date}">
        </div>
        <div class="field">
          <label>Jatuh Tempo (opsional)</label>
          <input type="date" id="fDue" value="${state.dueDate}">
        </div>
        <div class="field">
          <label>Catatan (opsional)</label>
          <input type="text" id="fNote" value="${state.note}" placeholder="cth: Pinjaman modal usaha">
        </div>
        <div class="field">
          <label>Nominal</label>
          <input type="text" id="fAmountDisplay" readonly value="${formatMoney(state.amount)}">
        </div>
        <div id="numpadHost"></div>
        <button class="btn primary btn-save" id="btnSave">${editing ? 'Simpan Perubahan' : 'Simpan'}</button>
        ${editing ? `<button class="btn danger btn-save" id="btnDelete" style="margin-top:8px">Hapus</button>` : ''}
      </div>
    `;
    const sheet = Sheet.open(html, { title: editing ? 'Edit Data' : 'Tambah Hutang/Piutang' });
    const body = sheet.querySelector('.sheet-body');

    const debtTypeOptions = [
      { value: 'hutang', label: 'Saya Berhutang', color: '#ef4444' },
      { value: 'piutang', label: 'Orang Berhutang ke Saya', color: '#22c55e' },
    ];
    function onDebtTypeChange(v) {
      state.type = v;
      segmented(body.querySelector('#typeSeg'), debtTypeOptions, state.type, onDebtTypeChange);
    }
    segmented(body.querySelector('#typeSeg'), debtTypeOptions, state.type, onDebtTypeChange);

    body.querySelector('#fPerson').addEventListener('input', (e) => state.person = e.target.value);
    body.querySelector('#fDate').addEventListener('change', (e) => state.date = e.target.value);
    body.querySelector('#fDue').addEventListener('change', (e) => state.dueDate = e.target.value);
    body.querySelector('#fNote').addEventListener('input', (e) => state.note = e.target.value);

    const numpad = createNumpad({
      initial: state.amount,
      onChange: (v) => { state.amount = v; body.querySelector('#fAmountDisplay').value = formatMoney(v); }
    });
    body.querySelector('#numpadHost').appendChild(numpad);

    body.querySelector('#btnSave').addEventListener('click', async () => {
      if (!state.person.trim()) { toast('Nama pihak wajib diisi', 'error'); return; }
      if (!state.amount || state.amount <= 0) { toast('Isi nominal', 'error'); return; }
      const record = {
        type: state.type, person: state.person.trim(), amount: Math.round(state.amount),
        date: state.date, dueDate: state.dueDate || null, note: state.note || '',
        paid: editing ? (editing.paid || 0) : 0,
        status: editing ? editing.status : 'belum',
        payments: editing ? (editing.payments || []) : [],
      };
      if (editing) { record.id = editing.id; await DB.put('debts', record); toast('Data diperbarui'); }
      else { await DB.add('debts', record); toast('Data disimpan'); }
      sheet.close();
      App.refreshCurrentPage();
    });

    if (editing) {
      body.querySelector('#btnDelete').addEventListener('click', async () => {
        const ok = await confirmDialog('Hapus data ini? Riwayat pembayaran juga akan hilang.');
        if (!ok) return;
        await DB.delete('debts', editing.id);
        sheet.close();
        toast('Data dihapus');
        App.refreshCurrentPage();
      });
    }
  },

  async openDetail(id) {
    const d = await DB.get('debts', id);
    const accounts = await DB.getAll('accounts');
    const remaining = d.amount - (d.paid || 0);
    const payments = d.payments || [];
    const html = `
      <div class="tx-form">
        <div class="total-balance-card ${d.type === 'hutang' ? 'expense' : 'income'}">
          <span>${d.person} — Sisa</span>
          <strong>${formatMoney(remaining)} <small style="font-weight:400;opacity:.7">/ ${formatMoney(d.amount)}</small></strong>
        </div>
        ${d.note ? `<p class="muted">${d.note}</p>` : ''}
        ${remaining > 0 ? `
        <div class="field">
          <label>Rekening untuk ${d.type === 'hutang' ? 'pembayaran' : 'penerimaan'}</label>
          <select id="fPayAccount">${accounts.map(a => `<option value="${a.id}">${a.icon} ${a.name}</option>`).join('')}</select>
        </div>
        <div class="field">
          <label>Nominal ${d.type === 'hutang' ? 'Dibayar' : 'Diterima'}</label>
          <input type="text" id="fPayDisplay" readonly value="${formatMoney(0)}">
        </div>
        <div id="numpadHost"></div>
        <button class="btn primary btn-save" id="btnPay">Catat ${d.type === 'hutang' ? 'Pembayaran' : 'Penerimaan'}</button>
        ` : `<div class="empty-state">Sudah lunas ✓</div>`}
        <h4 style="margin:18px 0 8px">Riwayat</h4>
        ${payments.length === 0 ? `<p class="muted">Belum ada riwayat pembayaran.</p>` : payments.slice().reverse().map(p => `
          <div class="recap-row" style="padding:10px 0">
            <div class="recap-info"><div class="recap-top"><span>${formatDateShort(p.date)}</span><strong>${formatMoney(p.amount)}</strong></div></div>
          </div>
        `).join('')}
        <button class="btn ghost btn-save" id="btnEdit" style="margin-top:12px">Edit Data</button>
      </div>
    `;
    const sheet = Sheet.open(html, { title: d.type === 'hutang' ? 'Detail Hutang' : 'Detail Piutang' });
    const body = sheet.querySelector('.sheet-body');

    if (remaining > 0) {
      let payAmount = 0;
      const numpad = createNumpad({
        onChange: (v) => { payAmount = v; body.querySelector('#fPayDisplay').value = formatMoney(v); }
      });
      body.querySelector('#numpadHost').appendChild(numpad);

      body.querySelector('#btnPay').addEventListener('click', async () => {
        if (!payAmount || payAmount <= 0) { toast('Isi nominal', 'error'); return; }
        const amt = Math.min(payAmount, remaining);
        const accountId = Number(body.querySelector('#fPayAccount').value);
        d.paid = (d.paid || 0) + amt;
        d.payments = d.payments || [];
        d.payments.push({ date: todayISO(), amount: amt, accountId });
        if (d.paid >= d.amount) d.status = 'lunas';
        await DB.put('debts', d);

        const categories = await DB.getAll('categories');
        const txType = d.type === 'hutang' ? 'expense' : 'income';
        let cat = txType === 'expense'
          ? categories.find(c => c.type === 'expense' && (c.name === 'Bayar Hutang' || c.name === 'Hutang/Piutang'))
          : categories.find(c => c.type === 'income' && c.name === 'Piutang Diterima');
        if (!cat) {
          const groups = await DB.getAll('budgetGroups');
          const liabilityId = (groups.find(g => g.name === 'Liability') || {}).id || null;
          const catId = txType === 'expense'
            ? await addCategoryWithSubs('Bayar Hutang', 'expense', liabilityId, '🤝', '#ef4444')
            : await addCategoryWithSubs('Piutang Diterima', 'income', null, '🤝', '#22c55e');
          cat = { id: catId };
        }
        await DB.add('transactions', {
          type: txType, date: todayISO(), accountId, toAccountId: null,
          categoryId: cat.id, subCategoryId: null,
          title: `${d.type === 'hutang' ? 'Bayar hutang ke' : 'Terima piutang dari'} ${d.person}`,
          note: '', amount: amt,
        });

        toast('Pembayaran dicatat');
        sheet.close();
        App.refreshCurrentPage();
      });
    }

    body.querySelector('#btnEdit').addEventListener('click', () => {
      sheet.close();
      this.openForm(d.id);
    });
  }
};
