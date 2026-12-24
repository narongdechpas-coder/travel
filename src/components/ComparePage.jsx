import { useState } from 'react';
import { AREAS, DATA_SOURCE, LIVE_NAME, MODES, OFFER_COUNT } from '../config.js';
import { advice, candidates, evaluate } from '../lib/offer.js';
import { calcLegs, journeyMinutes } from '../lib/legs.js';
import { clock, duration, fullDate, longDate, money } from '../lib/time.js';
import { modesOf, withFlight, withMode } from '../lib/routes.js';
import { useFlights } from '../lib/useFlights.js';
import { pairTrains } from '../lib/trains.js';
import { FlightPicker, LiveStatus } from './Flight.jsx';
import { TrainPicker } from './Train.jsx';
import Pic from './Pic.jsx';
import { PlaceInfo } from './PlaceInfo.jsx';

const hours = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; // แบบสั้นให้พอดีการ์ด

function Diff({ cost, diff }) {
  if (cost.total === null) return <span className="hot">งบยังไม่ครบ</span>;
  return diff < 0 ? <span className="hot">เกิน {money(-diff)}</span> : <span>เหลือ {money(diff)}</span>;
}

export default function ComparePage({ query: q, offer, destinations, pool, onShuffle, onScope, onEdit, onPlan, hasPlan }) {
  const [picked, setPicked] = useState(null);
  const [modes, setModes] = useState({}); // วิธีเดินทางที่เปลี่ยนเองรายที่
  const [picks, setPicks] = useState({}); // รอบที่เลือกรายที่: เที่ยวบินเป็นลำดับ รถไฟเป็น { out, back }
  const dests = offer.show.map(id => withMode(destinations.find(d => d.id === id), modes[id] ?? q.mode));
  const flights = useFlights(dests, q);
  const list = dests.map(d => {
    const found = flights.get(d), index = picks[d.id];
    const pair = found && d.mode === 'train' ? pairTrains(found, index) : null;
    // กำลังหาหรือดึงไม่ได้ ให้ถือว่ายังไม่มีราคา ไม่แสดงราคาสมมติ
    const flight = found && (pair ? pair.trip : found.deals[index ?? 0] ?? null);
    return { ...evaluate(withFlight(d, flight, q), q), found, flight, pair, index: index ?? 0 };
  });
  const usage = list.map(y => y.found?.usage).filter(Boolean).sort((a, b) => b.used - a.used)[0];
  const poolSize = q.city ? 1 : candidates(pool, q).length;
  const x = list.find(y => y.dest.id === picked) ?? list[0];
  const where = q.area || { th: 'ไทย', abroad: 'ต่างประเทศ' }[q.scope] || '';
  const tips = !q.city && list.length < OFFER_COUNT ? advice(pool, q) : [];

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
            <Pic kind={y.dest.pic} place={y.dest.places[0].name} small />
            <b>{y.dest.name}</b>
            <strong>{y.total === null ? '-' : money(y.total)}</strong>
            {y.found?.state === 'loading' ? <span>กำลังหา{LIVE_NAME[y.dest.mode]}</span> : <Diff {...y} />}
            {y.found && !y.flight ? y.found.state !== 'loading' && <span className="hot">{{ error: `ดึง${LIVE_NAME[y.dest.mode]}ไม่ได้`, quota: 'ค้นครบโควตา' }[y.found.state] ?? `ไม่พบ${LIVE_NAME[y.dest.mode]}`}</span>
              : <><span>{MODES[y.dest.mode]} {hours(journeyMinutes(calcLegs(y.dest, q)))} ชม.</span><span>เที่ยว {y.left} วัน</span></>}
            {!y.styleMatch && <span className="hot">ไม่ตรงแนว</span>}
          </button>))}
      </div>}

      {!q.city && poolSize > OFFER_COUNT && <button className="full" onClick={() => { setPicked(null); onShuffle(); }}>สุ่มใหม่</button>}
      {offer.repeated && <p className="note" role="status">ดูครบทุกที่ในเงื่อนไขนี้แล้ว จึงมีที่เดิมปนมา</p>}
      {scopePicker}
      {usage && <p className="note">ค้นเที่ยวบินและรถไฟเดือนนี้ {money(usage.used)} จาก {money(usage.cap)} ครั้ง</p>}
      {x && <Detail x={x} q={q} onPlan={onPlan} hasPlan={hasPlan}
        onMode={m => { setModes(s => ({ ...s, [x.dest.id]: m })); setPicks(s => ({ ...s, [x.dest.id]: undefined })); }}
        onPick={i => setPicks(s => ({ ...s, [x.dest.id]: i }))} onRetry={() => flights.retry(x.dest)} />}
    </section>
  );
}

