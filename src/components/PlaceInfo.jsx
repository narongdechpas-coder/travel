const NONE = <span className="hot">ไม่พบข้อมูล</span>;

export function PlaceInfo({ place: p, children }) {
  return (
    <div>
      <h3>{p.name}</h3>
      <p>{p.highlight}</p>
      <p><small>ควรไป</small> {p.best || NONE}</p>
      <p><small>วันปิด</small> {p.closed || NONE}</p>
      <p><small>ค่าเข้า</small> {p.entry || NONE}</p>
      <p className="note">{p.review ? `รีวิวสมมติ: ${p.review}` : <>รีวิว {NONE}</>}</p>
      {p.vanStop && <p className="hot">รถตู้ขึ้นแถว{p.vanStop} โทรเช็กก่อนไป</p>}
      {children}
    </div>
  );
}
