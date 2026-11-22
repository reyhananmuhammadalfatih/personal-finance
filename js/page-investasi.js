const INSTRUMENT_TYPES = [
  { key: 'saham', label: 'Saham', icon: '📊', color: '#3b82f6' },
  { key: 'reksadana', label: 'Reksadana', icon: '📈', color: '#a855f7' },
  { key: 'emas', label: 'Emas', icon: '🥇', color: '#eab308' },
  { key: 'deposito', label: 'Deposito', icon: '🏦', color: '#14b8a6' },
  { key: 'obligasi', label: 'Obligasi/SBN', icon: '📜', color: '#f97316' },
  { key: 'kripto', label: 'Kripto', icon: '🪙', color: '#ec4899' },
  { key: 'lainnya', label: 'Lainnya', icon: '💼', color: '#64748b' },
];
const instrumentMeta = (key) => INSTRUMENT_TYPES.find(i => i.key === key) || INSTRUMENT_TYPES[INSTRUMENT_TYPES.length - 1];

const PageInvestasi = {
  async render(container) {
    const holdings = await DB.getAll('investments');
    const accounts = await DB.getAll('accounts');
    const txs = await DB.getAll('transactions');

    let totalCash = 0;
    for (const acc of accounts) totalCash += await PageRekening.computeBalance(acc.id, txs);

    const totalModal = holdings.reduce((s, h) => s + h.buyValue, 0);
    const totalNilai = holdings.reduce((s, h) => s + h.currentValue, 0);
    const gain = totalNilai - totalModal;
    const gainPct = totalModal ? (gain / totalModal * 100) : 0;
    const totalWealth = totalCash + totalNilai;

    const byType = {};
    holdings.forEach(h => { (byType[h.type] = byType[h.type] || []).push(h); });

    container.innerHTML = `
      <div class="page-head">
        <h2>Investasi</h2>
        <button class="btn primary small" id="btnAdd">+ Instrumen</button>
      </div>

      <div class="wealth-card">
        <div class="wealth-row"><span>Total Kas (semua rekening)</span><strong>${formatMoney(totalCash)}</strong></div>
        <div class="wealth-row"><span>Total Nilai Investasi</span><strong>${formatMoney(totalNilai)}</strong></div>
        <div class="wealth-row total"><span>Total Kekayaan</span><strong>${formatMoney(totalWealth)}</strong></div>
      </div>

      <div class="summary-row triple">
        <div class="summary-card"><span>Modal</span><strong>${formatMoney(totalModal)}</strong></div>
        <div class="summary-card"><span>Nilai Sekarang</span><strong>${formatMoney(totalNilai)}</strong></div>
        <div class="summary-card ${gain >= 0 ? 'income' : 'expense'}"><span>Untung/Rugi</span><strong>${formatMoney(gain, true)} <small style="font-weight:400">(${gainPct >= 0 ? '+' : ''}${gainPct.toFixed(1)}%)</small></strong></div>
      </div>

      ${holdings.length > 0 ? (() => {
        const perf = holdings.map(h => {
          const g = h.currentValue - h.buyValue;
          const pct = h.buyValue ? (g / h.buyValue * 100) : 0;
          return { name: h.name, pct };
        }).sort((a, b) => b.pct - a.pct);
        const maxAbsPct = Math.max(...perf.map(p => Math.abs(p.pct)), 1);
        return `
      <h4 class="section-title">Performa per Instrumen</h4>
      <div class="perf-chart">
        ${perf.map(p => {
          const isPos = p.pct >= 0;
          const width = Math.min(50, Math.abs(p.pct) / maxAbsPct * 50);
          return `
          <div class="perf-row">
            <div class="perf-label">${p.name}</div>
            <div class="perf-track">
              <div class="perf-center"></div>
              <div class="perf-bar ${isPos ? 'pos' : 'neg'}" style="width:${width}%;${isPos ? `left:50%` : `right:50%`}"></div>
            </div>
            <div class="perf-pct ${isPos ? 'amt-in' : 'amt-out'}">${isPos ? '+' : ''}${p.pct.toFixed(1)}%</div>
          </div>`;
        }).join('')}
      </div>`;
      })() : ''}

      ${totalNilai > 0 ? `
      <h4 class="section-title">Alokasi Portofolio</h4>
      <div class="alloc-bar">
        ${INSTRUMENT_TYPES.filter(t => byType[t.key]).map(t => {
          const sum = byType[t.key].reduce((s, h) => s + h.currentValue, 0);
          return `<span style="width:${(sum / totalNilai * 100).toFixed(2)}%;background:${t.color}"></span>`;
        }).join('')}
      </div>
      <div class="alloc-legend">
        ${INSTRUMENT_TYPES.filter(t => byType[t.key]).map(t => {
          const sum = byType[t.key].reduce((s, h) => s + h.currentValue, 0);
          return `<span class="alloc-legend-item"><span class="alloc-legend-dot" style="background:${t.color}"></span>${t.label} ${(sum / totalNilai * 100).toFixed(0)}%</span>`;
        }).join('')}
      </div>` : ''}

      <div class="invest-list">
        ${holdings.length === 0 ? `<div class="empty-state"><span class="empty-icon">💹</span>Belum ada data portofolio.<br>Tap "+ Instrumen" untuk menambah saham, reksadana, emas, dsb.<button class="btn primary small" id="emptyAddInvestBtn">+ Instrumen</button></div>` : INSTRUMENT_TYPES.filter(t => byType[t.key]).map(t => `
          <div class="invest-type-label">${t.icon} ${t.label}</div>
          ${byType[t.key].map(h => {
            const g = h.currentValue - h.buyValue;
            const pct = h.buyValue ? (g / h.buyValue * 100) : 0;
            return `
            <div class="invest-row" data-id="${h.id}">
              <div class="tx-main">
                <div class="tx-title">${h.name}</div>
                <div class="tx-sub">Modal ${formatMoney(h.buyValue)}</div>
              </div>
              <div class="debt-amt">
                <strong>${formatMoney(h.currentValue)}</strong>
                <small class="${g >= 0 ? 'amt-in' : 'amt-out'}">${formatMoney(g, true)} (${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)</small>
              </div>
            </div>`;
          }).join('')}
        `).join('')}
      </div>
    `;

    container.querySelector('#btnAdd').onclick = () => this.openForm();
    container.querySelectorAll('.invest-row').forEach(row => {
      row.addEventListener('click', () => this.openForm(Number(row.dataset.id)));
    });
    const emptyBtn = container.querySelector('#emptyAddInvestBtn');
    if (emptyBtn) emptyBtn.onclick = () => this.openForm();
  },

  async openForm(editId = null) {
    let editing = editId ? await DB.get('investments', editId) : null;
    let state = {
      type: editing ? editing.type : INSTRUMENT_TYPES[0].key,
      name: editing ? editing.name : '',
      buyValue: editing ? editing.buyValue : 0,
      currentValue: editing ? editing.currentValue : 0,
      note: editing ? (editing.note || '') : '',
    };
    const html = `
      <div class="tx-form">
        <div class="field">
          <label>Jenis Instrumen</label>
          <select id="fType">${INSTRUMENT_TYPES.map(t => `<option value="${t.key}">${t.icon} ${t.label}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Nama Instrumen</label><input type="text" id="fName" value="${state.name}" placeholder="cth: BBCA, Reksadana Pasar Uang, Emas Antam"></div>
        <div class="field"><label>Modal Awal</label><input type="text" id="fBuyDisplay" readonly value="${formatMoney(state.buyValue)}"></div>
        <div id="numpadBuy"></div>
        <div class="field"><label>Nilai Saat Ini</label><input type="text" id="fNowDisplay" readonly value="${formatMoney(state.currentValue)}"></div>
        <div id="numpadNow"></div>
        <div class="field"><label>Catatan (opsional)</label><input type="text" id="fNote" value="${state.note}"></div>
        <button class="btn primary btn-save" id="btnSave">${editing ? 'Simpan Perubahan' : 'Tambah Instrumen'}</button>
        ${editing ? `<button class="btn danger btn-save" id="btnDelete" style="margin-top:8px">Hapus Instrumen</button>` : ''}
      </div>`;
    const sheet = Sheet.open(html, { title: editing ? 'Edit Instrumen' : 'Tambah Instrumen Investasi' });
    const body = sheet.querySelector('.sheet-body');
    const typeSel = body.querySelector('#fType'); typeSel.value = state.type;
    typeSel.addEventListener('change', (e) => state.type = e.target.value);
    body.querySelector('#fName').addEventListener('input', (e) => state.name = e.target.value);
    body.querySelector('#fNote').addEventListener('input', (e) => state.note = e.target.value);

    const numpadBuy = createNumpad({
      initial: state.buyValue,
      onChange: (v) => { state.buyValue = v; body.querySelector('#fBuyDisplay').value = formatMoney(v); }
    });
    body.querySelector('#numpadBuy').appendChild(numpadBuy);
    const numpadNow = createNumpad({
      initial: state.currentValue,
      onChange: (v) => { state.currentValue = v; body.querySelector('#fNowDisplay').value = formatMoney(v); }
    });
    body.querySelector('#numpadNow').appendChild(numpadNow);

    body.querySelector('#btnSave').addEventListener('click', async () => {
      if (!state.name.trim()) { toast('Nama instrumen wajib diisi', 'error'); return; }
      const record = {
        type: state.type, name: state.name.trim(),
        buyValue: Math.round(state.buyValue), currentValue: Math.round(state.currentValue),
        note: state.note || '',
      };
      if (editing) { record.id = editing.id; await DB.put('investments', record); toast('Instrumen diperbarui'); }
      else { await DB.add('investments', record); toast('Instrumen ditambahkan'); }
      sheet.close();
      App.refreshCurrentPage();
    });

    if (editing) {
      body.querySelector('#btnDelete').addEventListener('click', async () => {
        const ok = await confirmDialog('Hapus instrumen investasi ini?');
        if (!ok) return;
        await DB.delete('investments', editing.id);
        sheet.close();
        toast('Instrumen dihapus');
        App.refreshCurrentPage();
      });
    }
  }
};
