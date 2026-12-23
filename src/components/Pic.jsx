import { useMemo } from 'react';
import { pic } from '../lib/pic.js';

// M1 ใช้ภาพวาดแทนรูปจริง ไม่มีภาพให้บอกตรงๆ
export default function Pic({ kind }) {
  const svg = useMemo(() => pic(kind), [kind]);
  return svg ? <div className="picbox" dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="picbox none">ไม่พบข้อมูล</div>;
}
