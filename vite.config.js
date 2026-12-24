import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleFlights, handleTrains } from './src/lib/api.js';
import { handleAdjust } from './src/lib/ai.js';
import { handleCheck } from './src/lib/check.js';
import { handleLogin, handleSession } from './src/lib/guard.js';

// ตัวนับในหน่วยความจำ ใช้แทน Netlify Blobs ตอนรันในเครื่อง
const memory = () => { const m = new Map(); return {
  getWithMetadata: async k => m.get(k) ?? null,
  setJSON: async (k, data) => { m.set(k, { data, etag: String(Math.random()) }); return { modified: true }; },
}; };
// ตอนรันในเครื่องให้ /api ใช้โค้ดชุดเดียวกับ Netlify Function
const api = ({ APP_PASSWORD: password, ANTHROPIC_API_KEY: key }) => server => {
  const store = memory(), env = { password, key, store: () => store };
  const routes = { '/api/session': r => handleSession(r, password), '/api/login': r => handleLogin(r, password), '/api/flights': r => handleFlights(r, env), '/api/trains': r => handleTrains(r, env), '/api/adjust': r => handleAdjust(r, env), '/api/check': r => handleCheck(r, env) };
  for (const [path, handle] of Object.entries(routes)) server.middlewares.use(path, async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks);
    const r = await handle(new Request(`http://local${req.originalUrl}`, { method: req.method, body, headers: { cookie: req.headers.cookie ?? '' } }));
    const headers = Object.fromEntries(r.headers);
    if (headers['set-cookie']) headers['set-cookie'] = headers['set-cookie'].replace(' Secure;', ''); // ในเครื่องเป็น http
    res.writeHead(r.status, headers).end(await r.text());
  });
};
export default defineConfig(({ mode }) => {
  const local = api(loadEnv(mode, process.cwd(), ''));
  return { plugins: [react(), { name: 'local-api', configureServer: local, configurePreviewServer: local }] };
});
