const PageBackup = {
  async render(container) {
    const backup = await exportBackup();
    const counts = Object.fromEntries(Object.entries(backup.data).map(([k, v]) => [k, v.length]));

    container.innerHTML = `
      <div class="page-head"><h2>Backup / Restore</h2></div>

      <div class="setting-section">
        <h4>Ringkasan Data Saat Ini</h4>
        <ul class="data-summary">
          <li>Rekening <strong>${counts.accounts || 0}</strong></li>
          <li>Kategori <strong>${counts.categories || 0}</strong></li>
          <li>Transaksi <strong>${counts.transactions || 0}</strong></li>
          <li>Anggaran <strong>${counts.budgets || 0}</strong></li>
          <li>Hutang/Piutang <strong>${counts.debts || 0}</strong></li>
        </ul>
      </div>

      <div class="setting-section">
        <h4>Backup Data</h4>
        <p class="muted">Simpan seluruh data ke file .json yang bisa Anda pindahkan ke perangkat lain atau simpan sebagai cadangan.</p>
        <button class="btn primary" id="btnExport">⬇️ Download Backup (.json)</button>
      </div>

      <div class="setting-section">
        <h4>Restore Data</h4>
        <p class="muted">Pulihkan data dari file backup .json sebelumnya.</p>
        <input type="file" id="fileInput" accept="application/json" style="display:none">
        <button class="btn ghost" id="btnPickFile">📂 Pilih File Backup</button>
        <div id="fileChosen" class="muted" style="margin-top:6px"></div>
        <div id="restoreOptions" style="display:none;margin-top:12px">
          <div class="seg-group" id="restoreModeSeg"></div>
          <button class="btn danger" id="btnRestore" style="margin-top:12px">Pulihkan Data</button>
        </div>
      </div>

      <div class="setting-section">
        <h4>Hapus Semua Data</h4>
        <p class="muted">Mengosongkan seluruh data aplikasi (rekening, transaksi, kategori, dll). Tindakan ini permanen.</p>
        <button class="btn danger" id="btnWipe">🗑️ Hapus Semua Data</button>
      </div>
    `;

    container.querySelector('#btnExport').onclick = async () => {
      const data = await exportBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      a.href = url; a.download = `backup-keuangan-${stamp}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      toast('File backup diunduh');
    };

    let pendingPayload = null;
    const fileInput = container.querySelector('#fileInput');
    container.querySelector('#btnPickFile').onclick = () => fileInput.click();
    fileInput.onchange = async () => {
      const file = fileInput.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        pendingPayload = JSON.parse(text);
        container.querySelector('#fileChosen').textContent = `Terpilih: ${file.name}`;
        container.querySelector('#restoreOptions').style.display = '';
      } catch (err) {
        toast('File tidak valid', 'error');
      }
    };

    let restoreMode = 'merge';
    const restoreModeOptions = [
      { value: 'merge', label: 'Gabung dengan data saat ini' },
      { value: 'replace', label: 'Timpa semua data' },
    ];
    function onRestoreModeChange(v) {
      restoreMode = v;
      segmented(container.querySelector('#restoreModeSeg'), restoreModeOptions, restoreMode, onRestoreModeChange);
    }
    segmented(container.querySelector('#restoreModeSeg'), restoreModeOptions, restoreMode, onRestoreModeChange);

    container.querySelector('#btnRestore').onclick = async () => {
      if (!pendingPayload) return;
      const msg = restoreMode === 'replace'
        ? 'Semua data saat ini akan DIHAPUS dan diganti dengan isi file backup. Lanjutkan?'
        : 'Data dari file backup akan digabungkan dengan data saat ini. Lanjutkan?';
      const ok = await confirmDialog(msg, 'Pulihkan', 'danger');
      if (!ok) return;
      try {
        await importBackup(pendingPayload, restoreMode);
        toast('Data berhasil dipulihkan');
        App.navigate(App.currentRoute);
      } catch (err) {
        toast('Gagal memulihkan: ' + err.message, 'error');
      }
    };

    container.querySelector('#btnWipe').onclick = async () => {
      const ok = await confirmDialog('Hapus SEMUA data aplikasi secara permanen? Sebaiknya backup dulu sebelum lanjut.', 'Hapus Semua', 'danger');
      if (!ok) return;
      const stores = ['accounts', 'categories', 'subcategories', 'transactions', 'budgets', 'debts', 'investments'];
      for (const s of stores) await DB.clear(s);
      await seedDefaultData();
      toast('Semua data telah dihapus');
      App.navigate('transaksi');
    };
  }
};
