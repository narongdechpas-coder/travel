// วันที่เก็บเป็นข้อความ "YYYY-MM-DD" เวลาเก็บเป็นนาทีจากเที่ยงคืน
const WD = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'];
const MO = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const DAY = 86400000;
const utc = s => Date.parse(s + 'T00:00:00Z');

export const dayDiff = (from, to) => Math.round((utc(to) - utc(from)) / DAY);
export const tripDays = q => (q.startDate && q.endDate ? dayDiff(q.startDate, q.endDate) + 1 : NaN);
export const addDays = (s, n) => new Date(utc(s) + n * DAY).toISOString().slice(0, 10);
export const shortDate = s => { const d = new Date(utc(s)); return `${d.getUTCDate()} ${MO[d.getUTCMonth()]}`; };
export const weekday = s => new Date(utc(s)).getUTCDay(); // 0 = อาทิตย์
export const weekdayName = i => WD[i];
export const longDate = s => `${WD[weekday(s)]} ${shortDate(s)}`;
export const fullDate = s => `${shortDate(s)} ${s.slice(0, 4)}`;

const p2 = n => String(n).padStart(2, '0');
// ข้ามวันให้ต่อท้าย (+1 วัน)
export const clock = m => {
  const day = Math.floor(m / 1440), x = m - day * 1440;
  return `${p2(Math.floor(x / 60))}:${p2(x % 60)}${day ? ` (${day > 0 ? '+' : ''}${day} วัน)` : ''}`;
};
export const parseClock = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export const duration = m =>
  [m >= 60 && `${Math.floor(m / 60)} ชม.`, m % 60 && `${m % 60} นาที`].filter(Boolean).join(' ') || '0 นาที';
export const money = n => n.toLocaleString('en-US');

// วันนี้ตามเวลาเครื่อง ตั้ง VITE_FAKE_TODAY เพื่อทดสอบได้
export const todayISO = (fake = import.meta.env?.VITE_FAKE_TODAY) => {
  if (fake) return fake;
  const d = new Date();
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};
// ลำดับวันของทริปที่ตรงกับวันนี้ (0 = วันที่ 1) ไม่อยู่ในช่วงทริปคืน -1
export const todayIndex = (q, today) => {
  const i = dayDiff(q.startDate, today);
  return i >= 0 && i < tripDays(q) ? i : -1;
};
