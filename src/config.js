// ค่าที่สมมติไว้ใน PRD หัวข้อ 12 รวมไว้ที่เดียว แก้ที่นี่แล้วมีผลทั้งแอป
export const DAYS_MAX = 30; // A1
export const DEPART_AT = { เช้า: 480, บ่าย: 780, ค่ำ: 1140 }; // A3 นาทีจากเที่ยงคืน
export const RETURN_BY = { เช้า: 600, บ่าย: 900, ค่ำ: 1200 }; // A3
export const TRANSFER_MIN = 90; // A3 เผื่อเปลี่ยนรถ
export const ARRIVE_HALF_DAY = 900; // A3 ถึงไม่เกิน 15:00 หักครึ่งวัน
export const LEAVE_HALF_DAY = 840; // A3 ออกตั้งแต่ 14:00 หักครึ่งวัน
export const PEOPLE_DEFAULT = 2; // A4
export const PEOPLE_MAX = 6;
export const PEOPLE_PER_ROOM = 2; // A4
export const ORIGINS = ['กรุงเทพฯ']; // A4 ข้อมูลสมมติมีแค่กรุงเทพฯ
export const AREAS = {
  th: ['ภาคเหนือ', 'ภาคอีสาน', 'ภาคกลาง', 'ภาคตะวันออก', 'ภาคใต้'], // A5
  abroad: ['ญี่ปุ่น', 'ไต้หวัน', 'เวียดนาม', 'ลาว', 'มาเลเซีย'],
};
export const OVER_BUDGET_PERCENT = 120; // A6
export const OFFER_COUNT = 3;
export const DAY_START = 540; // A7 09:00
export const READY_AFTER_ARRIVE = 30; // A7
export const DAY_END = 1200; // A7 20:00
export const DAY_END_NIGHT_MARKET = 1320; // A7 22:00
export const BACK_BEFORE_RETURN = 30; // A7
export const PLACES_PER_DAY = 4; // A7
export const LUNCH = { from: 690, to: 870, min: 60, eatHereBefore: 810 }; // A7 11:30-14:30, 13:30
export const CAFE = { from: 870, to: 990, min: 45, afterLunch: 60 }; // พักคาเฟ่ เริ่มได้ 14:30-16:30
export const DINNER = { from: 1080, last: 1050, min: 60 }; // มื้อเย็น 18:00 ถ้าออกจากที่สุดท้ายหลัง 17:30 กินแถวนั้นเลย
export const EVENING_FROM = 960; // ที่ที่ควรไปตอนเย็น ไปถึงราว 16:00
export const ZONE_DRIVE = 20; // ที่เที่ยวในย่านเดียวกัน (zone) ขับถึงกัน ประมาณการ
export const ROAD_FACTOR = 1.2; // ถนนอ้อมกว่าเส้นตรง ประมาณการ
export const EAT_NEAR = 15; // แนะนำร้านในเมืองเมื่ออยู่ห่างที่พักไม่เกินกี่นาที
export const FREE_DAY = 180; // เหลือเวลาตั้งแต่ 3 ชม. แต่ไม่มีที่เที่ยว = วันว่าง

export const STYLES = ['คาเฟ่', 'เมืองเก่า', 'ตลาดนัด', 'ธรรมชาติ', 'ทะเล', 'ศิลปะ'];
export const SLOTS = ['เช้า', 'บ่าย', 'ค่ำ'];
export const ROOM_TYPES = ['ห้องปกติ', 'ห้องเดี่ยวเล็ก', 'โฮสเทล'];
export const ROOM_DEFAULT = 'ห้องเดี่ยวเล็ก'; // A4
// ข้อมูลสมมติ: ราคาเทียบกับห้องปกติเมื่อไปคนเดียว (มาจากไฟล์ตัวอย่าง)
export const ROOM_FACTOR = { ห้องปกติ: 1, ห้องเดี่ยวเล็ก: 0.65, โฮสเทล: 0.3 };
export const DATA_SOURCE = 'ไฟล์ตัวอย่าง (ข้อมูลสมมติ) ณ 23 ธ.ค. 2026';

