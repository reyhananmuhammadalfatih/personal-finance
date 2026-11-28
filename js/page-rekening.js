const PageRekening = {
  async computeBalance(accountId, txs) {
    const acc = await DB.get('accounts', accountId);
    let bal = acc.initialBalance || 0;
    for (const t of txs) {
      if (t.type === 'income' && t.accountId === accountId) bal += t.amount;
      else if (t.type === 'expense' && t.accountId === accountId) bal -= t.amount;
      else if (t.type === 'transfer') {
        if (t.accountId === accountId) bal -= t.amount;
        if (t.toAccountId === accountId) bal += t.amount;
      }
    }
    return bal;
  },

  async render(container) {
    const accounts = (await DB.getAll('accounts')).sort((a, b) => a.order - b.order);
    const txs = await DB.getAll('transactions');
    let total = 0;
    const rows = [];
    for (const acc of accounts) {
      const bal = await this.computeBalance(acc.id, txs);
      total += bal;
      rows.push({ acc, bal });
    }
    const positiveBase = rows.reduce((s, r) => s + Math.max(0, r.bal), 0);

    container.innerHTML = `
      <div class="page-head">
        <h2>Rekening</h2>
        <button class="btn primary small" id="btnAddAccount">+ Tambah</button>
      </div>
      <div class="total-balance-card">
        <span>Total Saldo (${accounts.length} rekening)</span>
        <strong>${formatMoney(total)}</strong>
      </div>
      <div class="credit-card-list">
        ${accounts.length === 0 ? `<div class="empty-state"><span class="empty-icon">🏦</span>Belum ada rekening.<br>Tambahkan dompet, bank, atau e-wallet Anda.<button class="btn primary small" id="emptyAddAccountBtn">+ Tambah Rekening</button></div>` : rows.map(({ acc, bal }) => {
          const pct = positiveBase > 0 ? Math.max(0, bal) / positiveBase * 100 : 0;
          return `
          <div class="credit-card-acc" data-id="${acc.id}" style="background:linear-gradient(135deg, ${acc.color}, color-mix(in srgb, ${acc.color} 55%, #0f172a))">
            <div class="cc-blob"></div>
            <div class="cc-top">
              <span class="cc-type">${this.typeLabel(acc.type)}</span>
              <span class="cc-icon">${acc.icon}</span>
            </div>
            <div class="cc-mid">
              <span class="cc-balance-label">Saldo${total ? ` · ${pct.toFixed(0)}% dari total` : ''}</span>
              <strong class="cc-balance">${formatMoney(bal)}</strong>
            </div>
            <div class="cc-footer">
              <span class="cc-name">${acc.name}</span>
              <button type="button" class="cc-correct-btn correct-btn" data-id="${acc.id}">⚖️ Koreksi</button>
            </div>
          </div>`;
        }).join('')}
      </div>
    `;

    container.querySelector('#btnAddAccount').onclick = () => this.openForm();
    container.querySelectorAll('.credit-card-acc').forEach(row => {
      row.addEventListener('click', () => this.openForm(Number(row.dataset.id)));
    });
    container.querySelectorAll('.correct-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openCorrectionForm(Number(btn.dataset.id));
      });
    });
    const emptyBtn = container.querySelector('#emptyAddAccountBtn');
    if (emptyBtn) emptyBtn.onclick = () => this.openForm();
  },

  async openCorrectionForm(accountId) {
    const acc = await DB.get('accounts', accountId);
    const txs = await DB.getAll('transactions');
    const currentBalance = await this.computeBalance(accountId, txs);

    const html = `
      <div class="tx-form">
        <div class="total-balance-card">
          <span>Saldo Tercatat Saat Ini — ${acc.name}</span>
          <strong>${formatMoney(currentBalance)}</strong>
        </div>
        <div class="field">
          <label>Saldo Sebenarnya (sesuai buku/aplikasi bank)</label>
          <input type="text" id="fActualDisplay" readonly value="${formatMoney(currentBalance)}">
        </div>
        <div id="numpadHost"></div>
        <div class="field" id="diffPreview" style="display:none">
          <label>Selisih</label>
          <input type="text" id="fDiffDisplay" readonly>
        </div>
        <p class="muted">Sistem akan otomatis membuat transaksi penyesuaian (kategori "Koreksi Saldo") agar saldo tercatat sama dengan saldo sebenarnya.</p>
        <button class="btn primary btn-save" id="btnSave">Simpan Koreksi</button>
      </div>
    `;
    const sheet = Sheet.open(html, { title: 'Koreksi Saldo' });
    const body = sheet.querySelector('.sheet-body');
    let actual = currentBalance;

    function updateDiff() {
      const diff = actual - currentBalance;
      const diffField = body.querySelector('#diffPreview');
      if (diff === 0) { diffField.style.display = 'none'; return; }
      diffField.style.display = '';
      body.querySelector('#fDiffDisplay').value = formatMoney(diff, true) + (diff > 0 ? ' (saldo bertambah)' : ' (saldo berkurang)');
    }

    const numpad = createNumpad({
      initial: currentBalance,
      onChange: (v) => { actual = v; body.querySelector('#fActualDisplay').value = formatMoney(v); updateDiff(); }
    });
    body.querySelector('#numpadHost').appendChild(numpad);
    updateDiff();

    body.querySelector('#btnSave').addEventListener('click', async () => {
      const diff = Math.round(actual - currentBalance);
      if (diff === 0) { toast('Saldo sudah sesuai, tidak ada perubahan'); sheet.close(); return; }
      const type = diff > 0 ? 'income' : 'expense';
      const cat = await getOrCreateAdjustmentCategory(type);
      const subs = await DB.getByIndex('subcategories', 'categoryId', cat.id);
      await DB.add('transactions', {
        type, date: todayISO(), accountId, toAccountId: null,
        categoryId: cat.id, subCategoryId: subs[0] ? subs[0].id : null,
        title: 'Koreksi Saldo', note: `Penyesuaian dari ${formatMoney(currentBalance)} ke ${formatMoney(actual)}`,
        amount: Math.abs(diff),
      });
      toast('Saldo berhasil dikoreksi');
      sheet.close();
      App.refreshCurrentPage();
    });
  },

  typeLabel(type) {
    return { cash: 'Tunai', bank: 'Bank', ewallet: 'E-Wallet', other: 'Lainnya' }[type] || 'Lainnya';
  },

  async openForm(editId = null) {
    let editing = editId ? await DB.get('accounts', editId) : null;
    const colors = ['#22c55e', '#3b82f6', '#a855f7', '#f97316', '#ef4444', '#06b6d4', '#eab308', '#64748b'];
    const icons = ['💵', '🏦', '📱', '💳', '🐷', '💼', '🏆', '📦'];
    let state = {
      name: editing ? editing.name : '',
      type: editing ? editing.type : 'cash',
      initialBalance: editing ? editing.initialBalance : 0,
      color: editing ? editing.color : colors[0],
      icon: editing ? editing.icon : icons[0],
    };

    const html = `
      <div class="tx-form">
        <div class="field">
          <label>Nama Rekening</label>
          <input type="text" id="fName" value="${state.name}" placeholder="cth: Dompet, BCA, OVO">
        </div>
        <div class="field">
          <label>Jenis</label>
          <select id="fType">
            <option value="cash">Tunai</option>
            <option value="bank">Bank</option>
            <option value="ewallet">E-Wallet</option>
            <option value="other">Lainnya</option>
          </select>
        </div>
        <div class="field">
          <label>Saldo Awal</label>
          <input type="text" id="fBalanceDisplay" readonly value="${formatMoney(state.initialBalance)}">
        </div>
        <div id="numpadHost"></div>
        <div class="field">
          <label>Icon</label>
          <div class="icon-picker" id="iconPicker">${icons.map(i => `<button type="button" class="icon-opt ${i === state.icon ? 'active' : ''}" data-i="${i}">${i}</button>`).join('')}</div>
        </div>
        <div class="field">
          <label>Warna</label>
          <div class="color-picker" id="colorPicker">${colors.map(c => `<button type="button" class="color-opt ${c === state.color ? 'active' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div>
        </div>
        <button class="btn primary btn-save" id="btnSave">${editing ? 'Simpan Perubahan' : 'Tambah Rekening'}</button>
        ${editing ? `<button class="btn danger btn-save" id="btnDelete" style="margin-top:8px">Hapus Rekening</button>` : ''}
      </div>
    `;
    const sheet = Sheet.open(html, { title: editing ? 'Edit Rekening' : 'Tambah Rekening' });
    const body = sheet.querySelector('.sheet-body');
    body.querySelector('#fName').addEventListener('input', (e) => state.name = e.target.value);
    const typeSel = body.querySelector('#fType');
    typeSel.value = state.type;
    typeSel.addEventListener('change', (e) => state.type = e.target.value);

    const numpad = createNumpad({
      initial: state.initialBalance,
      onChange: (v) => { state.initialBalance = v; body.querySelector('#fBalanceDisplay').value = formatMoney(v); }
    });
    body.querySelector('#numpadHost').appendChild(numpad);

    body.querySelector('#iconPicker').addEventListener('click', (e) => {
      const btn = e.target.closest('.icon-opt');
      if (!btn) return;
      state.icon = btn.dataset.i;
      body.querySelectorAll('.icon-opt').forEach(b => b.classList.toggle('active', b === btn));
    });
    body.querySelector('#colorPicker').addEventListener('click', (e) => {
      const btn = e.target.closest('.color-opt');
      if (!btn) return;
      state.color = btn.dataset.c;
      body.querySelectorAll('.color-opt').forEach(b => b.classList.toggle('active', b === btn));
    });

    body.querySelector('#btnSave').addEventListener('click', async () => {
      if (!state.name.trim()) { toast('Nama rekening wajib diisi', 'error'); return; }
      const record = { name: state.name.trim(), type: state.type, initialBalance: Math.round(state.initialBalance), color: state.color, icon: state.icon, order: editing ? editing.order : Date.now() };
      if (editing) { record.id = editing.id; await DB.put('accounts', record); toast('Rekening diperbarui'); }
      else { await DB.add('accounts', record); toast('Rekening ditambahkan'); }
      sheet.close();
      App.refreshCurrentPage();
    });

    if (editing) {
      body.querySelector('#btnDelete').addEventListener('click', async () => {
        const related = await DB.getByIndex('transactions', 'accountId', editing.id);
        if (related.length > 0) { toast('Tidak bisa dihapus: masih ada transaksi terkait', 'error'); return; }
        const ok = await confirmDialog('Hapus rekening ini?');
        if (!ok) return;
        await DB.delete('accounts', editing.id);
        sheet.close();
        toast('Rekening dihapus');
        App.refreshCurrentPage();
      });
    }
  }
};
