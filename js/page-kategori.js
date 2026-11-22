const PageKategori = {
  tab: 'expense',

  async render(container) {
    const categories = (await DB.getAll('categories')).filter(c => c.type === this.tab);
    const allSubs = await DB.getAll('subcategories');
    const groups = (await DB.getAll('budgetGroups')).sort((a, b) => a.order - b.order);
    const groupMap = Object.fromEntries(groups.map(g => [g.id, g]));

    function cardHtml(c) {
      const subs = allSubs.filter(s => s.categoryId === c.id);
      return `
      <div class="category-card" data-id="${c.id}">
        <div class="category-head">
          <div class="tx-icon" style="background:${c.color}22;color:${c.color}">${c.icon}</div>
          <div class="tx-main"><div class="tx-title">${c.name}</div></div>
          <button class="icon-btn edit-cat" data-id="${c.id}">✎</button>
        </div>
        <div class="subcat-chips">
          ${subs.map(s => `<span class="chip static" data-sub="${s.id}">${s.name} <i data-del-sub="${s.id}">✕</i></span>`).join('')}
          <button class="chip add-sub" data-cat="${c.id}">+ Sub Kategori</button>
        </div>
      </div>`;
    }

    let listHtml;
    if (categories.length === 0) {
      listHtml = `<div class="empty-state">Belum ada kategori.</div>`;
    } else if (this.tab === 'expense') {
      const byGroup = {};
      categories.forEach(c => { (byGroup[c.budgetGroupId] = byGroup[c.budgetGroupId] || []).push(c); });
      listHtml = groups.filter(g => byGroup[g.id]).map(g => `
        <div class="budget-group-section">
          <div class="budget-section-head" style="color:${g.color}"><span>${g.icon} ${g.name}</span></div>
          ${byGroup[g.id].map(cardHtml).join('')}
        </div>
      `).join('');
    } else {
      listHtml = categories.map(cardHtml).join('');
    }

    container.innerHTML = `
      <div class="page-head">
        <h2>Kategori</h2>
        <button class="btn primary small" id="btnAdd">+ Kategori</button>
      </div>
      <div class="seg-group" id="tabSeg"></div>
      <div class="category-list">${listHtml}</div>
    `;

    segmented(container.querySelector('#tabSeg'), [
      { value: 'expense', label: 'Pengeluaran', color: '#ef4444' },
      { value: 'income', label: 'Pemasukan', color: '#22c55e' },
    ], this.tab, (v) => { this.tab = v; this.render(container); });

    container.querySelector('#btnAdd').onclick = () => this.openCategoryForm();
    container.querySelectorAll('.edit-cat').forEach(btn => {
      btn.addEventListener('click', (e) => { e.stopPropagation(); this.openCategoryForm(Number(btn.dataset.id)); });
    });
    container.querySelectorAll('.add-sub').forEach(btn => {
      btn.addEventListener('click', () => this.openSubForm(Number(btn.dataset.cat)));
    });
    container.querySelectorAll('[data-del-sub]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const ok = await confirmDialog('Hapus sub kategori ini?');
        if (!ok) return;
        await DB.delete('subcategories', Number(btn.dataset.delSub));
        this.render(container);
      });
    });
  },

  async openCategoryForm(editId = null) {
    let editing = editId ? await DB.get('categories', editId) : null;
    const groups = (await DB.getAll('budgetGroups')).sort((a, b) => a.order - b.order);
    const colors = ['#22c55e', '#3b82f6', '#a855f7', '#f97316', '#ef4444', '#06b6d4', '#eab308', '#64748b', '#ec4899', '#16a34a'];
    const commonIcons = ['🍔','🚗','🏠','💊','📚','🎬','🤝','💰','📈','➕','➖','🛒','👕','🐾','✈️','🎁','☕'];
    let state = {
      name: editing ? editing.name : '',
      type: editing ? editing.type : this.tab,
      budgetGroupId: editing ? editing.budgetGroupId : (groups[0] ? groups[0].id : null),
      icon: editing ? editing.icon : commonIcons[0],
      color: editing ? editing.color : colors[0],
    };
    const html = `
      <div class="tx-form">
        <div class="field"><label>Nama Kategori</label><input type="text" id="fName" value="${state.name}" placeholder="cth: Kebutuhan Suami"></div>
        <div class="field">
          <label>Jenis</label>
          <select id="fType"><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option></select>
        </div>
        <div class="field" id="groupField">
          <label>Anggaran (Pos)</label>
          <select id="fGroup">${groups.map(g => `<option value="${g.id}">${g.icon} ${g.name}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Icon</label><div class="icon-picker" id="iconPicker">${commonIcons.map(i => `<button type="button" class="icon-opt ${i === state.icon ? 'active' : ''}" data-i="${i}">${i}</button>`).join('')}</div></div>
        <div class="field"><label>Warna</label><div class="color-picker" id="colorPicker">${colors.map(c => `<button type="button" class="color-opt ${c === state.color ? 'active' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div></div>
        ${!editing ? `<p class="muted">Satu sub kategori bernama sama akan otomatis dibuat. Tambahkan sub kategori lain lewat halaman Kategori bila perlu.</p>` : ''}
        <button class="btn primary btn-save" id="btnSave">${editing ? 'Simpan Perubahan' : 'Tambah Kategori'}</button>
        ${editing ? `<button class="btn danger btn-save" id="btnDelete" style="margin-top:8px">Hapus Kategori</button>` : ''}
      </div>`;
    const sheet = Sheet.open(html, { title: editing ? 'Edit Kategori' : 'Tambah Kategori' });
    const body = sheet.querySelector('.sheet-body');
    body.querySelector('#fName').addEventListener('input', (e) => state.name = e.target.value);
    const typeSel = body.querySelector('#fType'); typeSel.value = state.type;
    const groupSel = body.querySelector('#fGroup'); groupSel.value = state.budgetGroupId;
    function refreshGroupVisibility() {
      body.querySelector('#groupField').style.display = state.type === 'expense' ? '' : 'none';
    }
    refreshGroupVisibility();
    typeSel.addEventListener('change', (e) => { state.type = e.target.value; refreshGroupVisibility(); });
    groupSel.addEventListener('change', (e) => { state.budgetGroupId = Number(e.target.value); });
    body.querySelector('#iconPicker').addEventListener('click', (e) => {
      const btn = e.target.closest('.icon-opt'); if (!btn) return;
      state.icon = btn.dataset.i;
      body.querySelectorAll('.icon-opt').forEach(b => b.classList.toggle('active', b === btn));
    });
    body.querySelector('#colorPicker').addEventListener('click', (e) => {
      const btn = e.target.closest('.color-opt'); if (!btn) return;
      state.color = btn.dataset.c;
      body.querySelectorAll('.color-opt').forEach(b => b.classList.toggle('active', b === btn));
    });
    body.querySelector('#btnSave').addEventListener('click', async () => {
      if (!state.name.trim()) { toast('Nama kategori wajib diisi', 'error'); return; }
      if (state.type === 'expense' && !state.budgetGroupId) { toast('Pilih Anggaran (pos)', 'error'); return; }
      const groupId = state.type === 'expense' ? state.budgetGroupId : null;
      if (editing) {
        const record = { id: editing.id, name: state.name.trim(), type: state.type, budgetGroupId: groupId, icon: state.icon, color: state.color };
        await DB.put('categories', record);
        toast('Kategori diperbarui');
      } else {
        await addCategoryWithSubs(state.name.trim(), state.type, groupId, state.icon, state.color);
        toast('Kategori ditambahkan');
      }
      sheet.close();
      this.tab = state.type;
      App.refreshCurrentPage();
    });
    if (editing) {
      body.querySelector('#btnDelete').addEventListener('click', async () => {
        const related = await DB.getByIndex('transactions', 'categoryId', editing.id);
        if (related.length > 0) { toast('Tidak bisa dihapus: masih dipakai transaksi', 'error'); return; }
        const ok = await confirmDialog('Hapus kategori ini? Sub kategori terkait juga akan terhapus.');
        if (!ok) return;
        const subs = await DB.getByIndex('subcategories', 'categoryId', editing.id);
        for (const s of subs) await DB.delete('subcategories', s.id);
        await DB.delete('categories', editing.id);
        sheet.close();
        toast('Kategori dihapus');
        App.refreshCurrentPage();
      });
    }
  },

  async openSubForm(categoryId) {
    const html = `
      <div class="tx-form">
        <div class="field"><label>Nama Sub Kategori</label><input type="text" id="fSubName" placeholder="cth: Makan Harian"></div>
        <button class="btn primary btn-save" id="btnSave">Tambah</button>
      </div>`;
    const sheet = Sheet.open(html, { title: 'Tambah Sub Kategori' });
    const body = sheet.querySelector('.sheet-body');
    body.querySelector('#btnSave').addEventListener('click', async () => {
      const name = body.querySelector('#fSubName').value.trim();
      if (!name) { toast('Nama wajib diisi', 'error'); return; }
      await DB.add('subcategories', { categoryId, name });
      sheet.close();
      toast('Sub kategori ditambahkan');
      App.refreshCurrentPage();
    });
  }
};
