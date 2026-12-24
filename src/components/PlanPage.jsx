import { useEffect, useMemo, useRef, useState } from 'react';
import { FREE_DAY, ROOM_TYPES, DATA_SOURCE, LIVE_NAME, LIVE_SOURCE, PEOPLE_PER_ROOM } from '../config.js';
import { addDays, clock, duration, fullDate, longDate, money, parseClock, shortDate, todayIndex, tripDays } from '../lib/time.js';
import { destinationCost } from '../lib/cost.js';
import { calcLegs, returnDay } from '../lib/legs.js';
import { pickHotels, sampleHotels } from '../lib/hotels.js';
import { dayPlan, isClosed, makePlan, moveItem, restoreItem, sameDays, setTicket, skipItem, spareDays } from '../lib/plan.js';
import { pickEats } from '../lib/eats.js';
import { idleAt } from '../lib/route.js';
import { BUS_URL, cafeNearUrl, dayRouteUrl, eatInUrl, eatNearUrl, navigateUrl, transitUrl } from '../lib/maps.js';
import { FlightPrice } from './Flight.jsx';
import Adjust from './Adjust.jsx';
import Check from './Check.jsx';
import Pic from './Pic.jsx';
import { PlaceInfo } from './PlaceInfo.jsx';

const reserveText = t => (t.reason === 'new' ? 'เพิ่งเพิ่มในแอป' : t.reason === 'closed' ? 'ตรงวันปิด' : 'เวลาไม่พอ');
const Out = ({ href, className = '', children }) => <a className={`btn ${className}`} href={href} target="_blank" rel="noopener">{children}</a>;

export default function PlanPage({ plan, setPlan, dest, tab, setTab, today }) {
  const q = plan.query, n = tripDays(q), now = todayIndex(q, today);
  const [editing, setEditing] = useState(false);
  const [undo, setUndo] = useState(null); // { plan, text } ย้อนได้ 1 ครั้ง
  const tabs = useRef();
  const cost = destinationCost(dest, q, plan.hotel?.pricePerNight);
  const diff = cost.total === null ? null : q.budget - cost.total;

  useEffect(() => { // เลื่อนแท็บที่เลือกให้เห็น
    const el = tabs.current.querySelector('[aria-selected=true]');
    tabs.current.scrollLeft = el.offsetLeft - (tabs.current.clientWidth - el.clientWidth) / 2;
  }, [tab]);

  const change = (next, text) => { setUndo({ plan, text }); setPlan(next); };
  const openTab = d => {
    setTab(d); setEditing(false); setUndo(null);
    const y = tabs.current.offsetTop; // แท็บค้างบนจออยู่ ให้กลับไปต้นเนื้อหาของแท็บใหม่
    requestAnimationFrame(() => { if (window.scrollY > y) window.scrollTo(0, y); });
  };

  return (
    <section>
      <h1>{dest.name} {n} วัน</h1>
      <p>{cost.total === null ? <span className="hot">งบยังไม่ครบ ขาด{cost.missing.join(' ')}</span>
        : <>ราว {money(cost.total)} บาทต่อคน {diff < 0 ? <span className="hot">เกิน {money(-diff)}</span> : `เหลือ ${money(diff)}`}</>}</p>
      <p className="note">{longDate(q.startDate)} ถึง {longDate(q.endDate)}{plan.flight ? ` ${LIVE_NAME[dest.legs[0].mode]}จาก ${LIVE_SOURCE[dest.legs[0].mode].name} ส่วนอื่น` : ' '}ประมาณการ ที่มา: {dest.routeSource && `ค่ารถจาก ${dest.routeSource.name} นอกนั้น`}{dest.costNote ? 'ตามวิธีคิดในหน้าเลือกที่เที่ยว' : DATA_SOURCE}</p>
      {plan.flight && dest.legs.length > 1 && <p className="hot">งบนี้ยังไม่รวมค่า{dest.legs.slice(1).map(l => l.label).join(' และ')}จาก{dest.legs[0].to}</p>}

      <div className="tabs" role="tablist" aria-label="วันของทริป" ref={tabs}>
        {[-1, ...Array(n).keys()].map(d => (
          <button key={d} role="tab" id={`tab${d}`} aria-controls="tabpanel" aria-selected={tab === d} onClick={() => openTab(d)}>
            {d < 0 ? 'ภาพรวม' : `วันที่ ${d + 1}`}<small>{d < 0 ? `${n} วัน` : d === now ? 'วันนี้' : shortDate(addDays(q.startDate, d))}</small>
          </button>))}
      </div>

      <div hidden={tab >= 0}><Adjust {...{ plan, dest, change }} /></div>
      <div role="tabpanel" id="tabpanel" aria-labelledby={`tab${tab}`}>
        {tab < 0
          ? <Overview {...{ plan, dest, n, change, openTab, setPlan, today }} />
          : <Day key={tab} {...{ plan, dest, n, change, editing, setEditing }} d={tab} isToday={tab === now} />}
      </div>

      <div hidden={tab >= 0}><Check {...{ plan, dest, change, today }} /></div>

      {undo && <div className="toast" role="status"><span>{undo.text}</span>
        <button onClick={() => { setPlan(undo.plan); setUndo(null); }}>ย้อนกลับ</button></div>}
    </section>
  );
}

