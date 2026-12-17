/* Claude Life Planner — app logic.
   Data lives in the artifact database (capability "db").
   Collections: goals, tasks, days, feedback; document settings/main.
   See docs/data-model.md for every field. */
{
'use strict';

/* ---------- small helpers ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d || 1); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate()+n); return ymd(d); };
const monday = s => { const d = parse(s); const k = (d.getDay()+6)%7; d.setDate(d.getDate()-k); return ymd(d); };
const monthOf = s => s.slice(0,7);
const yearOf = s => s.slice(0,4);
const addMonths = (m, n) => { const d = parse(m+'-01'); d.setMonth(d.getMonth()+n); return ymd(d).slice(0,7); };
const hm = min => `${Math.floor(min/60)}:${pad(Math.round(min%60))}`;
const toMin = t => { if (!t) return null; const [h,m] = String(t).split(':').map(Number); return h*60+(m||0); };
const today = () => ymd(new Date());
const DOW = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const longDate = s => parse(s).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
const shortDate = s => { const d = parse(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const clone = o => JSON.parse(JSON.stringify(o ?? null));
const round1 = n => Math.round(n*10)/10;

/* ---------- defaults ---------- */
const DEF = {
  vision: '',
  theme: { accent:'#7A9A7E', mode:'auto', size:'normal' },
  targets: { upBy:'07:30', upDays:5, library:3, workouts:2, appsMax:8, techMax:3, hobbyH:3, weekH:35, dayH:7 },
  rules: { dayHours:true, weekHours:true, weekend:true, apps:true, wake:true },
  sheet: { id:'', tab:'', tech:'A,B', paid:'C,D' },
  calendar: { sync:false },
  credits: { done:0, total:240 },
  weight: { goal:null, targets:[] },
  monthFocus: {},
  places: ['Home','Library','Café','Gym','Outside'],
};
const KINDS = [['work','Work'],['app','Applications'],['move','Workout or walk'],['hobby','Hobby'],['break','Break or travel'],['other','Other']];
const WORK_KINDS = new Set(['work','app']);
const PRESETS = [['Sage','#7A9A7E'],['Dusty rose','#C08497'],['Lavender','#9B8EC4'],['Ocean blue','#4A7FB0'],['Terracotta','#C2673F'],['Sand','#C8A878'],['Teal','#2F8F89'],['Graphite','#5B6166']];

/* ---------- state ---------- */
const S = {
  view: 'today', day: today(), week: monday(today()), month: monthOf(today()),
  goals: new Map(), tasks: new Map(), days: new Map(), settings: clone(DEF),
  loaded: { goals:false, tasks:false, days:false, settings:false },
  mode: 'loading', undo: [], focus: false,
  sheet: { state:'off', rows:[], msg:'' }, cal: { state:'', msg:'' },
};
const deepMerge = (a, b) => { const o = clone(a); for (const k in (b||{})) o[k] = (b[k] && typeof b[k]==='object' && !Array.isArray(b[k]) && o[k] && typeof o[k]==='object' && !Array.isArray(o[k])) ? deepMerge(o[k], b[k]) : b[k]; return o; };

/* ---------- storage ---------- */
let db = null, mcp = null, downloads = null;
const queues = new Map();
function write(col, id, data) {
  const path = `${col}/${id}`;
  const prev = queues.get(path) || Promise.resolve();
  const next = prev.catch(()=>{}).then(() => data === null ? db.doc(path).delete() : db.doc(path).set(data))
    .catch(e => { status(e && e.code === 'quota_exceeded' ? 'Storage is full. Export and delete old items.' : 'Could not save. Check your connection.'); throw e; });
  queues.set(path, next);
  return next;
}
const mapOf = col => col === 'goals' ? S.goals : col === 'tasks' ? S.tasks : col === 'days' ? S.days : null;
function put(col, id, data, opts = {}) {
  const m = mapOf(col);
  const before = m && m.has(id) ? clone(m.get(id)) : null;
  if (opts.undo !== false) pushUndo([{ col, id, prev: before }], opts.label);
  if (m) { if (data === null) m.delete(id); else m.set(id, data); }
  render();
  if (col === 'tasks') calSync(id, before, data);
  return write(col, id, data);
}
function patch(col, id, fields, opts) { const m = mapOf(col); return put(col, id, { ...(clone(m.get(id)) || {}), ...fields }, opts); }
function saveSettings(fields) { S.settings = deepMerge(S.settings, fields); applyTheme(); render(); try { localStorage.setItem('lp-theme', JSON.stringify(S.settings.theme)); } catch(e) {} return write('settings', 'main', clone(S.settings)); }
function dayDoc(d) { return S.days.get(d) || {}; }
function patchDay(d, fields) { return put('days', d, { ...dayDoc(d), ...fields }, { undo:false }); }

/* ---------- undo ---------- */
let toastTimer = null;
function pushUndo(items, label) {
  S.undo.push(items); if (S.undo.length > 30) S.undo.shift();
  if (label) toast(label, true);
}
function undo() {
  const items = S.undo.pop(); if (!items) return;
  for (const it of items) put(it.col, it.id, it.prev, { undo:false });
  toast('Undone', false);
}
function toast(text, withUndo) {
  const t = $('toast'); t.hidden = false;
  t.innerHTML = `<span>${esc(text)}</span>${withUndo ? '<button id="undoBtn">Undo</button>' : ''}`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 5000);
}
function status(text) { $('status').textContent = text || ''; }

