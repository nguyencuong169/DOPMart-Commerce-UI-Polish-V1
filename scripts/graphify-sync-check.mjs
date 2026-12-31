import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const MANIFEST_PATH = join(ROOT, 'graphify-out', 'manifest.json');

const md5 = content => createHash('md5').update(content).digest('hex');
function matchesSourceHash(content, expected) {
  if (md5(content) === expected) return true;
  // Git's core.autocrlf may change only checkout line endings across platforms.
  // Never normalize binary or invalid UTF-8 data, or ignore other text changes.
  const text = content.toString('utf8');
  if (content.includes(0) || !Buffer.from(text,'utf8').equals(content)) return false;
  const lf = text.replace(/\r\n/g, '\n');
  return md5(lf) === expected || md5(lf.replace(/\n/g, '\r\n')) === expected;
}

function selfTest() {
  const lf=Buffer.from('a\nb\n');
  const crlf=Buffer.from('a\r\nb\r\n');
  assert(matchesSourceHash(lf, md5(lf)));
  assert(matchesSourceHash(crlf, md5(lf)));
  assert(matchesSourceHash(lf, md5(crlf)));
  assert(!matchesSourceHash(Buffer.from('a\r\nc\r\n'), md5(lf)));
  assert(!matchesSourceHash(Buffer.from([0,13,10]), md5(Buffer.from([0,10]))));
  assert(!matchesSourceHash(Buffer.from([0xff,13,10]), md5(Buffer.from([0xff,10]))));
  console.log('Graphify checksum self-tests passed (6).');
}


function main() {
  if (!existsSync(MANIFEST_PATH)) {
    console.error('❌ graphify-out/manifest.json không tồn tại. Chạy /graphify --update trước khi commit.');
    process.exit(1);
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (err) {
    console.error('❌ Không thể đọc graphify-out/manifest.json:', err.message);
    process.exit(1);
  }

  const outdated = [];
  const missing = [];

  for (const [filePath, info] of Object.entries(manifest)) {
    const fullPath = join(ROOT, filePath);

    if (!existsSync(fullPath)) {
      // File đã bị xóa khỏi source → manifest lỗi thời
      missing.push(filePath);
      continue;
    }

    // Git tạo mtime mới khi checkout. Đối chiếu nội dung theo định dạng ast_hash của Graphify.
    if (!matchesSourceHash(readFileSync(fullPath), info.ast_hash)) {
      outdated.push(filePath);
    }
  }

  let failed = false;

  if (missing.length > 0) {
    failed = true;
    console.error(`❌ ${missing.length} file trong manifest đã bị xóa khỏi source:`);
    for (const f of missing.slice(0, 20)) {
      console.error(`   - ${f}`);
    }
    if (missing.length > 20) {
      console.error(`   ... và ${missing.length - 20} file khác`);
    }
  }

  if (outdated.length > 0) {
    failed = true;
    console.error(`❌ ${outdated.length} file source đã thay đổi sau lần graphify quét gần đây nhất:`);
    for (const f of outdated.slice(0, 20)) {
      console.error(`   - ${f}`);
    }
    if (outdated.length > 20) {
      console.error(`   ... và ${outdated.length - 20} file khác`);
    }
    console.error('\n👉 Chạy `/graphify --update` và commit kèm graphify-out/ trước khi push.');
  }

  if (!failed) {
    console.log('✅ graphify-out/ đã đồng bộ với source code.');
  }

  process.exit(failed ? 1 : 0);
}

if (process.argv.includes('--self-test')) selfTest();
else main();
