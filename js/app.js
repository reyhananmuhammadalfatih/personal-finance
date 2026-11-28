const ICONS = {
  transaksi: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3.5" cy="6" r="1.5" fill="currentColor" stroke="none"/><circle cx="3.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="3.5" cy="18" r="1.5" fill="currentColor" stroke="none"/></svg>`,
  rekening: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10.5h18"/><circle cx="16" cy="14.5" r="1.3" fill="currentColor" stroke="none"/></svg>`,
  rekap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  investasi: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>`,
  lainnya: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>`,
};

const ICON_HAMBURGER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`;
const ICON_BELL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;

const PAGE_SUBTITLE = {
  transaksi: 'Overview', rekening: 'Rekening', rekap: 'Laporan', investasi: 'Portofolio', lainnya: 'Menu',
};

const NAV_ITEMS = [
  { route: 'transaksi', icon: ICONS.transaksi, label: 'Transaksi', page: null },
  { route: 'rekening', icon: ICONS.rekening, label: 'Rekening', page: null },
  { route: 'rekap', icon: ICONS.rekap, label: 'Rekap', page: null },
  { route: 'investasi', icon: ICONS.investasi, label: 'Investasi', page: null },
  { route: 'lainnya', icon: ICONS.lainnya, label: 'Lainnya', page: null },
];

const SUB_ROUTES = {
  anggaran: { title: 'Anggaran', page: 'PageAnggaran' },
  hutang: { title: 'Hutang / Piutang', page: 'PageHutang' },
  kategori: { title: 'Kategori', page: 'PageKategori' },
  setting: { title: 'Setting', page: 'PageSetting' },
  backup: { title: 'Backup / Restore', page: 'PageBackup' },
};

const PAGE_MAP = {
  transaksi: PageTransaksi,
  rekening: PageRekening,
  rekap: PageRekap,
  investasi: PageInvestasi,
  anggaran: PageAnggaran,
  lainnya: PageLainnya,
  hutang: PageHutang,
  kategori: PageKategori,
  setting: PageSetting,
  backup: PageBackup,
};

const App = {
  currentRoute: 'transaksi',
  nickname: 'Keluarga',

  async init() {
    await openDatabase();
    await seedDefaultData();
    CURRENCY_PREFIX = await Settings.get('currencyPrefix', 'Rp');
    this.nickname = await Settings.get('nickname', 'Keluarga');
    await this.applyAppearance();
    this.renderNav();
    const startRoute = (location.hash || '#transaksi').replace('#', '');
    this.navigate(PAGE_MAP[startRoute] ? startRoute : 'transaksi');
    document.getElementById('fab').addEventListener('click', () => PageTransaksi.openForm());
    this.registerServiceWorker();
    window.addEventListener('hashchange', () => {
      const r = location.hash.replace('#', '');
      if (PAGE_MAP[r]) this.navigate(r, true);
    });
    window.addEventListener('resize', () => this.syncNavMetrics());
  },

  syncNavMetrics() {
    const nav = document.getElementById('bottomNav');
    if (!nav || nav.offsetWidth === 0) return;
    const colWidth = (nav.offsetWidth - 12) / NAV_ITEMS.length;
    nav.style.setProperty('--col-width', `${colWidth}px`);
  },

  async applyAppearance() {
    const theme = await Settings.get('theme', 'blue');
    const mode = await Settings.get('mode', 'light');
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-mode', mode);
  },

  renderNav() {
    const nav = document.getElementById('bottomNav');
    nav.style.setProperty('--nav-count', NAV_ITEMS.length);
    nav.innerHTML = `<div class="nav-indicator"></div>` + NAV_ITEMS.map(i => `
      <button class="nav-btn" data-route="${i.route}">
        <span class="nav-icon">${i.icon}</span>
        <span class="nav-label">${i.label}</span>
      </button>`).join('');
    nav.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => this.navigate(btn.dataset.route));
    });
    this.syncNavMetrics();
  },

  navigate(route, skipHash) {
    if (!PAGE_MAP[route]) route = 'transaksi';
    this.currentRoute = route;
    if (!skipHash) location.hash = route;

    const nav = document.getElementById('bottomNav');
    const activeIndex = NAV_ITEMS.findIndex(i => i.route === route || (SUB_ROUTES[route] && i.route === 'lainnya'));
    if (activeIndex >= 0) nav.style.setProperty('--active-index', activeIndex);
    document.querySelectorAll('#bottomNav .nav-btn').forEach((btn) => {
      const inLainnya = !!(SUB_ROUTES[route] && btn.dataset.route === 'lainnya');
      const isActive = btn.dataset.route === route || inLainnya;
      btn.classList.toggle('active', isActive);
    });

    this.renderHeader(route);

    document.getElementById('fab').style.display = (route === 'transaksi') ? '' : 'none';

    const container = document.getElementById('pageContent');
    container.scrollTop = 0;
    PAGE_MAP[route].render(container);
  },

  renderHeader(route) {
    const header = document.getElementById('topBar');
    if (SUB_ROUTES[route]) {
      header.className = 'top-bar';
      header.innerHTML = `<button class="icon-btn" id="backBtn">←</button><h1>${SUB_ROUTES[route].title}</h1>`;
      header.querySelector('#backBtn').onclick = () => this.navigate('lainnya');
      return;
    }
    header.className = 'top-bar top-bar-home';
    const initial = (this.nickname || 'K').trim().charAt(0).toUpperCase() || 'K';
    header.innerHTML = `
      <button class="header-icon-btn" id="hamburgerBtn" aria-label="Menu">${ICON_HAMBURGER}</button>
      <div class="header-greeting">
        <strong>Halo, ${this.nickname}</strong>
        <span>${PAGE_SUBTITLE[route] || ''}</span>
      </div>
      <div class="header-actions">
        <button class="header-icon-btn" id="bellBtn" aria-label="Notifikasi">${ICON_BELL}<span class="notif-dot" id="notifDot" hidden></span></button>
        <button class="header-avatar" id="avatarBtn" aria-label="Setting">${initial}</button>
      </div>
    `;
    header.querySelector('#hamburgerBtn').onclick = () => this.navigate('lainnya');
    header.querySelector('#bellBtn').onclick = () => this.openNotifications();
    header.querySelector('#avatarBtn').onclick = () => this.navigate('setting');
    this.refreshNotifDot();
  },

  async getNotifications() {
    const list = [];
    const today = todayISO();
    const debts = await DB.getAll('debts');
    debts.filter(d => d.status === 'belum' && d.dueDate && d.dueDate < today).forEach(d => {
      const remaining = d.amount - (d.paid || 0);
      list.push({
        icon: '⏰',
        title: `${d.type === 'hutang' ? 'Hutang' : 'Piutang'} jatuh tempo`,
        desc: `${d.person} · ${formatMoney(remaining)}`,
        route: 'hutang',
      });
    });

    const curMonth = currentMonthKey();
    const budgets = (await DB.getAll('budgets')).filter(b => b.month === curMonth);
    if (budgets.length) {
      const categories = await DB.getAll('categories');
      const txs = (await DB.getAll('transactions')).filter(t => t.type === 'expense' && monthKeyOf(t.date) === curMonth);
      const spentByCat = {};
      txs.forEach(t => { spentByCat[t.categoryId] = (spentByCat[t.categoryId] || 0) + t.amount; });
      budgets.forEach(b => {
        const spent = spentByCat[b.categoryId] || 0;
        if (spent > b.amount) {
          const cat = categories.find(c => c.id === b.categoryId);
          list.push({
            icon: '⚠️',
            title: 'Anggaran terlampaui',
            desc: `${cat ? cat.name : '-'} · ${formatMoney(spent)} / ${formatMoney(b.amount)}`,
            route: 'anggaran',
          });
        }
      });
    }
    return list;
  },

  async refreshNotifDot() {
    const list = await this.getNotifications();
    const dot = document.getElementById('notifDot');
    if (dot) dot.hidden = list.length === 0;
  },

  async openNotifications() {
    const list = await this.getNotifications();
    const html = list.length === 0
      ? `<div class="empty-state"><span class="empty-icon">🔔</span>Tidak ada notifikasi baru.<br>Semua hutang &amp; anggaran dalam kendali.</div>`
      : `<div class="menu-list">${list.map(n => `
          <div class="menu-row notif-row" data-route="${n.route}">
            <div class="tx-icon">${n.icon}</div>
            <div class="tx-main"><div class="tx-title">${n.title}</div><div class="tx-sub">${n.desc}</div></div>
            <div class="chev">›</div>
          </div>`).join('')}</div>`;
    const sheet = Sheet.open(html, { title: 'Notifikasi' });
    const body = sheet.querySelector('.sheet-body');
    body.querySelectorAll('.notif-row').forEach(row => {
      row.addEventListener('click', () => { sheet.close(); this.navigate(row.dataset.route); });
    });
  },

  refreshCurrentPage() {
    const container = document.getElementById('pageContent');
    PAGE_MAP[this.currentRoute].render(container);
  },

  registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            this.showUpdateBanner(newWorker);
          }
        });
      });
      this._reg = reg;
    }).catch(() => {});

    let refreshed = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshed) return;
      refreshed = true;
      location.reload();
    });
  },

  checkForUpdate(manual) {
    if (!this._reg) { if (manual) toast('Service worker belum aktif'); return; }
    this._reg.update().then(() => { if (manual) toast('Memeriksa update...'); });
  },

  showUpdateBanner(worker) {
    const banner = document.getElementById('updateBanner');
    banner.innerHTML = `<span>🔄 Versi baru tersedia. Data Anda aman, tidak akan terhapus.</span><button id="btnDoUpdate">Perbarui</button>`;
    banner.classList.add('show');
    banner.querySelector('#btnDoUpdate').onclick = () => {
      worker.postMessage({ type: 'SKIP_WAITING' });
    };
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