/* ---------- theme ---------- */
const rgb = h => [1,3,5].map(i => parseInt(h.slice(i,i+2),16));
const hex = a => '#' + a.map(v => Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
const lum = h => { const c = rgb(h).map(v => { v/=255; return v<=.03928 ? v/12.92 : ((v+.055)/1.055)**2.4; }); return .2126*c[0]+.7152*c[1]+.0722*c[2]; };
const contrast = (a,b) => { const x=lum(a), y=lum(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
const mix = (h,t,k) => hex(rgb(h).map((v,i) => v+(rgb(t)[i]-v)*k));
const isDark = () => { const m = S.settings.theme.mode; return m==='dark' || (m==='auto' && matchMedia('(prefers-color-scheme: dark)').matches); };
function applyTheme() {
  const r = document.documentElement, th = S.settings.theme, dark = isDark();
  const card = dark ? '#1B1F1C' : '#FFFFFF', toward = dark ? '#FFFFFF' : '#000000';
  let a = /^#[0-9a-f]{6}$/i.test(th.accent) ? th.accent : DEF.theme.accent, ink = a, k = 0;
  while (contrast(ink, card) < 4.5 && k < 1) { k += .05; ink = mix(a, toward, k); }
  r.dataset.theme = th.mode === 'auto' ? '' : th.mode;
  r.dataset.size = th.size || 'normal';
  r.style.setProperty('--accent', a);
  r.style.setProperty('--accent-ink', ink);
  r.style.setProperty('--on-accent', contrast('#FFFFFF', a) >= 3 ? '#FFFFFF' : '#1E2421');
  r.style.setProperty('--accent-soft', `color-mix(in srgb, ${a} ${dark?24:16}%, ${card})`);
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { applyTheme(); render(); });

/* ---------- queries ---------- */
const allTasks = () => [...S.tasks.entries()].map(([id,t]) => ({ id, ...t }));
const tasksOn = d => allTasks().filter(t => t.date === d).sort((a,b) => (a.start ?? 9999) - (b.start ?? 9999) || (a.order||0)-(b.order||0));
const CARRY_KINDS = new Set(['work','app','other']);
const leftovers = () => { const t0 = today(), from = addDays(t0, -14); return allTasks().filter(t => t.date && t.date < t0 && t.date >= from && !t.done && CARRY_KINDS.has(t.kind || 'work')).sort((a,b) => a.date > b.date ? 1 : a.date < b.date ? -1 : (a.start ?? 9999) - (b.start ?? 9999)); };
const weekDates = w => [0,1,2,3,4,5,6].map(i => addDays(w, i));
function pool(scope, period) {
  return allTasks().filter(t => !t.date && t.scope === scope && (t.period === period || (t.period < period && !t.done)))
    .sort((a,b) => (a.period > b.period ? 1 : -1) || (a.order||0)-(b.order||0));
}
const goalsList = () => [...S.goals.entries()].map(([id,g]) => ({ id, ...g }));
const yearGoals = y => goalsList().filter(g => g.level === 'year' && g.period === y).sort((a,b) => (a.order||0)-(b.order||0));
const monthGoals = m => goalsList().filter(g => g.level === 'month' && monthOf(g.due || '') === m).sort((a,b) => (a.due > b.due ? 1 : -1));
const activeYear = d => { const y = yearOf(d), n = String(+y + 1); return yearGoals(y).length || !yearGoals(n).length ? y : n; };
const childGoals = id => goalsList().filter(g => g.parentId === id);
const workMin = ts => ts.filter(t => WORK_KINDS.has(t.kind || 'work')).reduce((a,t) => a + (t.minutes||0), 0);
function goalProgress(g) {
  if (g.metric === 'credits') { const c = S.settings.credits; return { v:c.done, max:c.total, u:' cr' }; }
  const kids = childGoals(g.id);
  return { v: kids.filter(k => k.done).length, max: kids.length || 1, u:'' };
}

/* ---------- job sheet ---------- */
function parseSheetDate(s) {
  const m = String(s||'').trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : null;
}
function sheetStats(fromDate, toDate) {
  const rows = S.sheet.rows; if (!rows.length) return null;
  const tech = S.settings.sheet.tech.split(',').map(s => s.trim().toUpperCase()), paid = S.settings.sheet.paid.split(',').map(s => s.trim().toUpperCase());
  const inRange = rows.filter(r => r.date && r.date >= fromDate && r.date <= toDate && !/draft|pre-?reg/i.test(r.status));
  const count = l => inRange.filter(r => l.includes(r.lane)).length;
  return { total: inRange.length, tech: count(tech), paid: count(paid),
    replies: inRange.filter(r => r.stage && !/^applied$/i.test(r.stage) && !/draft|pre-?reg/i.test(r.stage)).length };
}
function watchSheet() {
  const sh = S.settings.sheet;
  if (watchSheet.stop) { watchSheet.stop(); watchSheet.stop = null; }
  if (!mcp || !sh.id || !sh.tab) { S.sheet.state = 'off'; return; }
  S.sheet.state = 'loading';
  watchSheet.stop = mcp.watchTool('Google Sheets', 'get_values', { spreadsheetId: sh.id, range: `${sh.tab}!A1:Z3000` }, ev => {
    if (ev.type === 'data') {
      const p = ev.result.payload; const vals = (p && p.values) || [];
      const head = (vals[0] || []).map(h => String(h).trim().toLowerCase());
      const col = n => head.indexOf(n);
      const iD = col('date applied'), iS = col('status'), iL = col('lane'), iF = col('furthest stage');
      S.sheet.rows = vals.slice(1).filter(r => r.length).map(r => ({ date: parseSheetDate(r[iD]), status: String(r[iS]||''), lane: String(r[iL]||'').trim().toUpperCase(), stage: String(r[iF]||'') }));
      S.sheet.state = iD < 0 ? 'columns' : 'ok';
      S.sheet.at = ev.result.cache ? ev.result.cache.storedAt : Date.now();
    } else {
      const c = ev.error && ev.error.code;
      S.sheet.state = 'error';
      S.sheet.msg = c === 'needs_reauth' ? 'Reconnect Google Sheets in claude.ai Settings → Connectors.'
        : c === 'server_not_connected' ? "Google Sheets isn't connected. Check claude.ai Settings → Connectors."
        : c === 'approval_required' ? 'Reading your job sheet needs your approval.'
        : c === 'not_in_manifest' ? 'Google Sheets is turned off for this page.'
        : 'The job sheet could not be read right now.';
      if (['needs_reauth','server_not_connected','not_in_manifest','blocked_by_policy','approval_required'].includes(c)) S.sheet.rows = [];
    }
    render();
  }, { refetchInterval: 15*60*1000 });
}
async function approveSheet() {
  const sh = S.settings.sheet;
  try { await mcp.callTool('Google Sheets', 'get_values', { spreadsheetId: sh.id, range: `${sh.tab}!A1:A2` }); watchSheet(); }
  catch (e) { S.sheet.msg = 'Still no access to the job sheet.'; render(); }
}

/* ---------- calendar ---------- */
const calTimers = new Map();
function calSync(id, before, after) {
  if (!mcp || !S.settings.calendar.sync) return;
  const timed = t => t && t.date && t.start != null;
  const changed = !before || !after || before.date !== after.date || before.start !== after.start || before.minutes !== after.minutes || before.title !== after.title || before.place !== after.place;
  if (!changed || (!timed(before) && !timed(after))) return;
  clearTimeout(calTimers.get(id));
  calTimers.set(id, setTimeout(() => calRun(id, before), 1500));
}
async function calRun(id, before) {
  const t = S.tasks.get(id); const evId = (t && t.calId) || (before && before.calId);
  const iso = (d, m) => `${d}T${pad(Math.floor(m/60))}:${pad(m%60)}:00`;
  try {
    if (!t || !t.date || t.start == null) {
      if (evId) { await mcp.callTool('Google Calendar', 'delete_event', { eventId: evId, notificationLevel:'NONE' }); if (t) put('tasks', id, { ...t, calId:null }, { undo:false }); }
    } else {
      const body = { summary: t.title, startTime: iso(t.date, t.start), endTime: iso(t.date, t.start + (t.minutes||60)), location: t.place || '', overrideReminders: [{ method:'popup', minutes:10 }] };
      if (evId) await mcp.callTool('Google Calendar', 'update_event', { eventId: evId, ...body, notificationLevel:'NONE' });
      else {
        const r = await mcp.callTool('Google Calendar', 'create_event', body);
        const p = r.payload || {}; let newId = p.id || p.eventId || (p.event && p.event.id);
        if (!newId) { const m = JSON.stringify(r.content || p).match(/"id"\s*:\s*"([^"]+)"/); newId = m && m[1]; }
        if (newId) put('tasks', id, { ...S.tasks.get(id), calId:newId }, { undo:false });
      }
    }
    S.cal = { state:'ok', msg:'Calendar updated' };
  } catch (e) {
    const c = e && e.code;
    S.cal = { state:'error', msg: c === 'approval_required' ? 'Calendar needs your approval. Move the task again and choose Allow.' : c === 'needs_reauth' ? 'Reconnect Google Calendar in claude.ai Settings → Connectors.' : 'Calendar was not updated.' };
  }
  render();
}

/* ---------- rules and warnings ---------- */
function warnings(d) {
  const st = S.settings, T = st.targets, R = st.rules, out = [];
  const w = monday(d), wd = weekDates(w);
  if (R.wake) {
    const late = [addDays(d,-1), addDays(d,-2)].map(x => dayDoc(x).wake).filter(Boolean);
    if (late.length === 2 && late.every(x => toMin(x) > 9*60)) out.push(['2 days in a row up after 9:00', 'Tomorrow: leave the house by 9:30. Plan the morning task outside.']);
  }
  if (R.dayHours) { const m = workMin(tasksOn(d)); if (m > T.dayH*60) out.push([`${round1(m/60)} h of work planned today`, `Your limit is ${T.dayH} h. Move something to another day.`]); }
  if (R.weekHours) { const m = workMin(wd.flatMap(tasksOn)); if (m > T.weekH*60) out.push([`${round1(m/60)} h planned this week`, `Your limit is ${T.weekH} h. Cut before adding.`]); }
  if (R.weekend) { const sat = workMin(tasksOn(wd[5])), sun = workMin(tasksOn(wd[6])); if (sat && sun) out.push(['Work on both weekend days', 'Keep at least one weekend day fully free.']); }
  if (R.apps) {
    const planned = wd.flatMap(tasksOn).filter(t => t.kind === 'app').reduce((a,t) => a + (t.n||1), 0);
    const s = sheetStats(wd[0], wd[6]);
    const sent = s ? s.total : 0;
    if (Math.max(planned, sent) > T.appsMax) out.push([`${Math.max(planned, sent)} applications this week`, `Your limit is ${T.appsMax}.`]);
    if (s && s.tech > T.techMax) out.push([`${s.tech} tailored tech applications this week`, `Your limit is ${T.techMax}.`]);
  }
  return out;
}
function scorecard(w) {
  const T = S.settings.targets, wd = weekDates(w), ts = wd.flatMap(tasksOn);
  const up = wd.filter(x => { const v = dayDoc(x).wake; return v && toMin(v) <= toMin(T.upBy); }).length;
  const lib = new Set(ts.filter(t => /library/i.test(t.place||'') && t.done).map(t => t.date)).size;
  const work = ts.filter(t => t.kind === 'move' && t.done && /gym|swim|workout/i.test(t.title)).length;
  const hob = ts.filter(t => t.kind === 'hobby' && t.done).reduce((a,t) => a + (t.minutes||0), 0) + wd.reduce((a,x) => a + (dayDoc(x).hobby||[]).reduce((b,h) => b + (h.m||0), 0), 0);
  const s = sheetStats(wd[0], wd[6]);
  const apps = s ? s.total : ts.filter(t => t.kind === 'app' && t.done).reduce((a,t) => a + (t.n||1), 0);
  return [
    ['Up by ' + T.upBy, up, T.upDays, '', 'min'],
    ['Library days', lib, T.library, '', 'min'],
    ['Workouts', work, T.workouts, '', 'min'],
    ['Applications' + (s ? '' : ' (from tasks)'), apps, T.appsMax, '', 'max'],
    ['Hobby time', round1(hob/60), T.hobbyH, ' h', 'min'],
    ['Planned work', round1(workMin(ts)/60), T.weekH, ' h', 'max'],
  ];
}
function bars(rows) {
  return rows.map(([n, v, max, u='', kind='min']) => {
    const p = Math.min(100, Math.round(v / (max || 1) * 100));
    const over = kind === 'max' && v > max, low = kind === 'min' && /^Up by/.test(n) && p < 60;
    return `<div class="bar${over?' over':''}${low?' low':''}"><span>${esc(n)}</span><em>${esc(v)} / ${esc(max)}${esc(u)}</em><div class="tr"><i style="width:${p}%"></i></div></div>`;
  }).join('');
}
const alertsHtml = d => warnings(d).map(([a,b]) => `<div class="alert"><strong>${esc(a)}</strong>${esc(b)}</div>`).join('');

/* ---------- task item html ---------- */
function itemHtml(t, extra = '') {
  const meta = [t.start != null ? hm(t.start) : '', t.minutes ? (t.minutes >= 60 ? round1(t.minutes/60)+' h' : t.minutes+' min') : ''].filter(Boolean).join(' · ');
  const from = !t.date && t.scope === 'week' && t.period < S.week ? ' · from earlier' : '';
  return `<li class="item${t.done?' done':''}${t.must?' must':''}" data-drag="${esc(t.id)}" data-task="${esc(t.id)}">
    <button class="ck" data-act="toggle" data-id="${esc(t.id)}" aria-label="Done: ${esc(t.title)}"><i></i></button>
    <span class="tx">${t.must?'★ ':''}${esc(t.title)}${extra}${meta||from ? `<small>${esc(meta)}${from}</small>` : ''}</span>
    <button class="more" data-act="menu" data-id="${esc(t.id)}" aria-label="Options for ${esc(t.title)}">⋯</button></li>`;
}
function poolsHtml() {
  const W = S.week, M = monthOf(S.day), Y = yearOf(S.day);
  const sec = (label, scope, period) => `<h3>${label}</h3><ul class="list dropzone" data-drop="pool" data-scope="${scope}" data-period="${period}">${pool(scope, period).map(t => itemHtml(t)).join('') || '<li class="muted small">Drop tasks here</li>'}</ul>
    <button class="add" data-act="add" data-scope="${scope}" data-period="${period}">+ Add</button>`;
  return `<h2>To plan <span>drag onto a day</span></h2>${sec('This week','week',W)}${sec('This month','month',M)}${sec('This year','year',Y)}`;
}

/* ---------- views ---------- */
function leftHtml(d) {
  if (d < today()) return '';
  const list = leftovers(); if (!list.length) return '';
  const tom = addDays(today(), 1);
  return `<section class="card left hide-focus"><h2>Not done yet <span>${list.length} from earlier days</span></h2><ul class="list">${(S.leftAll ? list : list.slice(0, 3)).map(t => `<li class="item" data-drag="${esc(t.id)}" data-task="${esc(t.id)}">
    <button class="ck" data-act="toggle" data-id="${esc(t.id)}" aria-label="Done: ${esc(t.title)}"><i></i></button>
    <span class="tx">${esc(t.title)}<small>${DOW[(parse(t.date).getDay()+6)%7]} ${parse(t.date).getDate()}</small></span>
    <button class="btn mini" data-act="carry" data-id="${esc(t.id)}" data-to="${today()}">Today</button><button class="btn mini" data-act="carry" data-id="${esc(t.id)}" data-to="${tom}">Tomorrow</button>
    <button class="more" data-act="menu" data-id="${esc(t.id)}" aria-label="Options for ${esc(t.title)}">⋯</button></li>`).join('')}</ul>${list.length > 3 ? `<button class="add" data-act="leftall">${S.leftAll ? 'Show fewer' : `Show all ${list.length}`}</button>` : ''}</section>`;
}
const H_PX = 58;
function viewToday() {
  const d = S.day, ts = tasksOn(d), timed = ts.filter(t => t.start != null), any = ts.filter(t => t.start == null);
  const must = ts.find(t => t.must);
  let h0 = 7, h1 = 18;
  for (const t of timed) { h0 = Math.min(h0, Math.floor(t.start/60)); h1 = Math.max(h1, Math.ceil((t.start + (t.minutes||60))/60)); }
  const firstOpen = timed.find(t => !t.done && !t.must);
  let tl = '';
  for (let x = h0; x <= h1; x++) tl += `<div class="hr" style="top:${(x-h0)*H_PX}px"><b>${x}:00</b></div>`;
  for (const t of timed) {
    const top = (t.start - h0*60)/60*H_PX, hgt = Math.max(26, (t.minutes||60)/60*H_PX - 4);
    tl += `<div class="t${t.must?' must':''}${t.done?' done':''}${firstOpen && t.id===firstOpen.id?' next':''}" data-drag="${esc(t.id)}" data-task="${esc(t.id)}" style="top:${top+2}px;height:${hgt}px">
      <button class="ck" data-act="toggle" data-id="${esc(t.id)}" aria-label="Done: ${esc(t.title)}"><i></i></button>
      <strong>${esc(t.title)}</strong>${hgt >= 44 ? `<small>${hm(t.start)}–${hm(t.start+(t.minutes||60))}${t.place?' · '+esc(t.place):''}</small>` : ''}
      <button class="more" data-act="menu" data-id="${esc(t.id)}" aria-label="Options for ${esc(t.title)}">⋯</button>
      ${hgt >= 40 ? '<span class="rs" aria-hidden="true"></span>' : ''}</div>`;
  }
  if (d === today()) { const n = new Date(), nm = n.getHours()*60 + n.getMinutes(); if (nm >= h0*60 && nm <= h1*60) tl += `<div class="now" style="top:${(nm-h0*60)/60*H_PX}px"></div>`; }
  const done = ts.filter(t => t.done).length;
  return `<div class="grid3">
    <aside class="stack pool hide-focus">${leftHtml(d)}<section class="card">${poolsHtml()}</section></aside>
    <div class="stack"><section class="card">
      <h2>${d === today() ? 'Today' : d === addDays(today(),1) ? 'Tomorrow' : shortDate(d)} <span>${done} of ${ts.length} done · ${round1(workMin(ts)/60)} h work</span></h2>
      ${must ? `<div class="mustline">★ Must happen: <span>${esc(must.title)}</span></div>` : `<div class="muted small" style="margin-bottom:12px">Tip: mark one task as "must happen" in its ⋯ menu.</div>`}
      <div class="tl" id="tl" data-drop="tl" data-date="${d}" data-h0="${h0}" style="height:${(h1-h0)*H_PX}px">${tl}</div>
      <h3>Anytime today</h3>
      <ul class="list dropzone" data-drop="day" data-date="${d}">${any.map(t => itemHtml(t)).join('') || '<li class="muted small">Drop tasks here for no fixed time</li>'}</ul>
      <button class="add" data-act="add" data-date="${d}">+ Add task</button>
    </section></div>
    <div class="stack hide-focus">
      ${alertsHtml(d)}
      <section class="card"><h2>This week <span>${shortDate(S.week)}–${shortDate(addDays(S.week,6))}</span></h2>${bars(scorecard(monday(d)))}</section>
      <section class="card"><h2>${activeYear(d)} <span>year progress</span></h2>${bars(yearGoals(activeYear(d)).map(g => { const p = goalProgress(g); return [g.short || g.title, p.v, p.max, p.u]; }))}${yearGoals(activeYear(d)).length ? '' : '<p class="muted small">No year goals yet. Add them in the Year tab.</p>'}</section>
    </div></div>`;
}

function viewWeek() {
  const w = S.week, wd = weekDates(w), t0 = today();
  const cols = wd.map((d,i) => {
    const ts = tasksOn(d);
    return `<div class="wday${d===t0?' today':''}${i>4?' weekend':''}">
      <h3><button class="linkday" data-act="openday" data-date="${d}" style="min-height:32px;padding:0;font-weight:600">${DOW[i]} ${parse(d).getDate()}</button><span>${round1(workMin(ts)/60)} h</span></h3>
      <ul class="list dropzone" data-drop="day" data-date="${d}">${ts.map(t => itemHtml(t)).join('')}</ul>
      <button class="add" data-act="add" data-date="${d}" aria-label="Add task on ${DOW[i]}">+</button></div>`;
  }).join('');
  const s = sheetStats(wd[0], wd[6]);
  const sheetCard = S.settings.sheet.id
    ? `<section class="card"><h2>Job search <span>this week</span></h2>${
        S.sheet.state === 'ok' && s ? `<div class="row"><div><div class="big">${s.total}</div><span class="muted small">sent</span></div><div><div class="big">${s.tech}</div><span class="muted small">tech</span></div><div><div class="big">${s.paid}</div><span class="muted small">paid jobs</span></div><div><div class="big">${s.replies}</div><span class="muted small">replies</span></div></div>`
        : S.sheet.state === 'error' ? `<p class="small">${esc(S.sheet.msg)}</p><button class="btn" data-act="approvesheet">Allow reading the job sheet</button>`
        : S.sheet.state === 'columns' ? `<p class="small">The sheet needs these columns: Date Applied, Status, Lane, Furthest stage.</p>`
        : '<p class="muted small">Reading your job sheet…</p>'}</section>`
    : `<section class="card"><h2>Job search</h2><p class="muted small">Add your job sheet in Settings to count applications here.</p></section>`;
  return `<div class="row" style="margin-bottom:12px"><button class="btn" data-act="wprev" aria-label="Previous week">‹</button><strong>${shortDate(w)} – ${shortDate(wd[6])}</strong><button class="btn" data-act="wnext" aria-label="Next week">›</button><button class="btn" data-act="wnow">This week</button></div>
    <div class="week">${cols}</div>
    <div class="grid2" style="margin-top:16px">
      <section class="card"><h2>This week's list <span>drag onto a day</span></h2><ul class="list dropzone" data-drop="pool" data-scope="week" data-period="${w}">${pool('week', w).map(t => itemHtml(t)).join('') || '<li class="muted small">Drop tasks here</li>'}</ul><button class="add" data-act="add" data-scope="week" data-period="${w}">+ Add</button></section>
      <div class="stack">${alertsHtml(today() >= wd[0] && today() <= wd[6] ? today() : wd[0])}
        <section class="card"><h2>Scorecard</h2>${bars(scorecard(w))}<button class="btn" data-act="hobby">+ Log hobby time</button></section>${sheetCard}</div>
    </div>`;
}

function viewMonth() {
  const m = S.month, first = parse(m+'-01'), start = monday(ymd(first)), t0 = today();
  const gs = monthGoals(m), focus = S.settings.monthFocus[m] || '';
  let cells = DOW.map(x => `<b>${x}</b>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i); if (i >= 35 && monthOf(d) !== m) break;
    const n = tasksOn(d).length, due = gs.some(g => g.due === d);
    cells += `<button class="${monthOf(d)!==m?'out':''}${d===t0?' is-today':''}" data-act="openday" data-date="${d}" aria-label="${longDate(d)}">${parse(d).getDate()}${n?`<i style="width:${Math.min(100,n*14)}%"></i>`:''}${due?'<i class="due" style="width:60%"></i>':''}</button>`;
  }
  const prio = id => { const g = S.goals.get(id); return g ? `<span class="chip">${esc(g.short || g.title)}</span>` : ''; };
  const goals = gs.map(g => `<div class="goal${g.done?' done':''}${!g.done && g.due < t0 ? ' late':''}" data-goal="${esc(g.id)}">
      <button class="ck" data-act="gtoggle" data-id="${esc(g.id)}" aria-label="Done: ${esc(g.title)}"><i></i></button>
      <span class="tx">${esc(g.title)}<small>${shortDate(g.due)}${!g.done && g.due < t0 ? ' · overdue' : ''}</small></span>${prio(g.parentId)}
      <button class="more" data-act="gmenu" data-id="${esc(g.id)}" aria-label="Options for ${esc(g.title)}">⋯</button></div>`).join('');
  return `<div class="row" style="margin-bottom:12px"><button class="btn" data-act="mprev" aria-label="Previous month">‹</button><strong>${parse(m+'-01').toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</strong><button class="btn" data-act="mnext" aria-label="Next month">›</button><button class="btn" data-act="mnow">This month</button></div>
    <div class="grid2"><div class="stack">
      <section class="card"><h2>Focus</h2><input id="mfocus" style="width:100%" placeholder="This month's one focus" value="${esc(focus)}"></section>
      <section class="card"><h2>Milestones <span>${gs.filter(g=>g.done).length} of ${gs.length} done</span></h2>${goals || '<p class="muted small">No milestones this month.</p>'}<button class="add" data-act="gadd" data-month="${m}">+ Add milestone</button></section>
      <section class="card"><h2>This month's list <span>drag in the Today view</span></h2><ul class="list dropzone" data-drop="pool" data-scope="month" data-period="${m}">${pool('month', m).map(t => itemHtml(t)).join('') || '<li class="muted small">Nothing waiting</li>'}</ul><button class="add" data-act="add" data-scope="month" data-period="${m}">+ Add</button></section>
    </div>
    <section class="card"><h2>Calendar <span>tap a day</span></h2><div class="mgrid">${cells}</div><p class="muted small">Green: planned tasks. Amber: milestone due.</p></section></div>`;
}

function viewYear() {
  const y = activeYear(S.day), gs = yearGoals(y), t0 = today();
  const ms = goalsList().filter(g => g.level === 'month' && yearOf(g.due||'') === y);
  const strip = MON.map((n,i) => {
    const m = `${y}-${pad(i+1)}`, list = ms.filter(g => monthOf(g.due) === m), done = list.filter(g => g.done).length, max = Math.max(1, ...MON.map((_,j) => ms.filter(g => monthOf(g.due) === `${y}-${pad(j+1)}`).length));
    const h = Math.round(list.length/max*80)+6;
    return `<div class="${m===monthOf(t0)?'cur':''}" data-act="openmonth" data-month="${m}" role="button" tabindex="0" aria-label="${n}: ${done} of ${list.length} milestones"><span class="b" style="height:${h}px"><i style="height:${list.length?Math.round(done/list.length*100):0}%"></i></span>${n}</div>`;
  }).join('');
  const prios = gs.map(g => { const p = goalProgress(g); const kids = childGoals(g.id).sort((a,b) => a.due > b.due ? 1 : -1); const next = kids.find(k => !k.done);
    return `<div style="margin-bottom:6px">${bars([[g.title, p.v, p.max, p.u]])}<div class="row small muted" style="margin-top:-8px">${next ? 'Next: ' + esc(next.title) + ' · ' + shortDate(next.due) : 'All milestones done'}<button class="more" data-act="gmenu" data-id="${esc(g.id)}" aria-label="Options for ${esc(g.title)}">⋯</button></div></div>`; }).join('');
  const all = sheetStats('0000-01-01', '9999-12-31');
  return `<div class="grid2"><div class="stack">
      <section class="card"><h2>${y} priorities</h2>${prios || '<p class="muted small">No priorities yet.</p>'}<button class="add" data-act="yadd" data-year="${y}">+ Add priority</button></section>
      <section class="card"><h2>Milestones by month <span>tap a month</span></h2><div class="strip">${strip}</div></section>
    </div><div class="stack">
      <section class="card"><h2>Studies</h2>${bars([['Credits', S.settings.credits.done, S.settings.credits.total, ' cr']])}</section>
      ${all ? `<section class="card"><h2>Job search <span>whole sheet</span></h2><div class="row"><div><div class="big">${all.total}</div><span class="muted small">sent</span></div><div><div class="big">${all.replies}</div><span class="muted small">replies</span></div></div></section>` : ''}
      <section class="card"><h2>This year's list</h2><ul class="list dropzone" data-drop="pool" data-scope="year" data-period="${y}">${pool('year', y).map(t => itemHtml(t)).join('') || '<li class="muted small">Nothing waiting</li>'}</ul><button class="add" data-act="add" data-scope="year" data-period="${y}">+ Add</button></section>
    </div></div>`;
}

function weightSeries() {
  const pts = [...S.days.entries()].filter(([,v]) => typeof v.kg === 'number').map(([d,v]) => [d, v.kg]).sort();
  const weeks = new Map();
  for (const [d,kg] of pts) { const w = monday(d); if (!weeks.has(w)) weeks.set(w, []); weeks.get(w).push(kg); }
  const avg = [...weeks.entries()].map(([w,a]) => [addDays(w,6), round1(a.reduce((x,y)=>x+y,0)/a.length)]);
  return { pts, avg, targets: (S.settings.weight.targets || []).slice().sort() };
}
function viewFitness() {
  const d = S.day, w = monday(d), wd = weekDates(w), dd = dayDoc(d);
  const moveDays = wd.map(x => tasksOn(x).some(t => t.kind === 'move' && t.done));
  const workouts = wd.flatMap(tasksOn).filter(t => t.kind === 'move' && t.done && /gym|swim|workout/i.test(t.title)).length;
  const { avg } = weightSeries(); const last = avg[avg.length-1];
  const food = [...Array(7)].map((_,i) => addDays(d, -i)).map(x => [x, dayDoc(x)]).filter(([,v]) => v.food || v.well || v.change);
  return `<div class="grid2"><div class="stack">
      <section class="card"><h2>Weight <span>weekly average${S.settings.weight.goal ? ' · goal ' + esc(S.settings.weight.goal) + ' kg' : ''}</span></h2>
        <svg class="chart" id="wchart" role="img" aria-label="Weekly average weight against target"></svg>
        <p class="muted small">Judged by the weekly average only. One day's number moves 1–2 kg with water.</p>
        <div class="quick"><label for="kg">${d === today() ? 'Weight this morning' : 'Weight on ' + shortDate(d)}</label><input id="kg" inputmode="decimal" placeholder="kg" value="${dd.kg ?? ''}">${last ? `<span>Last weekly average: <strong>${last[1]} kg</strong></span>` : ''}</div></section>
      <section class="card"><h2>Food <span>notes, no calorie counting</span></h2>
        <label class="small muted" for="food">Note for ${shortDate(d)}</label><textarea id="food" placeholder="What you ate, in a few words">${esc(dd.food || '')}</textarea>
        <div class="food" style="margin-top:12px">${food.map(([x,v]) => `<div><b>${shortDate(x)}</b>${esc(v.food || '')}${v.well ? `<br><span class="muted">Went well: ${esc(v.well)}</span>` : ''}${v.change ? `<br><span class="muted">Small change: ${esc(v.change)}</span>` : ''}</div>`).join('') || '<p class="muted small">No notes this week yet.</p>'}</div></section>
    </div><div class="stack">
      <section class="card"><h2>Movement <span>this week</span></h2>
        ${bars([['Workouts', workouts, S.settings.targets.workouts]])}
        <h3>Days you moved</h3><div class="dots">${moveDays.map((on,i) => `<span class="${on?'on':''}" aria-label="${DOW[i]}: ${on?'moved':'no movement'}">${DOW[i][0]}</span>`).join('')}</div>
        <p class="muted small">A done gym, swim or walk task counts automatically.</p></section>
    </div></div>`;
}
function drawWeightChart() {
  const svg = $('wchart'); if (!svg) return;
  const W = svg.clientWidth || 600, H = 240, P = { l:36, r:12, t:12, b:26 };
  const { pts, avg, targets } = weightSeries();
  const recentFrom = addDays(today(), -84), farTo = addDays(today(), 21);
  const tp = targets.filter(([d]) => d >= recentFrom && d <= farTo);
  const all = [...pts.filter(([d]) => d >= recentFrom), ...tp, ...avg.filter(([d]) => d >= recentFrom)];
  if (!all.length) { svg.innerHTML = `<text x="12" y="30" fill="currentColor" font-size="14">No weight entries yet.</text>`; return; }
  const ds = all.map(([d]) => parse(d).getTime()), ks = all.map(([,k]) => k);
  const x0 = Math.min(...ds), x1 = Math.max(...ds, x0 + 864e5), k0 = Math.floor(Math.min(...ks)) - 0.5, k1 = Math.ceil(Math.max(...ks)) + 0.5;
  const X = d => P.l + (parse(d).getTime() - x0) / (x1 - x0) * (W - P.l - P.r), Y = k => P.t + (k1 - k) / (k1 - k0) * (H - P.t - P.b);
  const css = getComputedStyle(document.documentElement), line = css.getPropertyValue('--line'), muted = css.getPropertyValue('--muted'), acc = css.getPropertyValue('--accent-ink');
  let g = '';
  const step = Math.max(1, Math.round((k1 - k0) / 4));
  for (let k = Math.ceil(k0); k <= k1; k += step) g += `<line x1="${P.l}" x2="${W-P.r}" y1="${Y(k)}" y2="${Y(k)}" stroke="${line}"/><text x="4" y="${Y(k)+4}" font-size="11" fill="${muted}">${k}</text>`;
  if (tp.length > 1) g += `<polyline fill="none" stroke="${muted}" stroke-dasharray="5 4" stroke-width="1.5" points="${tp.map(([d,k]) => `${X(d)},${Y(k)}`).join(' ')}"/>`;
  for (const [d,k] of pts.filter(([d]) => d >= recentFrom)) g += `<circle cx="${X(d)}" cy="${Y(k)}" r="2.5" fill="${muted}" opacity=".45"/>`;
  const av = avg.filter(([d]) => d >= recentFrom);
  if (av.length) g += `<polyline fill="none" stroke="${acc}" stroke-width="2.5" points="${av.map(([d,k]) => `${X(d)},${Y(k)}`).join(' ')}"/>` + av.map(([d,k]) => `<circle cx="${X(d)}" cy="${Y(k)}" r="4" fill="${acc}"><title>${shortDate(d)}: ${k} kg</title></circle>`).join('');
  const lab = [x0, (x0+x1)/2, x1].map(t => { const d = ymd(new Date(t)); return `<text x="${Math.min(W-40, Math.max(P.l, X(d)-16))}" y="${H-6}" font-size="11" fill="${muted}">${shortDate(d)}</text>`; }).join('');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = g + lab + `<text x="${W-P.r}" y="14" text-anchor="end" font-size="11" fill="${muted}">— average · - - target</text>`;
}
new ResizeObserver(() => drawWeightChart()).observe(document.body);

function viewSettings() {
  const st = S.settings, T = st.targets, R = st.rules, th = st.theme;
  const num = (k, label, stepv = 1) => `<label>${label}<input type="number" step="${stepv}" data-target="${k}" value="${esc(T[k])}"></label>`;
  const rule = (k, label) => `<label class="toggle"><input type="checkbox" data-rule="${k}" ${R[k]?'checked':''}>${label}</label>`;
  return `<div class="grid2"><div class="stack">
    <section class="card"><h2>Colors</h2>
      <div class="sw">${PRESETS.map(([n,c]) => `<button class="c" data-act="accent" data-c="${c}" style="background:${c}" aria-label="${n}" title="${n}" aria-pressed="${c.toLowerCase()===th.accent.toLowerCase()}"></button>`).join('')}
        <label class="row small muted">Your own color <input type="color" id="custom" value="${esc(th.accent.toLowerCase())}"></label></div>
      <div class="row" style="margin-top:12px"><span class="seg">${['light','dark','auto'].map(m => `<button data-act="mode" data-m="${m}" aria-pressed="${th.mode===m}">${m[0].toUpperCase()+m.slice(1)}</button>`).join('')}</span>
        <span class="seg">${['normal','large'].map(m => `<button data-act="size" data-s="${m}" aria-pressed="${(th.size||'normal')===m}">${m==='normal'?'Normal text':'Large text'}</button>`).join('')}</span></div></section>
    <section class="card"><h2>Targets</h2><div class="form">
      <label>Up by<input type="time" data-target="upBy" value="${esc(T.upBy)}"></label>${num('upDays','Days up on time')}${num('library','Library days')}${num('workouts','Workouts a week')}
      ${num('appsMax','Max applications a week')}${num('techMax','Max tech applications')}${num('hobbyH','Hobby hours a week',0.5)}${num('weekH','Max work hours a week')}${num('dayH','Max work hours a day',0.5)}</div></section>
    <section class="card"><h2>Warnings</h2><div class="stack" style="gap:6px">
      ${rule('dayHours','Too many work hours in a day')}${rule('weekHours','Too many work hours in a week')}${rule('weekend','Work on both weekend days')}${rule('apps','Too many applications')}${rule('wake','Two late mornings in a row')}</div></section>
    <section class="card"><h2>My plan</h2><div class="form">
      <label class="wide">One-line vision<input id="vision" value="${esc(st.vision)}" placeholder="Who you are becoming"></label>
      <label>Credits done<input type="number" data-credits="done" value="${esc(st.credits.done)}"></label><label>Credits total<input type="number" data-credits="total" value="${esc(st.credits.total)}"></label>
      <label>Weight goal (kg)<input type="number" step="0.1" id="wgoal" value="${esc(st.weight.goal ?? '')}"></label></div></section>
  </div><div class="stack">
    <section class="card"><h2>Job sheet</h2><p class="muted small">The app reads your Google Sheet. It needs the columns Date Applied, Status, Lane and Furthest stage.</p><div class="form">
      <label class="wide">Sheet link or ID<input id="sheetId" value="${esc(st.sheet.id)}" placeholder="https://docs.google.com/spreadsheets/d/…"></label>
      <label>Tab name<input id="sheetTab" value="${esc(st.sheet.tab)}" placeholder="Applications"></label>
      <label>Tech lanes<input id="laneTech" value="${esc(st.sheet.tech)}"></label><label>Paid-job lanes<input id="lanePaid" value="${esc(st.sheet.paid)}"></label></div>
      <p class="small">${S.sheet.state === 'ok' ? `Connected: ${S.sheet.rows.length} rows read.` : S.sheet.state === 'error' ? esc(S.sheet.msg) + ' <button class="btn" data-act="approvesheet">Allow</button>' : S.sheet.state === 'loading' ? 'Reading…' : 'Not connected yet.'}</p></section>
    <section class="card"><h2>Calendar</h2><label class="toggle"><input type="checkbox" id="calSync" ${st.calendar.sync?'checked':''}>Copy timed tasks to Google Calendar</label><p class="muted small">${esc(S.cal.msg || 'When you move a timed task, its calendar event moves too.')}</p></section>
    <section class="card"><h2>Your data</h2><p class="muted small">Everything is stored in this artifact, inside your account. Export a backup once a month.</p><div class="row"><button class="btn" data-act="export">Export JSON</button><button class="btn" data-act="copyexport">Copy JSON</button></div></section>
    <section class="card"><h2>Feedback</h2><p class="muted small">Something annoying? Write it down. It's read at the monthly review.</p><textarea id="fb" placeholder="What should work better?"></textarea><button class="btn" data-act="feedback" style="margin-top:8px">Save feedback</button></section>
  </div></div>`;
}

/* ---------- render ---------- */
let rq = 0;
function render() { if (!rq) rq = requestAnimationFrame(doRender); }
function doRender() {
  rq = 0;
  const v = $('view'), a = document.activeElement, keep = a && a.id && v.contains(a) && /INPUT|TEXTAREA/.test(a.tagName) ? { id:a.id, val:a.value, s:a.selectionStart, e:a.selectionEnd } : null;
  const titles = { today: longDate(S.day), week:'Week', month:'Month', year:'Year', fitness:'Fitness', settings:'Settings' };
  $('title').textContent = titles[S.view];
  $('daynav').hidden = !(S.view === 'today' || S.view === 'fitness');
  $('planTom').hidden = !(S.view === 'today' && S.day === today() && new Date().getHours() >= 17);
  $('visionLine').textContent = S.settings.vision || '';
  document.querySelectorAll('nav.tabs button').forEach(b => b.dataset.v === S.view ? b.setAttribute('aria-current','page') : b.removeAttribute('aria-current'));
  const up = dayDoc(today()).wake; $('up').textContent = up ? `Up at ${up}` : "I'm up"; $('up').classList.toggle('soft', !!up);
  if (S.mode === 'loading') { v.innerHTML = '<p class="muted">Loading your plan…</p>'; return; }
  v.innerHTML = ({ today:viewToday, week:viewWeek, month:viewMonth, year:viewYear, fitness:viewFitness, settings:viewSettings })[S.view]();
  if (S.view === 'fitness') drawWeightChart();
  if (keep) { const el = $(keep.id); if (el) { el.value = keep.val; el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch(e) {} } }
}

/* ---------- dialogs ---------- */
function sheet(html, mount) {
  const s = $('scrim'); s.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`; s.hidden = false;
  const f = s.querySelector('input,select,button'); if (f) f.focus();
  if (mount) mount(s);
}
function closeSheet() { $('scrim').hidden = true; $('scrim').innerHTML = ''; }
$('scrim').addEventListener('click', e => { if (e.target.id === 'scrim') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('scrim').hidden) closeSheet(); if ((e.ctrlKey||e.metaKey) && e.key === 'z' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); undo(); } });

function editTask(id, defaults = {}) {
  const t = id ? { ...S.tasks.get(id) } : { title:'', minutes:60, kind:'work', ...defaults };
  const goalOpts = goalsList().filter(g => !g.done).sort((a,b) => (a.level > b.level ? -1 : 1) || (a.due > b.due ? 1 : -1))
    .map(g => `<option value="${esc(g.id)}" ${t.goalId===g.id?'selected':''}>${g.level==='year'?'Priority: ':''}${esc(g.title)}</option>`).join('');
  sheet(`<h2>${id ? 'Edit task' : 'New task'}</h2><form id="tf" class="form">
    <label class="wide">Task<input id="f-title" value="${esc(t.title)}" placeholder="Thesis outline"></label>
    <label>Date<input type="date" id="f-date" value="${esc(t.date || '')}"></label>
    <label>Start<input type="time" id="f-start" value="${t.start != null ? pad(Math.floor(t.start/60))+':'+pad(t.start%60) : ''}"></label>
    <label>Minutes<input type="number" id="f-min" min="5" step="5" value="${esc(t.minutes || 60)}"></label>
    <label>Place<input id="f-place" list="places" value="${esc(t.place || '')}"><datalist id="places">${S.settings.places.map(p => `<option value="${esc(p)}">`).join('')}</datalist></label>
    <label>Type<select id="f-kind">${KINDS.map(([k,n]) => `<option value="${k}" ${t.kind===k?'selected':''}>${n}</option>`).join('')}</select></label>
    <label>How many applications<input type="number" id="f-n" min="0" value="${esc(t.n || '')}"></label>
    <label class="wide">Goal<select id="f-goal"><option value="">None</option>${goalOpts}</select></label>
    <label class="toggle wide"><input type="checkbox" id="f-must" ${t.must?'checked':''}>Must happen</label>
    <p id="f-err" class="small" style="color:var(--warn);grid-column:1/-1;margin:0" hidden></p>
    <div class="row wide"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-close>Cancel</button>${id?'<button class="btn danger" type="button" id="f-del">Delete</button>':''}</div></form>`, s => {
    s.querySelector('[data-close]').onclick = closeSheet;
    const del = s.querySelector('#f-del'); if (del) del.onclick = () => { closeSheet(); put('tasks', id, null, { label:'Task deleted' }); };
    $('f-title').oninput = () => $('f-err').hidden = true;
    $('tf').onsubmit = e => {
      e.preventDefault();
      const title = $('f-title').value.trim(); if (!title) { $('f-err').textContent = 'Write a name for the task first.'; $('f-err').hidden = false; return; }
      const date = $('f-date').value || null, start = date ? toMin($('f-start').value) : null;
      const data = { ...t, title, date, start, minutes: Math.max(5, Number($('f-min').value) || 60), place: $('f-place').value.trim(), kind: $('f-kind').value, n: Number($('f-n').value) || 0, goalId: $('f-goal').value || null, must: $('f-must').checked, byUser: true };
      if (date) { data.scope = null; data.period = null; }
      else if (!data.scope) { data.scope = 'week'; data.period = S.week; }
      if (!data.created) data.created = new Date().toISOString();
      if (data.must && date) for (const o of tasksOn(date)) if (o.must && o.id !== id) patch('tasks', o.id, { must:false }, { undo:false });
      closeSheet(); put('tasks', id || uid(), data, { label: id ? 'Saved' : 'Task added' });
    };
  });
}
function taskMenu(id) {
  const t = S.tasks.get(id); if (!t) return;
  const base = t.date || S.day, w = monday(base), wd = weekDates(w);
  const opts = [['today','Today'],['tomorrow','Tomorrow'], ...wd.map((d,i) => ['d:'+d, `${DOW[i]} ${parse(d).getDate()}`]), ['sep'], ['week','This week (no day)'], ['nextweek','Next week'], ['month','This month'], ['nextmonth','Next month'], ['year','This year'], ['sep'], ['must', t.must ? 'Remove "must happen"' : 'Mark as must happen'], ['edit','Edit'], ['delete','Delete']];
  sheet(`<h2>${esc(t.title)}</h2><div class="menu">${opts.map(([k,n]) => k === 'sep' ? '<div class="sep"></div>' : `<button data-m="${k}">${esc(n)}</button>`).join('')}</div>`, s => {
    s.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      const k = b.dataset.m; closeSheet();
      const placeAt = d => ({ date:d, start: t.start ?? null, scope:null, period:null, byUser:true });
      const toPool = (scope, period) => ({ date:null, start:null, scope, period, byUser:true });
      const map = { today: () => placeAt(today()), tomorrow: () => placeAt(addDays(today(),1)), week: () => toPool('week', monday(base)), nextweek: () => toPool('week', addDays(monday(base),7)),
        month: () => toPool('month', monthOf(base)), nextmonth: () => toPool('month', addMonths(monthOf(base),1)), year: () => toPool('year', yearOf(base)) };
      if (k === 'edit') return editTask(id);
      if (k === 'delete') return put('tasks', id, null, { label:'Task deleted' });
      if (k === 'must') { if (!t.must && t.date) for (const o of tasksOn(t.date)) if (o.must) patch('tasks', o.id, { must:false }, { undo:false }); return patch('tasks', id, { must: !t.must }, { label: t.must ? 'Unmarked' : 'Marked as must happen' }); }
      const f = k.startsWith('d:') ? placeAt(k.slice(2)) : map[k]();
      patch('tasks', id, f, { label:'Moved' });
    });
  });
}
function editGoal(id, defaults = {}) {
  const g = id ? { ...S.goals.get(id) } : { title:'', level:'month', ...defaults };
  const prios = goalsList().filter(x => x.level === 'year').map(x => `<option value="${esc(x.id)}" ${g.parentId===x.id?'selected':''}>${esc(x.title)}</option>`).join('');
  const isYear = g.level === 'year';
  sheet(`<h2>${id ? 'Edit' : 'New'} ${isYear ? 'priority' : 'milestone'}</h2><form id="gf" class="form">
    <label class="wide">${isYear ? 'Priority' : 'Milestone'}<input id="g-title" value="${esc(g.title)}"></label>
    ${isYear ? `<label>Short name<input id="g-short" value="${esc(g.short||'')}" placeholder="Job"></label><label>Year<input id="g-period" value="${esc(g.period||yearOf(S.day))}"></label>`
      : `<label>Due<input type="date" id="g-due" value="${esc(g.due||'')}"></label><label class="wide">Priority<select id="g-parent"><option value="">None</option>${prios}</select></label>`}
    <p id="g-err" class="small" style="color:var(--warn);grid-column:1/-1;margin:0" hidden></p>
    <div class="row wide"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-close>Cancel</button>${id?'<button class="btn danger" type="button" id="g-del">Delete</button>':''}</div></form>`, s => {
    s.querySelector('[data-close]').onclick = closeSheet;
    const del = s.querySelector('#g-del'); if (del) del.onclick = () => { closeSheet(); put('goals', id, null, { label:'Deleted' }); };
    $('gf').onsubmit = e => {
      e.preventDefault();
      const title = $('g-title').value.trim(); if (!title) { $('g-err').textContent = 'Write a name first.'; $('g-err').hidden = false; return; }
      const data = { ...g, title };
      if (isYear) { data.short = $('g-short').value.trim(); data.period = $('g-period').value.trim() || yearOf(S.day); }
      else { const due = $('g-due').value; if (!due) { $('g-err').textContent = 'Pick a due date.'; $('g-err').hidden = false; return; } data.due = due; data.parentId = $('g-parent').value || null; }
      closeSheet(); put('goals', id || uid(), data, { label: id ? 'Saved' : 'Added' });
    };
  });
}
function goalMenu(id) {
  const g = S.goals.get(id); if (!g) return;
  const opts = g.level === 'year' ? [['edit','Edit'],['delete','Delete']]
    : [['plan','Plan it this week'],['next','Move to next month'],['edit','Edit or change date'],['delete','Delete']];
  sheet(`<h2>${esc(g.title)}</h2><div class="menu">${opts.map(([k,n]) => `<button data-m="${k}">${n}</button>`).join('')}</div>`, s => {
    s.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      const k = b.dataset.m; closeSheet();
      if (k === 'edit') return editGoal(id);
      if (k === 'delete') return put('goals', id, null, { label:'Deleted' });
      if (k === 'next') { const d = parse(g.due); const n = new Date(d.getFullYear(), d.getMonth()+1, 1); const last = new Date(n.getFullYear(), n.getMonth()+1, 0).getDate(); n.setDate(Math.min(d.getDate(), last)); return patch('goals', id, { due: ymd(n) }, { label:'Moved to next month' }); }
      if (k === 'plan') return put('tasks', uid(), { title:g.title, date:null, start:null, scope:'week', period:monday(today()), minutes:60, kind:'work', goalId:id, byUser:true, created:new Date().toISOString() }, { label:'Added to this week' });
    });
  });
}
function logHobby() {
  sheet(`<h2>Log hobby time</h2><form id="hf" class="form">
    <label>Date<input type="date" id="h-date" value="${today()}"></label><label>Minutes<input type="number" id="h-min" min="5" step="5" value="60"></label>
    <label class="wide">What<input id="h-what" list="hob" placeholder="Painting"><datalist id="hob"><option value="Painting"><option value="Travel video editing"><option value="Makeup"></datalist></label>
    <div class="row wide"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-close>Cancel</button></div></form>`, s => {
    s.querySelector('[data-close]').onclick = closeSheet;
    $('hf').onsubmit = e => { e.preventDefault(); const d = $('h-date').value || today(); const list = [...(dayDoc(d).hobby || []), { m: Number($('h-min').value) || 0, w: $('h-what').value.trim() }]; closeSheet(); patchDay(d, { hobby: list }); toast('Hobby time saved'); };
  });
}
function wakeDialog() {
  const cur = dayDoc(today()).wake || '';
  sheet(`<h2>When did you get up?</h2><form id="wf" class="form"><label>Time<input type="time" id="w-t" value="${esc(cur)}"></label>
    <div class="row wide"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-close>Cancel</button></div></form>`, s => {
    s.querySelector('[data-close]').onclick = closeSheet;
    $('wf').onsubmit = e => { e.preventDefault(); closeSheet(); patchDay(today(), { wake: $('w-t').value || null }); };
  });
}

