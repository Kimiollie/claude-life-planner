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
const clock = m => `${pad(Math.floor(m/60))}:${pad(m%60)}`;
const today = () => ymd(new Date());
const DOW = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const longDate = s => parse(s).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
const shortDate = s => { const d = parse(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const clone = o => JSON.parse(JSON.stringify(o ?? null));
const round1 = n => Math.round(n*10)/10;

/* ---------- defaults ---------- */
// A new planner starts empty: areas, trackers, warnings and lists come from the setup interview
// (skill/SKILL.md), from "Set up with Claude" in Settings, or from the person's own edits.
const DEF = {
  vision: '',
  theme: { accent:'#7A9A7E', mode:'auto', size:'normal' },
  calendar: { sync:false },
  monthFocus: {},
  areas: [],
  trackers: [],
  warnings: [
    { id:'w-day', type:'dayHours', on:true, limit:8, message:'Your limit is {limit} h. Move something to another day.' },
    { id:'w-week', type:'weekHours', on:true, limit:40, message:'Your limit is {limit} h. Cut before adding.' },
    { id:'w-weekend', type:'weekend', on:true, message:'Keep at least one weekend day fully free.' },
  ],
  kinds: [
    { id:'work', label:'Work', work:true }, { id:'app', label:'Applications', work:true },
    { id:'move', label:'Workout or walk' }, { id:'hobby', label:'Hobby' },
    { id:'break', label:'Break or travel' }, { id:'other', label:'Other', carry:true },
  ],
  places: ['Home','Work','Outside'],
  hobbies: [],
};
const AREA_SUGGESTIONS = ['Career or job search','Studies','Health and fitness','Food','Sleep','Money','Home','Family and relationships','Friends','Hobbies and creativity','Mental wellbeing','Learning'];
const TRACKER_TYPES = [['number','Daily number'],['note','Daily note'],['habit','Yes/no habit'],['taskcount','Count from tasks'],['hours','Hours from tasks'],['sheet','Count from a Google Sheet'],['progress','Progress toward a total']];
const WARN_TYPES = [['dayHours','Too many work hours in a day'],['weekHours','Too many work hours in a week'],['weekend','Work on both weekend days'],['over','A tracker goes over its limit'],['late','Late mornings in a row']];
const PRESETS = [['Sage','#7A9A7E'],['Dusty rose','#C08497'],['Lavender','#9B8EC4'],['Ocean blue','#4A7FB0'],['Terracotta','#C2673F'],['Sand','#C8A878'],['Teal','#2F8F89'],['Graphite','#5B6166']];

// Planners made before areas existed kept fixed fields (targets, rules, sheet, weight, credits).
// This turns them into areas, trackers and warnings that behave the same way.
function migrate(st) {
  if ((st.areas && st.areas.length) || !st.targets) return st;
  const T = st.targets, sh = st.sheet || {}, w = st.weight || {}, c = st.credits || {}, R = st.rules || {};
  const sheet = { sheetId: sh.id || '', tab: sh.tab || '', dateCol: 'Date Applied' };
  st.areas = [
    { id:'a-routine', name:'Routine', order:1 }, { id:'a-job', name:'Job search', tab:true, order:2 },
    { id:'a-study', name:'Studies', tab:true, order:3 }, { id:'a-fit', name:'Fitness', tab:true, order:4 },
    { id:'a-hobby', name:'Hobbies', order:5 },
  ];
  st.trackers = [
    { id:'t-wake', areaId:'a-routine', name:'Up by ' + T.upBy, type:'habit', from:'wake', by:T.upBy, target:T.upDays, dir:'min', score:true, red:true },
    { id:'t-lib', areaId:'a-routine', name:'Library days', type:'taskcount', place:'library', count:'days', target:T.library, dir:'min', score:true },
    { id:'t-gym', areaId:'a-fit', name:'Workouts', type:'taskcount', kinds:['move'], words:'gym, swim, workout', count:'tasks', target:T.workouts, dir:'min', score:true },
    { id:'t-apps', areaId:'a-job', name:'Applications', type:'sheet', ...sheet, filters:'Status not in Drafted, Pre-registered', target:T.appsMax, dir:'max', score:true },
    { id:'t-hobby', areaId:'a-hobby', name:'Hobby time', type:'hours', kinds:['hobby'], logs:true, unit:'h', target:T.hobbyH, dir:'min', score:true },
    { id:'t-work', areaId:'a-routine', name:'Planned work', type:'hours', kinds:['work','app'], planned:true, unit:'h', target:T.weekH, dir:'max', score:true },
    { id:'t-tech', areaId:'a-job', name:'Tech applications', type:'sheet', ...sheet, filters:'Status not in Drafted, Pre-registered\nLane in ' + (sh.tech || 'A,B'), target:T.techMax, dir:'max' },
    { id:'t-replies', areaId:'a-job', name:'Replies', type:'sheet', ...sheet, filters:'Furthest stage not in Applied, Drafted, Pre-registered\nFurthest stage not empty', dir:'min' },
    { id:'t-credits', areaId:'a-study', name:'Credits', type:'progress', value:c.done || 0, total:c.total || 0, unit:'cr' },
    { id:'t-weight', areaId:'a-fit', name:'Weight', type:'number', key:'kg', unit:'kg', chart:true, goal:w.goal ?? null, targets:w.targets || [], note:"Judged by the weekly average only. One day's number moves 1–2 kg with water." },
    { id:'t-moved', areaId:'a-fit', name:'Days you moved', type:'taskcount', kinds:['move'], count:'days', target:7, dir:'min' },
    { id:'t-food', areaId:'a-fit', name:'Food', type:'note', key:'food', extra:true, note:'Notes, no calorie counting.' },
  ];
  st.warnings = [
    { id:'w-day', type:'dayHours', on:R.dayHours !== false, limit:T.dayH, message:'Your limit is {limit} h. Move something to another day.' },
    { id:'w-week', type:'weekHours', on:R.weekHours !== false, limit:T.weekH, message:'Your limit is {limit} h. Cut before adding.' },
    { id:'w-weekend', type:'weekend', on:R.weekend !== false, message:'Keep at least one weekend day fully free.' },
    { id:'w-apps', type:'over', trackerId:'t-apps', on:R.apps !== false, limit:T.appsMax, message:'Your limit is {limit}.' },
    { id:'w-tech', type:'over', trackerId:'t-tech', on:R.apps !== false, limit:T.techMax, message:'Your limit is {limit}.' },
    { id:'w-late', type:'late', on:R.wake !== false, after:'09:00', days:2, message:'Tomorrow: leave the house by 9:30. Plan the morning task outside.' },
  ];
  st.kinds = clone(DEF.kinds);
  st.places = st.places || ['Home','Library','Café','Gym','Outside'];
  st.hobbies = st.hobbies || ['Painting','Travel video editing','Makeup'];
  st.legacy = { targets:T, rules:R, sheet:sh, weight:w, credits:c };
  for (const k of ['targets','rules','sheet','weight','credits']) delete st[k];
  return st;
}

/* ---------- state ---------- */
const S = {
  view: 'today', day: today(), week: monday(today()), month: monthOf(today()),
  goals: new Map(), tasks: new Map(), days: new Map(), settings: clone(DEF),
  loaded: { goals:false, tasks:false, days:false, settings:false },
  mode: 'loading', undo: [], focus: false,
  cal: { state:'', msg:'' },
};
const deepMerge = (a, b) => { const o = clone(a); for (const k in (b||{})) o[k] = (b[k] && typeof b[k]==='object' && !Array.isArray(b[k]) && o[k] && typeof o[k]==='object' && !Array.isArray(o[k])) ? deepMerge(o[k], b[k]) : b[k]; return o; };

/* ---------- storage ---------- */
let db = null, mcp = null, downloads = null, ai = null;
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
const leftovers = () => { const t0 = today(), from = addDays(t0, -14); return allTasks().filter(t => t.date && t.date < t0 && t.date >= from && !t.done && isCarry(t.kind)).sort((a,b) => a.date > b.date ? 1 : a.date < b.date ? -1 : (a.start ?? 9999) - (b.start ?? 9999)); };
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
function goalProgress(g) {
  const mt = g.metric ? trackerById(g.metric === 'credits' ? 't-credits' : g.metric) : null;
  if (mt && mt.type === 'progress') return { v:Number(mt.value)||0, max:Number(mt.total)||1, u:unitOf(mt) };
  const kids = childGoals(g.id);
  return { v: kids.filter(k => k.done).length, max: kids.length || 1, u:'' };
}

/* ---------- Google Sheets trackers ---------- */
// A "sheet" tracker counts rows of a Google Sheet by a date column, with optional filters,
// one per line: "Lane in A, B", "Status not in Drafted", "Furthest stage not empty".
const SHEETS = new Map();
const sheetKey = tr => `${tr.sheetId}|${tr.tab}`;
function parseAnyDate(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/); return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : null;
}
function parseFilters(text) {
  return String(text || '').split(/\n|;/).map(l => l.trim()).filter(Boolean).map(l => {
    let m = l.match(/^(.+?)\s+not empty$/i); if (m) return { col:m[1].trim().toLowerCase(), op:'notempty' };
    m = l.match(/^(.+?)\s+(not in|in)\s+(.+)$/i);
    return m ? { col:m[1].trim().toLowerCase(), op:m[2].toLowerCase() === 'in' ? 'in' : 'notin', vals:m[3].split(',').map(v => v.trim().toLowerCase()) } : null;
  }).filter(Boolean);
}
function sheetState(tr) { return SHEETS.get(sheetKey(tr)) || { state:'off' }; }
function sheetDates(tr) {
  const s = SHEETS.get(sheetKey(tr)); if (!s || s.state !== 'ok') return null;
  const iD = s.head.indexOf(String(tr.dateCol || 'date').trim().toLowerCase()); if (iD < 0) return null;
  const fs = parseFilters(tr.filters);
  return s.values.filter(r => fs.every(f => {
    const i = s.head.indexOf(f.col), v = String(i < 0 ? '' : (r[i] ?? '')).trim().toLowerCase();
    return f.op === 'notempty' ? v !== '' : f.op === 'in' ? f.vals.includes(v) : !f.vals.includes(v);
  })).map(r => parseAnyDate(r[iD])).filter(Boolean);
}
function watchSheets() {
  const want = new Map();
  for (const tr of activeTrackers()) if (tr.type === 'sheet' && tr.sheetId && tr.tab) want.set(sheetKey(tr), tr);
  for (const [k, s] of SHEETS) if (!want.has(k)) { if (s.stop) s.stop(); SHEETS.delete(k); }
  if (!mcp) return;
  for (const [k, tr] of want) {
    if (SHEETS.has(k)) continue;
    const s = { state:'loading', head:[], values:[], msg:'' }; SHEETS.set(k, s);
    s.stop = mcp.watchTool('Google Sheets', 'get_values', { spreadsheetId: tr.sheetId, range: `${tr.tab}!A1:Z3000` }, ev => {
      if (ev.type === 'data') {
        const vals = (ev.result.payload && ev.result.payload.values) || [];
        s.head = (vals[0] || []).map(h => String(h).trim().toLowerCase()); s.values = vals.slice(1).filter(r => r.length); s.state = 'ok';
      } else {
        const c = ev.error && ev.error.code; s.state = 'error';
        s.msg = c === 'needs_reauth' ? 'Reconnect Google Sheets in claude.ai Settings → Connectors.'
          : c === 'server_not_connected' ? "Google Sheets isn't connected. Check claude.ai Settings → Connectors."
          : c === 'approval_required' ? 'Reading this sheet needs your approval.'
          : c === 'not_in_manifest' ? 'Google Sheets is turned off for this page.'
          : 'The sheet could not be read right now.';
        if (['needs_reauth','server_not_connected','not_in_manifest','blocked_by_policy','approval_required'].includes(c)) s.values = [];
      }
      render();
    }, { refetchInterval: 15*60*1000 });
  }
}
async function approveSheet(key) {
  const [id, tab] = key.split('|');
  try {
    await mcp.callTool('Google Sheets', 'get_values', { spreadsheetId: id, range: `${tab}!A1:A2` });
    const s = SHEETS.get(key); if (s && s.stop) s.stop(); SHEETS.delete(key); watchSheets();
  } catch (e) { toast('Still no access to the sheet.'); }
}

/* ---------- calendar events that are not planner tasks ---------- */
// Read from Google Calendar for the days on screen, so you see your whole day in one place.
// Events linked to a task (its calId, or the lp: marker) are left out: the task already shows them.
const EV = { byDay: new Map(), range: '', at: 0, busy: false };
function evOn(d) {
  const linked = new Set([...S.tasks.values()].map(t => t.calId).filter(Boolean));
  return (EV.byDay.get(d) || []).filter(e => !linked.has(e.id) && !/lp:/.test(e.desc || ''));
}
async function loadEvents(from, to) {
  if (!mcp || !S.settings.calendar.sync) return;
  const key = from + '|' + to;
  if (EV.busy || (EV.range === key && Date.now() - EV.at < 5*60*1000)) return;
  EV.busy = true;
  try {
    const r = await mcp.callTool('Google Calendar', 'list_events', { startTime: from + 'T00:00:00', endTime: addDays(to, 1) + 'T00:00:00', orderBy: 'startTime', pageSize: 250 });
    let p = r && r.payload; if (!p || !p.events) { try { p = JSON.parse((r.content || []).map(c => c.text || '').join('')); } catch (e) { p = {}; } }
    const byDay = new Map(), add = (d, e) => { if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(e); };
    for (const e of (p.events || [])) {
      if (e.status === 'cancelled') continue;
      const base = { id: e.id, title: e.summary || '(no title)', place: e.location || '', desc: e.description || '', recurring: !!e.recurringEventId };
      if (e.start && e.start.date) { for (let d = e.start.date, n = 0; d < ((e.end && e.end.date) || addDays(d, 1)) && n < 14; d = addDays(d, 1), n++) add(d, { ...base, allDay: true }); continue; }
      const s = new Date(e.start.dateTime), en = new Date(e.end.dateTime), d = ymd(s);
      add(d, { ...base, start: s.getHours()*60 + s.getMinutes(), minutes: Math.max(15, Math.round((en - s) / 60000)) });
    }
    EV.byDay = byDay; EV.range = key; EV.at = Date.now();
  } catch (e) { /* the planner works without them */ }
  EV.busy = false; render();
}
function evMenu(id, d) {
  const e = (EV.byDay.get(d) || []).find(x => x.id === id); if (!e) return;
  sheet(`<h2>${esc(e.title)}</h2><p class="muted small">From your Google Calendar · ${e.allDay ? 'All day' : `${hm(e.start)}–${hm(e.start + e.minutes)}`}${e.place ? ' · ' + esc(e.place) : ''}</p>
    ${e.recurring ? '<p class="small">This event repeats, so change it in Google Calendar.</p><div class="row mrow"><button class="btn" data-e="close">Close</button></div>'
      : '<div class="row mrow"><button class="btn primary" data-e="task">Add as task</button><button class="btn danger" data-e="delete">Delete from calendar</button><button class="btn" data-e="close">Cancel</button></div>'}`, s => {
    s.querySelectorAll('[data-e]').forEach(b => b.onclick = async () => {
      const k = b.dataset.e;
      if (k === 'close') return closeSheet();
      if (k === 'task') { closeSheet();
        return put('tasks', 't' + Date.now().toString(36), { title: e.title, date: d, start: e.allDay ? null : e.start, minutes: e.allDay ? 60 : e.minutes, kind: 'other', n: 0, place: e.place, goalId: null, scope: null, period: null, done: false, must: false, byUser: true, calId: e.allDay ? null : e.id, created: new Date().toISOString() }, { label: 'Added as a task' }); }
      if (k === 'delete') {
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; return; }
        closeSheet();
        try { await mcp.callTool('Google Calendar', 'delete_event', { eventId: e.id, notificationLevel: 'NONE' }); EV.byDay.set(d, (EV.byDay.get(d) || []).filter(x => x.id !== e.id)); toast('Deleted from your calendar'); render(); }
        catch (err) { toast('The event was not deleted. Try again, or delete it in Google Calendar.'); }
      }
    });
  });
}

