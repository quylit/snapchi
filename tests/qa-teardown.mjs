import fs from 'node:fs';
import path from 'node:path';

function findFilesByExt(dirPath, ext, acc = []) {
  if (!fs.existsSync(dirPath)) return acc;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      findFilesByExt(full, ext, acc);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(ext)) {
      acc.push(full);
    }
  }
  return acc;
}

export async function globalTeardown() {
  const evidenceDir = path.resolve('.ai', 'evidence', 'latest');
  fs.mkdirSync(evidenceDir, { recursive: true });

  const partFiles = fs
    .readdirSync(evidenceDir)
    .filter((f) => f.startsWith('_part_') && f.endsWith('.json'))
    .sort();

  if (partFiles.length > 0) {
    const mergedStates = {};
    const mergedConsoleErrors = [];
    const mergedUiAudits = {};

    const existingStatesPath = path.join(evidenceDir, 'states.json');
    if (fs.existsSync(existingStatesPath)) {
      try {
        Object.assign(mergedStates, JSON.parse(fs.readFileSync(existingStatesPath, 'utf8')));
      } catch {}
    }

    const existingConsolePath = path.join(evidenceDir, 'console.json');
    if (fs.existsSync(existingConsolePath)) {
      try {
        const prev = JSON.parse(fs.readFileSync(existingConsolePath, 'utf8'));
        if (Array.isArray(prev.consoleErrors)) mergedConsoleErrors.push(...prev.consoleErrors);
      } catch {}
    }

    for (const file of partFiles) {
      const full = path.join(evidenceDir, file);
      try {
        const data = JSON.parse(fs.readFileSync(full, 'utf8'));
        if (data.states && typeof data.states === 'object') {
          Object.assign(mergedStates, data.states);
        }
        if (Array.isArray(data.consoleErrors)) {
          mergedConsoleErrors.push(...data.consoleErrors);
        }
        if (data.uiAudit && typeof data.uiAudit === 'object') {
          Object.assign(mergedUiAudits, data.uiAudit);
        }
      } catch {}
      fs.rmSync(full, { force: true });
    }

    fs.writeFileSync(existingStatesPath, JSON.stringify(mergedStates, null, 2));
    fs.writeFileSync(existingConsolePath, JSON.stringify({ consoleErrors: mergedConsoleErrors }, null, 2));
    if (Object.keys(mergedUiAudits).length > 0) {
      fs.writeFileSync(path.join(evidenceDir, 'ui_audit.json'), JSON.stringify(mergedUiAudits, null, 2));
    }
  }

  const testResultsDir = path.resolve('test-results');
  const rawVideos = findFilesByExt(testResultsDir, '.webm').sort();
  const videosDir = path.join(evidenceDir, 'videos');
  fs.mkdirSync(videosDir, { recursive: true });

  const videosManifest = [];
  rawVideos.forEach((srcVideo, idx) => {
    const folderName = path.basename(path.dirname(srcVideo))
      .replace(/^regression-/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 60);
    const indexPrefix = String(idx + 1).padStart(2, '0');
    const destName = `${indexPrefix}_${folderName || 'session'}.webm`;
    const destPath = path.join(videosDir, destName);
    fs.copyFileSync(srcVideo, destPath);
    const stat = fs.statSync(destPath);
    videosManifest.push({
      file: `videos/${destName}`,
      bytes: stat.size,
      recordedAt: new Date(stat.mtimeMs).toISOString(),
    });
  });

  const rawTraces = findFilesByExt(testResultsDir, 'trace.zip').sort();
  const tracesManifest = [];
  if (rawTraces.length > 0) {
    const tracesDir = path.join(evidenceDir, 'traces');
    fs.mkdirSync(tracesDir, { recursive: true });
    rawTraces.forEach((srcTrace, idx) => {
      const folderName = path.basename(path.dirname(srcTrace))
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .slice(0, 60);
      const destName = `${String(idx + 1).padStart(2, '0')}_${folderName}_trace.zip`;
      const destPath = path.join(tracesDir, destName);
      fs.copyFileSync(srcTrace, destPath);
      tracesManifest.push(`traces/${destName}`);
    });
  }

  fs.writeFileSync(
    path.join(evidenceDir, 'videos_manifest.json'),
    JSON.stringify({ count: videosManifest.length, videos: videosManifest, failureTraces: tracesManifest }, null, 2)
  );
}

export default globalTeardown;