/* ---------- clicks ---------- */
document.addEventListener('click', e => {
  if (e.target.id === 'undoBtn') return undo();
  const b = e.target.closest('[data-act],[data-v]'); if (!b || drag.justDropped) return;
  if (b.dataset.v) { location.hash = b.dataset.v; return; }
  const a = b.dataset.act, id = b.dataset.id;
  if (a === 'toggle') { const t = S.tasks.get(id); return patch('tasks', id, { done: !t.done }, { undo:false }); }
  if (a === 'leftall') { S.leftAll = !S.leftAll; return render(); }
  if (a === 'menu') return taskMenu(id);
  if (a === 'carry') return patch('tasks', id, { date: b.dataset.to, start: null, scope:null, period:null, byUser:true }, { label: `Moved to ${b.dataset.to === today() ? 'today' : 'tomorrow'}. Drag it onto a time.` });
  if (a === 'add') return editTask(null, b.dataset.date ? { date:b.dataset.date, start:null } : { scope:b.dataset.scope, period:b.dataset.period });
  if (a === 'gtoggle') { const g = S.goals.get(id); return patch('goals', id, { done: !g.done }, { label: g.done ? 'Reopened' : 'Done' }); }
  if (a === 'gmenu') return goalMenu(id);
  if (a === 'gadd') return editGoal(null, { level:'month', due: b.dataset.month + '-15' });
  if (a === 'yadd') return editGoal(null, { level:'year', period: b.dataset.year });
  if (a === 'openday') { S.day = b.dataset.date; S.week = monday(S.day); location.hash = 'today'; return render(); }
  if (a === 'openmonth') { S.month = b.dataset.month; location.hash = 'month'; return; }
  if (a === 'wprev') { S.week = addDays(S.week, -7); return render(); }
  if (a === 'wnext') { S.week = addDays(S.week, 7); return render(); }
  if (a === 'wnow') { S.week = monday(today()); return render(); }
  if (a === 'mprev') { S.month = addMonths(S.month, -1); return render(); }
  if (a === 'mnext') { S.month = addMonths(S.month, 1); return render(); }
  if (a === 'mnow') { S.month = monthOf(today()); return render(); }
  if (a === 'hobby') return logHobby();
  if (a === 'accent') return saveSettings({ theme: { accent: b.dataset.c } });
  if (a === 'mode') return saveSettings({ theme: { mode: b.dataset.m } });
  if (a === 'size') return saveSettings({ theme: { size: b.dataset.s } });
  if (a === 'approvesheet') return approveSheet();
  if (a === 'export') return exportData(false);
  if (a === 'copyexport') return exportData(true);
  if (a === 'feedback') { const v = $('fb').value.trim(); if (!v) return; put('feedback', uid(), { text:v, date:today() }, { undo:false }); $('fb').value = ''; return toast('Feedback saved'); }
});
$('up').addEventListener('click', () => { if (dayDoc(today()).wake) return wakeDialog(); const n = new Date(); patchDay(today(), { wake: `${pad(n.getHours())}:${pad(n.getMinutes())}` }); toast('Good morning. Time saved.'); });
$('focusBtn').addEventListener('click', e => { S.focus = !S.focus; document.body.classList.toggle('focus', S.focus); e.currentTarget.setAttribute('aria-pressed', S.focus); if (S.focus && S.view !== 'today') location.hash = 'today'; });
$('planTom').onclick = () => { S.day = addDays(today(), 1); S.week = monday(S.day); render(); };
$('prevDay').onclick = () => { S.day = addDays(S.day, -1); S.week = monday(S.day); render(); };
$('nextDay').onclick = () => { S.day = addDays(S.day, 1); S.week = monday(S.day); render(); };
$('title').addEventListener('dblclick', () => { S.day = today(); S.week = monday(S.day); render(); });

