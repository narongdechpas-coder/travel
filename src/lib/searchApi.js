// เรียกตัวค้นของ Kiwi.com (เที่ยวบิน) และ 12Go (รถไฟ) ฝั่ง server ทั้งคู่ไม่ต้องใช้ key
import { FLIGHT_WINDOW } from '../config.js';

const LIMIT_MS = 25000;
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(s));
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const newDeadline = () => Date.now() + LIMIT_MS;

// คำตอบมาเป็น JSON ตรงๆ หรือเป็นบรรทัด "data: {...}"
const parse = text => JSON.parse(text.trimStart().startsWith('{') ? text : text.split('\n').findLast(l => l.startsWith('data:')).slice(5));

export async function callTool(url, name, args, { deadline, timeout, doFetch }) {
  for (;;) {
    const left = deadline - Date.now();
    if (left < 1000) throw new Error('timeout');
    let res, text;
    try {
      res = await doFetch(url, {
        method: 'POST', signal: AbortSignal.timeout(Math.min(left, timeout)),
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
      });
      text = await res.text();
    } catch (e) {
      if (e.name === 'TimeoutError' && deadline - Date.now() > 1000) continue; // บางครั้งค้างเฉยๆ ลองใหม่มักได้
      throw e;
    }
    if (res.status === 429) {
      const wait = Math.min(Math.max(Number(res.headers.get('retry-after')) || 2, 1), 5) * 1000 + 500;
      if (Date.now() + wait >= deadline) throw new Error('rate limit');
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { result } = parse(text);
    if (!result || result.isError) throw new Error('ตัวค้นใช้ไม่ได้ชั่วคราว');
    return result.structuredContent ?? JSON.parse(result.content[0].text);
  }
}

// ลิงก์จองต้องอยู่ในเว็บของแหล่งข้อมูลเท่านั้น
export const linkTo = (u, host) => { try { const x = new URL(u); return x.protocol === 'https:' && (x.host === host || x.host.endsWith(`.${host}`)) ? u : null; } catch { return null; } };

// allowed = ปลายทางในแอปเท่านั้น คนอื่นจึงใช้เป็นตัวค้นทั่วไปไม่ได้
export async function handleSearch(req, allowed, search) {
  const p = Object.fromEntries(new URL(req.url).searchParams);
  const reply = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
  if (req.method !== 'GET') return reply({ error: 'method' }, 405);
  const ok = Object.values(allowed).includes(p.to) && isDate(p.start) && isDate(p.end) && p.end >= p.start
    && Object.hasOwn(FLIGHT_WINDOW, p.dep) && Object.hasOwn(FLIGHT_WINDOW, p.ret);
  if (!ok) return reply({ error: 'input' }, 400);
  try { return reply(await search(p)); } catch (e) {
    console.error('search', p.to, e.message);
    return reply({ error: 'source' }, 502);
  }
}
