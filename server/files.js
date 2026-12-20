// FileStore：不可变 artifact/导出文件落盘、路径穿越防护、原子写入与健康检查。
import { mkdirSync, writeFileSync, readFileSync, unlinkSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { sha256Hex } from './hash.js';

const SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

function safeSegment(value, label) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 160 || !SEGMENT_RE.test(value) || value === '.' || value === '..') {
    throw new Error(`非法路径片段 ${label}: ${String(value)}`);
  }
  return value;
}

export class FileStore {
  constructor({ dataDir, root }) {
    if (!dataDir) throw new Error('FileStore 需要 dataDir');
    this.dataDir = resolve(dataDir);
    this.baseDir = resolve(this.dataDir, 'files');
    this.root = root || null;
  }

  resolveInside(...segments) {
    const base = this.baseDir;
    const target = resolve(base, ...segments);
    if (target !== base && !target.startsWith(base + sep)) {
      throw new Error('路径穿越已拒绝');
    }
    return target;
  }

  writeArtifact(runId, artifact) {
    safeSegment(runId, 'runId');
    safeSegment(artifact.id, 'artifactId');
    const relPath = join('runs', runId, 'artifacts', `${artifact.id}.json`).split('\\').join('/');
    const abs = this.resolveInside(...relPath.split('/'));
    mkdirSync(dirname(abs), { recursive: true });
    const content = `${JSON.stringify(artifact, null, 2)}\n`;
    const bytes = Buffer.byteLength(content, 'utf8');
    const sha256 = sha256Hex(content);
    try {
      writeFileSync(abs, content, { encoding: 'utf8', flag: 'wx' });
    } catch (err) {
      if (err && err.code === 'EEXIST') {
        const existing = readFileSync(abs, 'utf8');
        if (sha256Hex(existing) === sha256) {
          return { relPath, bytes, sha256, existed: true };
        }
        const error = new Error(`artifact 文件不可变冲突：${relPath}`);
        error.code = 'ARTIFACT_IMMUTABLE_VIOLATION';
        throw error;
      }
      throw err;
    }
    return { relPath, bytes, sha256, existed: false };
  }

  /**
   * 写入导出文件到 content-addressed 目录；返回每个文件与组合哈希。
   * files: { name: contentString }
   */
  writeExportFiles(runId, files) {
    safeSegment(runId, 'runId');
    const names = Object.keys(files).sort();
    const combined = names.map((name) => `${name}\n${sha256Hex(files[name])}`).join('\n');
    const exportHash = sha256Hex(combined);
    const short = exportHash.slice(0, 12);
    const results = {};
    for (const name of names) {
      safeSegment(name, 'fileName');
      const content = String(files[name]);
      const relPath = join('runs', runId, 'exports', short, name).split('\\').join('/');
      const abs = this.resolveInside(...relPath.split('/'));
      mkdirSync(dirname(abs), { recursive: true });
      const bytes = Buffer.byteLength(content, 'utf8');
      const sha256 = sha256Hex(content);
      try {
        writeFileSync(abs, content, { encoding: 'utf8', flag: 'wx' });
      } catch (err) {
        if (!(err && err.code === 'EEXIST')) throw err;
        const existing = readFileSync(abs, 'utf8');
        if (sha256Hex(existing) !== sha256) {
          const error = new Error(`导出文件不可变冲突：${relPath}`);
          error.code = 'ARTIFACT_IMMUTABLE_VIOLATION';
          throw error;
        }
      }
      results[name] = { relPath, bytes, sha256 };
    }
    return { exportHash, short, files: results };
  }

  verifyStorage() {
    mkdirSync(this.baseDir, { recursive: true });
    const probe = join(this.baseDir, `.health-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    writeFileSync(probe, 'ok', { encoding: 'utf8', flag: 'wx' });
    const text = readFileSync(probe, 'utf8');
    unlinkSync(probe);
    if (text !== 'ok') throw new Error('文件存储读写校验失败');
    return true;
  }

  readText(relPath) {
    const parts = String(relPath).split('/');
    for (const p of parts) safeSegment(p, 'path');
    const abs = this.resolveInside(...parts);
    if (!existsSync(abs)) return null;
    return readFileSync(abs, 'utf8');
  }

  stat(relPath) {
    const parts = String(relPath).split('/');
    for (const p of parts) safeSegment(p, 'path');
    const abs = this.resolveInside(...parts);
    return existsSync(abs) ? statSync(abs) : null;
  }
}