/* inputs that save on change */
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'kg') { const v = parseFloat(String(el.value).replace(',', '.')); patchDay(S.day, { kg: isNaN(v) ? null : v }); return; }
  if (el.id === 'food') return patchDay(S.day, { food: el.value.trim() });
  if (el.id === 'mfocus') return saveSettings({ monthFocus: { [S.month]: el.value.trim() } });
  if (el.dataset.target) return saveSettings({ targets: { [el.dataset.target]: el.type === 'time' ? el.value : Number(el.value) } });
  if (el.dataset.rule) return saveSettings({ rules: { [el.dataset.rule]: el.checked } });
  if (el.dataset.credits) return saveSettings({ credits: { [el.dataset.credits]: Number(el.value) } });
  if (el.id === 'vision') return saveSettings({ vision: el.value.trim() });
  if (el.id === 'wgoal') return saveSettings({ weight: { goal: el.value ? Number(el.value) : null } });
  if (el.id === 'custom') return saveSettings({ theme: { accent: el.value } });
  if (el.id === 'calSync') return saveSettings({ calendar: { sync: el.checked } });
  if (['sheetId','sheetTab','laneTech','lanePaid'].includes(el.id)) {
    const m = $('sheetId').value.match(/\/d\/([a-zA-Z0-9_-]+)/);
    saveSettings({ sheet: { id: m ? m[1] : $('sheetId').value.trim(), tab: $('sheetTab').value.trim(), tech: $('laneTech').value, paid: $('lanePaid').value } }).then(watchSheet, () => {});
  }
});
document.addEventListener('input', e => { if (e.target.id === 'custom') { S.settings.theme.accent = e.target.value; applyTheme(); } });

