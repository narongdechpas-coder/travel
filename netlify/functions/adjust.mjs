import { getStore } from '@netlify/blobs';
import { handleAdjust } from '../../src/lib/ai.js';
export default req => handleAdjust(req, { password: process.env.APP_PASSWORD, key: process.env.ANTHROPIC_API_KEY, store: () => getStore({ name: 'app', consistency: 'strong' }) });
export const config = { path: '/api/adjust' };
