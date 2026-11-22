/* IndexedDB layer. Schema changes go through onupgradeneeded migrations so
   existing data in IndexedDB is never wiped by an app/code update. */
const DB_NAME = 'keuangan_family_db';
const DB_VERSION = 2;
let dbInstance = null;

function openDatabase() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('accounts')) {
        db.createObjectStore('accounts', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('budgetGroups')) {
        db.createObjectStore('budgetGroups', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('categories')) {
        const s = db.createObjectStore('categories', { keyPath: 'id', autoIncrement: true });
        s.createIndex('budgetGroupId', 'budgetGroupId');
      } else {
        const s = e.target.transaction.objectStore('categories');
        if (!s.indexNames.contains('budgetGroupId')) s.createIndex('budgetGroupId', 'budgetGroupId');
      }
      if (!db.objectStoreNames.contains('subcategories')) {
        const s = db.createObjectStore('subcategories', { keyPath: 'id', autoIncrement: true });
        s.createIndex('categoryId', 'categoryId');
      }
      if (!db.objectStoreNames.contains('transactions')) {
        const s = db.createObjectStore('transactions', { keyPath: 'id', autoIncrement: true });
        s.createIndex('date', 'date');
        s.createIndex('accountId', 'accountId');
        s.createIndex('categoryId', 'categoryId');
        s.createIndex('title', 'title');
      }
      if (!db.objectStoreNames.contains('budgets')) {
        const s = db.createObjectStore('budgets', { keyPath: 'id', autoIncrement: true });
        s.createIndex('month', 'month');
      }
      if (!db.objectStoreNames.contains('debts')) {
        db.createObjectStore('debts', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('investments')) {
        db.createObjectStore('investments', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onsuccess = (e) => { dbInstance = e.target.result; resolve(dbInstance); };
    req.onerror = (e) => reject(e.target.error);
    req.onblocked = () => reject(new Error('Database diblokir oleh tab lain yang masih terbuka.'));
  });
}

function store(name, mode = 'readonly') {
  return dbInstance.transaction(name, mode).objectStore(name);
}

const DB = {
  getAll(s) {
    return new Promise((resolve, reject) => {
      const req = store(s).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  get(s, id) {
    return new Promise((resolve, reject) => {
      const req = store(s).get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  add(s, obj) {
    return new Promise((resolve, reject) => {
      const req = store(s, 'readwrite').add(obj);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  put(s, obj) {
    return new Promise((resolve, reject) => {
      const req = store(s, 'readwrite').put(obj);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  delete(s, id) {
    return new Promise((resolve, reject) => {
      const req = store(s, 'readwrite').delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },
  clear(s) {
    return new Promise((resolve, reject) => {
      const req = store(s, 'readwrite').clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },
  getByIndex(s, indexName, value) {
    return new Promise((resolve, reject) => {
      const req = store(s).index(indexName).getAll(value);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
};

const Settings = {
  async get(key, fallback) {
    const row = await DB.get('settings', key);
    return row ? row.value : fallback;
  },
  async set(key, value) {
    return DB.put('settings', { key, value });
  }
};

/* Creates a category and, unless subNames is given, a single subcategory
   sharing the category's name (per the "1 sub = same name" rule). */
async function addCategoryWithSubs(name, type, budgetGroupId, icon, color, subNames) {
  const catId = await DB.add('categories', { name, type, budgetGroupId: budgetGroupId || null, icon: icon || '🏷️', color: color || '#64748b' });
  const subs = (subNames && subNames.length) ? subNames : [name];
  for (const s of subs) await DB.add('subcategories', { categoryId: catId, name: s });
  return catId;
}

/* System category used for balance-correction entries (Rekening > Koreksi Saldo).
   Kept outside any budget group since it's an accounting adjustment, not real spending/income. */
async function getOrCreateAdjustmentCategory(type) {
  const categories = await DB.getAll('categories');
  let cat = categories.find(c => c.type === type && c.name === 'Koreksi Saldo');
  if (cat) return cat;
  const id = await addCategoryWithSubs('Koreksi Saldo', type, null, '⚖️', '#64748b');
  return { id, type, name: 'Koreksi Saldo' };
}

async function seedDefaultData() {
  const accounts = await DB.getAll('accounts');
  if (accounts.length === 0) {
    await DB.add('accounts', { name: 'Dompet Tunai', type: 'cash', initialBalance: 0, color: '#22c55e', icon: '💵', order: 0 });
    await DB.add('accounts', { name: 'Rekening Bank', type: 'bank', initialBalance: 0, color: '#3b82f6', icon: '🏦', order: 1 });
    await DB.add('accounts', { name: 'E-Wallet', type: 'ewallet', initialBalance: 0, color: '#a855f7', icon: '📱', order: 2 });
  }

  let groups = await DB.getAll('budgetGroups');
  if (groups.length === 0) {
    const groupDefaults = [
      { name: 'Living', icon: '🏠', color: '#3b82f6', order: 0, desc: 'Kebutuhan hidup sehari-hari' },
      { name: 'Investing', icon: '📈', color: '#a855f7', order: 1, desc: 'Dana untuk investasi' },
      { name: 'Playing', icon: '🎮', color: '#f97316', order: 2, desc: 'Hiburan & kesenangan' },
      { name: 'Giving', icon: '🎁', color: '#ec4899', order: 3, desc: 'Donasi & berbagi' },
      { name: 'Liability', icon: '🧾', color: '#ef4444', order: 4, desc: 'Hutang & cicilan' },
    ];
    for (const g of groupDefaults) await DB.add('budgetGroups', g);
    groups = await DB.getAll('budgetGroups');
  }
  const gid = (name) => { const g = groups.find(x => x.name === name); return g ? g.id : null; };

  const categories = await DB.getAll('categories');
  if (categories.length === 0) {
    await addCategoryWithSubs('Gaji', 'income', null, '💰', '#22c55e', ['Gaji Bulanan', 'Bonus', 'THR']);
    await addCategoryWithSubs('Usaha', 'income', null, '📈', '#16a34a', ['Penjualan', 'Jasa']);
    await addCategoryWithSubs('Lainnya (Masuk)', 'income', null, '➕', '#0ea5e9', ['Hadiah', 'Lain-lain']);

    await addCategoryWithSubs('Kebutuhan Suami', 'expense', gid('Living'), '👔', '#3b82f6');
    await addCategoryWithSubs('Kebutuhan Istri', 'expense', gid('Living'), '👗', '#6366f1');
    await addCategoryWithSubs('Kebutuhan Keluarga', 'expense', gid('Living'), '👨‍👩‍👧‍👦', '#0ea5e9');
    await addCategoryWithSubs('Kebutuhan Anak', 'expense', gid('Living'), '🧒', '#38bdf8');
    await addCategoryWithSubs('Rumah Tangga', 'expense', gid('Living'), '🏠', '#f97316', ['Listrik', 'Air', 'Internet', 'Sewa/KPR']);
    await addCategoryWithSubs('Transportasi', 'expense', gid('Living'), '🚗', '#eab308', ['BBM', 'Parkir', 'Angkutan Umum']);
    await addCategoryWithSubs('Kesehatan', 'expense', gid('Living'), '💊', '#14b8a6', ['Obat', 'Dokter', 'Asuransi']);
    await addCategoryWithSubs('Pendidikan', 'expense', gid('Living'), '📚', '#8b5cf6', ['SPP', 'Buku', 'Kursus']);

    await addCategoryWithSubs('Ngopi Suami', 'expense', gid('Playing'), '☕', '#f97316');
    await addCategoryWithSubs('Hiburan', 'expense', gid('Playing'), '🎬', '#fb923c', ['Nonton', 'Liburan', 'Hobi']);

    await addCategoryWithSubs('Donasi / Sedekah', 'expense', gid('Giving'), '🎁', '#ec4899');
    await addCategoryWithSubs('Hadiah untuk Orang Lain', 'expense', gid('Giving'), '🎀', '#f472b6');

    await addCategoryWithSubs('Setor Investasi', 'expense', gid('Investing'), '📈', '#a855f7', ['Reksadana', 'Saham', 'Emas', 'Deposito']);

    await addCategoryWithSubs('Bayar Hutang', 'expense', gid('Liability'), '🤝', '#ef4444');
    await addCategoryWithSubs('Cicilan', 'expense', gid('Liability'), '🧾', '#dc2626');
  }

  await migrateCategoriesToBudgetGroups();

  const theme = await Settings.get('theme', null);
  if (!theme) await Settings.set('theme', 'blue');
  const mode = await Settings.get('mode', null);
  if (!mode) await Settings.set('mode', 'light');
  const currencyPrefix = await Settings.get('currencyPrefix', null);
  if (currencyPrefix === null) await Settings.set('currencyPrefix', 'Rp');

  const demoIntroduced = await Settings.get('demoDataIntroduced', false);
  if (!demoIntroduced) {
    await generateDemoData();
    await Settings.set('demoDataIntroduced', true);
  }
}

/* All demo records carry demo:true so they can be told apart from real user
   data and wiped independently (Setting > Data Demo). */
async function generateDemoData() {
  await clearDemoData();
  const accounts = await DB.getAll('accounts');
  const categories = await DB.getAll('categories');
  const allSubs = await DB.getAll('subcategories');
  const groups = await DB.getAll('budgetGroups');

  const accCash = accounts.find(a => a.name === 'Dompet Tunai') || accounts[0];
  const accBank = accounts.find(a => a.name === 'Rekening Bank') || accounts[1] || accounts[0];
  const accWallet = accounts.find(a => a.name === 'E-Wallet') || accounts[2] || accounts[0];
  const cat = (name) => categories.find(c => c.name === name);
  const sub = (c, name) => {
    if (!c) return null;
    const subs = allSubs.filter(s => s.categoryId === c.id);
    return (name ? subs.find(s => s.name === name) : subs[0]) || subs[0] || null;
  };

  const records = [];
  const push = (type, dayDate, accountId, c, subName, title, amount, toAccountId) => {
    if (type === 'transfer') {
      records.push({ demo: true, type, date: dayDate, accountId, toAccountId, categoryId: null, subCategoryId: null, title: title || 'Transfer Antar Rekening', note: '', amount });
      return;
    }
    const s = sub(c, subName);
    records.push({ demo: true, type, date: dayDate, accountId, toAccountId: null, categoryId: c ? c.id : null, subCategoryId: s ? s.id : null, title, note: '', amount });
  };

  for (let m = 2; m >= 0; m--) {
    const monthKey = shiftMonthKey(currentMonthKey(), -m);
    const [y, mo] = monthKey.split('-').map(Number);
    const d = (day) => `${y}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const wiggle = (base, pct) => Math.round(base * (1 + (Math.random() * 2 - 1) * pct) / 1000) * 1000;

    push('income', d(1), accBank.id, cat('Gaji'), 'Gaji Bulanan', 'Gaji Bulanan', wiggle(8500000, 0.02));
    push('income', d(5), accWallet.id, cat('Usaha'), 'Penjualan', 'Hasil Jualan Online', wiggle(1200000, 0.3));
    push('transfer', d(2), accBank.id, null, null, 'Top Up E-Wallet', 300000, accWallet.id);
    push('transfer', d(1), accBank.id, null, null, 'Tarik Tunai', 2200000, accCash.id);

    push('expense', d(3), accCash.id, cat('Kebutuhan Suami'), null, 'Kebutuhan Suami', wiggle(500000, 0.15));
    push('expense', d(4), accCash.id, cat('Kebutuhan Istri'), null, 'Kebutuhan Istri', wiggle(600000, 0.15));
    push('expense', d(6), accBank.id, cat('Kebutuhan Keluarga'), null, 'Belanja Bulanan', wiggle(1200000, 0.1));
    push('expense', d(7), accCash.id, cat('Kebutuhan Anak'), null, 'Kebutuhan Anak', wiggle(400000, 0.2));

    push('expense', d(10), accBank.id, cat('Rumah Tangga'), 'Listrik', 'Bayar Listrik', wiggle(350000, 0.1));
    push('expense', d(10), accBank.id, cat('Rumah Tangga'), 'Air', 'Bayar Air', wiggle(100000, 0.1));
    push('expense', d(10), accBank.id, cat('Rumah Tangga'), 'Internet', 'Bayar Internet', 275000);

    push('expense', d(12), accCash.id, cat('Transportasi'), 'BBM', 'Isi Bensin', wiggle(400000, 0.2));
    push('expense', d(8), accWallet.id, cat('Ngopi Suami'), null, 'Ngopi Suami', 35000);
    push('expense', d(16), accWallet.id, cat('Ngopi Suami'), null, 'Ngopi Suami', 35000);
    push('expense', d(24), accWallet.id, cat('Ngopi Suami'), null, 'Ngopi Suami', 42000);
    push('expense', d(20), accWallet.id, cat('Hiburan'), 'Nonton', 'Nonton Bioskop', 150000);

    push('expense', d(1), accCash.id, cat('Donasi / Sedekah'), null, 'Sedekah Jumat', 100000);
    push('expense', d(2), accBank.id, cat('Setor Investasi'), 'Reksadana', 'Setor Reksadana Rutin', 1000000);
    push('expense', d(25), accBank.id, cat('Bayar Hutang'), null, 'Cicilan Motor', 850000);

    if (m === 0) {
      push('expense', d(15), accCash.id, cat('Kesehatan'), 'Obat', 'Beli Obat Flu', 85000);
    }
  }
  for (const r of records) await DB.add('transactions', r);

  const liabilityId = (groups.find(g => g.name === 'Liability') || {}).id || null;
  await DB.add('debts', {
    demo: true, type: 'hutang', person: 'Leasing ABC Finance', amount: 15000000, paid: 5000000,
    date: shiftMonthKey(currentMonthKey(), -2) + '-01', dueDate: shiftMonthKey(currentMonthKey(), 1) + '-10',
    note: 'Cicilan motor 12 bulan', status: 'belum',
    payments: [{ date: shiftMonthKey(currentMonthKey(), -1) + '-25', amount: 5000000, accountId: accBank.id }],
  });
  await DB.add('debts', {
    demo: true, type: 'piutang', person: 'Budi (tetangga)', amount: 1000000, paid: 0,
    date: shiftMonthKey(currentMonthKey(), -1) + '-14', dueDate: null,
    note: 'Pinjaman untuk keperluan mendadak', status: 'belum', payments: [],
  });

  const curMonth = currentMonthKey();
  const budgetSeed = [
    ['Kebutuhan Keluarga', 1500000],
    ['Rumah Tangga', 800000],
    ['Ngopi Suami', 150000],
    ['Hiburan', 250000],
    ['Transportasi', 450000],
  ];
  for (const [name, amount] of budgetSeed) {
    const c = cat(name);
    if (c) await DB.add('budgets', { demo: true, categoryId: c.id, amount, month: curMonth });
  }

  await DB.add('investments', { demo: true, type: 'reksadana', name: 'Reksadana Pasar Uang Mandiri', buyValue: 3000000, currentValue: 3150000, note: '' });
  await DB.add('investments', { demo: true, type: 'emas', name: 'Emas Antam 10gr', buyValue: 9500000, currentValue: 10200000, note: '' });
  await DB.add('investments', { demo: true, type: 'saham', name: 'Saham BBCA', buyValue: 5000000, currentValue: 4700000, note: '' });
}

async function clearDemoData() {
  const stores = ['transactions', 'debts', 'budgets', 'investments'];
  for (const s of stores) {
    const rows = await DB.getAll(s);
    for (const r of rows) if (r.demo) await DB.delete(s, r.id);
  }
}

async function countDemoData() {
  const stores = ['transactions', 'debts', 'budgets', 'investments'];
  const counts = {};
  for (const s of stores) {
    const rows = await DB.getAll(s);
    counts[s] = rows.filter(r => r.demo).length;
  }
  return counts;
}

/* Patches categories created before the budget-group concept existed (expense
   categories without a budgetGroupId) so nothing from an older install breaks. */
async function migrateCategoriesToBudgetGroups() {
  const groups = await DB.getAll('budgetGroups');
  if (groups.length === 0) return;
  const byName = Object.fromEntries(groups.map(g => [g.name, g.id]));
  const fallbackMap = {
    'Makanan': 'Living', 'Transportasi': 'Living', 'Rumah Tangga': 'Living',
    'Kesehatan': 'Living', 'Pendidikan': 'Living', 'Hiburan': 'Playing',
    'Hutang/Piutang': 'Liability', 'Lainnya (Keluar)': 'Living',
  };
  const categories = await DB.getAll('categories');
  for (const c of categories) {
    if (c.type === 'expense' && !c.budgetGroupId) {
      const groupName = fallbackMap[c.name] || 'Living';
      c.budgetGroupId = byName[groupName] || groups[0].id;
      await DB.put('categories', c);
    }
  }
}

async function exportBackup() {
  const stores = ['accounts', 'budgetGroups', 'categories', 'subcategories', 'transactions', 'budgets', 'debts', 'investments', 'settings'];
  const data = {};
  for (const s of stores) data[s] = await DB.getAll(s);
  return {
    app: 'keuangan-keluarga',
    version: DB_VERSION,
    exportedAt: new Date().toISOString(),
    data
  };
}

async function importBackup(payload, mode) {
  if (!payload || !payload.data) throw new Error('Format file backup tidak valid.');
  const stores = ['accounts', 'budgetGroups', 'categories', 'subcategories', 'transactions', 'budgets', 'debts', 'investments', 'settings'];
  for (const s of stores) {
    if (!payload.data[s]) continue;
    if (mode === 'replace') await DB.clear(s);
    for (const row of payload.data[s]) {
      await DB.put(s, row);
    }
  }
}
