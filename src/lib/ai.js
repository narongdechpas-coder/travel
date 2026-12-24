// เรียก Claude API ฝั่ง server เท่านั้น ห้าม import จากหน้าจอ
import Anthropic from '@anthropic-ai/sdk';
import { AI, DAYS_MAX } from '../config.js';
import DESTINATIONS from '../data/index.js';
import { denied, holdMoney, reply } from './guard.js';
import { isClosed } from './plan.js';
import { addDays, clock, tripDays, weekday, weekdayName } from './time.js';

const SYSTEM = `คุณช่วยปรับแผนเที่ยวที่มีอยู่แล้วตามที่ผู้ใช้พิมพ์บอก ทำได้ 2 อย่างกับสถานที่ในรายการเท่านั้น
- skip: ข้ามสถานที่
- move: วางสถานที่ลงวันที่ระบุ ใช้กับที่ที่อยู่ในแผน ที่สำรอง หรือที่ข้ามไว้ก็ได้
กติกา
- ใส่ใน moves เฉพาะที่ต้องเปลี่ยน เปลี่ยนให้น้อยที่สุดที่ตอบคำขอได้ และให้เหลือที่เที่ยวในแผนอย่างน้อย 1 แห่ง เว้นแต่ผู้ใช้ขอให้เอาออกทั้งหมด
- ห้ามวางลงวันที่สถานที่นั้นปิด และดูว่าเวลาของวันนั้นพอ (เวลาขับจากที่พักไปกลับ บวกเวลาอยู่แต่ละที่ และมื้อเที่ยง 60 นาที) ต้องอยู่ในเวลาเปิดด้วย วันหนึ่งควรมี 2 ถึง 3 แห่ง
- เวลาภายในวันแอปเรียงเอง เปลี่ยนลำดับในวันเดียวกันไม่ได้
- ใช้เฉพาะข้อมูลที่ให้มา ห้ามแต่งข้อมูล ราคา หรือสถานที่ใหม่ ถ้าข้อมูลไม่บอกว่าต้องเดินแค่ไหน ให้บอกว่าไม่พบข้อมูลและตัดสินจากคำอธิบาย
- คำขอที่ทำไม่ได้ เช่น เพิ่มที่ใหม่ เปลี่ยนที่พัก หรือเปลี่ยนตั๋ว ให้ moves ว่างแล้วบอกว่าแอปยังทำไม่ได้
- reply เป็นภาษาไทยสั้นๆ ไม่เกิน 2 ประโยค บอกเหตุผลที่เลือกแบบนี้ ไม่ต้องทวนรายการที่เปลี่ยน เพราะแอปแสดงให้แล้ว`;
const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['moves', 'reply'],
  properties: {
    moves: { type: 'array', items: {
      type: 'object', additionalProperties: false, required: ['place', 'action', 'day'],
      properties: { place: { type: 'integer', description: 'เลขสถานที่' }, action: { type: 'string', enum: ['move', 'skip'] }, day: { type: 'integer', description: 'วันที่ของทริป เริ่มที่ 1 ถ้า skip ใส่วันเดิม' } },
    } },
    reply: { type: 'string' },
  },
};

const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const isMinute = m => Number.isInteger(m) && Math.abs(m) <= DAYS_MAX * 1440;
// คืน { dest, n, ... } หรือ null ชื่อและรายละเอียดสถานที่ใช้ของ server เสมอ
function check(b) {
  const dest = DESTINATIONS.find(d => d.id === b?.destId), text = typeof b?.text === 'string' ? b.text.trim() : '';
  if (!dest || !text || text.length > AI.textMax || !isDate(b.startDate) || !isDate(b.endDate)) return null;
  const n = tripDays(b);
  if (n < 1 || n > DAYS_MAX || !Array.isArray(b.items) || !Array.isArray(b.days) || b.days.length !== n) return null;
  const items = b.items.every(t => Number.isInteger(t?.place) && dest.places[t.place] && Number.isInteger(t.day) && t.day >= 0 && t.day < n && ['in', 'skip', 'reserve'].includes(t.status));
  if (!items || new Set(b.items.map(t => t.place)).size !== b.items.length || !b.items.length || !b.days.every(d => isMinute(d?.from) && isMinute(d?.to))) return null;
  return { ...b, text, dest, n };
}

