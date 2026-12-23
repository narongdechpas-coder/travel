import { useMemo, useState } from 'react';
import PHOTOS from '../data/photos.json';
import { pic } from '../lib/pic.js';

// รูปจริงจาก Wikimedia Commons เก็บใน public/photos ที่ไหนไม่มีรูปใช้ภาพวาดและบอกตรงๆ
// small = รูปในการ์ด ชื่อผู้ถ่ายอยู่ที่รูปเดียวกันในรายการสถานที่ด้านล่าง
export default function Pic({ kind, place, small }) {
  const svg = useMemo(() => pic(kind), [kind]);
  const [broken, setBroken] = useState(null);
  const photo = PHOTOS[place], real = photo && broken !== photo.file;
  return (
    <div className="picbox">
      {real ? <img src={`/photos/${photo.file}`} alt={place} loading="lazy" onError={() => setBroken(photo.file)} />
        : svg ? <div dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="none">ไม่พบข้อมูล</div>}
      {!small && <small>{real ? <>ภาพ: <a href={photo.page} target="_blank" rel="noopener">{photo.by}</a>{' '}
        {photo.licenseUrl ? <a href={photo.licenseUrl} target="_blank" rel="noopener">{photo.license}</a> : photo.license}</> : 'ภาพวาดตัวอย่าง'}</small>}
    </div>
  );
}
