import { handleLogin } from '../../src/lib/guard.js';
export default req => handleLogin(req, process.env.APP_PASSWORD);
// กันเดารหัส: 10 ครั้งต่อ 3 นาทีต่อเครื่อง
export const config = { path: '/api/login', rateLimit: { windowLimit: 10, windowSize: 180, aggregateBy: ['ip', 'domain'] } };