async function exportData(copy) {
  const data = { exported: new Date().toISOString(), settings: S.settings, goals: Object.fromEntries(S.goals), tasks: Object.fromEntries(S.tasks), days: Object.fromEntries(S.days) };
  const text = JSON.stringify(data, null, 2);
  if (!copy && downloads) { try { await downloads.save({ filename: `life-planner-${today()}.json`, data: text }); return toast('Export saved'); } catch (e) { /* fall through to copy */ } }
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into a file to keep it.'); } catch (e) { toast('Could not export here.'); }
}

/* ---------- drag and drop (mouse and touch) ---------- */
const drag = { justDropped:false };
let D = null, R = null;
const snap = m => Math.round(m/15)*15;
function ghostAt(x, y) { const g = $('ghost'); g.style.left = (x+12) + 'px'; g.style.top = (y+12) + 'px'; }
function targetAt(x, y) {
  const el = document.elementFromPoint(x, y); if (!el) return null;
  const tk = el.closest('[data-task]');
  if (tk && tk.dataset.task !== D.id) return { kind:'swap', el:tk, id:tk.dataset.task };
  const dz = el.closest('[data-drop]'); if (!dz) return null;
  return { kind: dz.dataset.drop, el: dz };
}
function clearHot() { document.querySelectorAll('.drop-hot,.swap-hot').forEach(x => x.classList.remove('drop-hot','swap-hot')); const gl = document.querySelector('.ghostline'); if (gl) gl.remove(); }
function activate() {
  D.active = true; clearTimeout(D.timer);
  const t = S.tasks.get(D.id); const g = $('ghost'); g.textContent = t ? t.title : ''; g.hidden = false; ghostAt(D.x, D.y);
  D.el.style.opacity = '.35';
  try { navigator.vibrate && navigator.vibrate(15); } catch(e) {}
}
function tlMinute(tl, y) { const r = tl.getBoundingClientRect(); return snap(Number(tl.dataset.h0)*60 + (y - r.top - D.grab)/H_PX*60); }
document.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  const rs = e.target.closest('.rs');
  if (rs) { const el = rs.closest('[data-task]'); const t = S.tasks.get(el.dataset.task); R = { id: el.dataset.task, el, y0: e.clientY, m0: t.minutes || 60, m: t.minutes || 60 }; e.preventDefault(); return; }
  if (e.target.closest('button,input,select,textarea,a')) return;
  const el = e.target.closest('[data-drag]'); if (!el) return;
  const r = el.getBoundingClientRect();
  D = { id: el.dataset.drag, el, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, active:false, touch: e.pointerType !== 'mouse', grab: el.classList.contains('t') ? e.clientY - r.top : 0 };
  if (D.touch) D.timer = setTimeout(() => { if (D && !D.active) activate(); }, 320);
});
document.addEventListener('pointermove', e => {
  if (R) { const m = Math.max(15, snap(R.m0 + (e.clientY - R.y0)/H_PX*60)); R.m = m; R.el.style.height = (m/60*H_PX - 4) + 'px'; return; }
  if (!D) return;
  D.x = e.clientX; D.y = e.clientY;
  const dist = Math.hypot(D.x - D.x0, D.y - D.y0);
  if (!D.active) { if (D.touch) { if (dist > 10) { clearTimeout(D.timer); D = null; } return; } if (dist < 6) return; activate(); }
  ghostAt(D.x, D.y); clearHot();
  const tg = targetAt(D.x, D.y); if (!tg) return;
  if (tg.kind === 'swap') tg.el.classList.add('swap-hot');
  else if (tg.kind === 'tl') { const m = tlMinute(tg.el, D.y); const gl = document.createElement('div'); gl.className = 'ghostline'; gl.style.top = ((m - Number(tg.el.dataset.h0)*60)/60*H_PX) + 'px'; gl.innerHTML = `<span>${hm(m)}</span>`; tg.el.appendChild(gl); }
  else tg.el.classList.add('drop-hot');
});
document.addEventListener('touchmove', e => { if (D && D.active) e.preventDefault(); }, { passive:false });
function endDrag(e, cancel) {
  if (R) { const { id, m, m0 } = R; R = null; if (!cancel && m !== m0) patch('tasks', id, { minutes:m, byUser:true }, { label:`Length: ${m} min` }); else render(); return; }
  if (!D) return;
  clearTimeout(D.timer);
  const d = D; D = null;
  if (!d.active) return;
  $('ghost').hidden = true; d.el.style.opacity = ''; drag.justDropped = true; setTimeout(() => drag.justDropped = false, 50);
  D = d; const tg = cancel ? null : targetAt(d.x, d.y); clearHot(); D = null;
  if (!tg) return render();
  const t = S.tasks.get(d.id); if (!t) return;
  if (tg.kind === 'swap') {
    const o = S.tasks.get(tg.id); const pick = x => ({ date:x.date ?? null, start:x.start ?? null, scope:x.scope ?? null, period:x.period ?? null });
    const a = pick(t), b = pick(o);
    pushUndo([{ col:'tasks', id:d.id, prev:clone(t) }, { col:'tasks', id:tg.id, prev:clone(o) }], 'Swapped');
    put('tasks', d.id, { ...t, ...b, byUser:true }, { undo:false }); put('tasks', tg.id, { ...o, ...a, byUser:true }, { undo:false });
    return;
  }
  if (tg.kind === 'tl') {
    // tlMinute needs grab offset from the drag that just ended
    const r = tg.el.getBoundingClientRect(); const m = snap(Number(tg.el.dataset.h0)*60 + (d.y - r.top - d.grab)/H_PX*60);
    return patch('tasks', d.id, { date: tg.el.dataset.date, start: Math.max(0, Math.min(23*60+45, m)), minutes: t.minutes || 60, scope:null, period:null, byUser:true }, { label:`Moved to ${hm(m)}` });
  }
  if (tg.kind === 'day') return patch('tasks', d.id, { date: tg.el.dataset.date, start: t.date === tg.el.dataset.date ? null : (t.start ?? null), scope:null, period:null, byUser:true }, { label:`Moved to ${shortDate(tg.el.dataset.date)}` });
  if (tg.kind === 'pool') return patch('tasks', d.id, { date:null, start:null, scope: tg.el.dataset.scope, period: tg.el.dataset.period, byUser:true }, { label:'Moved to the list' });
  render();
}
document.addEventListener('pointerup', e => endDrag(e, false));
document.addEventListener('pointercancel', e => endDrag(e, true));
document.addEventListener('contextmenu', e => { if (D) e.preventDefault(); });

