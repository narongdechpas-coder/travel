import { useEffect, useRef, useState } from 'react';
import DESTINATIONS from './data/index.js';
import { PEOPLE_DEFAULT, ROOM_DEFAULT, ORIGINS } from './config.js';
import { todayISO, todayIndex } from './lib/time.js';
import { parseBudget } from './lib/validate.js';
import { candidates, firstOffer, nextOffer } from './lib/offer.js';
import { makePlan } from './lib/plan.js';
import { modesOf, withFlight, withMode } from './lib/routes.js';
import { loadPlan, savePlan, loadForm, saveForm } from './lib/storage.js';
import FormPage from './components/FormPage.jsx';
import ComparePage from './components/ComparePage.jsx';
import PlanPage from './components/PlanPage.jsx';
import LoginPage from './components/LoginPage.jsx';

const EMPTY = {
  startDate: '', endDate: '', departSlot: 'เช้า', returnSlot: 'ค่ำ', budget: '', people: PEOPLE_DEFAULT,
  roomType: ROOM_DEFAULT, styles: [], mode: '', scope: '', area: '', city: '', origin: ORIGINS[0],
};
const byId = id => DESTINATIONS.find(d => d.id === id);
// เลือกวิธีเดินทางไว้ ให้เหลือเฉพาะที่ที่ไปวิธีนั้นได้
const poolFor = q => DESTINATIONS.filter(d => !q.mode || modesOf(d).includes(q.mode)).map(d => withMode(d, q.mode));
const planDest = p => withFlight(withMode(byId(p.destId), p.mode), p.flight, p.query);

export default function App() {
  const [today, setToday] = useState(todayISO);
  const [form, setForm] = useState(() => ({ ...EMPTY, ...loadForm() }));
  const [plan, setPlan] = useState(() => loadPlan(DESTINATIONS));
  const tripDay = plan ? todayIndex(plan.query, today) : -1;
  const [page, setPage] = useState(tripDay >= 0 ? 'plan' : 'form');
  const [tab, setTab] = useState(tripDay); // -1 = ภาพรวม
  const [query, setQuery] = useState(null);
  const [offer, setOffer] = useState(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [gate, setGate] = useState(null); // null = เข้าได้, 'login', 'setup'

  // ไม่มีเน็ตให้เข้าได้ จะได้อ่านแผนระหว่างเดินทาง ส่วนการค้นตรวจรหัสที่ server อยู่แล้ว
  useEffect(() => {
    const lock = () => setGate('login');
    addEventListener('need-login', lock);
    fetch('/api/session').then(r => { if (r.status === 401) lock(); else if (r.status === 503) setGate('setup'); }).catch(() => {});
    return () => removeEventListener('need-login', lock);
  }, []);

  useEffect(() => { saveForm(form); }, [form]);
  useEffect(() => { if (plan) setSaveFailed(!savePlan(plan)); }, [plan]);

  // เปิดแอปค้างไว้ข้ามวัน พอกลับมาให้เข้าแท็บของวันใหม่
  const latest = useRef();
  latest.current = { today, plan };
  useEffect(() => {
    const onShow = () => {
      const now = todayISO(), { today: old, plan: p } = latest.current;
      if (document.hidden || now === old) return;
      setToday(now);
      const i = p ? todayIndex(p.query, now) : -1;
      if (i >= 0) { setTab(i); setPage('plan'); }
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);

  const go = p => { setPage(p); window.scrollTo(0, 0); };

  // q คือเงื่อนไขที่ใช้ค้นจริง แยกจากฟอร์มที่กำลังพิมพ์
  const runSearch = q => {
    setQuery(q);
    setOffer(q.city ? { show: [q.city], seen: [q.city], repeated: false } : firstOffer(candidates(poolFor(q), q), q));
  };
  const search = () => {
    const city = form.area ? form.city.trim() : '';
    runSearch({ ...form, city, budget: parseBudget(form.budget) });
    go('compare');
  };
  const changeScope = (scope, area) => {
    setForm(f => ({ ...f, scope, area, city: '' }));
    runSearch({ ...query, scope, area, city: '' });
  };
  // dest มีวิธีเดินทางและเที่ยวบินที่เลือกอยู่แล้ว
  const createPlan = (dest, flight) => {
    const p = { ...makePlan(dest, query), mode: dest.mode, flight };
    setPlan(p);
    setTab(todayIndex(p.query, today));
    go('plan');
  };

  return (
    <>
      <header className="top"><div className="wrap"><b>ไปไหนดี</b>
        <span>รุ่นทดลอง: เที่ยวบินจาก Kiwi.com รอบรถไฟไทยจาก 12Go วันปิดกับค่าเข้ามีข้อมูลจริง 34 เมือง ค่าใช้จ่ายในไทยประมาณจากแหล่งที่มีลิงก์ ชื่อที่พักและที่เหลือยังเป็นข้อมูลสมมติ</span></div></header>
      <main className="wrap">
        {saveFailed && <p className="err" role="alert">บันทึกแผนลงเครื่องไม่ได้ ปิดหน้านี้แล้วแผนจะหาย ลองปิดโหมดส่วนตัวของ browser</p>}
        {gate ? <LoginPage unset={gate === 'setup'} onDone={() => setGate(null)} /> : <>
        {page === 'form' && <FormPage form={form} setForm={setForm} destinations={DESTINATIONS}
          planName={plan && byId(plan.destId).name} onSearch={search} onKeepPlan={() => go('plan')} />}
        {page === 'compare' && query && <ComparePage key={JSON.stringify(query)} query={query} offer={offer} destinations={DESTINATIONS} pool={poolFor(query)}
          onShuffle={() => setOffer(nextOffer(candidates(poolFor(query), query), offer, query))}
          onScope={changeScope} onEdit={() => go('form')} onPlan={createPlan} hasPlan={!!plan} />}
        {page === 'plan' && plan && <PlanPage plan={plan} setPlan={setPlan} dest={planDest(plan)}
          tab={tab} setTab={setTab} today={today} />}</>}
      </main>
      {!gate && <nav className="menu" aria-label="เมนูหลัก">
        {[['form', 'กรอก', true], ['compare', 'เทียบ', !!query], ['plan', 'แผน', !!plan]].map(([id, label, on]) => (
          <button key={id} disabled={!on} aria-current={page === id ? 'page' : undefined} onClick={() => go(id)}>{label}</button>
        ))}
      </nav>}
    </>
  );
}
