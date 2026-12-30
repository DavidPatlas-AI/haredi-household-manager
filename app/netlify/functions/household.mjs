import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';

const MAX_BLOB = 1_500_000;
const ID_RE = /^[a-f0-9]{32}$/;
const HASH_RE = /^[a-f0-9]{64}$/;

function storeName() {
  const ctx = process.env.CONTEXT || 'production';
  return ctx === 'production' ? 'households' : `households-${ctx}`;
}

function households() {
  return getStore({ name: storeName(), consistency: 'strong' });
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

async function readHousehold(id) {
  const row = await households().get(id, { type: 'json', consistency: 'strong' });
  return row || null;
}

async function writeHousehold(id, row, onlyIfNew) {
  const opts = onlyIfNew ? { onlyIfNew: true } : undefined;
  const result = await households().setJSON(id, row, opts);
  return result;
}

function memberOf(row, memberId, token) {
  if (!row || !Array.isArray(row.members)) return null;
  const tokenHash = sha256(token || '');
  return row.members.find((m) => m.id === memberId && safeEqual(m.tokenHash, tokenHash)) || null;
}

export default async (req) => {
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
      if (!blob || blob.length > MAX_BLOB) return json(400, { error: 'blob' });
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
      const written = await writeHousehold(householdId, row, true);
      if (written && written.modified === false) return json(200, { ok: false, error: 'exists' });
      return json(200, { ok: true, epoch: 1, rev: 1 });
    }

    const row = await readHousehold(householdId);
    if (!row) return json(200, { ok: false, error: 'missing' });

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
      if (members.length >= 12) return json(200, { ok: false, error: 'full' });
      if (!members.some((m) => m.id === body.memberId)) {
        members.push({ id: body.memberId, tokenHash: sha256(body.token), joinedAt: new Date().toISOString() });
        row.members = members;
        row.updatedAt = new Date().toISOString();
        await writeHousehold(householdId, row, false);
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
      if (!blob || blob.length > MAX_BLOB) return json(400, { error: 'blob' });
      if (Number(body.epoch) !== Number(row.epoch)) {
        return json(200, { ok: false, error: 'epoch', epoch: row.epoch, rev: row.rev, blob: row.blob });
      }
      if (Number(body.baseRev) !== Number(row.rev)) {
        return json(200, { ok: false, error: 'conflict', epoch: row.epoch, rev: row.rev, blob: row.blob });
      }
      row.blob = blob;
      row.rev = Number(row.rev || 0) + 1;
      row.updatedAt = new Date().toISOString();
      await writeHousehold(householdId, row, false);
      return json(200, { ok: true, epoch: row.epoch, rev: row.rev });
    }

    if (op === 'rotate') {
      if (member.id !== row.creatorId) return json(200, { ok: false, error: 'creator' });
      if (!validHash(body.inviteHash)) return json(400, { error: 'invite' });
      const blob = String(body.blob || '');
      if (!blob || blob.length > MAX_BLOB) return json(400, { error: 'blob' });
      row.inviteHash = body.inviteHash;
      row.epoch = Number(row.epoch || 1) + 1;
      row.rev = Number(row.rev || 0) + 1;
      row.blob = blob;
      row.members = [member];
      row.updatedAt = new Date().toISOString();
      await writeHousehold(householdId, row, false);
      return json(200, { ok: true, epoch: row.epoch, rev: row.rev });
    }

    if (op === 'revoke') {
      if (member.id !== row.creatorId) return json(200, { ok: false, error: 'creator' });
      const revokeId = String(body.revokeId || '');
      if (!validId(revokeId) || revokeId === row.creatorId) return json(400, { error: 'revoke' });
      row.members = (row.members || []).filter((m) => m.id !== revokeId);
      row.updatedAt = new Date().toISOString();
      await writeHousehold(householdId, row, false);
      return json(200, { ok: true, memberIds: row.members.map((m) => m.id) });
    }

    if (op === 'leave') {
      if (member.id === row.creatorId) return json(400, { error: 'creator-leave' });
      row.members = (row.members || []).filter((m) => m.id !== member.id);
      row.updatedAt = new Date().toISOString();
      await writeHousehold(householdId, row, false);
      return json(200, { ok: true });
    }

    return json(400, { error: 'op' });
  } catch (e) {
    return json(500, { error: 'server' });
  }
};

export const config = {
  path: '/api/household',
  method: ['POST', 'OPTIONS'],
};