/* ---------- routing ---------- */
const VIEWS = ['today','week','month','year','fitness','settings'];
function route() { const h = location.hash.slice(1); S.view = VIEWS.includes(h) ? h : 'today'; if (S.view === 'week' && !S.weekSet) S.week = monday(S.day); render(); window.scrollTo(0, 0); }
addEventListener('hashchange', route);
setInterval(() => { if (S.view === 'today' && S.day === today()) render(); }, 60000);

/* ---------- boot ---------- */
function subscribe() {
  const timer = setTimeout(() => { if (S.mode === 'loading') { S.mode = 'live'; status('Your data is taking a while to load. What you see may be out of date.'); render(); } }, 10000);
  const done = () => { if (Object.values(S.loaded).every(Boolean) && S.mode === 'loading') { clearTimeout(timer); S.mode = 'live'; status(''); render(); } };
  const onErr = e => { clearTimeout(timer); S.mode = 'live'; status(e && e.code === 'revoked' ? 'This page lost its connection to your data. Reload to try again.' : 'Some data could not be loaded.'); render(); };
  for (const col of ['goals','tasks','days']) {
    db.collection(col).onSnapshot(snap => {
      const m = mapOf(col); m.clear(); for (const d of snap.docs) m.set(d.id, clone(d.data()));
      if (!snap.metadata.fromCache) { S.loaded[col] = true; done(); }
      render();
    }, onErr);
  }
  db.doc('settings/main').onSnapshot(snap => {
    const prevSheet = JSON.stringify(S.settings.sheet);
    S.settings = deepMerge(DEF, snap.exists ? snap.data() : {});
    applyTheme();
    if (JSON.stringify(S.settings.sheet) !== prevSheet || S.sheet.state === 'off') watchSheet();
    if (!snap.metadata.fromCache) { S.loaded.settings = true; done(); }
    render();
  }, onErr);
}
async function boot() {
  try { const th = JSON.parse(localStorage.getItem('lp-theme') || 'null'); if (th) S.settings.theme = { ...S.settings.theme, ...th }; } catch(e) {}
  applyTheme(); route();
  if (!window.claude || !window.claude.use) {
    // Local preview outside Claude: load the fake demo person.
    try { await import('./demo-data.js'); } catch (e) {}
    if (window.LP_DEMO) { db = window.LP_DEMO.db(); status('Demo mode: sample data, nothing is saved.'); subscribe(); }
    else { S.mode = 'live'; status('Open this page in Claude to use your data.'); render(); }
    return;
  }
  [db, mcp, downloads] = await Promise.all(['db','mcp','downloads'].map(n => window.claude.use(n).catch(() => null)));
  if (!db) { S.mode = 'live'; status('Your data is not available in this view. Open the artifact in Claude while signed in.'); render(); return; }
  subscribe();
}
boot();
}