// วิธีเดินทางจากกรุงเทพฯ ให้เลือก (ช่วงหลักช่วงแรกของทริป)
export const MODES = { air: 'เครื่องบิน', bus: 'รถทัวร์ บขส.', van: 'รถตู้', train: 'รถไฟ' };
// สนามบินที่ค้นเที่ยวบินจริงได้ ชื่อต้องตรงกับในข้อมูล
export const AIRPORTS = {
  สนามบินเถาหยวน: 'TPE', สนามบินฮาเนดะ: 'HND', สนามบินดานัง: 'DAD', สนามบินคันไซ: 'KIX', สนามบินเชียงใหม่: 'CNX',
  สนามบินกระบี่: 'KBV', สนามบินหลวงพระบาง: 'LPQ', สนามบินปีนัง: 'PEN', สนามบินเชียงราย: 'CEI', สนามบินอุบลราชธานี: 'UBP',
  สนามบินขอนแก่น: 'KKC', สนามบินภูเก็ต: 'HKT', สนามบินตรัง: 'TST', สนามบินนครศรีธรรมราช: 'NST', สนามบินฟุกุโอกะ: 'FUK',
  'สนามบิน Chubu Centrair': 'NGO', สนามบินโหน่ยบ่าย: 'HAN', สนามบินเลียนเคือง: 'DLI', สนามบินวัตไต: 'VTE', สนามบินปากเซ: 'PKZ',
  'สนามบิน KLIA': 'KUL', สนามบินน่าน: 'NNT', สนามบินเลย: 'LOE', สนามบินตราด: 'TDX',
  สนามบินอุดรธานี: 'UTH', สนามบินนครพนม: 'KOP', สนามบินสกลนคร: 'SNO',
};
export const HOME_AIRPORTS = { BKK: 'สนามบินสุวรรณภูมิ', DMK: 'สนามบินดอนเมือง' };
// ช่วงเวลาที่ใช้ค้นเที่ยวบิน: ขาไปดูเวลาออก ขากลับดูเวลาถึงกรุงเทพฯ
export const FLIGHT_WINDOW = { เช้า: ['05:00', '11:59'], บ่าย: ['12:00', '17:59'], ค่ำ: ['18:00', '23:59'] };
export const FLIGHT_STALE_HOURS = 24; // เก่ากว่านี้ให้เตือน
// สถานีรถไฟที่ค้นรอบจริงได้ ชื่อเมืองในแอป -> ชื่อใน 12Go
export const STATIONS = {
  เชียงใหม่: 'Chiang Mai', ขอนแก่น: 'Khon Kaen', อุบลราชธานี: 'Ubon Ratchathani', ตรัง: 'Trang',
  นครศรีธรรมราช: 'Nakhon Si Thammarat', นครราชสีมา: 'Nakhon Ratchasima', อยุธยา: 'Ayutthaya',
  ลำพูน: 'Lamphun', ลำปาง: 'Lampang', แพร่: 'Phrae', อุตรดิตถ์: 'Uttaradit', พิษณุโลก: 'Phitsanulok', นครสวรรค์: 'Nakhon Sawan',
  อุดรธานี: 'Udon Thani', หนองคาย: 'Nong Khai',
};
// สถานีที่ 12Go เรียกคนละชื่อกับจังหวัด
export const STATION_NAMES = { ลำปาง: 'นครลำปาง', แพร่: 'เด่นชัย' };
export const LIVE_NAME = { air: 'เที่ยวบิน', train: 'รอบรถไฟ' };
// แหล่งของเที่ยวบินและรอบรถไฟจริง
export const LIVE_SOURCE = { air: { name: 'Kiwi.com', url: 'https://www.kiwi.com/' }, train: { name: '12Go', url: 'https://12go.asia/th' } };
// ค้นเที่ยวบินและรอบรถไฟรวมกันได้กี่ครั้งต่อเดือน (A11 สมมติไว้ รอแจ็คยืนยัน)
export const CAPS = { live: 1000 };
// Claude API: เพดานเงินต่อเดือน (แจ็คยืนยัน 24 ธ.ค. 2026) และวงเงินที่กันไว้ก่อนเรียกแต่ละครั้ง
// price = ดอลลาร์ต่อ 1 ล้าน token ถ้าโมเดลสำรองตอบแทน คิดราคาสูงกว่าไว้ก่อน
export const AI = { model: 'claude-opus-5-6', capUsd: 5, holdUsd: 0.2, maxTokens: 4000, timeoutMs: 45000, textMax: 200,
  price: { in: 4, out: 20 }, otherPrice: { in: 5, out: 25 }, searchUsd: 0.01,
  // เช็กข้อมูลล่าสุด: ทีละแห่ง ค้นเว็บไม่เกิน searches ครั้ง ทำพร้อมกัน parallel แห่ง
  check: { holdUsd: 0.3, searches: 2, timeoutMs: 50000, parallel: 3 } };
export const BAHT_PER_USD = 34; // ใช้แปลงค่า AI ให้ดูคร่าวๆ
