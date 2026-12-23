import { handleFlights } from '../../src/lib/flightSearch.js';
export default req => handleFlights(req);
export const config = { path: '/api/flights' };