/* ---------- real times ---------- */
const nowMin = () => { const n = new Date(); return n.getHours()*60 + n.getMinutes(); };
// When you tick a task today, its end becomes now. A task with no time is placed so it ends now.
// Ticked before it started, or more than 2 hours after its planned end, the plan stays as it was.
function doneTimes(t) {
  if (t.date !== today()) return {};
  const now = Math.round(nowMin()/5)*5, len = t.minutes || 60;
  if (t.start == null) { const start = Math.max(0, now - len); return { start, minutes: Math.max(5, now - start) }; }
  if (now <= t.start || now > t.start + len + 120) return {};
  return { minutes: Math.max(5, now - t.start) };
}
// Dropping a task far from where it was makes room: later tasks it overlaps move down, and so on.
// A small nudge (same day, within an hour) keeps the overlap, so you can line things up yourself.
function makeRoom(date, id, s, e) {
  const later = [...S.tasks.entries()].filter(([k, o]) => k !== id && o.date === date && o.start != null && !o.done && o.start >= s).sort((a,b) => a[1].start - b[1].start);
  const moves = []; let cursor = e;
  for (const [k, o] of later) {
    if (o.start >= cursor) break;
    const len = o.minutes || 60; if (cursor + len > 24*60) return null;
    moves.push([k, cursor]); cursor += len;
  }
  return moves;
}

