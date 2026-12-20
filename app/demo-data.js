// Demo mode for running the app outside Claude (for example on GitHub Pages).
// "Alex" is a made-up person. Dates are relative to today, so the demo always looks current.
// Nothing is saved: the in-memory database below forgets everything on reload.

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const now = new Date();
const day = n => { const d = new Date(now); d.setDate(d.getDate() + n); return ymd(d); };
const mon = (() => { const d = new Date(now); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); })();
const wk = n => { const d = new Date(mon); d.setDate(d.getDate() + n); return ymd(d); };
const Y = String(now.getFullYear()), M = ymd(now).slice(0, 7);
const mo = n => { const d = new Date(now.getFullYear(), now.getMonth() + n, 15); return ymd(d); };

const seed = {
  'settings/main': {
    vision: 'Calm, steady and independent',
    calendar: { sync: true },
    monthFocus: { [M]: 'Finish the portfolio and send 20 applications' },
    areas: [
      { id: 'a1', name: 'Routine', order: 1 },
      { id: 'a2', name: 'Career', tab: true, order: 2 },
      { id: 'a3', name: 'Health', tab: true, order: 3 },
      { id: 'a4', name: 'Hobbies', order: 4 },
    ],
    trackers: [
      { id: 't1', areaId: 'a1', name: 'Up by 7:30', type: 'habit', from: 'wake', by: '07:30', target: 5, dir: 'min', score: true, red: true },
      { id: 't2', areaId: 'a1', name: 'Planned work', type: 'hours', kinds: ['work', 'app'], planned: true, unit: 'h', target: 35, dir: 'max', score: true },
      { id: 't3', areaId: 'a2', name: 'Applications', type: 'taskcount', kinds: ['app'], count: 'n', target: 6, dir: 'max', score: true },
      { id: 't4', areaId: 'a2', name: 'Course credits', type: 'progress', value: 150, total: 240, unit: 'cr' },
      { id: 't5', areaId: 'a3', name: 'Workouts', type: 'taskcount', kinds: ['move'], words: 'gym', count: 'tasks', target: 2, dir: 'min', score: true },
      { id: 't6', areaId: 'a3', name: 'Weight', type: 'number', key: 'kg', unit: 'kg', chart: true, goal: 72, targets: [[day(-28), 78], [day(-14), 77.2], [day(0), 76.5], [day(28), 75.5], [day(56), 74.5]] },
      { id: 't7', areaId: 'a3', name: 'Meditated', type: 'habit', target: 5, dir: 'min', score: true },
      { id: 't8', areaId: 'a3', name: 'Food', type: 'note', key: 'food', note: 'Notes, no calorie counting.' },
      { id: 't9', areaId: 'a4', name: 'Hobby time', type: 'hours', kinds: ['hobby'], logs: true, unit: 'h', target: 3, dir: 'min', score: true },
    ],
    warnings: [
      { id: 'w1', type: 'dayHours', on: true, limit: 7, message: 'Your limit is {limit} h. Move something to another day.' },
      { id: 'w2', type: 'weekHours', on: true, limit: 35, message: 'Your limit is {limit} h. Cut before adding.' },
      { id: 'w3', type: 'weekend', on: true, message: 'Keep at least one weekend day fully free.' },
      { id: 'w4', type: 'late', on: true, after: '09:00', days: 2, message: 'Tomorrow: leave the house by 9:30.' },
    ],
    places: ['Home', 'Library', 'Gym', 'Outside'],
    hobbies: ['Painting', 'Guitar', 'Photography'],
  },
  'goals/g1': { level: 'year', period: Y, title: 'Job signed by autumn', short: 'Job', order: 1 },
  'goals/g2': { level: 'year', period: Y, title: 'Graduate', short: 'Studies', order: 2, metric: 't4' },
  'goals/g3': { level: 'year', period: Y, title: 'Healthy routine', short: 'Health', order: 3 },
  'goals/m1': { level: 'month', title: 'Portfolio site live', due: mo(-1), parentId: 'g1', done: true },
  'goals/m2': { level: 'month', title: '20 applications sent', due: mo(0), parentId: 'g1' },
  'goals/m3': { level: 'month', title: 'Thesis topic agreed', due: mo(0), parentId: 'g2' },
  'goals/m4': { level: 'month', title: 'First 10 thesis pages', due: mo(1), parentId: 'g2' },
  'goals/m5': { level: 'month', title: 'Gym twice a week for a month', due: mo(1), parentId: 'g3' },
  'goals/m6': { level: 'month', title: 'Full thesis draft', due: mo(3), parentId: 'g2' },
};
const T = (id, o) => { seed['tasks/' + id] = { minutes: 60, kind: 'work', ...o }; };
T('a', { title: 'Walk', date: day(0), start: 450, minutes: 30, kind: 'move', done: true });
T('b', { title: 'Thesis outline', date: day(0), start: 510, minutes: 150, place: 'Library', must: true, goalId: 'm3' });
T('c', { title: '2 job applications', date: day(0), start: 660, minutes: 60, place: 'Library', kind: 'app', n: 2 });
T('d', { title: 'Lunch', date: day(0), start: 720, minutes: 45, kind: 'break' });
T('e', { title: 'Internship work', date: day(0), start: 765, minutes: 120, place: 'Library' });
T('f', { title: 'Online course, lesson 3', date: day(0), start: 885, minutes: 60, place: 'Library' });
T('g', { title: 'Gym', date: wk(0), start: 480, minutes: 90, kind: 'move', done: true });
T('h', { title: 'Gym', date: wk(4), start: 480, minutes: 90, kind: 'move' });
T('i', { title: 'Weekly cleaning', date: wk(4), start: 630, minutes: 90, kind: 'other' });
T('j', { title: 'Painting', date: wk(5), start: 600, minutes: 120, kind: 'hobby' });
T('k', { title: 'Update LinkedIn', scope: 'week', period: mon, minutes: 60 });
T('l', { title: 'Ask supervisor for seminar date', scope: 'month', period: M, minutes: 15 });
T('m', { title: 'Edit a travel video', scope: 'year', period: Y, minutes: 120, kind: 'hobby' });
const kg = [78.2, 78, 77.9, 77.6, 77.8, 77.5, 77.3, 77.2, 77.4, 77.1, 77, 76.9, 77, 76.7];
kg.forEach((v, i) => { seed['days/' + day(i - kg.length + 1)] = { kg: v, wake: i % 3 ? '07:20' : '08:10', food: i > 10 ? 'Rice, vegetables and fish; fruit' : '' }; });
const notes = ['Good library day. Finished the thesis outline, skipped the walk.', 'Slow start, but the gym helped. Sent one application.', 'Tired after class. Read for an hour and went to bed early.'];
notes.forEach((j, i) => { seed['days/' + day(-1 - i)].journal = j; });

