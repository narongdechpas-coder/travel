import { handleTrains } from '../../src/lib/trains.js';
export default req => handleTrains(req);
export const config = { path: '/api/trains' };
