import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { handleFlights } from './src/lib/flightSearch.js';
import { handleTrains } from './src/lib/trains.js';

// ตอนรันในเครื่องให้ /api ใช้โค้ดชุดเดียวกับ Netlify Function
const api = server => { for (const [path, handle] of [['/api/flights', handleFlights], ['/api/trains', handleTrains]]) server.middlewares.use(path, async (req, res) => {
  const r = await handle(new Request(`http://local${req.originalUrl}`, { method: req.method }));
  res.writeHead(r.status, Object.fromEntries(r.headers)).end(await r.text());
}); };
export default defineConfig({ plugins: [react(), { name: 'local-api', configureServer: api, configurePreviewServer: api }] });
