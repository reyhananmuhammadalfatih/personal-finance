const ICONS = {
  transaksi: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3.5" cy="6" r="1.5" fill="currentColor" stroke="none"/><circle cx="3.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="3.5" cy="18" r="1.5" fill="currentColor" stroke="none"/></svg>`,
  rekening: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10.5h18"/><circle cx="16" cy="14.5" r="1.3" fill="currentColor" stroke="none"/></svg>`,
  rekap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  investasi: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>`,
  lainnya: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>`,
};

const APP_LOGO_SVG = `<svg viewBox="0 0 28 28" width="26" height="26"><defs><linearGradient id="logoGrad" x1="0" y1="0" x2="28" y2="28" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#8b5cf6"/></linearGradient></defs><rect x="2" y="6" width="24" height="16" rx="4.5" fill="url(#logoGrad)"/><rect x="2" y="10" width="24" height="3.4" fill="#ffffff" opacity="0.9"/><rect x="6" y="15" width="6.5" height="4.6" rx="1.3" fill="#ffffff" opacity="0.9"/></svg>`;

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

  async init() {
    await openDatabase();
    await seedDefaultData();
    CURRENCY_PREFIX = await Settings.get('currencyPrefix', 'Rp');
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
  },

  navigate(route, skipHash) {
    if (!PAGE_MAP[route]) route = 'transaksi';
    this.currentRoute = route;
    if (!skipHash) location.hash = route;

    const nav = document.getElementById('bottomNav');
    const activeIndex = NAV_ITEMS.findIndex(i => i.route === route || (SUB_ROUTES[route] && i.route === 'lainnya'));
    if (activeIndex >= 0) nav.style.setProperty('--active-index', activeIndex);
    document.querySelectorAll('#bottomNav .nav-btn').forEach((btn, i) => {
      const inLainnya = SUB_ROUTES[route] && btn.dataset.route === 'lainnya';
      const isActive = btn.dataset.route === route || inLainnya;
      btn.classList.toggle('active', isActive);
      if (isActive) {
        btn.classList.remove('pop');
        void btn.offsetWidth;
        btn.classList.add('pop');
      }
    });

    const header = document.getElementById('topBar');
    if (SUB_ROUTES[route]) {
      header.innerHTML = `<button class="icon-btn" id="backBtn">←</button><h1>${SUB_ROUTES[route].title}</h1>`;
      header.querySelector('#backBtn').onclick = () => this.navigate('lainnya');
    } else {
      header.innerHTML = `<h1 class="brand">${APP_LOGO_SVG}<span>Keuangan Keluarga</span></h1>`;
    }

    document.getElementById('fab').style.display = (route === 'transaksi') ? '' : 'none';

    const container = document.getElementById('pageContent');
    container.scrollTop = 0;
    PAGE_MAP[route].render(container);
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
