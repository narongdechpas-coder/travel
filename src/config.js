// ค่าที่สมมติไว้ใน PRD หัวข้อ 12 รวมไว้ที่เดียว แก้ที่นี่แล้วมีผลทั้งแอป
export const DAYS_MIN = 2; // A1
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

export const STYLES = ['คาเฟ่', 'เมืองเก่า', 'ตลาดนัด', 'ธรรมชาติ', 'ทะเล', 'ศิลปะ'];
export const SLOTS = ['เช้า', 'บ่าย', 'ค่ำ'];
export const ROOM_TYPES = ['ห้องปกติ', 'ห้องเดี่ยวเล็ก', 'โฮสเทล'];
export const ROOM_DEFAULT = 'ห้องเดี่ยวเล็ก'; // A4
// ข้อมูลสมมติ: ราคาเทียบกับห้องปกติเมื่อไปคนเดียว (มาจากไฟล์ตัวอย่าง)
export const ROOM_FACTOR = { ห้องปกติ: 1, ห้องเดี่ยวเล็ก: 0.65, โฮสเทล: 0.3 };
export const DATA_SOURCE = 'ไฟล์ตัวอย่าง (ข้อมูลสมมติ) ณ 23 ธ.ค. 2026';
