import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';

const MAX_BLOB = 1_500_000;
const ID_RE = /^[a-f0-9]{32}$/;
const HASH_RE = /^[a-f0-9]{64}$/;

function storeName(deployContext) {
  if (deployContext === 'production') return 'households';
  const safe = String(deployContext || 'unknown').replace(/[^a-z0-9-]/gi, '');
  return `households-${safe || 'unknown'}`;
}

function households(name) {
  return getStore({ name, consistency: 'strong' });
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function sha256(text) {
  return createHash('sha256').update(String(text)).digest('hex');
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function validId(value) {
  return ID_RE.test(String(value || ''));
}

function validHash(value) {
  return HASH_RE.test(String(value || ''));
}

function validCipherBlob(blob) {
  if (!blob || blob.length > MAX_BLOB) return false;
  const parts = String(blob).split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const b64 = /^[A-Za-z0-9+/]+={0,2}$/;
  return b64.test(parts[1]) && b64.test(parts[2]) && parts[1].length >= 16 && parts[2].length >= 16;
}

function conflictBody(row) {
  return {
    ok: false,
    error: 'conflict',
    epoch: row.epoch,
    rev: row.rev,
    blob: row.blob,
    memberIds: (row.members || []).map((m) => m.id),
    creatorId: row.creatorId,
  };
}

async function readHousehold(store, id) {
  const entry = await households(store).getWithMetadata(id, { type: 'json', consistency: 'strong' });
  if (!entry || entry.data == null) return null;
  return { row: entry.data, etag: entry.etag };
}

async function writeHousehold(store, id, row, condition) {
  if (!condition || (!condition.onlyIfMatch && !condition.onlyIfNew)) {
    throw new Error('unconditional-write');
  }
  const result = await households(store).setJSON(id, row, condition);
  return !!(result && result.modified);
}

async function saveIfMatch(store, id, row, etag) {
  if (!etag) return false;
  return writeHousehold(store, id, row, { onlyIfMatch: etag });
}

function memberOf(row, memberId, token) {
  if (!row || !Array.isArray(row.members)) return null;
  const tokenHash = sha256(token || '');
  return row.members.find((m) => m.id === memberId && safeEqual(m.tokenHash, tokenHash)) || null;
}

export default async (req, context) => {
  const store = storeName(context && context.deploy && context.deploy.context);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (req.method !== 'POST') return json(405, { error: 'method' });

  let body;
  try {
    body = await req.json();
  } catch (e) {
    return json(400, { error: 'json' });
  }
  if (!body || typeof body !== 'object') return json(400, { error: 'body' });

  const op = String(body.op || '');
  const householdId = String(body.householdId || '');
  if (!validId(householdId)) return json(400, { error: 'household' });

  try {
    if (op === 'create') {
      if (!validHash(body.inviteHash) || !validId(body.memberId) || !body.token) {
        return json(400, { error: 'create' });
      }
      const blob = String(body.blob || '');
      if (!validCipherBlob(blob)) return json(400, { error: 'blob' });
      const row = {
        householdId,
        inviteHash: body.inviteHash,
        epoch: 1,
        rev: 1,
        creatorId: body.memberId,
        members: [{ id: body.memberId, tokenHash: sha256(body.token), joinedAt: new Date().toISOString() }],
        blob,
        updatedAt: new Date().toISOString(),
      };
      const written = await writeHousehold(store, householdId, row, { onlyIfNew: true });
      // Soft conflict: HTTP 200 so browsers do not console.error expected races.
      if (!written) return json(200, { ok: false, error: 'exists' });
      return json(200, { ok: true, epoch: 1, rev: 1 });
    }

    for (let attempt = 0; attempt < 8; attempt++) {
      const loaded = await readHousehold(store, householdId);
      if (!loaded) return json(404, { ok: false, error: 'missing' });
      const row = loaded.row;

      if (op === 'invite') {
        if (!validHash(body.inviteHash) || !safeEqual(row.inviteHash, body.inviteHash)) {
          return json(200, { ok: false, error: 'invite' });
        }
        return json(200, { ok: true, epoch: row.epoch, memberCount: (row.members || []).length });
      }

      if (op === 'join') {
        if (!validHash(body.inviteHash) || !safeEqual(row.inviteHash, body.inviteHash)) {
          return json(200, { ok: false, error: 'invite' });
        }
        if (!validId(body.memberId) || !body.token) return json(400, { error: 'join' });
        const members = row.members || [];
        if (members.length >= 12 && !members.some((m) => m.id === body.memberId)) {
          return json(200, { ok: false, error: 'full' });
        }
        if (!members.some((m) => m.id === body.memberId)) {
          members.push({ id: body.memberId, tokenHash: sha256(body.token), joinedAt: new Date().toISOString() });
          row.members = members;
          row.rev = Number(row.rev || 0) + 1;
          row.updatedAt = new Date().toISOString();
          if (!(await saveIfMatch(store, householdId, row, loaded.etag))) continue;
        }
        return json(200, { ok: true, epoch: row.epoch, rev: row.rev, blob: row.blob, creatorId: row.creatorId });
      }

      const member = memberOf(row, String(body.memberId || ''), String(body.token || ''));
      if (!member) return json(200, { ok: false, error: 'auth' });

      if (op === 'pull') {
        return json(200, {
          ok: true,
          epoch: row.epoch,
          rev: row.rev,
          blob: row.blob,
          creatorId: row.creatorId,
          memberIds: (row.members || []).map((m) => m.id),
        });
      }

      if (op === 'push') {
        const blob = String(body.blob || '');
        if (!validCipherBlob(blob)) return json(400, { error: 'blob' });
        if (Number(body.epoch) !== Number(row.epoch)) {
          // Soft conflict: HTTP 200 keeps expected races out of the browser console.
          return json(200, {
            ok: false,
            error: 'epoch',
            epoch: row.epoch,
            rev: row.rev,
            blob: row.blob,
            memberIds: (row.members || []).map((m) => m.id),
            creatorId: row.creatorId,
          });
        }
        if (Number(body.baseRev) !== Number(row.rev)) {
          console.log(JSON.stringify({
            household: householdId,
            op: 'push',
            event: 'rev-conflict',
            baseRev: Number(body.baseRev),
            serverRev: Number(row.rev),
          }));
          return json(200, conflictBody(row));
        }
        const nextRev = Number(row.rev || 0) + 1;
        row.blob = blob;
        row.rev = nextRev;
        row.updatedAt = new Date().toISOString();
        if (!(await saveIfMatch(store, householdId, row, loaded.etag))) {
          console.log(JSON.stringify({
            household: householdId,
            op: 'push',
            event: 'etag-conflict',
            baseRev: Number(body.baseRev),
            attempt,
          }));
          continue;
        }
        console.log(JSON.stringify({
          household: householdId,
          op: 'push',
          event: 'accepted',
          baseRev: Number(body.baseRev),
          rev: nextRev,
        }));
        return json(200, { ok: true, epoch: row.epoch, rev: nextRev });
      }

      if (op === 'rotate') {
        if (member.id !== row.creatorId) return json(200, { ok: false, error: 'creator' });
        if (!validHash(body.inviteHash)) return json(400, { error: 'invite' });
        const blob = String(body.blob || '');
        if (!validCipherBlob(blob)) return json(400, { error: 'blob' });
        row.inviteHash = body.inviteHash;
        row.epoch = Number(row.epoch || 1) + 1;
        row.rev = Number(row.rev || 0) + 1;
        row.blob = blob;
        row.members = [member];
        row.updatedAt = new Date().toISOString();
        if (!(await saveIfMatch(store, householdId, row, loaded.etag))) continue;
        return json(200, { ok: true, epoch: row.epoch, rev: row.rev });
      }

      if (op === 'revoke') {
        if (member.id !== row.creatorId) return json(200, { ok: false, error: 'creator' });
        const revokeId = String(body.revokeId || '');
        if (!validId(revokeId) || revokeId === row.creatorId) return json(400, { error: 'revoke' });
        row.members = (row.members || []).filter((m) => m.id !== revokeId);
        row.rev = Number(row.rev || 0) + 1;
        row.updatedAt = new Date().toISOString();
        if (!(await saveIfMatch(store, householdId, row, loaded.etag))) continue;
        return json(200, { ok: true, memberIds: row.members.map((m) => m.id) });
      }

      if (op === 'leave') {
        if (member.id === row.creatorId) return json(200, { ok: false, error: 'creator-leave' });
        row.members = (row.members || []).filter((m) => m.id !== member.id);
        row.rev = Number(row.rev || 0) + 1;
        row.updatedAt = new Date().toISOString();
        if (!(await saveIfMatch(store, householdId, row, loaded.etag))) continue;
        return json(200, { ok: true });
      }

      return json(400, { error: 'op' });
    }

    const latest = await readHousehold(store, householdId);
    if (!latest) return json(404, { ok: false, error: 'missing' });
    console.log(JSON.stringify({
      household: householdId,
      op,
      event: 'retry-exhausted',
      serverRev: Number(latest.row.rev),
    }));
    return json(200, conflictBody(latest.row));
  } catch (e) {
    console.error('household-error', String(e && e.message ? e.message : e));
    return json(500, { error: 'server' });
  }
};

export const config = {
  path: '/api/household',
  method: ['POST', 'OPTIONS'],
};
