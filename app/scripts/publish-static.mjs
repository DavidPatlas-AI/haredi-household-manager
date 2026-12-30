import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const files = [
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'README.md',
  'SHARED_ACCOUNT.md',
  'css',
  'js',
  'vendor',
  'icons',
  'data',
];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const name of files) {
  const from = join(root, name);
  if (!existsSync(from)) continue;
  cpSync(from, join(dist, name), { recursive: true });
}
