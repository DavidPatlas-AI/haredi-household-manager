import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createHash, timingSafeEqual, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'app');
const port = Number(process.env.PORT || 8765);
const households = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.md': 'text/plain; charset=utf-8',
};

function sha256(text) {
  return createHash('sha256').update(String(text)).digest('hex');
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function send(res, status, body, type) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    'content-type': type || 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(data);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

function validCipherBlob(blob) {
  const text = String(blob || '');
  if (!text || text.length > 1500000) return false;
  const parts = text.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const b64 = /^[A-Za-z0-9+/]+={0,2}$/;
  return b64.test(parts[1]) && b64.test(parts[2]) && parts[1].length >= 16 && parts[2].length >= 16;
}

function memberOf(row, memberId, token) {
  const tokenHash = sha256(token || '');
  return (row.members || []).find((m) => m.id === memberId && safeEqual(m.tokenHash, tokenHash)) || null;
}

function nextEtag() {
  return `"${randomBytes(8).toString('hex')}"`;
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

function getRow(id) {
  const entry = households.get(id);
  if (!entry) return null;
  return { row: structuredClone(entry.row), etag: entry.etag };
}

function saveIfMatch(id, row, etag) {
  const current = households.get(id);
  if (!current || current.etag !== etag) return false;
  households.set(id, { row: structuredClone(row), etag: nextEtag() });
  return true;
}

async function handleApi(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  let body;
  try { body = JSON.parse(await readBody(req)); } catch (e) { return send(res, 400, { error: 'json' }); }
  const op = String(body.op || '');
  const householdId = String(body.householdId || '');
  if (!/^[a-f0-9]{32}$/.test(householdId)) return send(res, 400, { error: 'household' });

  if (op === 'create') {
    if (!validCipherBlob(body.blob)) return send(res, 400, { error: 'blob' });
    if (households.has(householdId)) return send(res, 409, { ok: false, error: 'exists' });
    const row = {
      householdId,
      inviteHash: body.inviteHash,
      epoch: 1,
      rev: 1,
      creatorId: body.memberId,
      members: [{ id: body.memberId, tokenHash: sha256(body.token), joinedAt: new Date().toISOString() }],
      blob: String(body.blob || ''),
      updatedAt: new Date().toISOString(),
    };
    households.set(householdId, { row, etag: nextEtag() });
    return send(res, 200, { ok: true, epoch: 1, rev: 1 });
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const loaded = getRow(householdId);
    if (!loaded) return send(res, 404, { ok: false, error: 'missing' });
    const row = loaded.row;

    if (op === 'invite') {
      if (!safeEqual(row.inviteHash, body.inviteHash)) return send(res, 200, { ok: false, error: 'invite' });
      return send(res, 200, { ok: true, epoch: row.epoch, memberCount: row.members.length });
    }

    if (op === 'join') {
      if (!safeEqual(row.inviteHash, body.inviteHash)) return send(res, 200, { ok: false, error: 'invite' });
      if (!row.members.some((m) => m.id === body.memberId)) {
        row.members.push({ id: body.memberId, tokenHash: sha256(body.token), joinedAt: new Date().toISOString() });
        row.rev = Number(row.rev || 0) + 1;
        row.updatedAt = new Date().toISOString();
        if (!saveIfMatch(householdId, row, loaded.etag)) continue;
      }
      return send(res, 200, { ok: true, epoch: row.epoch, rev: row.rev, blob: row.blob, creatorId: row.creatorId });
    }

    const member = memberOf(row, String(body.memberId || ''), String(body.token || ''));
    if (!member) return send(res, 200, { ok: false, error: 'auth' });

    if (op === 'pull') {
      return send(res, 200, {
        ok: true,
        epoch: row.epoch,
        rev: row.rev,
        blob: row.blob,
        creatorId: row.creatorId,
        memberIds: row.members.map((m) => m.id),
      });
    }

    if (op === 'push') {
      if (!validCipherBlob(body.blob)) return send(res, 400, { error: 'blob' });
      if (Number(body.epoch) !== Number(row.epoch)) {
        return send(res, 409, {
          ok: false,
          error: 'epoch',
          epoch: row.epoch,
          rev: row.rev,
          blob: row.blob,
          memberIds: row.members.map((m) => m.id),
          creatorId: row.creatorId,
        });
      }
      if (Number(body.baseRev) !== Number(row.rev)) {
        return send(res, 409, conflictBody(row));
      }
      const nextRev = Number(row.rev || 0) + 1;
      row.blob = String(body.blob || '');
      row.rev = nextRev;
      row.updatedAt = new Date().toISOString();
      if (!saveIfMatch(householdId, row, loaded.etag)) continue;
      return send(res, 200, { ok: true, epoch: row.epoch, rev: nextRev });
    }

    if (op === 'rotate') {
      if (!validCipherBlob(body.blob)) return send(res, 400, { error: 'blob' });
      if (member.id !== row.creatorId) return send(res, 200, { ok: false, error: 'creator' });
      row.inviteHash = body.inviteHash;
      row.epoch += 1;
      row.rev += 1;
      row.blob = String(body.blob || '');
      row.members = [member];
      row.updatedAt = new Date().toISOString();
      if (!saveIfMatch(householdId, row, loaded.etag)) continue;
      return send(res, 200, { ok: true, epoch: row.epoch, rev: row.rev });
    }

    if (op === 'revoke') {
      if (member.id !== row.creatorId) return send(res, 200, { ok: false, error: 'creator' });
      row.members = row.members.filter((m) => m.id !== body.revokeId);
      row.rev = Number(row.rev || 0) + 1;
      row.updatedAt = new Date().toISOString();
      if (!saveIfMatch(householdId, row, loaded.etag)) continue;
      return send(res, 200, { ok: true, memberIds: row.members.map((m) => m.id) });
    }

    if (op === 'leave') {
      if (member.id === row.creatorId) return send(res, 400, { error: 'creator-leave' });
      row.members = row.members.filter((m) => m.id !== member.id);
      row.rev = Number(row.rev || 0) + 1;
      row.updatedAt = new Date().toISOString();
      if (!saveIfMatch(householdId, row, loaded.etag)) continue;
      return send(res, 200, { ok: true });
    }

    return send(res, 400, { error: 'op' });
  }

  const latest = getRow(householdId);
  if (!latest) return send(res, 404, { ok: false, error: 'missing' });
  return send(res, 409, conflictBody(latest.row));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === '/api/household') {
    await handleApi(req, res);
    return;
  }
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = normalize(join(root, rel));
  if (!file.startsWith(root)) return send(res, 403, 'forbidden', 'text/plain');
  try {
    const info = await stat(file);
    if (!info.isFile()) return send(res, 404, 'missing', 'text/plain');
    const data = await readFile(file);
    send(res, 200, data, MIME[extname(file)] || 'application/octet-stream');
  } catch (e) {
    send(res, 404, 'missing', 'text/plain');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`local sync server http://127.0.0.1:${port}`);
});
