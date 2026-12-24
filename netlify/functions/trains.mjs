import { getStore } from '@netlify/blobs';
import { handleTrains } from '../../src/lib/api.js';
export default req => handleTrains(req, { password: process.env.APP_PASSWORD, store: () => getStore({ name: 'app', consistency: 'strong' }) });
export const config = { path: '/api/trains' };
