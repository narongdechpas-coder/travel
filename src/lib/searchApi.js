// เรียกตัวค้นของ Kiwi.com (เที่ยวบิน) และ 12Go (รถไฟ) ฝั่ง server ทั้งคู่ไม่ต้องใช้ key
const LIMIT_MS = 25000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const newDeadline = () => Date.now() + LIMIT_MS;

// คำตอบมาเป็น JSON ตรงๆ หรือเป็นบรรทัด "data: {...}"
const parse = text => JSON.parse(text.trimStart().startsWith('{') ? text : text.split('\n').findLast(l => l.startsWith('data:')).slice(5));

// สะดุดชั่วคราว (เน็ตหลุด, 5xx, ตัวค้นตอบว่าพลาด) ลองใหม่อีก 2 ครั้ง
export async function callTool(url, name, args, { deadline, timeout, doFetch }) {
  let slips = 0;
  const slip = async e => {
    if (++slips > 2 || deadline - Date.now() < 2000) throw e;
    console.warn('retry', name, e.message);
    await sleep(400 * slips);
  };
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
      await slip(e);
      continue;
    }
    if (res.status === 429) {
      const wait = Math.min(Math.max(Number(res.headers.get('retry-after')) || 2, 1), 5) * 1000 + 500;
      if (Date.now() + wait >= deadline) throw new Error('rate limit');
      await sleep(wait);
      continue;
    }
    if (res.status >= 500) { await slip(new Error(`HTTP ${res.status}`)); continue; }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { result } = parse(text);
    const data = result && !result.isError ? result.structuredContent ?? JSON.parse(result.content[0].text) : null;
    if (!data || data.status === 'error') { await slip(new Error(`ตัวค้นตอบว่าพลาด ${data?.reason_code ?? ''}`)); continue; }
    return data;
  }
}

// ลิงก์จองต้องอยู่ในเว็บของแหล่งข้อมูลเท่านั้น
export const linkTo = (u, host) => { try { const x = new URL(u); return x.protocol === 'https:' && (x.host === host || x.host.endsWith(`.${host}`)) ? u : null; } catch { return null; } };
