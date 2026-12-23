import { useState } from 'react';
import { AREAS, DATA_SOURCE, OFFER_COUNT } from '../config.js';
import { advice, candidates, evaluate } from '../lib/offer.js';
import { calcLegs, journeyMinutes } from '../lib/legs.js';
import { clock, duration, longDate, money } from '../lib/time.js';
import Pic from './Pic.jsx';
import { PlaceInfo } from './PlaceInfo.jsx';

const hours = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; // แบบสั้นให้พอดีการ์ด

function Diff({ cost, diff }) {
  if (cost.total === null) return <span className="hot">งบยังไม่ครบ</span>;
  return diff < 0 ? <span className="hot">เกิน {money(-diff)}</span> : <span>เหลือ {money(diff)}</span>;
}

export default function ComparePage({ query: q, offer, destinations, onShuffle, onScope, onEdit, onPlan, hasPlan }) {
  const [picked, setPicked] = useState(null);
  const list = offer.show.map(id => evaluate(destinations.find(d => d.id === id), q));
  const poolSize = q.city ? 1 : candidates(destinations, q).length;
  const x = list.find(y => y.dest.id === picked) ?? list[0];
  const where = q.area || { th: 'ไทย', abroad: 'ต่างประเทศ' }[q.scope] || '';
  const tips = !q.city && list.length < OFFER_COUNT ? advice(destinations, q) : [];

  const scopePicker = (
    <label className="inline">สุ่มจาก
      <select value={`${q.scope}|${q.area}`} onChange={e => onScope(...e.target.value.split('|'))}>
        <option value="|">ได้หมด</option>
        {[['th', 'ในไทย', 'ทุกภาค'], ['abroad', 'ต่างประเทศ', 'ทุกประเทศ']].map(([s, name, all]) => (
          <optgroup label={name} key={s}><option value={`${s}|`}>{all}</option>
            {AREAS[s].map(a => <option key={a} value={`${s}|${a}`}>{a}</option>)}</optgroup>))}
      </select>
    </label>
  );

  return (
    <section>
      <h1>{q.city ? `${q.city} ที่ระบุไว้` : list.length ? `${list.length} ที่ให้เลือก${where && `ใน${where}`}` : 'ไม่เจอที่ที่เข้าเงื่อนไข'}</h1>
      <p className="note">{longDate(q.startDate)} ถึง {longDate(q.endDate)} งบ {money(q.budget)} บาทต่อคน ไป {q.people} คน{q.people === 1 && ` ${q.roomType}`}</p>

      {tips.length > 0 && <div className="box" role="status"><b>เจอ {list.length} ที่ จาก {OFFER_COUNT} ที่</b><p>ลอง{tips.join(' หรือ')}</p>
        <button onClick={onEdit}>แก้ข้อมูล</button></div>}

      {list.length > 0 && <div className="cmp">
        {list.map(y => (
          <button key={y.dest.id} aria-pressed={y === x} onClick={() => setPicked(y.dest.id)}>
            <Pic kind={y.dest.pic} />
            <b>{y.dest.name}</b>
            <strong>{y.total === null ? '-' : money(y.total)}</strong>
            <Diff {...y} />
            <span>ไป {hours(journeyMinutes(calcLegs(y.dest, q)))} ชม.</span>
            <span>เที่ยว {y.left} วัน</span>
            {!y.styleMatch && <span className="hot">ไม่ตรงแนว</span>}
          </button>))}
      </div>}

      {!q.city && poolSize > OFFER_COUNT && <button className="full" onClick={() => { setPicked(null); onShuffle(); }}>สุ่มใหม่</button>}
      {offer.repeated && <p className="note" role="status">ดูครบทุกที่ในเงื่อนไขนี้แล้ว จึงมีที่เดิมปนมา</p>}
      {scopePicker}
      {x && <Detail x={x} q={q} onPlan={onPlan} hasPlan={hasPlan} />}
    </section>
  );
}

function Detail({ x, q, onPlan, hasPlan }) {
  const d = x.dest;
  return (
    <>
      <p className="note">ราคาและเวลาเป็นประมาณการ ที่มา: {DATA_SOURCE} เวลาเป็นเวลาท้องถิ่น ภาพทั้งหมดเป็นภาพวาดตัวอย่าง</p>
      <h2>{d.name}</h2>
      <p>{d.why}</p>
      {x.left < 1 && <p className="err">ทริปนี้สั้นไป เหลือเวลาเที่ยว {x.left} วัน ลองเพิ่มวัน</p>}
      <dl>
        <dt>ไปยังไง</dt><dd>{d.legs.map(l => l.label).join(' แล้วต่อ ')}</dd>
        {[false, true].map(r => { const L = calcLegs(d, q, r); return [
          <dt key={`t${r}`}>{r ? 'ขากลับ' : 'ขาไป'}</dt>,
          <dd key={`d${r}`}><b>{clock(L[0].depart)} &gt; {clock(L.at(-1).arrive)}</b> <small>รวม {duration(journeyMinutes(L))}</small></dd>]; })}
        <dt>ต้องเตรียม</dt><dd>{d.pack.join(', ')}</dd>
      </dl>
      <details className="box">
        <summary>{x.total === null ? `งบยังไม่ครบ ขาด${x.cost.missing.join(' ')}` : `งบ ${money(x.total)} มาจากไหน`}</summary>
        <dl>{x.cost.parts.map(p => [<dt key={p.name}>{p.name}</dt>, <dd key={p.name + 'v'}>{p.amount === null ? 'ไม่พบข้อมูล' : money(p.amount)}</dd>])}</dl>
      </details>
      <h2>สถานที่แนะนำ</h2>
      {d.places.map(p => <article className="place" key={p.name}><Pic kind={p.pic} /><PlaceInfo place={p} /></article>)}
      <div className="bar">{hasPlan && <p className="note">กดแล้วจะแทนที่แผนเดิม</p>}
        <button className="go" onClick={() => onPlan(d)}>ไป{d.name} ทำแผนเลย</button></div>
    </>
  );
}
