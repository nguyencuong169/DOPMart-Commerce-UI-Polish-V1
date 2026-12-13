import { readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const MANIFEST_PATH = join(ROOT, 'graphify-out', 'manifest.json');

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

    const actualMtime = statSync(fullPath).mtimeMs;
    const manifestMtime = info.mtime ? info.mtime * 1000 : 0;
    const manifestSeen = info.seen ? info.seen * 1000 : 0;
    const manifestTime = Math.max(manifestMtime, manifestSeen);

    // Nếu file được sửa sau khi graphify quét → cần rebuild
    if (actualMtime > manifestTime + 1000) {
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

main();