function Overview({ plan, dest, n, change, openTab, setPlan, today }) {
  const backDay = returnDay(dest, plan.query, plan.tickets);
  const spare = useMemo(() => spareDays(plan, dest), [plan.items, plan.tickets, plan.query, dest]);
  const fresh = useMemo(() => makePlan(dest, plan.query, plan), [plan, dest]);
  const listed = s => plan.items.filter(t => t.status === s);
  const problemDays = [...Array(n).keys()].filter(d => dayPlan(plan, dest, d).problems.length);
  const legConflict = [false, true].some(r => calcLegs(dest, plan.query, r, plan.tickets).some(l => l.conflict));
  return (
    <>
      {(problemDays.length > 0 || legConflict) && <p className="err" role="alert">
        {[problemDays.length > 0 && `วันที่ ${problemDays.map(d => d + 1).join(', ')} มีเวลาไม่พอหรือตรงวันปิด`, legConflict && 'มีตั๋วที่ออกก่อนขาก่อนหน้าถึง'].filter(Boolean).join(' และ')}</p>}
      <h2>แต่ละวัน</h2>
      <div className="days">
        {[...Array(n).keys()].map(d => {
          const text = [d === 0 && 'เดินทางไป', ...dayPlan(plan, dest, d).places.map(p => p.name), d === backDay && 'เดินทางกลับ', d === n - 1 && backDay < d && 'ถึงกรุงเทพฯ'].filter(Boolean).join(', ');
          return <button key={d} onClick={() => openTab(d)}><b>วันที่ {d + 1}</b><span>{text || 'วันว่าง'}</span></button>;
        })}
      </div>
      {spare.free.length > 0 && <p className="note">แอปมีที่เที่ยวใน{dest.name} {dest.places.length} แห่ง ทริปนี้จึงมีวันว่าง {spare.free.length} วัน (วันที่ {spare.free.map(d => d + 1).join(', ')}){spare.enough
        ? ` ถ้าลดเหลือ ${spare.enough} วัน ยังไปได้ครบเท่าเดิม` : ''}</p>}
      {!sameDays(plan, fresh) && todayIndex(plan.query, today) <= 0 && <button onClick={() => change(fresh, 'จัดวันใหม่แล้ว')}>จัดวันให้ใหม่ วันละ 2 ถึง 3 แห่ง</button>}
      {[['reserve', 'ที่สำรอง'], ['skip', 'ข้ามไว้']].map(([s, label]) => listed(s).length > 0 &&
        <p className="note" key={s}>{label}: {listed(s).map(t => `${dest.places[t.place].name} (${s === 'reserve' ? `${reserveText(t)}, ` : ''}วันที่ ${t.day + 1})`).join(', ')} เอากลับได้ที่ปุ่ม "แก้แผน" ของวันนั้น</p>)}
      {n > 1 && <Hotels {...{ plan, dest, change, today }} nights={n - 1} />}
      <h2>เตรียมก่อนไป</h2>
      {dest.pack.map(t => <label className="check" key={t}><input type="checkbox" checked={plan.packed.includes(t)}
        onChange={() => setPlan({ ...plan, packed: plan.packed.includes(t) ? plan.packed.filter(x => x !== t) : [...plan.packed, t] })} />{t}</label>)}
    </>
  );
}

