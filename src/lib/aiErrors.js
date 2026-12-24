// ข้อความเมื่อเรียก AI ไม่ได้ ใช้ร่วมกันทุกปุ่ม AI
import { AI } from '../config.js';

export const SAY = {
  nokey: 'ยังไม่ได้ใส่ ANTHROPIC_API_KEY ใน Netlify', key: 'Claude ไม่รับ key นี้ ตรวจ ANTHROPIC_API_KEY ใน Netlify',
  quota: `ใช้ AI ครบ ${AI.capUsd} ดอลลาร์ของเดือนนี้แล้ว`, busy: 'Claude มีคนใช้เยอะ รอสักครู่แล้วลองใหม่',
  store: 'ตัวนับเงินใช้ไม่ได้ชั่วคราว จึงยังไม่เรียก AI ลองใหม่อีกครั้ง',
  nosearch: 'บัญชี Claude ปิดการค้นเว็บไว้ เปิดที่ Claude Console หน้า Settings > Capabilities',
};
