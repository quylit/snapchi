import fs from 'node:fs';
import path from 'node:path';

function getLatestMtimeMs(dirPath) {
  if (!fs.existsSync(dirPath)) return 0;
  let latest = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      latest = Math.max(latest, getLatestMtimeMs(full));
    } else if (entry.isFile()) {
      latest = Math.max(latest, fs.statSync(full).mtimeMs);
    }
  }
  return latest;
}

function assertFreshSingleFileBuild() {
  const distFile = path.resolve('dist', 'index.html');
  const srcDir = path.resolve('src');
  if (!fs.existsSync(distFile)) {
    throw new Error('[QA-CHECK] Khong tim thay dist/index.html. Hay chay Integrator (npm run build) truoc!');
  }
  const stat = fs.statSync(distFile);
  if (stat.size < 512) {
    throw new Error('[QA-CHECK] dist/index.html rong hoac bi loi dong goi!');
  }
  if (fs.existsSync(srcDir)) {
    const srcTime = getLatestMtimeMs(srcDir);
    if (srcTime > stat.mtimeMs + 1000) {
      throw new Error('[QA-CHECK] dist/index.html cu hon ma nguon src/! Hay chay lai npm run build truoc khi test.');
    }
  }
}

export async function globalSetup() {
  assertFreshSingleFileBuild();

  const testResultsDir = path.resolve('test-results');
  if (fs.existsSync(testResultsDir)) {
    fs.rmSync(testResultsDir, { recursive: true, force: true });
  }

  const evidenceDir = path.resolve('.ai', 'evidence', 'latest');
  fs.mkdirSync(evidenceDir, { recursive: true });
  for (const name of fs.readdirSync(evidenceDir)) {
    if (name === 'unit_tests.json') continue;
    fs.rmSync(path.join(evidenceDir, name), { recursive: true, force: true });
  }
  fs.mkdirSync(path.join(evidenceDir, 'videos'), { recursive: true });
}

export default globalSetup;