function Hotels({ plan, dest, change, nights, today }) {
  const q = plan.query, unit = q.people === 1 && q.roomType === ROOM_TYPES[2] ? 'เตียง' : 'ห้อง';
  const inPlan = plan.items.filter(t => t.status === 'in').map(t => dest.places[t.place]);
  const picks = pickHotels(sampleHotels(dest, q), inPlan, dest.legs.at(-1));
  const chosen = plan.hotel;
  // แก้แผนแล้วที่พักที่เลือกไว้อาจหลุดจาก 3 แห่ง ให้ยังเห็นอยู่
  const list = chosen && !picks.some(h => h.id === chosen.id) ? [chosen, ...picks] : picks;
  return (
    <>
      <h2>ที่พัก</h2>
      <p className="note">{nights} คืน {q.people === 1 ? q.roomType : `${Math.ceil(q.people / PEOPLE_PER_ROOM)} ห้อง`} ราคาต่อ{unit}ต่อคืน (ข้อมูลสมมติ)</p>
      {list.map(h => {
        const on = chosen?.id === h.id;
        return (
          <article className={`hotel ${on ? 'on' : ''}`} key={h.id}>
            <h3>{h.reason}</h3><p>{h.detail}</p>
            <p><b>{money(on ? chosen.pricePerNight : h.pricePerNight)}</b> <span>{h.name}</span> <small>คะแนน {h.score.toFixed(1)}</small></p>
            {on && <p className="note">ใช้ราคาที่บันทึกเมื่อ {fullDate(chosen.pricedAt)}</p>}
            <button aria-pressed={on} onClick={() => change({ ...plan, hotel: on ? null
              : { id: h.id, name: h.name, reason: h.reason, detail: h.detail, score: h.score, pricePerNight: h.pricePerNight, pricedAt: today } }, 'คิดงบใหม่แล้ว')}>
              {on ? 'เอาออกจากแผน' : 'ใช้ที่นี่ในแผน'}</button>
          </article>);
      })}
    </>
  );
}

