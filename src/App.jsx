import { useEffect, useRef, useState } from 'react';
import DESTINATIONS from './data/destinations.json';
import { PEOPLE_DEFAULT, ROOM_DEFAULT, ORIGINS } from './config.js';
import { todayISO, todayIndex } from './lib/time.js';
import { parseBudget } from './lib/validate.js';
import { candidates, firstOffer, nextOffer } from './lib/offer.js';
import { makePlan } from './lib/plan.js';
import { loadPlan, savePlan, loadForm, saveForm } from './lib/storage.js';
import FormPage from './components/FormPage.jsx';
import ComparePage from './components/ComparePage.jsx';
import PlanPage from './components/PlanPage.jsx';

const EMPTY = {
  startDate: '', endDate: '', departSlot: 'เช้า', returnSlot: 'ค่ำ', budget: '', people: PEOPLE_DEFAULT,
  roomType: ROOM_DEFAULT, styles: [], scope: '', area: '', city: '', origin: ORIGINS[0],
};
const byId = id => DESTINATIONS.find(d => d.id === id);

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
    setOffer(q.city ? { show: [q.city], seen: [q.city], repeated: false } : firstOffer(candidates(DESTINATIONS, q), q));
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
  const createPlan = dest => {
    const p = makePlan(dest, query);
    setPlan(p);
    setTab(todayIndex(p.query, today));
    go('plan');
  };

  return (
    <>
      <header className="top"><div className="wrap"><b>ไปไหนดี</b>
        <span>รุ่นทดลอง: ราคา เวลา ที่พัก รีวิว และวันปิดเป็นข้อมูลสมมติทั้งหมด</span></div></header>
      <main className="wrap">
        {saveFailed && <p className="err" role="alert">บันทึกแผนลงเครื่องไม่ได้ ปิดหน้านี้แล้วแผนจะหาย ลองปิดโหมดส่วนตัวของ browser</p>}
        {page === 'form' && <FormPage form={form} setForm={setForm} destinations={DESTINATIONS}
          planName={plan && byId(plan.destId).name} onSearch={search} onKeepPlan={() => go('plan')} />}
        {page === 'compare' && query && <ComparePage query={query} offer={offer} destinations={DESTINATIONS}
          onShuffle={() => setOffer(nextOffer(candidates(DESTINATIONS, query), offer, query))}
          onScope={changeScope} onEdit={() => go('form')} onPlan={createPlan} hasPlan={!!plan} />}
        {page === 'plan' && plan && <PlanPage plan={plan} setPlan={setPlan} dest={byId(plan.destId)}
          tab={tab} setTab={setTab} today={today} />}
      </main>
      <nav className="menu" aria-label="เมนูหลัก">
        {[['form', 'กรอก', true], ['compare', 'เทียบ', !!query], ['plan', 'แผน', !!plan]].map(([id, label, on]) => (
          <button key={id} disabled={!on} aria-current={page === id ? 'page' : undefined} onClick={() => go(id)}>{label}</button>
        ))}
      </nav>
    </>
  );
}
