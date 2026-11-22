const PageLainnya = {
  render(container) {
    const items = [
      { route: 'hutang', icon: '🤝', color: '#ef4444', label: 'Hutang / Piutang', desc: 'Catat pinjaman & pinjam-meminjam' },
      { route: 'anggaran', icon: '📊', color: '#3b82f6', label: 'Anggaran', desc: 'Living, Investing, Playing, Giving, Liability' },
      { route: 'kategori', icon: '🏷️', color: '#a855f7', label: 'Kategori & Sub Kategori', desc: 'Kelola kategori transaksi' },
      { route: 'setting', icon: '🎨', color: '#f97316', label: 'Setting', desc: 'Tema warna & preferensi tampilan' },
      { route: 'backup', icon: '💾', color: '#14b8a6', label: 'Backup / Restore', desc: 'Amankan atau pulihkan data' },
    ];
    container.innerHTML = `
      <div class="page-head"><h2>Lainnya</h2></div>
      <div class="menu-list">
        ${items.map(i => `
          <div class="menu-row" data-route="${i.route}">
            <div class="tx-icon" style="background:${i.color}22;color:${i.color}">${i.icon}</div>
            <div class="tx-main"><div class="tx-title">${i.label}</div><div class="tx-sub">${i.desc}</div></div>
            <div class="chev">›</div>
          </div>
        `).join('')}
      </div>
    `;
    container.querySelectorAll('.menu-row').forEach(row => {
      row.addEventListener('click', () => App.navigate(row.dataset.route));
    });
  }
};
