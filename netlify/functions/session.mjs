import { handleSession } from '../../src/lib/guard.js';
export default req => handleSession(req, process.env.APP_PASSWORD);
export const config = { path: '/api/session' };
