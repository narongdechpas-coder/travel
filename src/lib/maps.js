// ลิงก์ Google Maps URLs ไม่ต้องใช้ key
const url = (path, params) => `https://www.google.com/maps/${path}/?${new URLSearchParams({ api: '1', ...params })}`;

export const navigateUrl = to => url('dir', { destination: to });
export const eatNearUrl = name => url('search', { query: `ร้านอาหารใกล้ ${name}` });
export const eatInUrl = (kind, city) => url('search', { query: `${kind}ใน${city}` });
export const cafeNearUrl = name => url('search', { query: `คาเฟ่ใกล้ ${name}` });
export const transitUrl = (from, to) => url('dir', { origin: from, destination: to, travelmode: 'transit' });
export const BUS_URL = 'https://www.transport.co.th';
// ทุกที่ของวันตามลำดับ ถ้าเป็นวันนี้ให้เริ่มจากตำแหน่งปัจจุบัน
export function dayRouteUrl(names, fromHere = false) {
  const list = [...names], params = { travelmode: 'driving' };
  if (!fromHere && list.length > 1) params.origin = list.shift();
  params.destination = list.pop();
  if (list.length) params.waypoints = list.join('|');
  return url('dir', params);
}
