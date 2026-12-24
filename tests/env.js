// ของจำลองฝั่ง server: รหัสผ่าน cookie และที่เก็บแบบ Netlify Blobs
import { handleLogin } from '../src/lib/guard.js';

export const PASSWORD = 'รหัสทดสอบ';
const login = await handleLogin(new Request('http://x/api/login', { method: 'POST', body: JSON.stringify({ password: PASSWORD }) }), PASSWORD);
export const cookie = login.headers.get('set-cookie').split(';')[0];
export const signed = url => new Request(url, { headers: { cookie } });
export const memory = () => {
  const m = new Map(); let n = 0;
  return { m, getWithMetadata: async k => m.get(k) ?? null,
    setJSON: async (k, data, { onlyIfMatch, onlyIfNew }) => {
      if (onlyIfNew ? m.has(k) : m.get(k)?.etag !== onlyIfMatch) return { modified: false };
      m.set(k, { data, etag: `e${n++}` }); return { modified: true };
    } };
};
export const env = (store = memory()) => ({ password: PASSWORD, store: () => store });