function Day({ plan, dest, d, n, change, editing, setEditing, isToday }) {
  const { items, places, day, free, problems } = dayPlan(plan, dest, d);
  const eats = pickEats(dest.eats, { day, free }, addDays(plan.query.startDate, d), d);
  const backDay = returnDay(dest, plan.query, plan.tickets), shift = (n - 1 - backDay) * 1440;
  // ขากลับแสดงในวันที่รถออก เวลาจึงนับจากวันนั้น
  const legs = r => calcLegs(dest, plan.query, r, plan.tickets).map(l => (r ? { ...l, depart: l.depart + shift, arrive: l.arrive + shift } : l));
  const out = plan.items.filter(t => t.day === d && t.status !== 'in');
  const home = plan.hotel?.name ?? 'ที่พักในเมือง';
  const shown = editing ? [...items, ...out] : items;
  const legList = (r) => legs(r).map(l => <Leg key={l.key} leg={l} flight={plan.flight} isReturn={r} editing={editing}
    onTicket={m => change(setTicket(plan, l.key, m), m === null ? 'กลับไปใช้เวลาประมาณการ' : 'คิดเวลาใหม่แล้ว')} />);
  return (
    <>
      <div className="dayhead"><h2>วันที่ {d + 1} {longDate(addDays(plan.query.startDate, d))}</h2>
        <button aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? 'เสร็จแล้ว' : 'แก้แผน'}</button></div>
      {d === 0 && legList(false)}
      {day && <Timeline {...{ day, home, problems, free, eats }} city={dest.name} href={dayRouteUrl(places.map(p => p.name), isToday)} />}
      {!items.length && free.after.to - free.after.from >= FREE_DAY && <div className="route"><h3>ยังไม่มีที่เที่ยว</h3>
        <p>ว่าง {clock(free.after.from)} ถึง {clock(free.after.to)} ย้ายที่เที่ยวจากวันอื่นมาใส่ได้ที่ปุ่ม "แก้แผน" ของวันนั้น</p>
        <Slots slots={free.after.slots} city={dest.name} eats={eats} /></div>}
      {shown.map(t => {
        const p = dest.places[t.place], on = t.status === 'in';
        return (
          <article className={`place ${on ? '' : 'off'}`} key={t.place}>
            <Pic kind={p.pic} place={p.name} />
            {on ? <PlaceInfo place={p}>{isClosed(plan, p, d) && <p className="err">วันที่จัดไว้ตรงกับวันปิด</p>}</PlaceInfo> : <div><h3>{p.name}</h3><p className="hot">{t.status === 'reserve' ? `ที่สำรอง ${reserveText(t)}` : 'ข้ามแล้ว'}</p></div>}
            <div className="acts">
              {on && <><Out className="go" href={navigateUrl(p.name)}>นำทาง</Out><Out href={eatNearUrl(p.name)}>หาของกินใกล้ที่นี่</Out></>}
              {editing && on && <>
                {d > 0 && <button onClick={() => change(moveItem(plan, t.place, -1), `ย้ายไปวันที่ ${d}`)}>ย้ายไปวันก่อน</button>}
                {d < n - 1 && <button onClick={() => change(moveItem(plan, t.place, 1), `ย้ายไปวันที่ ${d + 2}`)}>ย้ายไปวันถัดไป</button>}
                <button onClick={() => change(skipItem(plan, t.place), 'ข้ามแล้ว')}>ข้าม</button></>}
              {editing && !on && <button onClick={() => change(restoreItem(plan, t.place), 'เอากลับมาแล้ว')}>เอากลับมา</button>}
            </div>
          </article>);
      })}
      {d === backDay && legList(true)}
      {d === n - 1 && backDay < d && <p className="empty">ถึงกรุงเทพฯ {clock(legs(true).at(-1).arrive - shift)} ขากลับออกตั้งแต่วันที่ {backDay + 1}</p>}
    </>
  );
}

const MEAL = { lunch: 'มื้อเที่ยง', cafe: 'พักคาเฟ่', dinner: 'มื้อเย็น' };
// ช่วงกินและพัก ให้หาร้านเองใน Google Maps near = ชื่อสถานที่ ไม่มี = หาในเมือง
function Slots({ slots, near, city, eats }) {
  const link = k => (near ? (k === 'cafe' ? cafeNearUrl : eatNearUrl)(near) : eatInUrl(k === 'cafe' ? 'คาเฟ่' : 'ร้านอาหาร', city));
  return slots.map(s => {
    const e = eats[s.kind];
    return (
      <div className="meal" key={s.kind}><span><b>{clock(s.from)} &gt; {clock(s.to)}</b> {MEAL[s.kind]}
        {e && <small><a href={navigateUrl(e.name)} target="_blank" rel="noopener">{e.name}</a> เปิด {e.hours}{e.note && ` ${e.note}`} ที่มา <a href={e.source[1]} target="_blank" rel="noopener">{e.source[0]}</a></small>}</span>
        <a href={link(s.kind)} target="_blank" rel="noopener">{e ? 'หาร้านอื่น' : s.kind === 'cafe' ? 'หาคาเฟ่' : 'หาร้าน'}</a></div>);
  });
}
const breaksOf = s => ['lunch', 'cafe', 'dinner'].filter(k => s[k]).map(kind => ({ kind, ...s[kind] }));

