// แปลงข้อความเวลาเปิด เช่น "9.00–11.30 น. และ 14.00–16.00 น." เป็นนาที [[540, 690], [840, 960]]
// ใช้ช่วงแรกกับช่วงที่ต่อด้วย "และ" ข้อความในวงเล็บคือเว็บที่บอกไม่ตรงกัน จึงไม่ใช้ อ่านไม่ได้คืน null = ไม่คุมเวลา
// ที่ไหนข้อความกำกวม ใส่ open ใน facts.json ทับได้ (null = ไม่คุมเวลา)
const RANGE = String.raw`(\d{1,2})\.(\d{2})–(\d{1,2})\.(\d{2})`;
export function openHours(text) {
  const t = (text ?? '').replace(/\([^)]*\)/g, ''), first = t.match(new RegExp(RANGE));
  if (!first) return null;
  const minutes = m => [m[1] * 60 + +m[2], m[3] * 60 + +m[4]];
  const out = [minutes(first)], more = new RegExp(String.raw`^ ?น?\.? ?และ ?` + RANGE);
  let rest = t.slice(first.index + first[0].length), m;
  while ((m = rest.match(more))) { out.push(minutes(m)); rest = rest.slice(m[0].length); }
  return out;
}