const STATUS = { in: 'อยู่ในแผน', skip: 'ข้ามไว้', reserve: 'ที่สำรอง' };
export function promptOf({ dest, n, text, startDate, items, days }) {
  const each = [...Array(n).keys()];
  const plan = { query: { startDate } };
  return [
    `ทริป${dest.name} ${n} วัน`,
    ...each.map(d => `วันที่ ${d + 1}: วัน${weekdayName(weekday(addDays(startDate, d)))} ${days[d].to - days[d].from < 60 ? 'ไม่มีเวลาเที่ยว' : `เที่ยวได้ ${clock(days[d].from)} ถึง ${clock(days[d].to)}`}`),
    'สถานที่:',
    ...items.map(({ place, day, status }) => {
      const p = dest.places[place], shut = each.filter(d => isClosed(plan, p, d)).map(d => d + 1);
      return [`${place}. ${p.name}: ${p.highlight}`, `${STATUS[status]} วันที่ ${day + 1}`, `อยู่ ${p.stayMin} นาที`, `ขับจากที่พัก ${p.driveMin} นาที`,
        p.open && `เปิด ${p.open.map(x => x.map(clock).join(' ถึง ')).join(' และ ')}`, p.openFrom && `ไปได้ตั้งแต่ ${clock(p.openFrom)}`, shut.length > 0 && `ปิดวันที่ ${shut.join(', ')} ของทริป`, p.tip && `ควรรู้ ${p.tip}`].filter(Boolean).join(' | ');
    }),
    `คำขอของผู้ใช้: ${text}`,
  ].join('\n');
}

// ค่าใช้จริงเป็นดอลลาร์ นับทุกโมเดลที่ถูกเรียกในคำขอนี้
export function costOf({ model, usage }) {
  const runs = usage.iterations?.length ? usage.iterations : [usage];
  return runs.reduce((sum, u) => {
    const p = (u.model ?? model) === AI.model ? AI.price : AI.otherPrice;
    const input = (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) * 2;
    return sum + (input * p.in + (u.output_tokens ?? 0) * p.out) / 1e6;
  }, 0);
}

// baseURL ระบุตรงๆ ให้ใช้บัญชี Claude ของเจ้าของเท่านั้น ไม่ไปหักเครดิต Netlify AI Gateway
const ask = (key, content) => new Anthropic({ apiKey: key, baseURL: 'https://api.anthropic.com', maxRetries: 0, timeout: AI.timeoutMs })
  .beta.messages.create({
    model: AI.model, max_tokens: AI.maxTokens, thinking: { type: 'adaptive' },
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM, messages: [{ role: 'user', content }],
  });

function parse(res, { items, n }) {
  if (res.stop_reason !== 'end_turn') throw new Error(`หยุดเพราะ ${res.stop_reason}`);
  const out = JSON.parse(res.content.findLast(c => c.type === 'text').text), known = new Set(items.map(t => t.place));
  const ok = m => known.has(m.place) && (m.action === 'skip' || (m.action === 'move' && m.day >= 1 && m.day <= n));
  return { reply: String(out.reply), moves: out.moves.filter(ok).map(m => ({ ...m, day: m.day - 1 })) };
}

// ลำดับ: รหัสผ่าน > ตรวจค่าที่ส่งมา > กันวงเงิน > เรียก Claude > ปรับเป็นค่าจริง
export async function handleAdjust(req, { password, key, store }, call = ask) {
  const no = denied(req, password);
  if (no) return no;
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  if (!key) return reply({ error: 'nokey' }, 503);
  const input = check(await req.json().catch(() => null));
  if (!input) return reply({ error: 'input' }, 400);
  let money;
  try { money = await holdMoney(store()); } catch (e) {
    console.error('money', e.message);
    return reply({ error: 'store' }, 503);
  }
  if (!money.ok) return reply({ error: 'quota' }, 429);
  const settle = usd => money.settle(usd).catch(e => console.error('settle', e.message)); // ปรับไม่ได้ก็นับเต็มวงเงินไว้
  let res;
  try { res = await call(key, promptOf(input)); } catch (e) {
    console.error('claude', e.status ?? '', e.type ?? e.name);
    if (e.status) await settle(0); // Claude ตอบว่าไม่รับคำขอ จึงไม่คิดเงิน
    const error = [401, 403].includes(e.status) ? 'key' : [429, 529].includes(e.status) ? 'busy' : 'source';
    return reply({ error }, 502);
  }
  const usd = costOf(res);
  await settle(usd);
  try { return reply({ ...parse(res, input), usd }); } catch (e) {
    console.error('answer', e.message);
    return reply({ error: 'source' }, 502);
  }
}