function Timeline({ day, home, problems, href, free, city, eats }) {
  return (
    <div className="route">
      <h3>เส้นทางวันนี้</h3>
      <ol>
        {day.stops.map((s, i) => {
          const next = day.stops[i + 1], breaks = breaksOf(s), idle = idleAt(s);
          return (
            <li key={i} className={s.home ? 'home' : ''}>
              <b>{s.home ? home : s.place.name}</b>
              {s.place && <small>อยู่ {clock(s.arrive)} ถึง {clock(s.end)}{s.eatHere && ' กินมื้อเที่ยงที่นี่'}{s.dinnerHere && ' กินมื้อเย็นที่นี่'}</small>}
              {s.home && <Slots slots={(i ? free.after : free.before).slots} city={city} eats={eats} />}
              {s.place && <Slots slots={breaks} near={s.place.name} eats={eats} />}
              {idle >= 30 && <small>เวลาว่างรวม {duration(idle)} ก่อนไปที่ถัดไป</small>}
              {next && <p><b>{clock(s.depart)} &gt; {clock(next.arrive)}</b> เดินทาง {duration(s.drive)}</p>}
            </li>);
        })}
      </ol>
      <p className="note">เวลาเดินทางคิดจากการขับรถ (ประมาณการ)</p>
      {problems.map(t => <p className="err" key={t} role="alert">{t}</p>)}
      <Out href={href}>เปิดเส้นทางวันนี้ใน Google Maps</Out>
    </div>
  );
}

function Leg({ leg: l, flight, isReturn, editing, onTicket }) {
  const value = l.hasTicket ? clock(l.depart).slice(0, 5) : '';
  const commit = e => { if (e.target.value !== value) onTicket(e.target.value ? parseClock(e.target.value) : null); };
  return (
    <div className="leg">
      {l.wait !== null && !l.conflict && <p className="gap">เผื่อเปลี่ยนรถ {duration(l.wait)}</p>}
      <h3>{isReturn && 'ขากลับ: '}{l.label} {l.flight?.numbers.join(' + ')}</h3>
      {l.flight && <p className="note">{l.flight.airline}{l.flight.stops > 0 && ` ต่อเครื่อง ${l.flight.stops} ครั้ง`}</p>}
      {l.noFlight && <p className="hot">ยังไม่มี{LIVE_NAME[l.mode]}จริง เวลานี้เป็นประมาณการ</p>}
      <div className="times">
        <div><small>ออก</small><b>{clock(l.depart)}</b><span>{l.from}</span></div>
        <i>{duration(l.min)}</i>
        <div><small>ถึง</small><b>{clock(l.arrive)}</b><span>{l.to}</span></div>
      </div>
      {l.conflict && <p className="err" role="alert">ตั๋วนี้ออกก่อนขาก่อนหน้าถึง {duration(-l.wait)} แก้เวลาออก</p>}
      <p className="note">{l.hasTicket ? 'คิดจากเวลาออกตามตั๋วที่กรอก' : l.flight ? `เวลาตาม${LIVE_NAME[l.mode]}ใน ${LIVE_SOURCE[l.mode].name} เช็กกับ${l.mode === 'air' ? 'สายการบิน' : 'การรถไฟฯ'}อีกครั้งก่อนเดินทาง` : 'เวลาประมาณการ ได้ตั๋วแล้วกด "แก้แผน" ใส่เวลาจริง'}</p>
      {l.flight && !isReturn && <FlightPrice flight={flight} />}
      {l.mode === 'van' && <p className="hot">จุดขึ้นรถตู้เปลี่ยนได้ โทรเช็กก่อนไป</p>}
      {editing && <div className="ticket"><label htmlFor={`t-${l.key}`}>เวลาออกตามตั๋วจริง</label>
        <input id={`t-${l.key}`} key={value} type="time" defaultValue={value} onBlur={commit} />
        {l.hasTicket && <button onClick={() => onTicket(null)}>ลบ</button>}</div>}
      <div className="acts"><Out href={navigateUrl(l.from)}>ไปจุดขึ้น</Out>
        {l.mode === 'train' && <Out href={transitUrl(l.from, l.to)}>เช็กรอบล่าสุด</Out>}
        {l.mode === 'bus' && <Out href={BUS_URL}>เช็กรอบล่าสุดที่ บขส.</Out>}</div>
    </div>
  );
}