function makeDb() {
  // ?new starts with an empty planner, to try the welcome screen and the setup interview.
  const store = /[?&]new\b/.test(location.search) ? new Map() : new Map(Object.entries(JSON.parse(JSON.stringify(seed))));
  const listeners = new Set();
  const snapDoc = (path) => ({ id: path.split('/').pop(), exists: store.has(path), data: () => store.get(path), metadata: { fromCache: false, hasPendingWrites: false } });
  const notify = () => listeners.forEach(fn => fn());
  return {
    doc(path) {
      return {
        get: async () => snapDoc(path),
        set: async data => { store.set(path, JSON.parse(JSON.stringify(data))); notify(); },
        update: async data => { store.set(path, { ...store.get(path), ...data }); notify(); },
        delete: async () => { store.delete(path); notify(); },
        onSnapshot(next) { const fn = () => next(snapDoc(path)); listeners.add(fn); setTimeout(fn); return () => listeners.delete(fn); },
      };
    },
    collection(col) {
      const list = () => [...store.keys()].filter(k => k.startsWith(col + '/') && k.split('/').length === 2).map(snapDoc);
      return {
        onSnapshot(next) { const fn = () => next({ docs: list(), metadata: { fromCache: false } }); listeners.add(fn); setTimeout(fn); return () => listeners.delete(fn); },
        doc: id => this.doc(col + '/' + id),
      };
    },
  };
}
// A scripted stand-in for Claude, so the "Set up with Claude" flow can be tried in the demo.
const demoReplies = [
  'Hi! What do you want to change about money? (for example: save more, spend less, pay off a card)',
  'Good. Would you rather count no-spend days, or write down what you spend each day?',
  'PROPOSAL: {"area":{"name":"Money"},"trackers":[{"name":"No-spend days","type":"habit","target":4,"dir":"min","score":true},{"name":"Money spent","type":"number","unit":"EUR","chart":true}],"warnings":[],"milestones":[{"title":"First 200 EUR saved","due":"' + mo(2) + '"}]}',
];
const setupReplies = [
  'Hi! What do you want to be true one year from now? (for example: a new job, a finished degree, more energy)',
  'Nice. Which parts of life do you want to track? (for example: Career, Health and fitness, Money)',
  'PROPOSAL: {"vision":"Calm, healthy and in a job I like","priorities":[{"title":"Get a new job I like","short":"New job"},{"title":"Feel fit and rested","short":"Fitness"}],"areas":[{"name":"Career","trackers":[{"name":"Applications","type":"taskcount","kinds":["app"],"count":"n","target":5,"dir":"max","score":true}],"warnings":[]},{"name":"Health and fitness","trackers":[{"name":"Workouts","type":"taskcount","kinds":["move"],"count":"tasks","target":3,"dir":"min","score":true},{"name":"Sleep","type":"number","unit":"h","chart":true}],"warnings":[]}],"milestones":[{"title":"CV updated","due":"' + mo(1) + '","priority":"New job"},{"title":"Run 5 km","due":"' + mo(2) + '","priority":"Fitness"}],"wakeBy":"07:30","weekHours":35}',
];
async function demoAi(messages, opts = {}) {
  const n = messages.filter(m => m.role === 'assistant').length;
  if (/first time/.test(messages[0].content)) {
    const last = messages[messages.length - 1].content, text = last.length < 200 && /suggest/i.test(last) ? setupReplies[2] : setupReplies[Math.min(n, 2)];
    await new Promise(r => setTimeout(r, 300)); if (opts.onText) opts.onText({ text, delta: text }); return { text, truncated: false };
  }
  const last = messages[messages.length - 1].content, wantsNow = last.length < 200 && /suggest/i.test(last);
  const text = wantsNow ? demoReplies[2] : demoReplies[Math.min(n, 2)];
  await new Promise(r => setTimeout(r, 300));
  if (opts.onText) opts.onText({ text, delta: text });
  return { text, truncated: false };
}
// A fake Google Calendar, so the demo shows events that are not planner tasks.
const calEvents = [
  { id:'demoev1', summary:'Meeting with tutor', location:'Campus', start:{ dateTime: day(0) + 'T16:30:00' }, end:{ dateTime: day(0) + 'T17:15:00' } },
  { id:'demoev2', summary:'Library closed', start:{ date: day(0) }, end:{ date: day(1) } },
  { id:'demoev3_r', summary:'Evening check-in', recurringEventId:'demoev3', start:{ dateTime: day(0) + 'T21:00:00' }, end:{ dateTime: day(0) + 'T21:15:00' } },
];
const demoMcp = { async callTool(server, tool, args = {}) {
  if (tool === 'list_events') { const a = args.startTime.slice(0,10), b = args.endTime.slice(0,10); return { payload: { events: calEvents.filter(e => { const d = (e.start.dateTime || e.start.date).slice(0,10); return d >= a && d < b; }) } }; }
  if (tool === 'delete_event') { const i = calEvents.findIndex(e => e.id === args.eventId); if (i >= 0) calEvents.splice(i, 1); return { payload: {} }; }
  if (tool === 'create_event') return { payload: { id: 'demonew' + Math.random().toString(36).slice(2, 8) } };
  return { payload: {} };
}, watchTool() { return () => {}; } };
window.LP_DEMO = { db: makeDb, ai: demoAi, mcp: demoMcp };
