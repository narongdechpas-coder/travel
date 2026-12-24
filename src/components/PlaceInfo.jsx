import { CHECKED_AT } from '../data/index.js';
import { fullDate } from '../lib/time.js';

const NONE = <span className="hot">ไม่พบข้อมูล</span>;
const From = ({ to: [name, url] }) => <a href={url} target="_blank" rel="noreferrer">{name}</a>;

// มี sources = ข้อมูลจริงที่ค้นมา ไม่มี = ข้อมูลสมมติจากไฟล์ตัวอย่าง
export function PlaceInfo({ place: p, children }) {
  return (
    <div>
      <h3>{p.name}</h3>
      <p>{p.highlight}</p>
      <p><small>ควรไป</small> {p.best || NONE}</p>
      <p><small>วันปิด</small> {p.closed || NONE}</p>
      {p.sources && <p><small>เวลา</small> {p.hours || NONE}</p>}
      <p><small>ค่าเข้า</small> {p.entry || NONE}</p>
      {p.tip && <p><small>ควรรู้</small> {p.tip}</p>}
      {p.sources ? (
        <>
          <p><small>รีวิว</small> {p.review ? <>{p.review} (<From to={p.reviewFrom} />)</> : NONE}</p>
          <p className="note">ที่มา {p.sources.map((s, i) => <span key={s[1]}>{i > 0 && ', '}<From to={s} /></span>)} เช็กเมื่อ {fullDate(CHECKED_AT)} โทรถามอีกครั้งก่อนไป</p>
        </>
      ) : <p className="note">{p.review ? `รีวิวสมมติ: ${p.review}` : <>รีวิว {NONE}</>} วันปิดและค่าเข้าก็เป็นข้อมูลสมมติ</p>}
      {p.vanStop && <p className="hot">รถตู้ขึ้นแถว{p.vanStop} โทรเช็กก่อนไป</p>}
      {children}
    </div>
  );
}
