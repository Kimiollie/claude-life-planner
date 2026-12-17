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
    weight: { goal: 72, targets: [[day(-28), 78], [day(-14), 77.2], [day(0), 76.5], [day(28), 75.5], [day(56), 74.5]] },
    credits: { done: 150, total: 240 },
    monthFocus: { [M]: 'Finish the portfolio and send 20 applications' },
  },
  'goals/g1': { level: 'year', period: Y, title: 'Job signed by autumn', short: 'Job', order: 1 },
  'goals/g2': { level: 'year', period: Y, title: 'Graduate', short: 'Studies', order: 2, metric: 'credits' },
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

function makeDb() {
  const store = new Map(Object.entries(JSON.parse(JSON.stringify(seed))));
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
window.LP_DEMO = { db: makeDb };
