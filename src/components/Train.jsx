import { clock, longDate, money, parseClock } from '../lib/time.js';
import { nightsOnTrain } from '../lib/trains.js';
import { FlightPrice } from './Flight.jsx';

const hhmm = t => clock(parseClock(t.slice(11, 16)));
const nextDay = j => (j.arriveAt.slice(0, 10) > j.departAt.slice(0, 10) ? ' (+1 วัน)' : '');
const text = j => `${money(j.price)} · ${hhmm(j.departAt)} ถึง ${hhmm(j.arriveAt)}${nextDay(j)} · ${j.airline}`;

// ส่วนเลือกรอบรถไฟในหน้าเทียบ เลือกขาไปและขากลับแยกกัน
export function TrainPicker({ pair: { outs, backs, trip }, onPick }) {
  const nights = nightsOnTrain(trip);
  const side = (label, list, j, pick) => (
    <div>
      <p><b>{label} {hhmm(j.departAt)} ถึง {hhmm(j.arriveAt)}{nextDay(j)}</b> {j.airline} {longDate(j.departAt.slice(0, 10))}</p>
      {!j.fit && <p className="hot">รอบนี้ไม่ตรงช่วงเวลาที่เลือกไว้</p>}
      <label>เปลี่ยนรอบหรือชั้น{label}
        <select value={list.indexOf(j)} onChange={e => pick(Number(e.target.value))}>
          {list.map((t, i) => <option key={i} value={i}>{text(t)}</option>)}</select></label>
    </div>);
  return (
    <div className="box flight">
      {side('ขาไป', outs, trip.out, i => onPick({ out: i, back: trip.back }))}
      {side('ขากลับ', backs, trip.back, i => onPick({ out: outs.indexOf(trip.out), back: backs[i] }))}
      {nights > 0 && <p className="hot">นอนบนรถไฟ {nights} คืน แต่งบที่พักยังคิดครบทุกคืนของทริป</p>}
      <FlightPrice flight={trip} />
    </div>
  );
}
