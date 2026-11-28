const THEMES = [
  { key: 'blue', label: 'Biru', color: '#3b82f6' },
  { key: 'green', label: 'Hijau', color: '#22c55e' },
  { key: 'purple', label: 'Ungu', color: '#a855f7' },
  { key: 'orange', label: 'Oranye', color: '#f97316' },
  { key: 'rose', label: 'Merah Muda', color: '#f43f5e' },
  { key: 'teal', label: 'Teal', color: '#14b8a6' },
];

const PageSetting = {
  async render(container) {
    const theme = await Settings.get('theme', 'blue');
    const mode = await Settings.get('mode', 'light');
    const prefix = await Settings.get('currencyPrefix', 'Rp');
    const nickname = await Settings.get('nickname', 'Keluarga');
    const demoCounts = await countDemoData();
    const totalDemo = Object.values(demoCounts).reduce((s, n) => s + n, 0);

    container.innerHTML = `
      <div class="page-head"><h2>Setting</h2></div>

      <div class="setting-section">
        <h4>Nama Panggilan</h4>
        <p class="muted">Ditampilkan sebagai sapaan di halaman utama, cth: "Halo, ${nickname}".</p>
        <div class="field"><input type="text" id="fNickname" value="${nickname}" maxlength="20" placeholder="cth: Budi, Keluarga Santoso"></div>
        <button class="btn primary small" id="btnSaveNickname">Simpan</button>
      </div>

      <div class="setting-section">
        <h4>Mode Tampilan</h4>
        <div class="seg-group" id="modeSeg"></div>
      </div>

      <div class="setting-section">
        <h4>Warna Tema</h4>
        <div class="theme-grid">
          ${THEMES.map(t => `
            <button type="button" class="theme-opt ${t.key === theme ? 'active' : ''}" data-t="${t.key}">
              <span class="theme-dot" style="background:${t.color}">${t.key === theme ? '✓' : ''}</span>${t.label}
            </button>`).join('')}
        </div>
      </div>

      <div class="setting-section">
        <h4>Simbol Mata Uang</h4>
        <div class="field"><input type="text" id="fPrefix" value="${prefix}" maxlength="6"></div>
        <button class="btn primary small" id="btnSavePrefix">Simpan</button>
      </div>

      <div class="setting-section">
        <h4>Data Demo</h4>
        <p class="muted">${totalDemo > 0
          ? `Aplikasi berisi <strong>${totalDemo} data contoh</strong> (transaksi, hutang/piutang, anggaran, investasi) agar Anda bisa melihat semua fitur dengan data yang realistis. Hapus kapan saja sebelum mulai mencatat keuangan sungguhan.`
          : `Tidak ada data demo saat ini. Muat data contoh untuk melihat tampilan aplikasi dengan transaksi, anggaran, hutang/piutang, dan portofolio investasi yang sudah terisi.`}</p>
        <div class="btn-row">
          <button class="btn ghost small" id="btnLoadDemo">🔄 Muat Ulang Data Demo</button>
          ${totalDemo > 0 ? `<button class="btn danger small" id="btnClearDemo">🗑️ Hapus Data Demo</button>` : ''}
        </div>
      </div>

      <div class="setting-section">
        <h4>Tentang Pembaruan Aplikasi</h4>
        <p class="muted">Data keuangan Anda tersimpan di database lokal perangkat (IndexedDB), terpisah dari file aplikasi. Saat ada update aplikasi, cukup tap tombol "Perbarui" pada notifikasi yang muncul — <strong>tidak perlu menghapus data browser</strong>, dan data transaksi tidak akan hilang.</p>
        <button class="btn ghost small" id="btnCheckUpdate">Cek Update Sekarang</button>
      </div>
    `;

    segmented(container.querySelector('#modeSeg'), [
      { value: 'light', label: '☀️ Terang' },
      { value: 'dark', label: '🌙 Gelap' },
    ], mode, async (v) => {
      await Settings.set('mode', v);
      App.applyAppearance();
      this.render(container);
    });

    container.querySelectorAll('.theme-opt').forEach(btn => {
      btn.addEventListener('click', async () => {
        await Settings.set('theme', btn.dataset.t);
        App.applyAppearance();
        this.render(container);
      });
    });

    container.querySelector('#btnSavePrefix').onclick = async () => {
      const val = container.querySelector('#fPrefix').value.trim() || 'Rp';
      await Settings.set('currencyPrefix', val);
      CURRENCY_PREFIX = val;
      toast('Simbol mata uang disimpan');
      App.refreshCurrentPage();
    };

    container.querySelector('#btnCheckUpdate').onclick = () => App.checkForUpdate(true);

    container.querySelector('#btnSaveNickname').onclick = async () => {
      const val = container.querySelector('#fNickname').value.trim() || 'Keluarga';
      await Settings.set('nickname', val);
      App.nickname = val;
      App.renderHeader(App.currentRoute);
      toast('Nama panggilan disimpan');
      this.render(container);
    };

    container.querySelector('#btnLoadDemo').onclick = async () => {
      const ok = await confirmDialog('Muat data demo? Data demo yang sudah ada akan diganti dengan set baru. Data asli Anda tidak akan tersentuh.', 'Muat Data Demo', 'primary');
      if (!ok) return;
      await generateDemoData();
      toast('Data demo dimuat');
      App.refreshCurrentPage();
    };
    const btnClearDemo = container.querySelector('#btnClearDemo');
    if (btnClearDemo) {
      btnClearDemo.onclick = async () => {
        const ok = await confirmDialog(`Hapus ${totalDemo} data demo (transaksi, hutang/piutang, anggaran, investasi contoh)? Data asli Anda tidak akan terhapus.`, 'Hapus Data Demo', 'danger');
        if (!ok) return;
        await clearDemoData();
        toast('Data demo dihapus');
        App.refreshCurrentPage();
      };
    }
  }
};
