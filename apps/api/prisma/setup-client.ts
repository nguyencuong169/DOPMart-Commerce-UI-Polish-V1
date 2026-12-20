import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, rmdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const schema = 'prisma/schema.prisma';
const cli = require.resolve('prisma/build/index.js');

function currentWindowsClient() {
  const fromClient = createRequire(require.resolve('@prisma/client'));
  let dir: string;
  try {
    dir = dirname(fromClient.resolve('.prisma/client/default'));
    const version = require('@prisma/client').Prisma?.prismaVersion?.client;
    if (version !== require('@prisma/client/package.json').version ||
        version !== require('prisma/package.json').version) return false;
  } catch {
    return false; // A fresh install may have only the placeholder client.
  }
  const generated = join(dir, 'schema.prisma');
  if (!existsSync(generated) || !existsSync(join(dir, 'query_engine-windows.dll.node'))) return false;

  // Prisma stores a formatted schema. Format a private copy, never the source file.
  const temp = mkdtempSync(join(tmpdir(), 'dopmart-prisma-'));
  const copy = join(temp, 'schema.prisma');
  try {
    copyFileSync(schema, copy);
    execFileSync(process.execPath, [cli, 'format', '--schema', copy], { stdio: ['ignore', 'ignore', 'inherit'] });
    const read = (file: string) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    return read(copy) === read(generated);
  } finally {
    rmSync(copy, { force: true });
    rmdirSync(temp);
  }
}

export function ensureSetupClient() {
  // Windows prevents Prisma from replacing the native engine while Nest has it loaded.
  if (process.platform === 'win32' && currentWindowsClient()) {
    console.log('Prisma Client matches schema.prisma. Reusing the Windows engine.');
    return;
  }
  try {
    execFileSync(process.execPath, [cli, 'generate', '--schema', schema], { stdio: 'inherit' });
  } catch (error) {
    if (process.platform === 'win32') {
      console.error('If Windows reports EPERM on query_engine-windows.dll.node, stop the API and its watcher, then retry db:setup. Nothing was reset.');
    }
    throw error;
  }
}
