/* Persistence: IndexedDB first, localStorage as a mirror and fallback.
   Every save keeps the last good copy; damaged data is set aside, never overwritten.
   Daily snapshots (last 10) let a family go back. */
(function () {
  const DB = 'haredi-budget', OS = 'kv', KEY = 'state', LS = 'hb.state', SCHEMA = 3;
  let db = null, lastError = null, listeners = [];

  function blank() {
    return {
      schema: SCHEMA, created: new Date().toISOString(), lang: 'he',
      setupDone: false, setupStep: 0,
      settings: { maaserOn: false, maaserPct: 10, storage: 'device', email: '', theme: 'auto', usdRate: 0, lastBackup: null, driveFileId: null },
      members: [], // {id, name, role: 'parent'|'child', born: yyyy|null}
      plan: [],    // {id, cat, member|null, amount (agorot), note, est}
      tx: [],      // {id, date, kind: exp|inc|refund, amount, cat, member, pay, cls, note, fromFund, src, hash}
      fund: [],    // {id, date, amount (+deposit / -withdraw), note}
      debts: [],   // {id, name, type, original, balance, monthly, left, urgency, note}
      assets: [],  // {id, kind, name, value}
      owed: [],    // {id, name, amount, due}  people who owe the family
      goals: [],   // {id, name, target, date, saved}
      events: [],  // {id, type, name, date, lines:[{id, name, planned, actual, prio}]}
      wants: [],   // {id, text, kind: want|need, date}
      notes: { conclusions: '', problems: '' },
      docs: {}     // checklist id -> true
    };
  }

  function idb() {
    return new Promise(res => {
      if (!('indexedDB' in window)) return res(null);
      try {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(OS);
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  function idbGet(k) {
    return new Promise(res => {
      if (!db) return res(undefined);
      try { const q = db.transaction(OS).objectStore(OS).get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }
      catch (e) { res(undefined); }
    });
  }
  function idbPut(k, v) {
    return new Promise((res, rej) => {
      if (!db) return rej(new Error('no-idb'));
      try {
        const t = db.transaction(OS, 'readwrite'); t.objectStore(OS).put(v, k);
        t.oncomplete = () => res(); t.onerror = () => rej(t.error || new Error('idb')); t.onabort = () => rej(t.error || new Error('idb-abort'));
      } catch (e) { rej(e); }
    });
  }

  function valid(s) {
    return s && typeof s === 'object' && Array.isArray(s.tx) && Array.isArray(s.plan) && Array.isArray(s.members) && s.settings;
  }
  function migrate(s) {
    const b = blank();
    for (const k of Object.keys(b)) if (s[k] === undefined) s[k] = b[k];
    s.settings = Object.assign(b.settings, s.settings || {});
    const L = window.Catalog.LEGACY;
    s.plan.forEach(p => { if (L[p.cat]) p.cat = L[p.cat]; });
    s.tx.forEach(t => { if (L[t.cat]) t.cat = L[t.cat]; if (t.amount < 0) { t.amount = -t.amount; t.kind = t.kind === 'exp' ? 'refund' : t.kind; } });
    s.schema = SCHEMA;
    return s;
  }

  async function load() {
    db = await idb();
    let raw = await idbGet(KEY), from = 'idb', problem = null;
    if (raw === undefined) { try { raw = localStorage.getItem(LS); from = 'ls'; } catch (e) { raw = null; } }
    if (raw == null) return { state: blank(), problem: null };
    let s = null;
    try { s = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { s = null; }
    if (!valid(s)) {
      // Keep the damaged copy aside, then fall back to the newest snapshot.
      const stamp = Date.now();
      try { localStorage.setItem('hb.damaged.' + stamp, typeof raw === 'string' ? raw : JSON.stringify(raw)); } catch (e) {}
      try { await idbPut('damaged.' + stamp, raw); } catch (e) {}
      const snaps = await snapshots();
      const good = snaps.find(x => valid(x.state));
      problem = good ? { kind: 'restored', at: good.at } : { kind: 'damaged' };
      s = good ? good.state : blank();
    }
    return { state: migrate(s), problem, from };
  }

  async function save(state) {
    const json = JSON.stringify(state);
    let okIdb = false, okLs = false;
    try { await idbPut(KEY, json); okIdb = true; } catch (e) { lastError = e; }
    try { localStorage.setItem(LS, json); okLs = true; } catch (e) { lastError = e; }
    const ok = okIdb || okLs;
    if (ok) { lastError = null; await dailySnapshot(state, json); }
    listeners.forEach(f => f(ok, lastError));
    return ok;
  }

  async function snapshots() {
    let list = await idbGet('snapshots');
    if (!list) { try { list = JSON.parse(localStorage.getItem('hb.snapshots') || '[]'); } catch (e) { list = []; } }
    return (list || []).map(x => { try { return { at: x.at, state: JSON.parse(x.json) }; } catch (e) { return { at: x.at, state: null }; } });
  }
  async function dailySnapshot(state, json) {
    const day = new Date().toISOString().slice(0, 10);
    let list = (await idbGet('snapshots')) || [];
    if (list[0] && list[0].day === day) list[0] = { day, at: new Date().toISOString(), json };
    else list.unshift({ day, at: new Date().toISOString(), json });
    list = list.slice(0, 10);
    try { await idbPut('snapshots', list); } catch (e) { try { localStorage.setItem('hb.snapshots', JSON.stringify(list.slice(0, 3))); } catch (e2) {} }
  }
  // Before a restore or a reset, keep what is there now.
  async function keepCopy(state, why) {
    let list = (await idbGet('snapshots')) || [];
    list.unshift({ day: 'before-' + why, at: new Date().toISOString(), json: JSON.stringify(state) });
    try { await idbPut('snapshots', list.slice(0, 12)); } catch (e) { try { localStorage.setItem('hb.before.' + why, JSON.stringify(state)); } catch (e2) {} }
  }

  window.Store = { blank, load, save, snapshots, keepCopy, valid, migrate, onSave: f => listeners.push(f), get error() { return lastError; } };
})();
