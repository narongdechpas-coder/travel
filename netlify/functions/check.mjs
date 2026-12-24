import { getStore } from '@netlify/blobs';
import { handleCheck } from '../../src/lib/check.js';
export default req => handleCheck(req, { password: process.env.APP_PASSWORD, key: process.env.ANTHROPIC_API_KEY, store: () => getStore({ name: 'app', consistency: 'strong' }) });
export const config = { path: '/api/check' };
