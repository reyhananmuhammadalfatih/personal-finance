let CURRENCY_PREFIX = 'Rp';

function formatNumber(n) {
  n = Math.round(Number(n) || 0);
  return n.toLocaleString('id-ID');
}

function formatMoney(n, withSign) {
  const num = Math.round(Number(n) || 0);
  let sign = '';
  if (num < 0) sign = '-';
  else if (withSign && num > 0) sign = '+';
  return `${sign}${CURRENCY_PREFIX} ${formatNumber(Math.abs(num))}`;
}

function parseDigits(str) {
  return String(str || '').replace(/[^0-9]/g, '');
}

/* Short label for chart axes, e.g. 1250000 -> "1,25jt", 85000 -> "85rb". */
function formatCompactMoney(n) {
  const num = Math.round(Number(n) || 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1000000000) return `${sign}${(abs / 1000000000).toFixed(1).replace(/\.0$/, '').replace('.', ',')}M`;
  if (abs >= 1000000) return `${sign}${(abs / 1000000).toFixed(1).replace(/\.0$/, '').replace('.', ',')}jt`;
  if (abs >= 1000) return `${sign}${Math.round(abs / 1000)}rb`;
  return `${sign}${abs}`;
}

const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONTHS_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthKeyOf(dateStr) {
  return dateStr ? dateStr.slice(0, 7) : currentMonthKey();
}

function formatMonthLabel(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return `${MONTHS_ID[m - 1]} ${y}`;
}

function shiftMonthKey(monthKey, delta) {
  let [y, m] = monthKey.split('-').map(Number);
  m += delta;
  while (m > 12) { m -= 12; y += 1; }
  while (m < 1) { m += 12; y -= 1; }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function formatDateHuman(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return `${DAYS_ID[d.getDay()]}, ${d.getDate()} ${MONTHS_SHORT_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function formatDateShort(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return `${d.getDate()} ${MONTHS_SHORT_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
