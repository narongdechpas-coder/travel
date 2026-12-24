import { getStore } from '@netlify/blobs';
import { handleFlights } from '../../src/lib/api.js';
export default req => handleFlights(req, { password: process.env.APP_PASSWORD, store: () => getStore({ name: 'app', consistency: 'strong' }) });
export const config = { path: '/api/flights' };