/* ---------- calendar ---------- */
const calTimers = new Map();
function calSync(id, before, after) {
  if (!mcp || !S.settings.calendar.sync) return;
  const timed = t => t && t.date && t.start != null;
  const changed = !before || !after || before.date !== after.date || before.start !== after.start || before.minutes !== after.minutes || before.title !== after.title || before.place !== after.place;
  if (!changed || (!timed(before) && !timed(after))) return;
  // Wait until you stop changing the task, so a few drags make one calendar update, not many.
  const prev = calTimers.get(id); clearTimeout(prev && prev.timer);
  calTimers.set(id, { before: (prev && prev.before) || before, timer: setTimeout(() => calFlush(id), 10000) });
}
const calBusy = new Set();
function calFlush(id) {
  const p = calTimers.get(id); if (!p) return; clearTimeout(p.timer);
  // Only one save per task at a time: a second create while the first is still running is what made duplicates.
  if (calBusy.has(id)) { p.timer = setTimeout(() => calFlush(id), 2000); return; }
  calTimers.delete(id); calBusy.add(id);
  calRun(id, p.before).finally(() => calBusy.delete(id));
}
// Leaving or hiding the page saves waiting calendar changes at once.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') for (const id of [...calTimers.keys()]) calFlush(id); else { EV.at = 0; render(); } });
async function calRun(id, before) {
  const t = S.tasks.get(id); const evId = (t && t.calId) || (before && before.calId);
  const iso = (d, m) => `${d}T${pad(Math.floor(m/60))}:${pad(m%60)}:00`;
  try {
    if (!t || !t.date || t.start == null) {
      if (evId) { await mcp.callTool('Google Calendar', 'delete_event', { eventId: evId, notificationLevel:'NONE' }); if (t) put('tasks', id, { ...t, calId:null }, { undo:false }); }
    } else {
      const body = { summary: t.title, startTime: iso(t.date, t.start), endTime: iso(t.date, t.start + (t.minutes||60)), location: t.place || '', overrideReminders: [{ method:'popup', minutes:10 }] };
      // The task marker goes in only when the app creates the event, so notes already in an event are kept.
      if (evId) await mcp.callTool('Google Calendar', 'update_event', { eventId: evId, ...body, notificationLevel:'NONE' });
      else {
        const r = await mcp.callTool('Google Calendar', 'create_event', { ...body, description: `Life planner task (lp:${id})` });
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

/* ---------- areas, trackers, scorecard, warnings ---------- */
const areaOf = id => (S.settings.areas || []).find(a => a.id === id);
const activeAreas = () => (S.settings.areas || []).filter(a => !a.archived).sort((a,b) => (a.order||0) - (b.order||0));
const activeTrackers = () => (S.settings.trackers || []).filter(t => { const a = areaOf(t.areaId); return !a || !a.archived; });
const trackerById = id => (S.settings.trackers || []).find(t => t.id === id);
const kindsList = () => S.settings.kinds && S.settings.kinds.length ? S.settings.kinds : DEF.kinds;
const kindOf = k => kindsList().find(x => x.id === (k || 'work'));
const isWork = k => !!(kindOf(k) || {}).work;
const isCarry = k => { const x = kindOf(k); return !!x && (x.carry ?? x.work ?? false); };
const datesIn = (from, to) => { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; };
function matchTask(tr, t) {
  if (tr.kinds && tr.kinds.length && !tr.kinds.includes(t.kind || 'work')) return false;
  if (tr.place && !String(t.place || '').toLowerCase().includes(String(tr.place).toLowerCase())) return false;
  if (tr.words) { const ws = String(tr.words).split(',').map(w => w.trim().toLowerCase()).filter(Boolean); if (ws.length && !ws.some(w => String(t.title).toLowerCase().includes(w))) return false; }
  return true;
}
function trackerValue(tr, from, to) {
  const ds = datesIn(from, to);
  switch (tr.type) {
    case 'habit': return tr.from === 'wake'
      ? ds.filter(d => { const v = dayDoc(d).wake; return v && toMin(v) <= toMin(tr.by || '07:30'); }).length
      : ds.filter(d => (dayDoc(d).habits || {})[tr.id]).length;
    case 'taskcount': {
      const ts = ds.flatMap(tasksOn).filter(t => (tr.planned || t.done) && matchTask(tr, t));
      return tr.count === 'days' ? new Set(ts.map(t => t.date)).size : tr.count === 'n' ? ts.reduce((a,t) => a + (t.n || 1), 0) : ts.length;
    }
    case 'hours': {
      const m = ds.flatMap(tasksOn).filter(t => (tr.planned || t.done) && matchTask(tr, t)).reduce((a,t) => a + (t.minutes || 0), 0)
        + (tr.logs ? ds.reduce((a,d) => a + (dayDoc(d).hobby || []).reduce((b,h) => b + (h.m || 0), 0), 0) : 0);
      return round1(m / 60);
    }
    case 'sheet': { const r = sheetDates(tr); return r ? r.filter(d => d >= from && d <= to).length : null; }
    case 'number': { const v = ds.map(d => dayDoc(d)[tr.key]).filter(x => typeof x === 'number'); return v.length ? round1(v.reduce((a,b) => a + b, 0) / v.length) : null; }
    case 'progress': return Number(tr.value) || 0;
    default: return null;
  }
}
const workMin = ts => ts.filter(t => isWork(t.kind)).reduce((a,t) => a + (t.minutes || 0), 0);
const unitOf = tr => tr.unit ? (tr.unit === 'h' ? ' h' : ' ' + tr.unit) : '';
function scorecard(w) {
  return activeTrackers().filter(t => t.score && t.type !== 'progress').map(tr => [tr.name, trackerValue(tr, w, addDays(w,6)), tr.target, unitOf(tr), tr.dir || 'min', tr.red]);
}
function bars(rows) {
  return rows.map(([n, v, max, u = '', kind = 'min', red]) => {
    const has = typeof v === 'number', hasMax = typeof max === 'number' && max > 0;
    const p = has && hasMax ? Math.min(100, Math.round(v / max * 100)) : 0;
    const over = has && hasMax && kind === 'max' && v > max, low = has && red && kind === 'min' && p < 60;
    return `<div class="bar${over?' over':''}${low?' low':''}"><span>${esc(n)}</span><em>${has ? esc(v) : '—'}${hasMax ? ' / ' + esc(max) : ''}${esc(u)}</em><div class="tr"><i style="width:${p}%"></i></div></div>`;
  }).join('');
}
const fill = (msg, w) => String(msg || '').replace(/\{limit\}/g, w.limit ?? '').replace(/\{after\}/g, w.after ?? '').replace(/\{days\}/g, w.days ?? '');
function warnings(d) {
  const out = [], w = monday(d), wd = weekDates(w);
  for (const x of (S.settings.warnings || [])) {
    if (!x.on) continue;
    if (x.type === 'dayHours') { const m = workMin(tasksOn(d)); if (m > (x.limit || 0) * 60) out.push([`${round1(m/60)} h of work planned today`, fill(x.message, x)]); }
    if (x.type === 'weekHours') { const m = workMin(wd.flatMap(tasksOn)); if (m > (x.limit || 0) * 60) out.push([`${round1(m/60)} h planned this week`, fill(x.message, x)]); }
    if (x.type === 'weekend') { if (workMin(tasksOn(wd[5])) && workMin(tasksOn(wd[6]))) out.push(['Work on both weekend days', fill(x.message, x)]); }
    if (x.type === 'over') { const tr = trackerById(x.trackerId); const v = tr ? trackerValue(tr, wd[0], wd[6]) : null; if (typeof v === 'number' && v > x.limit) out.push([`${v} ${tr.name.toLowerCase()} this week`, fill(x.message, x)]); }
    if (x.type === 'late') {
      const n = x.days || 2, ws = [...Array(n)].map((_,i) => dayDoc(addDays(d, -(i+1))).wake).filter(Boolean);
      if (ws.length === n && ws.every(v => toMin(v) > toMin(x.after || '09:00'))) out.push([`${n} days in a row up after ${x.after}`, fill(x.message, x)]);
    }
  }
  return out;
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
function poolsHtml(d) {
  const W = S.week, M = monthOf(S.day), Y = yearOf(S.day);
  const sec = (label, scope, period) => `<h3>${label}</h3><ul class="list dropzone" data-drop="pool" data-scope="${scope}" data-period="${period}">${pool(scope, period).map(t => itemHtml(t)).join('') || '<li class="muted small">Drop tasks here</li>'}</ul>
    <button class="add" data-act="add" data-scope="${scope}" data-period="${period}">+ Add</button>`;
  return `<h2>To plan <span>drag onto a day</span></h2>${d ? leftHtml(d) : ''}${sec('This week','week',W)}${sec('This month','month',M)}${sec('This year','year',Y)}`;
}

/* ---------- views ---------- */
function leftHtml(d) {
  if (d < today()) return '';
  const list = leftovers(); if (!list.length) return '';
  return `<div class="left"><h3>Not done yet (${list.length})</h3><ul class="list">${(S.leftAll ? list : list.slice(0, 3)).map(t => `<li class="item" data-drag="${esc(t.id)}" data-task="${esc(t.id)}">
    <button class="ck" data-act="toggle" data-id="${esc(t.id)}" aria-label="Done: ${esc(t.title)}"><i></i></button>
    <span class="tx">${esc(t.title)}<small>${DOW[(parse(t.date).getDay()+6)%7]} ${parse(t.date).getDate()}</small></span>
    <button class="more" data-act="menu" data-id="${esc(t.id)}" aria-label="Move or change ${esc(t.title)}">⋯</button></li>`).join('')}</ul><p class="muted small">Drag onto a day, or tap ⋯ to move.</p>${list.length > 3 ? `<button class="add" data-act="leftall">${S.leftAll ? 'Show fewer' : `Show all ${list.length}`}</button>` : ''}</div>`;
}
// Journal tab: one box for the chosen day (today unless you tap an earlier entry), then every entry, newest first, by month.
// The evening, Sunday and monthly check-ins write here too (days/{date}.journal).
const dayName = d => `${DOW[(parse(d).getDay()+6)%7]} ${shortDate(d)}`;
function viewJournal() {
  const t0 = today(), d = S.jday || t0, v = dayDoc(d).journal || '';
  const all = [...S.days.entries()].filter(([x, doc]) => doc.journal && x !== d).sort((p, q) => p[0] < q[0] ? 1 : -1);
  let month = '', list = '';
  for (const [x, doc] of all) {
    const m = parse(x).toLocaleDateString('en-GB', { month:'long', year:'numeric' });
    if (m !== month) { list += `<h3>${m}</h3>`; month = m; }
    list += `<article class="jentry"><button class="jdate" data-act="jday" data-day="${x}">${x === t0 ? 'Today' : dayName(x)}</button><p>${esc(doc.journal)}</p></article>`;
  }
  return `<div class="stack jcol"><section class="card"><h2>${d === t0 ? 'Today' : dayName(d)} <span>${d === t0 ? dayName(d) : 'editing an earlier day'}</span></h2>
    <label class="small muted" for="journal">A few lines about the day</label><textarea id="journal" data-journal="${d}" placeholder="What happened, how it felt, what to change">${esc(v)}</textarea>
    ${d !== t0 ? '<button class="btn" data-act="jday" data-day="">Back to today</button>' : ''}</section>
    <section class="card"><h2>Earlier entries <span>${all.length}</span></h2>${list || '<p class="muted small">No entries yet. Your evening check-in writes here too.</p>'}</section></div>`;
}
const H_PX = 58;
// Tasks whose times overlap share the width, side by side, so none is hidden under another.
// Returns id -> {col, n}: the task's column and how many columns its group has.
function overlapLanes(timed) {
  const out = new Map(), end = t => t.start + (t.minutes || 60);
  const sorted = [...timed].sort((a, b) => a.start - b.start || end(b) - end(a));
  let group = [], cols = [], groupEnd = -1;
  const close = () => { for (const g of group) out.set(g.t.id, { col: g.col, n: cols.length }); group = []; cols = []; };
  for (const t of sorted) {
    if (group.length && t.start >= groupEnd) close();
    let col = cols.findIndex(e => e <= t.start);
    if (col < 0) { col = cols.length; cols.push(0); }
    cols[col] = end(t); group.push({ t, col }); groupEnd = Math.max(groupEnd, end(t));
  }
  close();
  return out;
}
const isNew = () => !activeAreas().length && !goalsList().length && !S.tasks.size && !S.skipWelcome;
function welcomeHtml() {
  return `<section class="card welcome"><h2>Welcome to your planner</h2>
    <p>Plan your day, week, month and year in one place. Start with a short chat, and Claude builds the first version for you.</p>
    <ol class="steps"><li><b>Answer a few questions.</b> About 5 minutes: your goals, the parts of life you want to track, your routine.</li>
      <li><b>Check the suggestion.</b> Nothing is saved until you press Accept. You can change everything later.</li>
      <li><b>Plan your first day.</b> Add tasks and drag them onto the timeline.</li></ol>
    <div class="row">${ai ? '<button class="btn primary big" data-act="areaclaude" data-id="setup">Set up with Claude</button>' : ''}<button class="btn" data-act="skipwelcome">${ai ? "I'll set it up myself" : 'Start with an empty planner'}</button></div></section>`;
}
function viewToday() {
  if (isNew()) return welcomeHtml();
  const d = S.day, ts = tasksOn(d), timed = ts.filter(t => t.start != null), any = ts.filter(t => t.start == null);
  const must = ts.find(t => t.must);
  loadEvents(d, d);
  const evs = evOn(d), evTimed = evs.filter(e => !e.allDay), evAll = evs.filter(e => e.allDay);
  let h0 = 7, h1 = 18;
  for (const t of [...timed, ...evTimed]) { h0 = Math.min(h0, Math.floor(t.start/60)); h1 = Math.max(h1, Math.ceil((t.start + (t.minutes||60))/60)); }
  const firstOpen = timed.find(t => !t.done && !t.must);
  let tl = '';
  for (let x = h0; x <= h1; x++) tl += `<div class="hr" style="top:${(x-h0)*H_PX}px"><b>${x}:00</b></div>`;
  const lane = overlapLanes([...timed, ...evTimed.map(e => ({ ...e, id: 'ev:' + e.id }))]);
  for (const e of evTimed) {
    const top = (e.start - h0*60)/60*H_PX, hgt = Math.max(30, e.minutes/60*H_PX - 4), short = hgt < 44;
    const L = lane.get('ev:' + e.id), side = L.n > 1 ? `left:calc(${L.col} * (100% + 4px) / ${L.n});width:calc((100% - ${(L.n-1)*4}px) / ${L.n});right:auto;` : '';
    tl += `<div class="t ev${short?' short':''}" style="top:${top+2}px;height:${hgt}px;${side}" title="From your Google Calendar">
      <strong>${esc(e.title)}${short ? ` <small>${hm(e.start)}</small>` : ''}</strong>${!short ? `<small>Calendar · ${hm(e.start)}–${hm(e.start + e.minutes)}${e.place ? ' · ' + esc(e.place) : ''}</small>` : ''}
      <button class="more" data-act="evmenu" data-id="${esc(e.id)}" data-date="${d}" aria-label="Options for calendar event ${esc(e.title)}">⋯</button></div>`;
  }
  for (const t of timed) {
    const top = (t.start - h0*60)/60*H_PX, hgt = Math.max(30, (t.minutes||60)/60*H_PX - 4), short = hgt < 44;
    const L = lane.get(t.id), side = L.n > 1 ? `left:calc(${L.col} * (100% + 4px) / ${L.n});width:calc((100% - ${(L.n-1)*4}px) / ${L.n});right:auto;` : '';
    tl += `<div class="t${short?' short':''}${t.must?' must':''}${t.done?' done':''}${L.n > 1 ? ' ov' : ''}${firstOpen && t.id===firstOpen.id?' next':''}" data-drag="${esc(t.id)}" data-task="${esc(t.id)}" style="top:${top+2}px;height:${hgt}px;${side}"${L.n > 1 ? ' title="Overlaps another task"' : ''}>
      <button class="ck" data-act="toggle" data-id="${esc(t.id)}" aria-label="Done: ${esc(t.title)}"><i></i></button>
      <strong>${esc(t.title)}${short ? ` <small>${hm(t.start)}</small>` : ''}</strong>${!short ? `<small>${L.n > 1 ? '<em>Overlaps</em> · ' : ''}${hm(t.start)}–${hm(t.start+(t.minutes||60))}${t.place?' · '+esc(t.place):''}</small>` : ''}
      <button class="more" data-act="menu" data-id="${esc(t.id)}" aria-label="Options for ${esc(t.title)}">⋯</button>
      ${hgt >= 40 ? '<span class="rs" aria-hidden="true"></span>' : ''}</div>`;
  }
  if (d === today()) { const n = new Date(), nm = n.getHours()*60 + n.getMinutes(); if (nm >= h0*60 && nm <= h1*60) tl += `<div class="now" style="top:${(nm-h0*60)/60*H_PX}px"></div>`; }
  const done = ts.filter(t => t.done).length;
  return `<div class="grid3">
    <aside class="card pool hide-focus">${poolsHtml(d)}</aside>
    <div class="stack"><section class="card">
      <h2>${d === today() ? 'Today' : d === addDays(today(),1) ? 'Tomorrow' : shortDate(d)} <span>${done} of ${ts.length} done · ${round1(workMin(ts)/60)} h work</span></h2>
      ${must ? `<div class="mustline">★ Must happen: <span>${esc(must.title)}</span></div>` : `<div class="muted small" style="margin-bottom:12px">Tip: mark one task as "must happen" in its ⋯ menu.</div>`}
      ${evAll.length ? `<div class="evall">${evAll.map(e => `<button class="evchip" data-act="evmenu" data-id="${esc(e.id)}" data-date="${d}">All day: ${esc(e.title)}</button>`).join('')}</div>` : ''}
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
  loadEvents(wd[0], wd[6]);
  const cols = wd.map((d,i) => {
    const ts = tasksOn(d), evs = evOn(d);
    return `<div class="wday${d===t0?' today':''}${i>4?' weekend':''}">
      <h3><button class="linkday" data-act="openday" data-date="${d}" style="min-height:32px;padding:0;font-weight:600">${DOW[i]} ${parse(d).getDate()}</button><span>${round1(workMin(ts)/60)} h</span></h3>
      <ul class="list dropzone" data-drop="day" data-date="${d}">${ts.map(t => itemHtml(t)).join('')}${evs.map(e => `<li class="item ev"><span class="tx">${esc(e.title)}<small>Calendar · ${e.allDay ? 'all day' : hm(e.start)}</small></span><button class="more" data-act="evmenu" data-id="${esc(e.id)}" data-date="${d}" aria-label="Options for calendar event ${esc(e.title)}">⋯</button></li>`).join('')}</ul>
      <button class="add" data-act="add" data-date="${d}" aria-label="Add task on ${DOW[i]}">+</button></div>`;
  }).join('');
  const logs = activeTrackers().some(t => t.logs);
  return `<div class="row" style="margin-bottom:12px"><button class="btn" data-act="wprev" aria-label="Previous week">‹</button><strong>${shortDate(w)} – ${shortDate(wd[6])}</strong><button class="btn" data-act="wnext" aria-label="Next week">›</button><button class="btn" data-act="wnow">This week</button></div>
    <div class="week">${cols}</div>
    <div class="grid2" style="margin-top:16px">
      <section class="card"><h2>This week's list <span>drag onto a day</span></h2><ul class="list dropzone" data-drop="pool" data-scope="week" data-period="${w}">${pool('week', w).map(t => itemHtml(t)).join('') || '<li class="muted small">Drop tasks here</li>'}</ul><button class="add" data-act="add" data-scope="week" data-period="${w}">+ Add</button></section>
      <div class="stack">${alertsHtml(today() >= wd[0] && today() <= wd[6] ? today() : wd[0])}
        <section class="card"><h2>Scorecard</h2>${bars(scorecard(w)) || '<p class="muted small">Add trackers to your scorecard in Settings → Areas.</p>'}${logs ? '<button class="btn" data-act="hobby">+ Log time</button>' : ''}</section></div>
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
  const goals = [...gs].sort((a,b) => (a.done - b.done) || (a.due > b.due ? 1 : -1)).map(g => `<div class="goal${g.done?' done':''}${!g.done && g.due < t0 ? ' late':''}" data-goal="${esc(g.id)}">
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
    return `<div class="${m===monthOf(t0)?'cur':''}" data-act="openmonth" data-month="${m}" role="button" tabindex="0" aria-label="${n}: ${done} of ${list.length} milestones"><em>${list.length ? `${done}/${list.length}` : ''}</em><span class="b" style="height:${h}px"><i style="height:${list.length?Math.round(done/list.length*100):0}%"></i></span>${n}</div>`;
  }).join('');
  const prios = gs.map(g => { const p = goalProgress(g); const kids = childGoals(g.id).sort((a,b) => a.due > b.due ? 1 : -1); const next = kids.find(k => !k.done);
    return `<div style="margin-bottom:6px">${bars([[g.title, p.v, p.max, p.u]])}<div class="row small muted" style="margin-top:-8px">${next ? 'Next: ' + esc(next.title) + ' · ' + shortDate(next.due) : 'All milestones done'}<button class="more" data-act="gmenu" data-id="${esc(g.id)}" aria-label="Options for ${esc(g.title)}">⋯</button></div></div>`; }).join('');
  return `<div class="grid2"><div class="stack">
      <section class="card"><h2>${y} priorities</h2>${prios || '<p class="muted small">No priorities yet.</p>'}<button class="add" data-act="yadd" data-year="${y}">+ Add priority</button></section>
      <section class="card"><h2>Milestones by month <span>tap a month</span></h2><div class="strip">${strip}</div><p class="muted small"><span class="key done"></span>done <span class="key"></span>still to do</p></section>
    </div><div class="stack">
      ${progressCard()}
      <section class="card"><h2>This year's list</h2><ul class="list dropzone" data-drop="pool" data-scope="year" data-period="${y}">${pool('year', y).map(t => itemHtml(t)).join('') || '<li class="muted small">Nothing waiting</li>'}</ul><button class="add" data-act="add" data-scope="year" data-period="${y}">+ Add</button></section>
    </div></div>`;
}

function progressCard() {
  const linked = new Set(goalsList().filter(g => g.level === 'year' && g.metric).map(g => g.metric === 'credits' ? 't-credits' : g.metric));
  const ps = activeTrackers().filter(t => t.type === 'progress' && !linked.has(t.id));
  return ps.length ? `<section class="card"><h2>Progress</h2>${bars(ps.map(t => [t.name, Number(t.value) || 0, Number(t.total) || 0, unitOf(t)]))}</section>` : '';
}
function weekHistory(tr, w, n = 4) {
  const vals = [...Array(n)].map((_,i) => { const s = addDays(w, -7*(n-i)); return [s, trackerValue(tr, s, addDays(s, 6))]; });
  const max = Math.max(Number(tr.target) || 0, ...vals.map(([,v]) => Number(v) || 0), 1);
  return `<div class="hist" role="img" aria-label="Last ${n} weeks: ${vals.map(([s,v]) => `${shortDate(s)} ${v ?? 'no data'}`).join(', ')}">${vals.map(([s,v]) => `<div><em>${v ?? '–'}</em><span class="${v == null ? 'none' : ''}" style="height:${Math.round((Number(v) || 0)/max*40) + 2}px"></span><small>${shortDate(s)}</small></div>`).join('')}</div>`;
}
function trackerCard(tr, d, w) {
  const dd = dayDoc(d), wd = weekDates(w), isToday = d === today();
  if (tr.type === 'number') {
    const avg = trackerValue(tr, w, addDays(w, 6)), v = dd[tr.key];
    return { main:true, html:`<section class="card"><h2>${esc(tr.name)} <span>weekly average${tr.goal != null && tr.goal !== '' ? ' · goal ' + esc(tr.goal) + esc(unitOf(tr)) : ''}</span></h2>
      ${tr.chart ? `<svg class="chart" data-chart="${esc(tr.id)}" role="img" aria-label="${esc(tr.name)}: weekly average against target"></svg>` : ''}
      ${tr.note ? `<p class="muted small">${esc(tr.note)}</p>` : ''}
      <div class="quick"><label for="n-${esc(tr.id)}">${isToday ? esc(tr.name) + ' today' : esc(tr.name) + ' on ' + shortDate(d)}</label><input id="n-${esc(tr.id)}" data-trk-num="${esc(tr.id)}" inputmode="decimal" placeholder="${esc(tr.unit || '')}" value="${esc(v ?? '')}">${avg != null ? `<span>This week: <strong>${avg}${esc(unitOf(tr))}</strong></span>` : ''}</div></section>` };
  }
  if (tr.type === 'note') {
    const last = [...Array(7)].map((_,i) => addDays(d, -i)).map(x => [x, dayDoc(x)]).filter(([,v]) => v[tr.key] || (tr.extra && (v.well || v.change)));
    return { main:true, html:`<section class="card"><h2>${esc(tr.name)} ${tr.note ? `<span>${esc(tr.note)}</span>` : ''}</h2>
      <label class="small muted" for="o-${esc(tr.id)}">Note for ${shortDate(d)}</label><textarea id="o-${esc(tr.id)}" data-trk-note="${esc(tr.id)}" placeholder="A few words">${esc(dd[tr.key] || '')}</textarea>
      <div class="food" style="margin-top:12px">${last.map(([x,v]) => `<div><b>${shortDate(x)}</b>${esc(v[tr.key] || '')}${tr.extra && v.well ? `<br><span class="muted">Went well: ${esc(v.well)}</span>` : ''}${tr.extra && v.change ? `<br><span class="muted">Small change: ${esc(v.change)}</span>` : ''}</div>`).join('') || '<p class="muted small">No notes this week yet.</p>'}</div></section>` };
  }
  if (tr.type === 'habit') {
    const dots = wd.map((x,i) => {
      const on = tr.from === 'wake' ? (dayDoc(x).wake && toMin(dayDoc(x).wake) <= toMin(tr.by || '07:30')) : !!(dayDoc(x).habits || {})[tr.id];
      const label = tr.from === 'wake' ? (dayDoc(x).wake || DOW[i][0]) : DOW[i][0];
      return tr.from === 'wake' ? `<span class="${on?'on':''}" title="${DOW[i]}">${esc(label.length > 2 ? label : DOW[i][0])}</span>`
        : `<button class="${on?'on':''}" data-act="habit" data-id="${esc(tr.id)}" data-date="${x}" aria-pressed="${on}" aria-label="${esc(tr.name)} on ${DOW[i]}">${DOW[i][0]}</button>`;
    }).join('');
    return { main:false, html:`<section class="card"><h2>${esc(tr.name)} <span>this week</span></h2>${bars([[ 'Days', trackerValue(tr, w, addDays(w,6)), tr.target, '', tr.dir || 'min', tr.red ]])}<div class="dots">${dots}</div>${tr.from === 'wake' ? '<p class="muted small">From your "I\'m up" button.</p>' : '<p class="muted small">Tap a day to tick it.</p>'}</section>` };
  }
  if (tr.type === 'progress') {
    return { main:false, html:`<section class="card"><h2>${esc(tr.name)}</h2>${bars([[tr.name, Number(tr.value) || 0, Number(tr.total) || 0, unitOf(tr)]])}
      <div class="row"><label class="small muted">Done <input type="number" style="width:100px" data-trk-prog="${esc(tr.id)}" data-f="value" value="${esc(tr.value ?? 0)}"></label><label class="small muted">Total <input type="number" style="width:100px" data-trk-prog="${esc(tr.id)}" data-f="total" value="${esc(tr.total ?? 0)}"></label></div></section>` };
  }
  const v = trackerValue(tr, w, addDays(w, 6));
  let extra = '';
  if (tr.type === 'sheet') {
    const s = sheetState(tr);
    extra = s.state === 'error' ? `<p class="small">${esc(s.msg)}</p><button class="btn" data-act="approvesheet" data-key="${esc(sheetKey(tr))}">Allow reading the sheet</button>`
      : s.state === 'ok' && v == null ? `<p class="small">The sheet has no column called "${esc(tr.dateCol)}".</p>`
      : s.state === 'loading' ? '<p class="muted small">Reading the sheet…</p>' : !tr.sheetId ? '<p class="muted small">Add the sheet link in Settings → Areas.</p>' : '';
  }
  return { main:false, html:`<section class="card"><h2>${esc(tr.name)} <span>this week</span></h2>${bars([[ 'This week', v, tr.target, unitOf(tr), tr.dir || 'min', tr.red ]])}${extra}<h3>Last 4 weeks</h3>${weekHistory(tr, w)}${tr.logs ? '<button class="btn" data-act="hobby">+ Log time</button>' : ''}</section>` };
}
function viewArea(aid) {
  const a = areaOf(aid); if (!a) return '<p class="muted">This area no longer exists.</p>';
  const d = S.day, w = monday(d), cards = activeTrackers().filter(t => t.areaId === aid).map(tr => trackerCard(tr, d, w));
  const main = cards.filter(c => c.main).map(c => c.html).join(''), side = cards.filter(c => !c.main).map(c => c.html).join('');
  if (!cards.length) return `<section class="card"><h2>${esc(a.name)}</h2><p class="muted">No trackers yet.</p><button class="btn" data-act="trkadd" data-area="${esc(a.id)}">+ Add tracker</button></section>`;
  return `<div class="grid2"><div class="stack">${main || side}</div><div class="stack">${main ? side : ''}</div></div>`;
}
function drawCharts() {
  document.querySelectorAll('svg[data-chart]').forEach(svg => {
    const tr = trackerById(svg.dataset.chart); if (!tr) return;
    const W = svg.clientWidth || 600, H = 240, P = { l:36, r:12, t:12, b:26 };
    const pts = [...S.days.entries()].filter(([,v]) => typeof v[tr.key] === 'number').map(([d,v]) => [d, v[tr.key]]).sort();
    const weeks = new Map(); for (const [d,k] of pts) { const m = monday(d); if (!weeks.has(m)) weeks.set(m, []); weeks.get(m).push(k); }
    const avg = [...weeks.entries()].map(([m,a]) => [addDays(m,6), round1(a.reduce((x,y) => x+y, 0) / a.length)]).sort();
    const from = addDays(today(), -84), to = addDays(today(), 21);
    const tp = (tr.targets || []).slice().sort().filter(([d]) => d >= from && d <= to);
    const all = [...pts.filter(([d]) => d >= from), ...tp, ...avg.filter(([d]) => d >= from)];
    if (!all.length) { svg.setAttribute('viewBox', `0 0 ${W} 60`); svg.innerHTML = `<text x="0" y="30" fill="currentColor" font-size="14">No entries yet.</text>`; return; }
    const ds = all.map(([d]) => parse(d).getTime()), ks = all.map(([,k]) => k);
    const x0 = Math.min(...ds), x1 = Math.max(...ds, x0 + 864e5), k0 = Math.floor(Math.min(...ks)) - 0.5, k1 = Math.ceil(Math.max(...ks)) + 0.5;
    const X = d => P.l + (parse(d).getTime() - x0) / (x1 - x0) * (W - P.l - P.r), Y = k => P.t + (k1 - k) / (k1 - k0) * (H - P.t - P.b);
    const css = getComputedStyle(document.documentElement), line = css.getPropertyValue('--line'), muted = css.getPropertyValue('--muted'), acc = css.getPropertyValue('--accent-ink');
    let g = ''; const step = Math.max(1, Math.round((k1 - k0) / 4));
    for (let k = Math.ceil(k0); k <= k1; k += step) g += `<line x1="${P.l}" x2="${W-P.r}" y1="${Y(k)}" y2="${Y(k)}" stroke="${line}"/><text x="4" y="${Y(k)+4}" font-size="11" fill="${muted}">${k}</text>`;
    if (tp.length > 1) g += `<polyline fill="none" stroke="${muted}" stroke-dasharray="5 4" stroke-width="1.5" points="${tp.map(([d,k]) => `${X(d)},${Y(k)}`).join(' ')}"/>`;
    for (const [d,k] of pts.filter(([d]) => d >= from)) g += `<circle cx="${X(d)}" cy="${Y(k)}" r="2.5" fill="${muted}" opacity=".45"/>`;
    const av = avg.filter(([d]) => d >= from);
    if (av.length) g += `<polyline fill="none" stroke="${acc}" stroke-width="2.5" points="${av.map(([d,k]) => `${X(d)},${Y(k)}`).join(' ')}"/>` + av.map(([d,k]) => `<circle cx="${X(d)}" cy="${Y(k)}" r="4" fill="${acc}"><title>${shortDate(d)}: ${k}</title></circle>`).join('');
    const lab = [x0, (x0+x1)/2, x1].map(t => { const d = ymd(new Date(t)); return `<text x="${Math.min(W-40, Math.max(P.l, X(d)-16))}" y="${H-6}" font-size="11" fill="${muted}">${shortDate(d)}</text>`; }).join('');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = g + lab + `<text x="${W-P.r}" y="14" text-anchor="end" font-size="11" fill="${muted}">— average${tp.length > 1 ? ' · - - target' : ''}</text>`;
  });
}
new ResizeObserver(() => drawCharts()).observe(document.body);

function viewSettingsSimple() {
  const st = S.settings, th = st.theme;
  const live = (st.areas || []).filter(a => !a.archived).sort((a,b) => (a.order||0) - (b.order||0));
  const rows = live.map(a => { const trs = (st.trackers || []).filter(t => t.areaId === a.id);
    return `<div class="arearow"><span class="tx"><b>${esc(a.name)}</b><small>${trs.length ? esc(trs.map(t => t.name).join(', ')) : 'Nothing tracked yet'}</small></span>
      <label class="toggle small"><input type="checkbox" data-area-tab="${esc(a.id)}" ${a.tab ? 'checked' : ''}>Own tab</label>
      ${ai ? `<button class="btn mini" data-act="areaclaude" data-id="${esc(a.id)}">Adjust with Claude</button>` : ''}</div>`; }).join('');
  return `<div class="grid2"><div class="stack">
    <section class="card"><h2>Your areas <span>the parts of life you track</span></h2>
      ${live.filter(a => a.tab).length > 4 ? '<p class="info small">Only 4 areas fit as tabs. The others are in the Areas tab.</p>' : ''}
      ${rows || '<p class="muted small">No areas yet. Add one to start tracking.</p>'}
      <div class="row" style="margin-top:12px">${ai ? '<button class="btn primary" data-act="areaclaude">Add an area with Claude</button>' : ''}<button class="btn" data-act="areaadd">+ Add area myself</button></div></section>
    <section class="card"><h2>My plan</h2><label class="small muted" for="vision">One-line vision</label><input id="vision" style="width:100%" value="${esc(st.vision)}" placeholder="Who you are becoming"></section>
    <button class="btn advbtn" data-act="advanced">Advanced settings <small>trackers, warnings, task types, backup</small></button>
  </div><div class="stack">
    <section class="card"><h2>Colors</h2>
      <div class="sw">${PRESETS.map(([n,c]) => `<button class="c" data-act="accent" data-c="${c}" style="background:${c}" aria-label="${n}" title="${n}" aria-pressed="${c.toLowerCase()===th.accent.toLowerCase()}"></button>`).join('')}
        <label class="row small muted">Your own color <input type="color" id="custom" value="${esc(th.accent.toLowerCase())}"></label></div>
      <div class="row" style="margin-top:12px"><span class="seg">${['light','dark','auto'].map(m => `<button data-act="mode" data-m="${m}" aria-pressed="${th.mode===m}">${m[0].toUpperCase()+m.slice(1)}</button>`).join('')}</span>
        <span class="seg">${['normal','large'].map(m => `<button data-act="size" data-s="${m}" aria-pressed="${(th.size||'normal')===m}">${m==='normal'?'Normal text':'Large text'}</button>`).join('')}</span></div></section>
    <section class="card"><h2>Calendar</h2><label class="toggle"><input type="checkbox" id="calSync" ${st.calendar.sync?'checked':''}>Use Google Calendar</label><p class="muted small">${esc(S.cal.msg || 'Timed tasks are copied to your calendar, and when you move one, its event moves too. Your other calendar events show with a dashed border on Today and Week.')}</p></section>
    <section class="card"><h2>Feedback</h2><p class="muted small">Something annoying? Write it down. It's read at the monthly review.</p><textarea id="fb" placeholder="What should work better?"></textarea><button class="btn" data-act="feedback" style="margin-top:8px">Save feedback</button></section>
  </div></div>`;
}
function viewSettings() {
  if (!S.adv) return viewSettingsSimple();
  const st = S.settings, th = st.theme;
  const typeName = t => (TRACKER_TYPES.find(x => x[0] === t) || ['', t])[1];
  const trRow = tr => `<div class="goal"><span class="tx">${esc(tr.name)}<small>${esc(typeName(tr.type))}${tr.target != null && tr.target !== '' ? ` · ${tr.dir === 'max' ? 'at most' : 'at least'} ${esc(tr.target)}${esc(unitOf(tr))} a week` : ''}${tr.score ? ' · on scorecard' : ''}</small></span>
    <button class="btn mini" data-act="trkedit" data-id="${esc(tr.id)}">Edit</button><button class="more" data-act="trkdel" data-id="${esc(tr.id)}" aria-label="Delete ${esc(tr.name)}">✕</button></div>`;
  const areas = (st.areas || []).slice().sort((a,b) => (!!a.archived - !!b.archived) || (a.order||0) - (b.order||0)).map(a => `<div class="area${a.archived ? ' archived' : ''}">
      <div class="row"><input data-area-name="${esc(a.id)}" value="${esc(a.name)}" aria-label="Area name" style="flex:1;min-width:140px">
        <label class="toggle small"><input type="checkbox" data-area-tab="${esc(a.id)}" ${a.tab ? 'checked' : ''}>Own tab</label>
        <button class="btn mini" data-act="areaclaude" data-id="${esc(a.id)}" ${ai ? '' : 'hidden'}>Adjust with Claude</button>
        <button class="btn mini" data-act="areaarchive" data-id="${esc(a.id)}">${a.archived ? 'Restore' : 'Archive'}</button>
        <button class="more" data-act="areadel" data-id="${esc(a.id)}" aria-label="Delete area ${esc(a.name)}">✕</button></div>
      ${a.archived ? '<p class="muted small">Archived: hidden everywhere, history kept.</p>' : (st.trackers || []).filter(t => t.areaId === a.id).map(trRow).join('') + `<button class="add" data-act="trkadd" data-area="${esc(a.id)}">+ Add tracker</button>`}</div>`).join('');
  const loose = (st.trackers || []).filter(t => !areaOf(t.areaId));
  const warnRow = w => { const tr = w.type === 'over' ? trackerById(w.trackerId) : null; const name = (WARN_TYPES.find(x => x[0] === w.type) || ['', w.type])[1];
    return `<div class="area"><div class="row"><label class="toggle"><input type="checkbox" data-warn="${esc(w.id)}" data-f="on" ${w.on ? 'checked' : ''}>${esc(tr ? tr.name + ' over its limit' : name)}</label><button class="more" data-act="warndel" data-id="${esc(w.id)}" aria-label="Delete warning">✕</button></div>
      <div class="form">${['dayHours','weekHours','over'].includes(w.type) ? `<label>Limit${w.type === 'over' ? '' : ' (hours)'}<input type="number" step="0.5" data-warn="${esc(w.id)}" data-f="limit" value="${esc(w.limit ?? '')}"></label>` : ''}
      ${w.type === 'late' ? `<label>Up after<input type="time" data-warn="${esc(w.id)}" data-f="after" value="${esc(w.after || '09:00')}"></label><label>Days in a row<input type="number" min="1" data-warn="${esc(w.id)}" data-f="days" value="${esc(w.days || 2)}"></label>` : ''}
      <label class="wide">Message<input data-warn="${esc(w.id)}" data-f="message" value="${esc(w.message || '')}" placeholder="What should you do then?"></label></div></div>`; };
  const kinds = kindsList().map((k,i) => `<div class="row"><input data-kind="${i}" data-f="label" value="${esc(k.label)}" aria-label="Task type name" style="flex:1"><label class="toggle small"><input type="checkbox" data-kind="${i}" data-f="work" ${k.work ? 'checked' : ''}>Counts as work</label><label class="toggle small"><input type="checkbox" data-kind="${i}" data-f="carry" ${(k.carry ?? k.work) ? 'checked' : ''}>Show in "Not done yet"</label></div>`).join('');
  return `<div class="row" style="margin-bottom:12px"><button class="btn" data-act="advanced">‹ Back to simple settings</button></div><div class="grid2"><div class="stack">
    <section class="card"><h2>Areas <span>what you track</span></h2>${(st.areas || []).filter(a => a.tab && !a.archived).length > 4 ? '<p class="info small">More than 4 areas have their own tab. The first 4 show as tabs; the rest are in the Areas tab.</p>' : ''}${areas || '<p class="muted small">No areas yet.</p>'}
      ${loose.length ? `<h3>Not in an area</h3>${loose.map(trRow).join('')}` : ''}
      <div class="row" style="margin-top:10px"><button class="btn" data-act="areaadd">+ Add area</button><button class="btn primary" data-act="areaclaude" ${ai ? '' : 'hidden'}>Set up an area with Claude</button></div></section>
    <section class="card"><h2>Warnings</h2>${(st.warnings || []).map(warnRow).join('') || '<p class="muted small">No warnings.</p>'}
      <div class="row" style="margin-top:10px"><select id="warnType" aria-label="Warning type">${WARN_TYPES.map(([k,n]) => `<option value="${k}">${n}</option>`).join('')}</select><select id="warnTracker" aria-label="Tracker">${activeTrackers().filter(t => t.type !== 'note' && t.type !== 'progress').map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select><button class="btn" data-act="warnadd">+ Add warning</button></div></section>
    <section class="card"><h2>Lists</h2><div class="form">
      <label class="wide">Places (comma between)<input data-list="places" value="${esc((st.places || []).join(', '))}"></label>
      <label class="wide">Hobby ideas (comma between)<input data-list="hobbies" value="${esc((st.hobbies || []).join(', '))}"></label></div>
      <h3>Task types</h3>${kinds}<button class="add" data-act="kindadd">+ Add task type</button></section>
  </div><div class="stack">
    <section class="card"><h2>Your data</h2><p class="muted small">Everything is stored in this artifact, inside your account. Export a backup once a month.</p><div class="row"><button class="btn" data-act="export">Export JSON</button><button class="btn" data-act="copyexport">Copy JSON</button></div></section>
  </div></div>`;
}
const saveList = (key, list) => saveSettings({ [key]: list });
function updItem(key, id, fields) { return saveList(key, (S.settings[key] || []).map(x => x.id === id ? { ...x, ...fields } : x)); }
function addAreaDialog() {
  sheet(`<h2>New area</h2><form id="af" class="form">
    <label class="wide">Name<input id="a-name" list="areaSug" placeholder="Money"><datalist id="areaSug">${AREA_SUGGESTIONS.map(s => `<option value="${esc(s)}">`).join('')}</datalist></label>
    <label class="toggle wide"><input type="checkbox" id="a-tab" checked>Give it its own tab</label>
    <p id="a-err" class="small" style="color:var(--warn);grid-column:1/-1;margin:0" hidden></p>
    <div class="row wide"><button class="btn primary" type="submit">Add area</button><button class="btn" type="button" data-close>Cancel</button></div></form>`, s => {
    s.querySelector('[data-close]').onclick = closeSheet;
    $('af').onsubmit = e => { e.preventDefault(); const n = $('a-name').value.trim(); if (!n) { $('a-err').textContent = 'Write a name first.'; $('a-err').hidden = false; return; }
      const id = 'a-' + uid(); closeSheet(); saveList('areas', [...(S.settings.areas || []), { id, name:n, tab:$('a-tab').checked, order:(S.settings.areas || []).length + 1 }]);
      toast(`${n} added. Now add a tracker.`); setTimeout(() => editTracker(id), 300); };
  });
}
function editTracker(areaId, id, draft) {
  const old = id ? trackerById(id) : null;
  const t = draft || (old ? clone(old) : { areaId, name:'', type:'number', dir:'min', score:false });
  const typeSel = TRACKER_TYPES.map(([k,n]) => `<option value="${k}" ${t.type===k?'selected':''}>${n}</option>`).join('');
  const kindBoxes = kindsList().map(k => `<label class="toggle small"><input type="checkbox" class="t-kind" value="${esc(k.id)}" ${(t.kinds || []).includes(k.id) ? 'checked' : ''}>${esc(k.label)}</label>`).join('');
  const weekly = ['habit','taskcount','hours','sheet'].includes(t.type);
  const fields = {
    number: `<label>Unit<input id="t-unit" value="${esc(t.unit || '')}" placeholder="kg"></label><label>Goal<input id="t-goal" type="number" step="0.1" value="${esc(t.goal ?? '')}"></label><label class="toggle"><input type="checkbox" id="t-chart" ${t.chart !== false ? 'checked' : ''}>Show a chart</label>`,
    note: '',
    habit: `<label>Comes from<select id="t-from"><option value="">I tick it by hand</option><option value="wake" ${t.from==='wake'?'selected':''}>My "I'm up" time</option></select></label><label>Up by<input type="time" id="t-by" value="${esc(t.by || '07:30')}"></label>`,
    taskcount: `<label>Count<select id="t-count"><option value="days" ${t.count==='days'?'selected':''}>Days</option><option value="tasks" ${t.count==='tasks'?'selected':''}>Tasks</option><option value="n" ${t.count==='n'?'selected':''}>Number in the task (like applications)</option></select></label><label>Place contains<input id="t-place" value="${esc(t.place || '')}" placeholder="library"></label><label class="wide">Title contains one of (comma between)<input id="t-words" value="${esc(t.words || '')}" placeholder="gym, swim"></label><div class="wide row">${kindBoxes}</div><label class="toggle wide"><input type="checkbox" id="t-planned" ${t.planned ? 'checked' : ''}>Count planned tasks, not only done ones</label>`,
    hours: `<div class="wide row">${kindBoxes}</div><label class="toggle wide"><input type="checkbox" id="t-planned" ${t.planned ? 'checked' : ''}>Count planned tasks, not only done ones</label><label class="toggle wide"><input type="checkbox" id="t-logs" ${t.logs ? 'checked' : ''}>Also count time logged with "+ Log time"</label>`,
    sheet: `<label class="wide">Sheet link or ID<input id="t-sheet" value="${esc(t.sheetId || '')}" placeholder="https://docs.google.com/spreadsheets/d/…"></label><label>Tab name<input id="t-tab" value="${esc(t.tab || '')}"></label><label>Date column<input id="t-date" value="${esc(t.dateCol || '')}" placeholder="Date"></label><label class="wide">Filters, one per line (optional)<textarea id="t-filters" placeholder="Status not in Drafted&#10;Lane in A, B&#10;Reply not empty">${esc(t.filters || '')}</textarea></label>`,
    progress: `<label>Done so far<input type="number" id="t-value" value="${esc(t.value ?? 0)}"></label><label>Total<input type="number" id="t-total" value="${esc(t.total ?? '')}"></label><label>Unit<input id="t-unit" value="${esc(t.unit || '')}" placeholder="cr"></label>`,
  }[t.type] || '';
  sheet(`<h2>${old ? 'Edit tracker' : 'New tracker'}${areaOf(t.areaId) ? ' · ' + esc(areaOf(t.areaId).name) : ''}</h2><form id="tkf" class="form">
    <label class="wide">Name<input id="t-name" value="${esc(t.name)}" placeholder="Sleep hours"></label>
    <label class="wide">Type<select id="t-type">${typeSel}</select></label>
    ${fields}
    ${weekly || t.type === 'number' ? `<label>Weekly target<input type="number" step="0.5" id="t-target" value="${esc(t.target ?? '')}"></label><label>Target means<select id="t-dir"><option value="min" ${t.dir!=='max'?'selected':''}>At least</option><option value="max" ${t.dir==='max'?'selected':''}>At most</option></select></label>` : ''}
    ${weekly ? `<label class="toggle wide"><input type="checkbox" id="t-score" ${t.score ? 'checked' : ''}>Show on my weekly scorecard</label>` : ''}
    <label class="wide">Short note (optional)<input id="t-note" value="${esc(t.note || '')}"></label>
    <p id="t-err" class="small" style="color:var(--warn);grid-column:1/-1;margin:0" hidden></p>
    <div class="row wide"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-close>Cancel</button></div></form>`, s => {
    s.querySelector('[data-close]').onclick = closeSheet;
    const read = () => {
      const v = id => { const el = $(id); return el ? (el.type === 'checkbox' ? el.checked : el.value) : undefined; };
      const o = { ...t, name: v('t-name').trim(), type: v('t-type'), note: (v('t-note') || '').trim() };
      const num = x => x === '' || x == null ? null : Number(x);
      if (v('t-unit') !== undefined) o.unit = v('t-unit').trim();
      if (v('t-goal') !== undefined) o.goal = num(v('t-goal'));
      if (v('t-chart') !== undefined) o.chart = v('t-chart');
      if (v('t-from') !== undefined) { o.from = v('t-from') || undefined; o.by = v('t-by'); }
      if (v('t-count') !== undefined) o.count = v('t-count');
      if (v('t-place') !== undefined) o.place = v('t-place').trim();
      if (v('t-words') !== undefined) o.words = v('t-words').trim();
      if (v('t-planned') !== undefined) o.planned = v('t-planned');
      if (v('t-logs') !== undefined) o.logs = v('t-logs');
      if (s.querySelector('.t-kind')) o.kinds = [...s.querySelectorAll('.t-kind:checked')].map(x => x.value);
      if (v('t-sheet') !== undefined) { const m = v('t-sheet').match(/\/d\/([a-zA-Z0-9_-]+)/); o.sheetId = m ? m[1] : v('t-sheet').trim(); o.tab = v('t-tab').trim(); o.dateCol = v('t-date').trim(); o.filters = v('t-filters').trim(); }
      if (v('t-value') !== undefined) { o.value = num(v('t-value')) ?? 0; o.total = num(v('t-total')); }
      if (v('t-target') !== undefined) { o.target = num(v('t-target')); o.dir = v('t-dir'); }
      if (v('t-score') !== undefined) o.score = v('t-score');
      return o;
    };
    $('t-type').onchange = () => { const o = read(); closeSheet(); editTracker(areaId, id, o); };
    $('tkf').onsubmit = e => {
      e.preventDefault(); const o = read();
      if (!o.name) { $('t-err').textContent = 'Write a name first.'; $('t-err').hidden = false; return; }
      if (o.type === 'sheet' && (!o.sheetId || !o.tab || !o.dateCol)) { $('t-err').textContent = 'Add the sheet link, tab name and date column.'; $('t-err').hidden = false; return; }
      if ((o.type === 'number' || o.type === 'note') && !o.key) o.key = 't_' + uid();
      const list = S.settings.trackers || [];
      closeSheet();
      if (old) updItem('trackers', old.id, o); else saveList('trackers', [...list, { ...o, id:'t-' + uid() }]);
      toast(old ? 'Tracker saved' : 'Tracker added');
    };
  });
}
function confirmDialog(text, yes, onYes) {
  sheet(`<h2>${esc(text)}</h2><div class="row"><button class="btn danger" id="cy">${esc(yes)}</button><button class="btn" data-close>Cancel</button></div>`, s => {
    s.querySelector('[data-close]').onclick = closeSheet; $('cy').onclick = () => { closeSheet(); onYes(); };
  });
}

/* ---------- set up or adjust an area with Claude (capability "sample") ---------- */
const TRACKER_SCHEMA = `Tracker JSON fields: name (short), type, and by type:
- "number": a daily number. Fields: unit, goal (optional), chart (true). Example: sleep hours, weight, money spent.
- "note": a short daily note. Example: food, mood, gratitude.
- "habit": a yes/no habit ticked each day. Fields: target (days a week).
- "taskcount": counts done tasks. Fields: kinds (from the task types listed below), place (text the task place contains, optional), words (comma list the title contains, optional), count ("days" | "tasks" | "n"), target, dir ("min" = at least, "max" = at most).
- "hours": hours of done tasks. Fields: kinds, words (optional), logs (true to also count time logged by hand), unit "h", target, dir.
- "sheet": counts rows of a Google Sheet the person already keeps. Fields: dateCol, filters (optional). Leave sheetId and tab empty; the person adds them.
- "progress": progress toward a total. Fields: value, total, unit.
Weekly trackers can have score: true to show on the weekly scorecard (at most 2 per area).`;
function aiIntro(areaId) {
  const a = areaId ? areaOf(areaId) : null;
  const current = a ? { area: { name: a.name }, trackers: activeTrackers().filter(t => t.areaId === a.id).map(({ id, areaId, key, ...t }) => t), warnings: (S.settings.warnings || []).filter(w => w.type === 'over' && trackerById(w.trackerId) && trackerById(w.trackerId).areaId === a.id).map(w => ({ tracker: trackerById(w.trackerId).name, limit: w.limit, message: w.message })) } : null;
  return `You help a person set up ONE area of life in their personal planner app. ${a ? `They want to adjust the area "${a.name}". Its current setup: ${JSON.stringify(current)}` : 'This is a new area.'}
How to talk: plain, simple English, short sentences (English may be their second language). Ask ONE question at a time, at most two sentences, and offer 2–3 example answers in brackets when it helps. Ask 3 to 5 questions in total: what they want to change in this area, what is realistic each week, what to count, and what should warn them. Never ask for passwords, card or bank numbers, or ID numbers. Health: no calorie counting, weight only judged by the weekly average, and suggest slowing down if a goal sounds extreme. Money: amounts are optional; yes/no habits work too.
When you know enough, or when they ask you to suggest, reply with ONLY one line: PROPOSAL: followed by JSON {"area":{"name":"..."},"trackers":[...],"warnings":[{"tracker":"<tracker name>","limit":number,"message":"what to do then"}],"milestones":[{"title":"...","due":"YYYY-MM-DD"}]}. Keep it small: 1 to 4 trackers, at most 2 warnings, at most 3 milestones. ${a ? 'The trackers list is the full new set for this area: keep the names of trackers they want to keep.' : ''}
${TRACKER_SCHEMA}
Task types they use: ${kindsList().map(k => `${k.id} (${k.label})`).join(', ')}. Today is ${today()}.`;
}
const AI_KEYS = { number:['unit','goal','chart','target','dir'], note:[], habit:['target','dir','score'], taskcount:['kinds','place','words','count','target','dir','score','planned'], hours:['kinds','place','words','logs','planned','unit','target','dir','score'], sheet:['dateCol','filters','target','dir','score'], progress:['value','total','unit'] };
function cleanProposal(p) {
  const okType = t => TRACKER_TYPES.some(x => x[0] === t);
  const num = v => (typeof v === 'number' && isFinite(v)) ? v : (v === '' || v == null || isNaN(Number(v)) ? undefined : Number(v));
  const str = v => typeof v === 'string' ? v.slice(0, 120) : undefined;
  const area = { name: str(p && p.area && p.area.name) || 'New area' };
  const trackers = (Array.isArray(p && p.trackers) ? p.trackers : []).filter(t => t && okType(t.type) && str(t.name)).slice(0, 6).map(t => {
    const o = { name: str(t.name), type: t.type };
    for (const k of AI_KEYS[t.type]) {
      if (t[k] === undefined) continue;
      if (['target','goal','value','total'].includes(k)) o[k] = num(t[k]);
      else if (['chart','score','logs','planned'].includes(k)) o[k] = !!t[k];
      else if (k === 'kinds') o.kinds = (Array.isArray(t.kinds) ? t.kinds : []).filter(x => kindOf(x)).slice(0, 6);
      else if (k === 'dir') o.dir = t.dir === 'max' ? 'max' : 'min';
      else if (k === 'count') o.count = ['days','tasks','n'].includes(t.count) ? t.count : 'tasks';
      else o[k] = str(t[k]);
    }
    if (t.type === 'number' && o.chart === undefined) o.chart = true;
    return o;
  });
  const warnings = (Array.isArray(p && p.warnings) ? p.warnings : []).filter(w => w && trackers.some(t => t.name === w.tracker)).slice(0, 3).map(w => ({ tracker: str(w.tracker), limit: num(w.limit) ?? 1, message: str(w.message) || 'Your limit is {limit}.' }));
  const milestones = (Array.isArray(p && p.milestones) ? p.milestones : []).filter(m => m && str(m.title) && /^\d{4}-\d{2}-\d{2}$/.test(m.due || '')).slice(0, 3).map(m => ({ title: str(m.title), due: m.due }));
  return { area, trackers, warnings, milestones };
}
function proposalHtml(p) {
  const typeName = t => (TRACKER_TYPES.find(x => x[0] === t) || ['', t])[1];
  return `<div class="area"><strong>${esc(p.area.name)}</strong>
    <h3>Trackers</h3>${p.trackers.map(t => `<div class="small">• ${esc(t.name)} <span class="muted">· ${esc(typeName(t.type))}${t.target != null ? ` · ${t.dir === 'max' ? 'at most' : 'at least'} ${esc(t.target)}${t.unit ? ' ' + esc(t.unit) : ''} a week` : ''}${t.score ? ' · on scorecard' : ''}</span></div>`).join('') || '<p class="muted small">None</p>'}
    ${p.warnings.length ? `<h3>Warnings</h3>${p.warnings.map(w => `<div class="small">• ${esc(w.tracker)} over ${esc(w.limit)}: ${esc(w.message)}</div>`).join('')}` : ''}
    ${p.milestones.length ? `<h3>Milestones</h3>${p.milestones.map(m => `<div class="small">• ${esc(m.title)} <span class="muted">· ${shortDate(m.due)}</span></div>`).join('')}` : ''}</div>`;
}
function applyProposal(areaId, p) {
  const st = S.settings, id = areaId || 'a-' + uid();
  const old = (st.trackers || []).filter(t => t.areaId === id);
  const others = (st.trackers || []).filter(t => t.areaId !== id);
  const fresh = p.trackers.map(t => {
    const same = old.find(o => o.name.toLowerCase() === t.name.toLowerCase() && o.type === t.type);
    const o = { ...(same || {}), ...t, id: same ? same.id : 't-' + uid(), areaId: id };
    if ((o.type === 'number' || o.type === 'note') && !o.key) o.key = 't_' + uid();
    if (o.type === 'sheet' && !o.sheetId) { o.sheetId = ''; o.tab = ''; }
    return o;
  });
  const keptIds = new Set(fresh.map(t => t.id));
  const oldIds = new Set(old.map(o => o.id));
  const warns = (st.warnings || []).filter(w => !(w.type === 'over' && oldIds.has(w.trackerId)))
    .concat(p.warnings.map(w => ({ id:'w-' + uid(), type:'over', on:true, trackerId: (fresh.find(t => t.name === w.tracker) || {}).id, limit: w.limit, message: w.message })));
  const areas = areaId ? st.areas.map(a => a.id === id ? { ...a, name: p.area.name || a.name } : a)
    : [...(st.areas || []), { id, name: p.area.name, tab: activeAreas().filter(a => a.tab).length < 4, order: (st.areas || []).length + 1 }];
  saveSettings({ areas, trackers: [...others, ...fresh], warnings: warns }).then(watchSheets, () => {});
  for (const m of p.milestones) put('goals', 'g' + uid(), { level:'month', title:m.title, due:m.due, parentId:null, done:false }, { undo:false });
  toast(areaId ? `${p.area.name} updated` : `${p.area.name} added`);
}
const planYear = () => { const n = new Date(); return String(n.getFullYear() + (n.getMonth() >= 10 ? 1 : 0)); };
function setupIntro() {
  return `You help a person set up their personal planner app for the first time. It has a day timeline, a week board, month milestones, year priorities, and "areas" of life with trackers.
How to talk: plain, simple English, short sentences (English may be their second language). Ask ONE question at a time, at most two sentences, with 2–3 example answers in brackets. Ask 5 to 8 questions in total, in this order: 1) what they want to be true one year from now; 2) which parts of life to track (suggest from: ${AREA_SUGGESTIONS.join(', ')}); 3) for the 2–3 most important areas, what to count each week and what is realistic; 4) what time they want to be up, and how many hours a week they want to work or study at most; 5) the first steps for each goal in the next 3 months. Never ask for passwords, card or bank numbers, or ID numbers. Health: no calorie counting, weight only judged by the weekly average, suggest slowing down if a goal sounds extreme. Money: amounts are optional.
When you know enough, or when they ask you to suggest, reply with ONLY one line: PROPOSAL: followed by JSON {"vision":"one short line","priorities":[{"title":"...","short":"1–2 words"}],"areas":[{"name":"...","trackers":[...],"warnings":[{"tracker":"<tracker name>","limit":number,"message":"what to do then"}]}],"milestones":[{"title":"...","due":"YYYY-MM-DD","priority":"<short of its priority>"}],"wakeBy":"HH:MM or empty","weekHours":number or null}.
Keep it small: 3–5 priorities, 2–5 areas with 1–3 trackers each, 2–3 milestones per priority within the next 3 months. Priorities are for the year ${planYear()}.
${TRACKER_SCHEMA}
Task types they use: ${kindsList().map(k => `${k.id} (${k.label})`).join(', ')}. Today is ${today()}.`;
}
function cleanSetup(p) {
  const str = (v, n = 120) => typeof v === 'string' ? v.trim().slice(0, n) : '';
  const areas = (Array.isArray(p && p.areas) ? p.areas : []).slice(0, 6).map(a => { const c = cleanProposal({ area:a, trackers:a && a.trackers, warnings:a && a.warnings }); return { name:c.area.name, trackers:c.trackers, warnings:c.warnings }; }).filter(a => a.name);
  const priorities = (Array.isArray(p && p.priorities) ? p.priorities : []).filter(x => x && str(x.title)).slice(0, 5).map(x => ({ title:str(x.title), short:str(x.short, 24) || str(x.title, 24) }));
  const milestones = (Array.isArray(p && p.milestones) ? p.milestones : []).filter(m => m && str(m.title) && /^\d{4}-\d{2}-\d{2}$/.test(m.due || '')).slice(0, 15).map(m => ({ title:str(m.title), due:m.due, priority:str(m.priority, 24) }));
  const wakeBy = /^\d{1,2}:\d{2}$/.test((p && p.wakeBy) || '') ? p.wakeBy.padStart(5, '0') : '';
  const wh = Number(p && p.weekHours), weekHours = isFinite(wh) && wh > 0 && wh < 100 ? wh : null;
  return { vision:str(p && p.vision, 90), priorities, areas, milestones, wakeBy, weekHours };
}
function setupHtml(p) {
  const typeName = t => (TRACKER_TYPES.find(x => x[0] === t) || ['', t])[1];
  return `<div class="area">${p.vision ? `<strong>${esc(p.vision)}</strong>` : ''}
    <h3>Year priorities</h3>${p.priorities.map(x => `<div class="small">• ${esc(x.title)}</div>`).join('') || '<p class="muted small">None</p>'}
    <h3>Areas</h3>${p.areas.map(a => `<div class="small">• <b>${esc(a.name)}</b><span class="muted">${a.trackers.length ? ': ' + esc(a.trackers.map(t => t.name + ' (' + typeName(t.type).toLowerCase() + ')').join(', ')) : ''}</span></div>`).join('') || '<p class="muted small">None</p>'}
    ${p.milestones.length ? `<h3>First milestones</h3>${p.milestones.map(m => `<div class="small">• ${esc(m.title)} <span class="muted">· ${shortDate(m.due)}</span></div>`).join('')}` : ''}
    ${p.wakeBy || p.weekHours ? `<h3>Routine</h3><div class="small">${p.wakeBy ? `• Up by ${esc(p.wakeBy)}<br>` : ''}${p.weekHours ? `• At most ${esc(p.weekHours)} h of work a week` : ''}</div>` : ''}</div>`;
}
function applySetup(p) {
  const st = S.settings, y = planYear(), areas = [...(st.areas || [])], trackers = [...(st.trackers || [])];
  let warns = [...(st.warnings || [])];
  const tabsUsed = () => areas.filter(a => a.tab && !a.archived).length;
  for (const a of p.areas) {
    const id = 'a-' + uid(); areas.push({ id, name:a.name, tab: tabsUsed() < 4, order: areas.length + 1 });
    const fresh = a.trackers.map(t => { const o = { ...t, id:'t-' + uid(), areaId:id }; if ((o.type === 'number' || o.type === 'note') && !o.key) o.key = 't_' + uid(); if (o.type === 'sheet') { o.sheetId = ''; o.tab = ''; } return o; });
    trackers.push(...fresh);
    warns.push(...a.warnings.map(w => ({ id:'w-' + uid(), type:'over', on:true, trackerId:(fresh.find(t => t.name === w.tracker) || {}).id, limit:w.limit, message:w.message })));
  }
  if (p.wakeBy) {
    const rid = 'a-' + uid(); areas.push({ id:rid, name:'Routine', tab:false, order: areas.length + 1 });
    trackers.push({ id:'t-' + uid(), areaId:rid, name:'Up by ' + p.wakeBy, type:'habit', from:'wake', by:p.wakeBy, target:5, dir:'min', score:true });
  }
  if (p.weekHours) warns = warns.map(w => w.type === 'weekHours' ? { ...w, limit:p.weekHours } : w);
  saveSettings({ vision: p.vision || st.vision, areas, trackers, warnings:warns }).then(watchSheets, () => {});
  const ids = {};
  p.priorities.forEach((x, i) => { const id = 'p' + uid(); ids[x.short.toLowerCase()] = id; ids[x.title.toLowerCase()] = id; put('goals', id, { level:'year', title:x.title, short:x.short, period:y, order:i + 1 }, { undo:false }); });
  for (const m of p.milestones) put('goals', 'g' + uid(), { level:'month', title:m.title, due:m.due, parentId: ids[(m.priority || '').toLowerCase()] || null, done:false }, { undo:false });
  toast('Your planner is ready');
}
function aiDialog(areaId) {
  if (areaId === 'setup') return aiChat({ title:'Set up your planner with Claude', intro:setupIntro(), clean:cleanSetup, html:setupHtml, apply:applySetup });
  const a = areaId ? areaOf(areaId) : null;
  return aiChat({ title: a ? 'Adjust ' + a.name + ' with Claude' : 'Set up an area with Claude', intro:aiIntro(areaId), clean:cleanProposal, html:proposalHtml, apply: p => applyProposal(areaId, p) });
}
function aiChat(cfg) {
  if (!ai) return toast('Claude is not available in this view.');
  const msgs = [{ role:'user', content: cfg.intro + '\n\nStart with a one-line hello, then your first question.' }];
  let proposal = null, busy = false, ctrl = null;
  sheet(`<h2>${esc(cfg.title)}</h2>
    <div id="aiLog" class="ailog" aria-live="polite"></div>
    <div id="aiProp"></div>
    <form id="aiForm" class="row" style="margin-top:10px"><input id="aiIn" style="flex:1" placeholder="Your answer" autocomplete="off"><button class="btn primary" type="submit">Send</button></form>
    <div class="row" style="margin-top:8px"><button class="btn" type="button" id="aiSuggest">Just suggest something</button><button class="btn" type="button" data-close>Close</button></div>
    <p class="muted small">Your answers go only to Claude. The app saves only what you accept.</p>`, s => {
    const log = $('aiLog');
    const bubble = (who, text) => { const d = document.createElement('div'); d.className = 'msg ' + who; d.textContent = text; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
    s.querySelector('[data-close]').onclick = () => { if (ctrl) ctrl.abort(); closeSheet(); };
    async function ask() {
      if (busy) return; busy = true; $('aiProp').innerHTML = '';
      const out = bubble('claude', '…');
      ctrl = new AbortController();
      try {
        const r = await ai(msgs, { signal: ctrl.signal, cache:false, onText: ({ text }) => { out.textContent = text.includes('PROPOSAL:') ? 'Here is my suggestion:' : text; } });
        const text = r.text || '';
        msgs.push({ role:'assistant', content:text });
        const i = text.indexOf('PROPOSAL:');
        if (i >= 0) {
          out.textContent = 'Here is my suggestion:';
          try { proposal = cfg.clean(JSON.parse(text.slice(i + 9).trim().replace(/^```(json)?|```$/g, ''))); } catch (e) { proposal = null; out.textContent = 'I could not read my own suggestion. Tap "Just suggest something" to try again.'; }
          if (proposal) $('aiProp').innerHTML = cfg.html(proposal) + `<div class="row"><button class="btn primary" id="aiAccept">Accept</button></div><p class="muted small">Or type what to change and send it.</p>`;
          const acc = $('aiAccept'); if (acc) acc.onclick = () => { closeSheet(); cfg.apply(proposal); };
        } else out.textContent = text;
      } catch (e) {
        out.textContent = e && e.code === 'rate_limited' ? 'Claude is busy. Wait a minute and try again.' : e && e.code === 'not_granted' ? 'Claude is not allowed in this view.' : 'Something went wrong. Try again.';
        msgs.pop();
      }
      busy = false; ctrl = null;
    }
    $('aiForm').onsubmit = e => { e.preventDefault(); const v = $('aiIn').value.trim(); if (!v || busy) return; bubble('me', v); msgs.push({ role:'user', content:v }); $('aiIn').value = ''; ask(); };
    $('aiSuggest').onclick = () => { if (busy) return; const v = 'Please suggest a setup now.'; bubble('me', v); msgs.push({ role:'user', content:v }); ask(); };
    ask();
  });
}
function viewAreas() {
  return `<div class="grid-areas">${activeAreas().map(a => { const ts = activeTrackers().filter(t => t.areaId === a.id);
    return `<button class="card areacard" data-v="area-${esc(a.id)}"><h2>${esc(a.name)}</h2><span class="muted small">${ts.length} tracker${ts.length === 1 ? '' : 's'}${ts.length ? ': ' + esc(ts.slice(0,3).map(t => t.name).join(', ')) : ''}</span></button>`; }).join('')}</div>`;
}

/* ---------- render ---------- */
let rq = 0;
function render() { if (!rq) rq = requestAnimationFrame(doRender); }
function doRender() {
  rq = 0;
  const v = $('view'), a = document.activeElement, keep = a && a.id && v.contains(a) && /INPUT|TEXTAREA/.test(a.tagName) ? { id:a.id, val:a.value, s:a.selectionStart, e:a.selectionEnd } : null;
  const area = S.view.startsWith('area-') ? areaOf(S.view.slice(5)) : null;
  const titles = { today: longDate(S.day), week:'Week', month:'Month', year:'Year', journal:'Journal', areas:'Areas', settings:'Settings' };
  $('title').textContent = area ? area.name : titles[S.view] || '';
  $('daynav').hidden = !(S.view === 'today' || area);
  const own = activeAreas().filter(a => a.tab), more = activeAreas().length > Math.min(own.length, 4);
  const tabs = [['today','Today'],['week','Week'],['month','Month'],['year','Year'],['journal','Journal'], ...own.slice(0, 4).map(a => ['area-' + a.id, a.name]), ...(more ? [['areas','Areas']] : [])];
  const navHtml = tabs.map(([v,n]) => `<button data-v="${esc(v)}">${esc(n)}</button>`).join('');
  if ($('tabs').innerHTML !== navHtml) $('tabs').innerHTML = navHtml;
  $('planTom').hidden = !(S.view === 'today' && S.day === today() && new Date().getHours() >= 17);
  $('visionLine').textContent = S.settings.vision || '';
  document.querySelectorAll('nav.tabs button').forEach(b => b.dataset.v === S.view ? b.setAttribute('aria-current','page') : b.removeAttribute('aria-current'));
  const up = dayDoc(today()).wake; $('up').textContent = up ? `Up at ${up}` : "I'm up"; $('up').classList.toggle('soft', !!up);
  $('up').hidden = !!up && new Date().getHours() >= 12;
  if (S.mode === 'loading') { v.innerHTML = '<p class="muted">Loading your plan…</p>'; return; }
  v.innerHTML = area ? viewArea(area.id) : ({ today:viewToday, week:viewWeek, month:viewMonth, year:viewYear, journal:viewJournal, areas:viewAreas, settings:viewSettings }[S.view] || viewToday)();
  drawCharts();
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
  // Goal list: each priority with only its milestones due in the next 6 weeks (or overdue). A goal the task already has always shows.
  const horizon = addDays(today(), 42), open = goalsList().filter(g => !g.done || g.id === t.goalId);
  const prios = open.filter(g => g.level === 'year').sort((a,b) => (a.order ?? 99) - (b.order ?? 99));
  const soon = open.filter(g => g.level !== 'year' && ((g.due && g.due <= horizon) || g.id === t.goalId)).sort((a,b) => (a.due || '') > (b.due || '') ? 1 : -1);
  const opt = (g, label) => `<option value="${esc(g.id)}" ${t.goalId===g.id?'selected':''}>${esc(label)}</option>`;
  const loose = soon.filter(m => !prios.some(p => p.id === m.parentId));
  const goalOpts = prios.map(p => `<optgroup label="${esc(p.short || p.title)}">${opt(p, 'Priority: ' + p.title)}${soon.filter(m => m.parentId === p.id).map(m => opt(m, m.title)).join('')}</optgroup>`).join('')
    + (loose.length ? `<optgroup label="Other">${loose.map(m => opt(m, m.title)).join('')}</optgroup>` : '');
  sheet(`<h2>${id ? 'Edit task' : 'New task'}</h2><form id="tf" class="form" novalidate>
    <label class="wide">Task<input id="f-title" value="${esc(t.title)}" placeholder="Thesis outline"></label>
    <label>Date<input type="date" id="f-date" value="${esc(t.date || '')}"></label>
    <label>Start<input type="time" id="f-start" value="${t.start != null ? clock(t.start) : ''}"></label>
    <label>End<input type="time" id="f-end" value="${t.start != null && t.start + (t.minutes || 60) < 1440 ? clock(t.start + (t.minutes || 60)) : ''}"></label>
    <label>Length (min)<input type="number" id="f-min" min="5" step="5" value="${esc(t.minutes || 60)}"></label>
    <label>Place<input id="f-place" list="places" value="${esc(t.place || '')}"><datalist id="places">${S.settings.places.map(p => `<option value="${esc(p)}">`).join('')}</datalist></label>
    <label>Type<select id="f-kind">${kindsList().map(k => `<option value="${esc(k.id)}" ${t.kind===k.id?'selected':''}>${esc(k.label)}</option>`).join('')}</select></label>
    <label>How many applications<input type="number" id="f-n" min="0" value="${esc(t.n || '')}"></label>
    <label class="wide">Goal<select id="f-goal"><option value="">None</option>${goalOpts}</select></label>
    <label class="toggle wide"><input type="checkbox" id="f-must" ${t.must?'checked':''}>Must happen</label>
    <p id="f-err" class="small" style="color:var(--warn);grid-column:1/-1;margin:0" hidden></p>
    <div class="row wide"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-close>Cancel</button>${id?'<button class="btn danger" type="button" id="f-del">Delete</button>':''}</div></form>`, s => {
    s.querySelector('[data-close]').onclick = closeSheet;
    const del = s.querySelector('#f-del'); if (del) del.onclick = () => { closeSheet(); put('tasks', id, null, { label:'Task deleted' }); };
    $('f-title').oninput = () => $('f-err').hidden = true;
    // Start, End and Length stay in step: change one and the others follow.
    const st = $('f-start'), en = $('f-end'), mi = $('f-min'), len = () => Math.max(5, Number(mi.value) || 60);
    const setEnd = () => { const a = toMin(st.value); en.value = a != null && a + len() < 1440 ? clock(a + len()) : ''; };
    st.oninput = setEnd;
    mi.oninput = () => { if (toMin(st.value) != null) setEnd(); else if (toMin(en.value) != null) st.value = clock(Math.max(0, toMin(en.value) - len())); };
    en.oninput = () => { $('f-err').hidden = true; const a = toMin(st.value), b = toMin(en.value); if (b == null) return; if (a == null) st.value = clock(Math.max(0, b - len())); else if (b > a) mi.value = b - a; };
    $('tf').onsubmit = e => {
      e.preventDefault();
      const title = $('f-title').value.trim(); if (!title) { $('f-err').textContent = 'Write a name for the task first.'; $('f-err').hidden = false; return; }
      const a = toMin(st.value), b = toMin(en.value);
      if (a != null && b != null && b <= a) { $('f-err').textContent = 'End must be after Start.'; $('f-err').hidden = false; return; }
      const date = $('f-date').value || null, start = date ? a : null;
      const data = { ...t, title, date, start, minutes: a != null && b != null ? b - a : len(), place: $('f-place').value.trim(), kind: $('f-kind').value, n: Number($('f-n').value) || 0, goalId: $('f-goal').value || null, must: $('f-must').checked, byUser: true };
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
  const base = t.date || S.day, t0 = today();
  // One row of the next 7 days (from today, or from the task's week if that is later), then one row of lists.
  const from = monday(base) > t0 ? monday(base) : t0, days = [0,1,2,3,4,5,6].map(i => addDays(from, i));
  const dayLabel = d => d === t0 ? 'Today' : `${DOW[(parse(d).getDay()+6)%7]} ${parse(d).getDate()}`;
  const lists = [['week','This week'], ['nextweek','Next week'], ['month','This month'], ['nextmonth','Next month'], ['year','This year']];
  const inList = k => ({ week: t.scope==='week' && t.period===monday(base), nextweek: t.scope==='week' && t.period===addDays(monday(base),7), month: t.scope==='month' && t.period===monthOf(base), nextmonth: t.scope==='month' && t.period===addMonths(monthOf(base),1), year: t.scope==='year' })[k] && !t.date;
  sheet(`<h2>${esc(t.title)}</h2>
    <p class="small muted mlabel">Move to a day</p>
    <div class="chips days">${days.map(d => `<button data-m="d:${d}" aria-pressed="${t.date===d}">${dayLabel(d)}</button>`).join('')}</div>
    <p class="small muted mlabel">Move to a list (no day)</p>
    <div class="chips">${lists.map(([k,n]) => `<button data-m="${k}" aria-pressed="${!!inList(k)}">${n}</button>`).join('')}</div>
    <div class="row mrow"><button class="btn" data-m="must">${t.must ? 'Not a must' : 'Must happen'}</button><button class="btn" data-m="edit">Edit</button><button class="btn danger" data-m="delete">Delete</button></div>`, s => {
    s.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      const k = b.dataset.m; closeSheet();
      const late = t.date && t.date < t0 && !t.done;
      const placeAt = d => ({ date:d, start: late ? null : (t.start ?? null), scope:null, period:null, byUser:true });
      const toPool = (scope, period) => ({ date:null, start:null, scope, period, byUser:true });
      const map = { week: () => toPool('week', monday(base)), nextweek: () => toPool('week', addDays(monday(base),7)),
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
  sheet(`<h2>Log time</h2><form id="hf" class="form">
    <label>Date<input type="date" id="h-date" value="${today()}"></label><label>Minutes<input type="number" id="h-min" min="5" step="5" value="60"></label>
    <label class="wide">What<input id="h-what" list="hob" placeholder="What you did"><datalist id="hob">${(S.settings.hobbies || []).map(h => `<option value="${esc(h)}">`).join('')}</datalist></label>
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
  if (a === 'toggle') { const t = S.tasks.get(id); if (t.done) return patch('tasks', id, { done:false }, { undo:false });
    const f = doneTimes(t); return Object.keys(f).length ? patch('tasks', id, { done:true, ...f }, { label:`Done at ${hm(nowMin())}` }) : patch('tasks', id, { done:true }, { undo:false }); }
  if (a === 'leftall') { S.leftAll = !S.leftAll; return render(); }
  if (a === 'skipwelcome') { S.skipWelcome = true; return render(); }
  if (a === 'advanced') { S.adv = !S.adv; window.scrollTo(0, 0); return render(); }
  if (a === 'jday') { S.jday = b.dataset.day || null; render(); return window.scrollTo(0, 0); }
  if (a === 'evmenu') return evMenu(id, b.dataset.date);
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
  if (a === 'approvesheet') return approveSheet(b.dataset.key);
  if (a === 'habit') { const d = b.dataset.date, h = { ...(dayDoc(d).habits || {}) }; h[id] = !h[id]; return patchDay(d, { habits: h }); }
  if (a === 'areaadd') return addAreaDialog();
  if (a === 'areaclaude') return aiDialog(id || null);
  if (a === 'areaarchive') { const ar = areaOf(id); return updItem('areas', id, { archived: !ar.archived }).then(watchSheets, () => {}); }
  if (a === 'areadel') { const ar = areaOf(id); return confirmDialog(`Delete "${ar.name}" and its trackers?`, 'Delete', () => saveSettings({ areas: S.settings.areas.filter(x => x.id !== id), trackers: (S.settings.trackers || []).filter(t => t.areaId !== id) }).then(watchSheets, () => {})); }
  if (a === 'trkadd') return editTracker(b.dataset.area);
  if (a === 'trkedit') { const tr = trackerById(id); return editTracker(tr.areaId, id); }
  if (a === 'trkdel') { const tr = trackerById(id); return confirmDialog(`Delete the tracker "${tr.name}"?`, 'Delete', () => saveSettings({ trackers: S.settings.trackers.filter(t => t.id !== id), warnings: (S.settings.warnings || []).filter(w => w.trackerId !== id) }).then(watchSheets, () => {})); }
  if (a === 'warnadd') { const type = $('warnType').value, tid = $('warnTracker').value; if (type === 'over' && !tid) return toast('Add a tracker first.');
    const base = { id:'w-' + uid(), type, on:true, message: type === 'late' ? 'Tomorrow: leave the house early.' : type === 'weekend' ? 'Keep one weekend day free.' : 'Your limit is {limit}.' };
    return saveList('warnings', [...(S.settings.warnings || []), type === 'over' ? { ...base, trackerId:tid, limit: (trackerById(tid) || {}).target ?? 1 } : type === 'late' ? { ...base, after:'09:00', days:2 } : type === 'weekend' ? base : { ...base, limit: type === 'dayHours' ? 8 : 40 }]); }
  if (a === 'warndel') return saveList('warnings', (S.settings.warnings || []).filter(w => w.id !== id));
  if (a === 'kindadd') return saveList('kinds', [...kindsList(), { id:'k-' + uid(), label:'New type' }]);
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
  if (el.dataset.trkNum) { const tr = trackerById(el.dataset.trkNum), v = parseFloat(String(el.value).replace(',', '.')); return patchDay(S.day, { [tr.key]: isNaN(v) ? null : v }); }
  if (el.dataset.journal) return patchDay(el.dataset.journal, { journal: el.value.trim() });
  if (el.dataset.trkNote) { const tr = trackerById(el.dataset.trkNote); return patchDay(S.day, { [tr.key]: el.value.trim() }); }
  if (el.dataset.trkProg) return updItem('trackers', el.dataset.trkProg, { [el.dataset.f]: Number(el.value) || 0 });
  if (el.dataset.areaName) return updItem('areas', el.dataset.areaName, { name: el.value.trim() || 'Area' });
  if (el.dataset.areaTab) return updItem('areas', el.dataset.areaTab, { tab: el.checked });
  if (el.dataset.warn) { const f = el.dataset.f; return updItem('warnings', el.dataset.warn, { [f]: f === 'on' ? el.checked : (f === 'limit' || f === 'days') ? Number(el.value) : el.value }); }
  if (el.dataset.list) return saveSettings({ [el.dataset.list]: el.value.split(',').map(x => x.trim()).filter(Boolean) });
  if (el.dataset.kind) { const ks = clone(kindsList()); ks[+el.dataset.kind][el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value.trim(); return saveList('kinds', ks); }
  if (el.id === 'mfocus') return saveSettings({ monthFocus: { [S.month]: el.value.trim() } });
  if (el.id === 'vision') return saveSettings({ vision: el.value.trim() });
  if (el.id === 'custom') return saveSettings({ theme: { accent: el.value } });
  if (el.id === 'calSync') return saveSettings({ calendar: { sync: el.checked } });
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
    const r = tg.el.getBoundingClientRect(); const date = tg.el.dataset.date, len = t.minutes || 60;
    const m = Math.max(0, Math.min(23*60+45, snap(Number(tg.el.dataset.h0)*60 + (d.y - r.top - d.grab)/H_PX*60)));
    const near = t.date === date && t.start != null && Math.abs(t.start - m) <= 60;
    const moves = near ? [] : makeRoom(date, d.id, m, m + len);
    const self = { ...t, date, start: m, minutes: len, scope:null, period:null, byUser:true };
    if (!moves || !moves.length) return patch('tasks', d.id, self, { label: moves ? `Moved to ${hm(m)}` : `Moved to ${hm(m)}. No room before midnight, so nothing else moved.` });
    pushUndo([{ col:'tasks', id:d.id, prev:clone(t) }, ...moves.map(([id]) => ({ col:'tasks', id, prev:clone(S.tasks.get(id)) }))], `Moved to ${hm(m)}. ${moves.length} ${moves.length === 1 ? 'task' : 'tasks'} moved down`);
    put('tasks', d.id, self, { undo:false });
    for (const [id, start] of moves) put('tasks', id, { ...S.tasks.get(id), start, byUser:true }, { undo:false });
    return;
  }
  if (tg.kind === 'day') return patch('tasks', d.id, { date: tg.el.dataset.date, start: t.date === tg.el.dataset.date ? null : (t.start ?? null), scope:null, period:null, byUser:true }, { label:`Moved to ${shortDate(tg.el.dataset.date)}` });
  if (tg.kind === 'pool') return patch('tasks', d.id, { date:null, start:null, scope: tg.el.dataset.scope, period: tg.el.dataset.period, byUser:true }, { label:'Moved to the list' });
  render();
}
document.addEventListener('pointerup', e => endDrag(e, false));
document.addEventListener('pointercancel', e => endDrag(e, true));
document.addEventListener('contextmenu', e => { if (D) e.preventDefault(); });

/* ---------- routing ---------- */
const VIEWS = ['today','week','month','year','journal','areas','settings'];
function route() { const h = location.hash.slice(1); S.view = VIEWS.includes(h) || h.startsWith('area-') ? h : 'today'; if (S.view === 'week' && !S.weekSet) S.week = monday(S.day); render(); window.scrollTo(0, 0); }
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
    S.settings = deepMerge(DEF, migrate(clone(snap.exists ? snap.data() : {})));
    applyTheme();
    watchSheets();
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
    if (window.LP_DEMO) { db = window.LP_DEMO.db(); ai = window.LP_DEMO.ai || null; mcp = window.LP_DEMO.mcp || null; status('Demo mode: sample data, nothing is saved.'); subscribe(); }
    else { S.mode = 'live'; status('Open this page in Claude to use your data.'); render(); }
    return;
  }
  [db, mcp, downloads, ai] = await Promise.all(['db','mcp','downloads','sample'].map(n => window.claude.use(n).catch(() => null)));
  if (!db) { S.mode = 'live'; status('Your data is not available in this view. Open the artifact in Claude while signed in.'); render(); return; }
  subscribe();
}
boot();
}