function Detail({ x, q, onPlan, hasPlan, onMode, onPick, onRetry }) {
  const d = x.dest, modes = modesOf(d), src = d.routeSource, noTimes = x.found && !x.flight;
  return (
    <>
      <p className="note">เที่ยวบินมาจาก Kiwi.com รอบรถไฟไทยมาจาก 12Go ราคาและเวลาอื่นเป็นประมาณการ{d.costNote ? ' วิธีคิดอยู่ในช่องงบ' : `จาก${DATA_SOURCE}`} ยกเว้นที่มีลิงก์ที่มา เวลาเป็นเวลาท้องถิ่น รูปจาก Wikimedia Commons ที่ไหนไม่มีรูปใช้ภาพวาด</p>
      <h2>{d.name}</h2>
      <p>{d.why}</p>
      {d.caution && <div className="box" role="note"><b>ควรระวัง</b><p>{d.caution.text}</p><p className="note">ที่มา {d.caution.sources.map((s, i) => <span key={s[1]}>{i > 0 && ', '}<a href={s[1]} target="_blank" rel="noopener">{s[0]}</a></span>)} จังหวัดนี้จึงไม่อยู่ในการสุ่ม</p></div>}
      {q.mode && !modes.includes(q.mode) && <p className="hot">ยังไม่มีข้อมูล{MODES[q.mode]}ไป{d.name} จึงแสดง{MODES[d.mode]}แทน</p>}
      <fieldset className="modes"><legend>เลือกวิธีไป</legend><div className="row">
        {modes.map(m => <button key={m} aria-pressed={m === d.mode} onClick={() => onMode(m)}>{MODES[m]}</button>)}</div>
        {modes.length === 1 && <p className="note">ตอนนี้มีข้อมูลวิธีเดียว</p>}</fieldset>
      {x.found && (!x.flight ? <LiveStatus found={x.found} mode={d.mode} onRetry={onRetry} />
        : x.pair ? <TrainPicker pair={x.pair} onPick={onPick} /> : <FlightPicker found={x.found} flight={x.flight} index={x.index} onPick={onPick} />)}
      {src && <p className="note">{MODES[d.mode]}ขาละ {src.fare[0] === src.fare[1] ? money(src.fare[0]) : `${money(src.fare[0])} ถึง ${money(src.fare[1])}`} บาท ใช้ค่ากลางคิดงบ เวลาเป็นประมาณการ ไม่ใช่รอบรถจริง
        ที่มา: <a href={src.url} target="_blank" rel="noopener">{src.name}</a> ค้นเมื่อ {fullDate(src.checkedAt)}{src.note && ` ${src.note}`}</p>}
      {x.flight && d.legs.length > 1 && <p className="hot">งบนี้ยังไม่รวมค่า{d.legs.slice(1).map(l => l.label).join(' และ')}จาก{d.legs[0].to}</p>}
      {!noTimes && x.left < 1 && <p className="err">ทริปนี้สั้นไป เหลือเวลาเที่ยว {x.left} วัน ลองเพิ่มวัน</p>}
      <dl>
        <dt>ไปยังไง</dt><dd>{d.legs.map(l => l.label).join(' แล้วต่อ ')}</dd>
        {!noTimes && [false, true].map(r => { const L = calcLegs(d, q, r); return [
          <dt key={`t${r}`}>{r ? 'ขากลับ' : 'ขาไป'}</dt>,
          <dd key={`d${r}`}><b>{clock(L[0].depart)} &gt; {clock(L.at(-1).arrive)}</b> <small>รวม {duration(journeyMinutes(L))}</small></dd>]; })}
        <dt>ต้องเตรียม</dt><dd>{d.pack.join(', ')}</dd>
      </dl>
      <details className="box">
        <summary>{x.total === null ? `งบยังไม่ครบ ขาด${x.cost.missing.join(' ')}` : `งบ ${money(x.total)} มาจากไหน`}</summary>
        <dl>{x.cost.parts.map(p => [<dt key={p.name}>{p.name}</dt>, <dd key={p.name + 'v'}>{p.amount === null ? 'ไม่พบข้อมูล' : money(p.amount)}</dd>])}</dl>
        {d.costNote && <p className="note">ประมาณการ: {d.costNote} ที่มา {d.costSources.map((s, i) => <span key={s[1]}>{i > 0 && ', '}<a href={s[1]} target="_blank" rel="noopener">{s[0]}</a></span>)}</p>}
      </details>
      <h2>สถานที่แนะนำ</h2>
      {d.places.map(p => <article className="place" key={p.name}><Pic kind={p.pic} place={p.name} /><PlaceInfo place={p} /></article>)}
      <div className="bar">{hasPlan && <p className="note">กดแล้วจะแทนที่แผนเดิม</p>}
        <button className="go" disabled={x.found?.state === 'loading'} onClick={() => onPlan(d, x.found ? x.flight : undefined)}>
          {x.found?.state === 'loading' ? `รอ${LIVE_NAME[d.mode]}ก่อน` : `ไป${d.name} ทำแผนเลย`}</button></div>
    </>
  );
}
