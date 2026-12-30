(function () {
  const SESSION_KEY = 'haredi-household-session-v1';
  const API = '/api/household';

  let session = loadSession();
  let status = session ? 'idle' : 'solo';
  let lastError = '';
  let syncing = false;
  let syncWait = null;
  let timer = null;
  let failCount = 0;
  let backoffUntil = 0;
  let sessionGen = 0;
  const pendingLocalIds = new Set();
  const listeners = [];

  function lsGet(key) {
    if (window.BudgetStore && window.BudgetStore.lsGet) return window.BudgetStore.lsGet(key);
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function lsSet(key, value) {
    if (window.BudgetStore && window.BudgetStore.lsSet) return window.BudgetStore.lsSet(key, value);
    try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
  }

  function lsRemove(key) {
    if (window.BudgetStore && window.BudgetStore.lsRemove) return window.BudgetStore.lsRemove(key);
    try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }

  function loadSession() {
    try {
      const raw = lsGet(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.householdId || !parsed.key || !parsed.memberId || !parsed.token) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveSession() {
    if (!session) lsRemove(SESSION_KEY);
    else lsSet(SESSION_KEY, JSON.stringify(session));
  }

  function emit() {
    listeners.forEach((fn) => {
      try { fn(snapshot()); } catch (e) { /* ignore listener errors */ }
    });
  }

  function snapshot() {
    return {
      mode: session ? 'household' : 'solo',
      status,
      lastError,
      lastSyncAt: session && session.lastSyncAt ? session.lastSyncAt : '',
      householdId: session ? session.householdId : '',
      memberId: session ? session.memberId : '',
      memberName: session ? session.memberName : '',
      role: session ? session.role : '',
      creator: !!(session && session.creator),
      epoch: session ? session.epoch : 0,
      inviteSecret: session ? session.inviteSecret : '',
    };
  }

  function bytesToB64(bytes) {
    let s = '';
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
    return btoa(s);
  }

  function b64ToBytes(text) {
    const bin = atob(text);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function b64url(bytes) {
    return bytesToB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function randomBytes(n) {
    const out = new Uint8Array(n);
    crypto.getRandomValues(out);
    return out;
  }

  function randomId() {
    return Array.from(randomBytes(16)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function sha256hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function importKey(rawB64) {
    return crypto.subtle.importKey('raw', b64ToBytes(rawB64), 'AES-GCM', false, ['encrypt', 'decrypt']);
  }

  async function derivePassphraseKey(passphrase, householdId) {
    const base = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(passphrase),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: new TextEncoder().encode(`haredi-household:${householdId}`),
        iterations: 210000,
        hash: 'SHA-256',
      },
      base,
      256
    );
    return bytesToB64(bits);
  }

  async function encryptState(keyB64, state) {
    const key = await importKey(keyB64);
    const iv = randomBytes(12);
    const plain = new TextEncoder().encode(JSON.stringify(sharedPayload(state)));
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
    return `v1.${bytesToB64(iv)}.${bytesToB64(cipher)}`;
  }

  async function decryptState(keyB64, blob) {
    const parts = String(blob || '').split('.');
    if (parts.length !== 3 || parts[0] !== 'v1') throw new Error('blob');
    const key = await importKey(keyB64);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64ToBytes(parts[1]) },
      key,
      b64ToBytes(parts[2])
    );
    return JSON.parse(new TextDecoder().decode(plain));
  }

  function sharedPayload(state) {
    const copy = JSON.parse(JSON.stringify(state || {}));
    delete copy.lang;
    delete copy.lastCategory;
    return copy;
  }

  async function api(payload) {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    let data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    return { status: res.status, data };
  }

  function isConflict(res) {
    if (!res) return false;
    if (res.status === 409) return true;
    const err = res.data && res.data.error;
    return err === 'conflict' || err === 'epoch';
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function trackLocalEntry(entry) {
    if (entry && entry.id) pendingLocalIds.add(String(entry.id));
  }

  function missingPendingIds(state) {
    const have = new Set((state && state.entries || []).map((row) => String(row && row.id || '')).filter(Boolean));
    const missing = [];
    pendingLocalIds.forEach((id) => {
      if (!have.has(id)) missing.push(id);
    });
    return missing;
  }

  function clearPendingConfirmed(state) {
    const have = new Set((state && state.entries || []).map((row) => String(row && row.id || '')).filter(Boolean));
    Array.from(pendingLocalIds).forEach((id) => {
      if (have.has(id)) pendingLocalIds.delete(id);
    });
  }

  function applyRemotePayload(payload) {
    if (!payload || !payload.blob) return null;
    return decryptState(session.key, payload.blob).then((remote) => {
      const merged = window.BudgetStore.mergeHousehold(currentState(), remote);
      const allowed = Array.isArray(payload.memberIds) ? new Set(payload.memberIds) : null;
      if (allowed) {
        const now = new Date().toISOString();
        merged.members = (merged.members || []).map((member) => {
          if (allowed.has(member.id) || member.deleted) return member;
          return Object.assign({}, member, { deleted: true, updatedAt: now });
        });
      }
      applyMerged(merged);
      if (payload.rev != null) session.rev = payload.rev;
      if (payload.epoch != null) session.epoch = payload.epoch;
      if (payload.creatorId) session.creator = payload.creatorId === session.memberId;
      return session.rev;
    });
  }

  function inviteUrl(parts) {
    const base = `${location.origin}${location.pathname}`;
    if (parts.passphrase) return `${base}#join=${parts.householdId}.${parts.inviteSecret}.pass`;
    const keyPart = String(parts.key || '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    return `${base}#join=${parts.householdId}.${parts.inviteSecret}.${keyPart}`;
  }

  function keyFromInvite(part) {
    let text = String(part || '').replace(/-/g, '+').replace(/_/g, '/');
    while (text.length % 4) text += '=';
    return text;
  }

  function parseInvite(hash) {
    const raw = String(hash || '').replace(/^#/, '');
    const m = raw.match(/^join=([a-f0-9]{32})\.([A-Za-z0-9_-]{16,})\.(pass|[A-Za-z0-9+/=_-]+)$/);
    if (!m) return null;
    return {
      householdId: m[1],
      inviteSecret: m[2],
      key: m[3] === 'pass' ? '' : keyFromInvite(m[3]),
      passphrase: m[3] === 'pass',
    };
  }

  function currentState() {
    return window.AppState;
  }

  function applyMerged(next) {
    const state = currentState();
    if (!state || !next) return;
    const lang = state.lang;
    const lastCategory = state.lastCategory;
    Object.keys(state).forEach((k) => delete state[k]);
    Object.assign(state, next, { lang, lastCategory: lastCategory || next.lastCategory || {} });
    window.BudgetStore.save(state);
  }

  async function createHousehold(opts) {
    const name = String((opts && opts.name) || '').trim() || 'בעל';
    const role = opts && (opts.role === 'wife' || opts.role === 'other') ? opts.role : 'husband';
    const passphrase = String((opts && opts.passphrase) || '');
    const householdId = randomId();
    const inviteSecret = b64url(randomBytes(18));
    const memberId = randomId();
    const token = b64url(randomBytes(24));
    const key = passphrase ? await derivePassphraseKey(passphrase, householdId) : bytesToB64(randomBytes(32));
    const state = currentState();
    const now = new Date().toISOString();
    state.members = [{ id: memberId, name, role, updatedAt: now }];
    state.settingsUpdatedAt = now;
    const blob = await encryptState(key, state);
    const inviteHash = await sha256hex(inviteSecret);
    const res = await api({
      op: 'create',
      householdId,
      inviteHash,
      memberId,
      token,
      blob,
    });
    if (res.status !== 200 || res.data.ok === false) throw new Error(res.data.error || 'create');
    session = {
      householdId,
      inviteSecret,
      key,
      memberId,
      token,
      memberName: name,
      role,
      creator: true,
      epoch: res.data.epoch || 1,
      rev: res.data.rev || 1,
      passphrase: !!passphrase,
      lastSyncAt: now,
    };
    saveSession();
    status = 'synced';
    lastError = '';
    emit();
    return {
      invite: inviteUrl({ householdId, inviteSecret, key, passphrase: !!passphrase }),
      householdId,
    };
  }

  async function joinHousehold(opts) {
    const invite = opts && opts.invite ? opts.invite : parseInvite(location.hash);
    if (!invite) throw new Error('invite');
    const name = String((opts && opts.name) || '').trim() || 'אשה';
    const role = opts && (opts.role === 'husband' || opts.role === 'other') ? opts.role : 'wife';
    let key = invite.key;
    if (invite.passphrase) {
      const passphrase = String((opts && opts.passphrase) || '');
      if (!passphrase) throw new Error('passphrase');
      key = await derivePassphraseKey(passphrase, invite.householdId);
    }
    const inviteHash = await sha256hex(invite.inviteSecret);
    const memberId = randomId();
    const token = b64url(randomBytes(24));
    const res = await api({
      op: 'join',
      householdId: invite.householdId,
      inviteHash,
      memberId,
      token,
    });
    if (res.status !== 200 || res.data.ok === false) throw new Error(res.data.error || 'join');
    let remote;
    try {
      remote = await decryptState(key, res.data.blob);
    } catch (e) {
      try {
        await api({ op: 'leave', householdId: invite.householdId, memberId, token });
      } catch (leaveErr) { /* keep the current household session */ }
      throw new Error('decrypt');
    }
    const local = currentState();
    const merged = window.BudgetStore.mergeHousehold(local, remote);
    const now = new Date().toISOString();
    merged.members = (merged.members || []).filter((m) => m.id !== memberId);
    merged.members.push({ id: memberId, name, role, updatedAt: now });
    merged.settingsUpdatedAt = now;
    const previous = session ? Object.assign({}, session) : null;
    applyMerged(merged);
    session = {
      householdId: invite.householdId,
      inviteSecret: invite.inviteSecret,
      key,
      memberId,
      token,
      memberName: name,
      role,
      creator: false,
      epoch: res.data.epoch || 1,
      rev: res.data.rev || 1,
      passphrase: !!invite.passphrase,
      lastSyncAt: '',
    };
    saveSession();
    sessionGen += 1;
    status = 'idle';
    failCount = 0;
    backoffUntil = 0;
    if (previous && previous.householdId && previous.householdId !== invite.householdId && !previous.creator) {
      try {
        await api({
          op: 'leave',
          householdId: previous.householdId,
          memberId: previous.memberId,
          token: previous.token,
        });
      } catch (e) { /* new household is already active */ }
    }
    // Session is already saved. Catch-up failures must not reject join, or a
    // retry would create a second member. Still pull the latest rev before synced.
    try {
      await pullAndMerge();
      await syncNow({ force: true });
      const pulled = await api({
        op: 'pull',
        householdId: session.householdId,
        memberId: session.memberId,
        token: session.token,
      });
      if (pulled.data && pulled.data.error === 'auth') {
        status = 'revoked';
        lastError = 'revoked';
        emit();
      } else if (pulled.status === 200 && pulled.data && pulled.data.ok !== false && pulled.data.rev != null) {
        if (Number(pulled.data.epoch) !== Number(session.epoch)) {
          status = 'rekey';
          lastError = 'rekey';
          emit();
        } else if (Number(session.rev) < Number(pulled.data.rev)) {
          await applyRemotePayload(pulled.data);
        }
      }
      if (status !== 'revoked' && status !== 'rekey') {
        const serverRev = Number((pulled.data && pulled.data.rev) || 0);
        if (!(Number(session.rev) >= serverRev) || status !== 'synced') {
          status = navigator.onLine ? 'error' : 'offline';
          lastError = lastError || 'verify';
          emit();
        }
      }
    } catch (e) {
      if (status !== 'revoked' && status !== 'rekey') {
        status = navigator.onLine ? 'error' : 'offline';
        lastError = String(e && e.message ? e.message : e);
        emit();
      }
    }
    return snapshot();
  }

  async function pullAndMerge() {
    const res = await api({
      op: 'pull',
      householdId: session.householdId,
      memberId: session.memberId,
      token: session.token,
    });
    if (res.data && res.data.error === 'auth') {
      status = 'revoked';
      lastError = 'revoked';
      emit();
      throw new Error('revoked');
    }
    if (res.status !== 200 || res.data.ok === false) throw new Error(res.data.error || 'pull');
    if (Number(res.data.epoch) !== Number(session.epoch)) {
      status = 'rekey';
      lastError = 'rekey';
      emit();
      throw new Error('rekey');
    }
    await applyRemotePayload(res.data);
    return Number(res.data.rev);
  }

  async function pushMerged(baseRev) {
    const blob = await encryptState(session.key, currentState());
    const res = await api({
      op: 'push',
      householdId: session.householdId,
      memberId: session.memberId,
      token: session.token,
      epoch: session.epoch,
      baseRev,
      blob,
    });
    return res;
  }

  async function pushWithConflicts(startRev) {
    let rev = Number(startRev);
    let pushed = await pushMerged(rev);
    for (let attempt = 0; attempt < 8; attempt++) {
      if (pushed.status === 200 && pushed.data && pushed.data.ok === true && Number(pushed.data.rev) > Number(rev)) {
        return pushed;
      }
      if (!(isConflict(pushed) && pushed.data && pushed.data.blob)) {
        throw new Error((pushed.data && pushed.data.error) || 'push');
      }
      await applyRemotePayload(pushed.data);
      rev = Number(pushed.data.rev);
      await sleep(Math.min(2000, 120 * Math.pow(2, attempt)));
      pushed = await pushMerged(rev);
    }
    throw new Error((pushed.data && pushed.data.error) || 'conflict');
  }

  async function remoteMissingPending(payload) {
    if (!pendingLocalIds.size) return [];
    if (!payload || !payload.blob) return Array.from(pendingLocalIds);
    const remote = await decryptState(session.key, payload.blob);
    const remoteIds = new Set((remote.entries || []).map((row) => String(row && row.id || '')).filter(Boolean));
    const missing = [];
    pendingLocalIds.forEach((id) => {
      if (!remoteIds.has(id)) missing.push(id);
    });
    return missing;
  }

  async function verifyAfterPush(confirmedRev) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const res = await api({
        op: 'pull',
        householdId: session.householdId,
        memberId: session.memberId,
        token: session.token,
      });
      if (res.data && res.data.error === 'auth') {
        status = 'revoked';
        lastError = 'revoked';
        emit();
        throw new Error('revoked');
      }
      if (res.status !== 200 || res.data.ok === false) throw new Error(res.data.error || 'pull');
      if (Number(res.data.epoch) !== Number(session.epoch)) {
        status = 'rekey';
        lastError = 'rekey';
        emit();
        throw new Error('rekey');
      }
      if (Number(res.data.rev) < Number(confirmedRev)) return false;
      const missing = await remoteMissingPending(res.data);
      await applyRemotePayload(res.data);
      if (!missing.length) {
        clearPendingConfirmed(currentState());
        return Number(session.rev) >= Number(confirmedRev);
      }
      const repaired = await pushWithConflicts(Number(res.data.rev));
      if (!(repaired.status === 200 && repaired.data && repaired.data.ok && Number(repaired.data.rev) > 0)) return false;
      session.rev = Number(repaired.data.rev);
      confirmedRev = Number(repaired.data.rev);
      await sleep(Math.min(1500, 100 * Math.pow(2, attempt)));
    }
    return false;
  }

  function blockedStatus() {
    return status === 'revoked' || status === 'rekey';
  }

  async function syncNow(opts) {
    const force = !!(opts && opts.force);
    if (!session) {
      status = 'solo';
      emit();
      return snapshot();
    }
    if (blockedStatus() && !force) return snapshot();
    if (!force && Date.now() < backoffUntil) return snapshot();
    if (!navigator.onLine) {
      status = 'offline';
      emit();
      return snapshot();
    }
    if (syncing) {
      const pending = syncWait || Promise.resolve();
      if (!force) return pending.then(() => snapshot());
      // A forced sync (join/rejoin) must run against the current session even if
      // another sync was already in flight for a previous session.
      try { await pending; } catch (e) { /* previous sync already recorded its error */ }
    }
    if (syncing) return syncWait || snapshot();
    syncing = true;
    syncWait = runSync();
    return syncWait;
  }

  async function runSync() {
    const active = session;
    const gen = sessionGen;
    status = 'syncing';
    emit();
    try {
      if (!active || session !== active || sessionGen !== gen) {
        if (session && status === 'syncing') status = 'idle';
        return;
      }
      const rev = await pullAndMerge();
      if (!session || session !== active || sessionGen !== gen) {
        if (session && status === 'syncing') status = 'idle';
        return;
      }
      const pushed = await pushWithConflicts(rev);
      if (!session || session !== active || sessionGen !== gen) {
        if (session && status === 'syncing') status = 'idle';
        return;
      }
      if (!(pushed.status === 200 && pushed.data && pushed.data.ok === true && Number(pushed.data.rev) > 0)) {
        throw new Error((pushed.data && pushed.data.error) || 'push');
      }
      const confirmedRev = Number(pushed.data.rev);
      session.rev = confirmedRev;
      const verified = await verifyAfterPush(confirmedRev);
      if (!session || session !== active || sessionGen !== gen) {
        if (session && status === 'syncing') status = 'idle';
        return;
      }
      if (!verified || Number(session.rev) < confirmedRev || missingPendingIds(currentState()).length) {
        throw new Error('verify');
      }
      const latest = await api({
        op: 'pull',
        householdId: session.householdId,
        memberId: session.memberId,
        token: session.token,
      });
      if (latest.data && latest.data.error === 'auth') {
        status = 'revoked';
        lastError = 'revoked';
        emit();
        throw new Error('revoked');
      }
      if (latest.status !== 200 || !latest.data || latest.data.ok === false) {
        throw new Error((latest.data && latest.data.error) || 'pull');
      }
      if (Number(latest.data.epoch) !== Number(session.epoch)) {
        status = 'rekey';
        lastError = 'rekey';
        emit();
        throw new Error('rekey');
      }
      if (Number(session.rev) < Number(latest.data.rev)) {
        await applyRemotePayload(latest.data);
      }
      if (Number(session.rev) < Number(latest.data.rev) || missingPendingIds(currentState()).length) {
        throw new Error('verify');
      }
      clearPendingConfirmed(currentState());
      session.lastSyncAt = new Date().toISOString();
      saveSession();
      status = 'synced';
      lastError = '';
      failCount = 0;
      backoffUntil = 0;
    } catch (e) {
      if (session === active && sessionGen === gen) {
        if (status !== 'revoked' && status !== 'rekey') {
          status = navigator.onLine ? 'error' : 'offline';
          lastError = String(e && e.message ? e.message : e);
        }
        failCount += 1;
        const wait = Math.min(60000, 1000 * Math.pow(2, Math.min(failCount, 6)));
        backoffUntil = Date.now() + wait;
      }
    } finally {
      syncing = false;
      syncWait = null;
      emit();
    }
    return snapshot();
  }

  function schedule() {
    if (!session) return;
    clearTimeout(timer);
    timer = setTimeout(() => { syncNow(); }, 400);
  }

  async function leaveHousehold(opts) {
    if (!session) return;
    const forceLocal = !!(opts && opts.forceLocal);
    if (session.creator && !forceLocal) throw new Error('creator');
    if (!session.creator) {
      try {
        await api({
          op: 'leave',
          householdId: session.householdId,
          memberId: session.memberId,
          token: session.token,
        });
      } catch (e) { /* local leave still proceeds */ }
    }
    session = null;
    sessionGen += 1;
    saveSession();
    status = 'solo';
    lastError = '';
    failCount = 0;
    backoffUntil = 0;
    emit();
  }

  async function rotateKey(opts) {
    if (!session || !session.creator) throw new Error('creator');
    const passphrase = String((opts && opts.passphrase) || '');
    const inviteSecret = b64url(randomBytes(18));
    const key = passphrase
      ? await derivePassphraseKey(passphrase, session.householdId)
      : bytesToB64(randomBytes(32));
    const blob = await encryptState(key, currentState());
    const inviteHash = await sha256hex(inviteSecret);
    const res = await api({
      op: 'rotate',
      householdId: session.householdId,
      memberId: session.memberId,
      token: session.token,
      inviteHash,
      blob,
    });
    if (res.status !== 200 || res.data.ok === false) throw new Error(res.data.error || 'rotate');
    session.key = key;
    session.inviteSecret = inviteSecret;
    session.epoch = res.data.epoch;
    session.rev = res.data.rev;
    session.passphrase = !!passphrase;
    session.lastSyncAt = new Date().toISOString();
    saveSession();
    status = 'synced';
    emit();
    return inviteUrl({
      householdId: session.householdId,
      inviteSecret,
      key,
      passphrase: !!passphrase,
    });
  }

  async function revokeMember(memberId) {
    if (!session || !session.creator) throw new Error('creator');
    const res = await api({
      op: 'revoke',
      householdId: session.householdId,
      memberId: session.memberId,
      token: session.token,
      revokeId: memberId,
    });
    if (res.status !== 200 || res.data.ok === false) throw new Error(res.data.error || 'revoke');
    const state = currentState();
    const now = new Date().toISOString();
    state.members = state.members || [];
    const row = state.members.find((m) => m.id === memberId);
    if (row) {
      row.deleted = true;
      row.updatedAt = now;
    } else {
      state.members.push({ id: memberId, name: '', role: 'other', updatedAt: now, deleted: true });
    }
    window.BudgetStore.save(state);
    await syncNow({ force: true });
    return snapshot();
  }

  function currentInvite() {
    if (!session || !session.inviteSecret) return '';
    return inviteUrl({
      householdId: session.householdId,
      inviteSecret: session.inviteSecret,
      key: session.key,
      passphrase: session.passphrase,
    });
  }

  function start() {
    if (session) {
      status = navigator.onLine ? 'idle' : 'offline';
      syncNow();
      setInterval(() => { if (session && !blockedStatus()) syncNow(); }, 12000);
    }
    window.addEventListener('online', () => { if (session && !blockedStatus()) syncNow(); });
    window.addEventListener('offline', () => {
      if (!session) return;
      status = 'offline';
      emit();
    });
  }

  window.HouseholdSync = {
    snapshot,
    onChange(fn) { listeners.push(fn); },
    createHousehold,
    joinHousehold,
    syncNow: (opts) => syncNow(opts),
    schedule,
    leaveHousehold,
    rotateKey,
    revokeMember,
    currentInvite,
    parseInvite,
    start,
    stampEntry(entry) {
      if (!session || !entry) return entry;
      if (!entry.memberId) {
        entry.memberId = session.memberId;
        entry.memberName = session.memberName;
      }
      entry.updatedAt = new Date().toISOString();
      trackLocalEntry(entry);
      return entry;
    },
    note(kind, text) {
      if (!session) return;
      const state = currentState();
      if (!state) return;
      state.activity = state.activity || [];
      state.activity.push({
        id: window.BudgetStore.uid(),
        at: new Date().toISOString(),
        memberId: session.memberId,
        memberName: session.memberName,
        kind: kind || 'update',
        text: text || '',
      });
      state.activity = state.activity.slice(-80);
    },
  };
})();
