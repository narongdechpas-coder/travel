import { useState } from 'react';
import { AREAS, MODES, ORIGINS, PEOPLE_MAX, ROOM_TYPES, SLOTS, STYLES } from '../config.js';
import { tripDays } from '../lib/time.js';
import { validateForm } from '../lib/validate.js';

function Chips({ name, options, value, onChange, multiple }) {
  return (
    <div className="row">
      {options.map(([v, label]) => (
        <label className="chip" key={v}>
          <input type={multiple ? 'checkbox' : 'radio'} name={name} checked={multiple ? value.includes(v) : value === v}
            onChange={() => onChange(multiple ? (value.includes(v) ? value.filter(x => x !== v) : [...value, v]) : v)} />
          <span>{label}</span>
        </label>
      ))}
    </div>
  );
}
const same = list => list.map(x => [x, x]);

export default function FormPage({ form, setForm, destinations, planName, onSearch, onKeepPlan }) {
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const set = change => { setForm(f => ({ ...f, ...change })); setAsking(false); };
  const errors = validateForm(form, destinations);
  const n = tripDays(form);
  const dateError = (tried || (form.startDate && form.endDate)) && errors.dates;
  const budgetError = (tried || form.budget) && errors.budget;
  const cityWord = form.scope === 'th' ? 'จังหวัด' : 'เมือง';
  const cities = destinations.filter(d => d.area === form.area && d.name.includes(form.city.trim()));
  const cityChosen = destinations.some(d => d.area === form.area && d.name === form.city.trim());

  const submit = e => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errors).length) {
      const id = errors.dates ? 'start' : errors.budget ? 'budget' : 'city';
      document.getElementById(id).focus();
      return;
    }
    if (planName) setAsking(true); else onSearch();
  };

  return (
    <form onSubmit={submit} noValidate>
      <h1>รอบนี้มีเวลาและงบเท่าไร</h1>
      <div>
        <div className="two">
          <div><label htmlFor="start">วันไป</label>
            <input id="start" type="date" value={form.startDate} aria-invalid={!!dateError} aria-describedby="dates-note" onChange={e => set({ startDate: e.target.value })} /></div>
          <div><label htmlFor="end">วันกลับ</label>
            <input id="end" type="date" min={form.startDate || undefined} value={form.endDate} aria-invalid={!!dateError} aria-describedby="dates-note" onChange={e => set({ endDate: e.target.value })} /></div>
          <div><label htmlFor="dep">ออกตอน</label>
            <select id="dep" value={form.departSlot} onChange={e => set({ departSlot: e.target.value })}>{SLOTS.map(s => <option key={s}>{s}</option>)}</select></div>
          <div><label htmlFor="ret">กลับถึงตอน</label>
            <select id="ret" value={form.returnSlot} onChange={e => set({ returnSlot: e.target.value })}>{SLOTS.map(s => <option key={s}>{s}</option>)}</select></div>
        </div>
        <p id="dates-note" className={dateError ? 'err' : 'note'} aria-live="polite">{dateError || (n > 0 ? n === 1 ? 'ไปกลับวันเดียว' : `รวม ${n} วัน ${n - 1} คืน` : '')}</p>
      </div>

      <div>
        <div className="two">
          <div><label htmlFor="budget">งบต่อคน (บาท)</label>
            <input id="budget" type="text" inputMode="numeric" placeholder="เช่น 40,000" autoComplete="off" value={form.budget}
              aria-invalid={!!budgetError} aria-describedby="budget-note" onChange={e => set({ budget: e.target.value })} /></div>
          <div><label htmlFor="people">ไปกี่คน</label>
            <select id="people" value={form.people} onChange={e => set({ people: Number(e.target.value) })}>
              {Array.from({ length: PEOPLE_MAX }, (_, i) => <option key={i}>{i + 1}</option>)}</select></div>
        </div>
        <p id="budget-note" className="note">{budgetError && <span className="err">{budgetError} </span>}รวมตั๋วไปกลับ ที่พัก อาหาร รถ และค่าเข้าแล้ว</p>
      </div>

      {form.people === 1 && <fieldset><legend>ไปคนเดียว อยากพักแบบไหน</legend>
        <Chips name="room" options={same(ROOM_TYPES)} value={form.roomType} onChange={roomType => set({ roomType })} /></fieldset>}

      <fieldset><legend>แนวที่อยากไป</legend>
        <Chips name="styles" multiple options={same(STYLES)} value={form.styles} onChange={styles => set({ styles })} />
        <p className="note">เลือกได้หลายแนว ไม่เลือกเลยคือได้ทุกแนว</p></fieldset>

      <fieldset><legend>ไปไหน</legend>
        <Chips name="scope" options={[['', 'ได้หมด'], ['th', 'ในไทย'], ['abroad', 'ต่างประเทศ']]} value={form.scope}
          onChange={scope => set({ scope, area: '', city: '' })} /></fieldset>

      <fieldset><legend>เดินทางแบบไหน</legend>
        <Chips name="mode" options={[['', 'ได้หมด'], ...Object.entries(MODES)]} value={form.mode} onChange={mode => set({ mode })} />
        <p className="note">เปลี่ยนของแต่ละที่ได้อีกในหน้าเทียบ</p></fieldset>

      {form.scope && <fieldset><legend>{form.scope === 'th' ? 'เลือกภาค' : 'เลือกประเทศ'}</legend>
        <Chips name="area" options={[['', form.scope === 'th' ? 'ทุกภาค' : 'ทุกประเทศ'], ...same(AREAS[form.scope])]} value={form.area}
          onChange={area => set({ area, city: '' })} /></fieldset>}

      {form.area && <div>
        <label htmlFor="city">{cityWord}ที่อยากไป (ไม่บังคับ)</label>
        <input id="city" type="text" autoComplete="off" placeholder={`พิมพ์ค้นชื่อ${cityWord}`} value={form.city} aria-invalid={!!(tried && errors.city)}
          aria-describedby="city-note" onFocus={() => setCityOpen(true)} onChange={e => { setCityOpen(true); set({ city: e.target.value }); }} />
        {cityOpen && !cityChosen && cities.length > 0 && <div className="row cities">
          {cities.map(d => <button type="button" key={d.id} onClick={() => { set({ city: d.name }); setCityOpen(false); }}>{d.name}</button>)}</div>}
        <p id="city-note" className={errors.city ? 'err' : 'note'}>{errors.city || (form.city ? 'จะแสดงที่นี้ที่เดียว แม้เกินงบ' : 'เว้นว่างไว้ ระบบจะเสนอให้ 3 ที่')}</p>
      </div>}

      <div><label htmlFor="origin">ออกจาก</label>
        <select id="origin" value={form.origin} onChange={e => set({ origin: e.target.value })}>{ORIGINS.map(o => <option key={o}>{o}</option>)}</select></div>

      <div className="bar">
        {asking
          ? <div className="ask" role="alertdialog" aria-label="ยืนยันการค้นใหม่"><p>มีแผน{planName}อยู่แล้ว จะดูที่อื่นไหม แผนเดิมยังอยู่จนกว่าจะกดทำแผนใหม่</p>
              <div className="row"><button type="button" className="go" autoFocus onClick={onSearch}>ดูที่อื่น</button>
                <button type="button" onClick={onKeepPlan}>กลับไปแผนเดิม</button></div></div>
          : <button className="go">{form.city.trim() && !errors.city ? `ดู${form.city.trim()}` : 'หาที่เที่ยวให้ 3 ที่'}</button>}
      </div>
    </form>
  );
}
