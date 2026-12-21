#!/usr/bin/env node
/**
 * drive-episodic-memory CLI (v2.2)
 * Zero-dependency Node.js CLI over `gdocs` and `gdrive` CLIs for cross-AI episodic memory.
 *
 * Commands:
 *   init         Bootstrap Drive folders & 3-layer docs, generate local config.json
 *   boot         Load CORE_PROFILE (~1KB) + LATEST_INDEX (~1.5KB) in 1 call (+ STALE_CHECK)
 *   read         Read a single topic memory by doc ID or slug
 *   search       Search across HOT index + all ARCHIVE_YYYYH1/H2 cold indexes (--deep for Drive full-text)
 *   save         1-call exact + fuzzy dedup guard + append-only plain text + 1-line index update + auto-archive
 *   close        Mark DONE/ARCHIVED and move from Projects/ to YYYY.MM/
 *   merge        Append a duplicate doc into a target doc, trash duplicate, and clean index
 *   drop         Move a mistakenly created doc to Drive Trash and remove its index line
 *   profile      Overwrite CORE_PROFILE (enforces <= 30 non-empty lines hard ceiling)
 *   gc           Run rolling archive maintenance (DONE > 14d or HOT > 25 items)
 *   render-skill Generate a ready-to-paste Gemini App Skill pre-filled with your real Drive links
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_CONFIG_PATH = path.resolve(__dirname, 'config.json');
const PARENT_CONFIG_PATH = path.resolve(__dirname, '..', 'config.json');
const TEMPLATES_DIR = path.resolve(__dirname, '..', 'templates');
const IS_WIN = process.platform === 'win32';

function resolveConfigPath(cmd, explicitPath) {
  if (explicitPath) return path.resolve(explicitPath);
  if (cmd === 'init') return LOCAL_CONFIG_PATH;
  if (fs.existsSync(LOCAL_CONFIG_PATH)) return LOCAL_CONFIG_PATH;
  if (fs.existsSync(PARENT_CONFIG_PATH)) return PARENT_CONFIG_PATH;
  return LOCAL_CONFIG_PATH;
}

function sleepMs(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function loadConfig(configPath) {
  if (!fs.existsSync(configPath)) {
    throw new Error(`Config not found at ${configPath}. Run "node cli/mem.mjs init" first.`);
  }
  return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

function saveConfig(configPath, cfg) {
  fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
}

function quoteWinArg(arg) {
  if (/^[A-Za-z0-9_.:/\\=-]+$/.test(arg)) return arg;
  return '"' + arg.replace(/"/g, '\\"') + '"';
}

const TRANSIENT_ERR_RE = /RATE_LIMIT_EXCEEDED|Rate limited|\b429\b|quota|\b50[0234]\b|Backend error|:\s*EOF\b|unexpected EOF|ECONNRESET|ETIMEDOUT|socket hang up|internalError|serviceUnavailable/i;

function runCli(bin, args, retries = 5) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    let res;
    if (IS_WIN) {
      const cmdLine = `chcp 65001>nul & ${bin}.cmd ${args.map(quoteWinArg).join(' ')}`;
      res = spawnSync(cmdLine, { encoding: 'utf8', shell: true, windowsHide: true });
    } else {
      res = spawnSync(bin, args, { encoding: 'utf8', shell: false });
    }
    const stdout = res.stdout || '';
    const stderr = res.stderr || '';
    const combined = stdout + '\n' + stderr;
    if (res.status === 0) return stdout;
    const isTransient = TRANSIENT_ERR_RE.test(combined) || (res.error && /ECONNRESET|ETIMEDOUT/i.test(res.error.message || ''));
    if (isTransient && attempt < retries) {
      sleepMs(attempt * 4000);
      continue;
    }
    throw new Error(`${bin} ${args.join(' ')} failed (code ${res.status}):\n${combined.trim()}`);
  }
  throw new Error(`${bin} exhausted retries`);
}

function withTempFile(ext, content, fn) {
  const tmpPath = path.join(os.tmpdir(), `dem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
  fs.writeFileSync(tmpPath, content, 'utf8');
  try {
    return fn(tmpPath);
  } finally {
    try { fs.unlinkSync(tmpPath); } catch {}
  }
}

function sanitizePlainText(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '// ')
    .replace(/```[a-zA-Z0-9_-]*\n?/g, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .trim();
}

function docUrl(docId) {
  return `https://docs.google.com/document/d/${docId}/edit`;
}

function folderUrl(folderId) {
  return `https://drive.google.com/drive/folders/${folderId}`;
}

function extractDocId(str) {
  if (!str) return null;
  const m = str.match(/\/d\/([A-Za-z0-9_-]{20,})/);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{25,}$/.test(str.trim())) return str.trim();
  return null;
}

function cleanTitle(slug) {
  return slug.trim().replace(/\.(md|txt|docx?)$/i, '').replace(/[\\/:*?"<>|]/g, '_');
}

function normSlug(s) {
  return cleanTitle(s)
    .replace(/^\d{4}_/, '')
    .replace(/[\s·_.\-—–]+/g, '')
    .toLowerCase();
}

function parseTagList(tagsStr) {
  if (!tagsStr) return [];
  return String(tagsStr)
    .split(/[,，;|]/)
    .map((t) => t.trim().replace(/\s+/g, ' ').toLowerCase())
    .filter(Boolean);
}

function mergeTagLists(tagsA, tagsB) {
  const seen = new Set();
  const out = [];
  for (const raw of [tagsA, tagsB]) {
    if (!raw) continue;
    for (const part of String(raw).split(/[,，;|]/)) {
      const clean = part.trim().replace(/\s+/g, ' ');
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
  }
  return out.join(',');
}

function isSubstantialToken(s) {
  if (!s) return false;
  const cjk = s.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g);
  return (cjk && cjk.length >= 2) || s.length >= 4;
}

function findDuplicateCandidates({ slug, summary, tags, date }, indexedItems) {
  const reqSlug = normSlug(slug);
  const reqTags = new Set(parseTagList(tags));
  const candidates = [];

  for (const { layer, entry } of indexedItems) {
    if (!entry) continue;
    const entSlug = normSlug(entry.slug);
    const entTags = new Set(parseTagList(entry.tags));
    const reasons = [];

    if (reqSlug && entSlug) {
      const shorter = reqSlug.length <= entSlug.length ? reqSlug : entSlug;
      const longer = reqSlug.length <= entSlug.length ? entSlug : reqSlug;
      if (isSubstantialToken(shorter) && longer.includes(shorter)) {
        reasons.push(`slug_overlap:${shorter}`);
      }
    }

    const sharedTags = [...reqTags].filter((t) => entTags.has(t));
    if (sharedTags.length >= 2) {
      reasons.push(`shared_tags:${sharedTags.join(',')}`);
    }

    const dayGap = Math.abs(daysBetween(entry.updated, date));
    for (const t of reqTags) {
      const nt = normSlug(t);
      if (isSubstantialToken(nt) && entSlug.includes(nt) && dayGap <= 2) {
        reasons.push(`tag_in_existing_slug:${t}`);
        break;
      }
    }
    for (const t of entTags) {
      const nt = normSlug(t);
      if (isSubstantialToken(nt) && reqSlug.includes(nt)) {
        reasons.push(`existing_tag_in_slug:${t}`);
        break;
      }
    }

    if (reasons.length > 0) {
      candidates.push({
        layer,
        status: entry.status,
        slug: entry.slug,
        docId: entry.docId,
        url: docUrl(entry.docId),
        updated: entry.updated,
        tags: entry.tags,
        reasons,
      });
    }
  }
  return candidates;
}

function assertNotProtectedDoc(cfg, docId) {
  const protectedIds = new Set([
    cfg.rootFolderId,
    cfg.projectsFolderId,
    cfg.coreProfileId,
    cfg.latestIndexId,
    ...Object.values(cfg.archiveDocs || {}),
    ...Object.values(cfg.monthFolders || {}),
  ].filter(Boolean));
  if (protectedIds.has(docId)) {
    throw new Error(`Refusing to trash or drop protected system document/folder: ${docId}`);
  }
}

function resolveEntry(cfg, target) {
  const all = [];
  const hotParsed = parseIndex(readDocText(cfg.latestIndexId));
  for (const entry of hotParsed.entries) all.push({ layer: 'HOT', docId: entry.docId, entry });
  for (const [hk, arcId] of Object.entries(cfg.archiveDocs || {})) {
    const arcParsed = parseIndex(readDocText(arcId));
    for (const entry of arcParsed.entries) all.push({ layer: `ARCHIVE_${hk}`, docId: entry.docId, entry });
  }

  const explicitId = extractDocId(target);
  if (explicitId) {
    const hit = all.find((x) => x.docId === explicitId);
    return hit || { layer: 'UNINDEXED', docId: explicitId, entry: null };
  }

  const want = normSlug(target);
  const exact = all.find((x) => normSlug(x.entry.slug) === want);
  if (exact) return exact;

  const partial = all.filter((x) => normSlug(x.entry.slug).includes(want));
  if (partial.length === 1) return partial[0];
  if (partial.length > 1) {
    const list = partial.map((x) => `${x.entry.slug} (${x.docId})`).join(', ');
    throw new Error(`Ambiguous target "${target}". Matches: ${list}`);
  }
  throw new Error(`No memory found matching "${target}"`);
}

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function halfYearKey(isoDate) {
  const [y, m] = isoDate.split('-');
  return `${y}${Number(m) <= 6 ? 'H1' : 'H2'}`;
}

function daysBetween(isoOld, isoNew) {
  const t1 = Date.parse(isoOld + 'T00:00:00Z');
  const t2 = Date.parse(isoNew + 'T00:00:00Z');
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 0;
  return Math.floor((t2 - t1) / 86400000);
}

const INDEX_LINE_RE = /^\[(ACTIVE|DONE|ARCHIVED)\]\s+([^|]+?)\s*\|\s*(\d{4}-\d{2}-\d{2})\s*\|\s*(https:\/\/docs\.google\.com\/document\/d\/([A-Za-z0-9_-]+)\/[^\s|]*)\s*\|\s*([^|]*?)\s*\|\s*(.*)$/;

function parseIndex(text) {
  const entries = [];
  const passthrough = [];
  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//') || line.startsWith('#')) continue;
    const m = line.match(INDEX_LINE_RE);
    if (m) {
      entries.push({
        status: m[1],
        slug: m[2].trim(),
        updated: m[3].trim(),
        url: m[4].trim(),
        docId: m[5].trim(),
        summary: m[6].trim(),
        tags: m[7].trim(),
      });
    } else {
      passthrough.push(line);
    }
  }
  return { entries, passthrough };
}

function formatEntry(e) {
  const summary = e.summary.replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
  const tags = e.tags
    .replace(/\|/g, ',')
    .split(',')
    .map((t) => t.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .join(',');
  return `[${e.status}] ${e.slug} | ${e.updated} | ${docUrl(e.docId)} | ${summary} | ${tags}`;
}

function renderHotIndex(entries, passthrough, cfg) {
  const header = [
    '// FORMAT: [STATUS] SLUG | UPDATED | URL | SUMMARY_AND_HOOK | TAGS',
    `// LIMITS: max ${cfg.maxHotItems} items; [DONE] older than ${cfg.doneArchiveDays}d auto-moves to ARCHIVE_YYYYH1/H2`,
  ];
  const sorted = [...entries].sort((a, b) => b.updated.localeCompare(a.updated));
  return [...header, ...sorted.map(formatEntry), ...passthrough].join('\n') + '\n';
}

function renderArchiveIndex(halfKey, entries, passthrough) {
  const header = [
    `// ARCHIVE ${halfKey} (Cold index - read on demand only)`,
    '// FORMAT: [ARCHIVED] SLUG | UPDATED | URL | SUMMARY_AND_HOOK | TAGS',
  ];
  const sorted = [...entries].sort((a, b) => b.updated.localeCompare(a.updated));
  return [...header, ...sorted.map((e) => formatEntry({ ...e, status: 'ARCHIVED' })), ...passthrough].join('\n') + '\n';
}

function extractBodyText(elements) {
  let out = '';
  for (const el of elements || []) {
    if (el.paragraph) {
      for (const pe of el.paragraph.elements || []) {
        if (pe.textRun && pe.textRun.content) out += pe.textRun.content;
      }
    } else if (el.table) {
      for (const row of el.table.tableRows || []) {
        const cells = (row.tableCells || []).map((c) => extractBodyText(c.content).replace(/\s+/g, ' ').trim());
        out += cells.join(' | ') + '\n';
      }
    }
  }
  return out;
}

function readDocText(docId) {
  const raw = runCli('gdocs', ['readonly', 'dump-body', docId]);
  const parsed = JSON.parse(raw);
  return extractBodyText(parsed.content || []);
}

function writeDocPlain(docId, text) {
  const clean = sanitizePlainText(text) + '\n';
  withTempFile('.txt', clean, (tmp) => {
    runCli('gdocs', ['mutate', 'write', docId, '--file', tmp, '--clear']);
  });
}

function appendDocPlain(docId, text) {
  const clean = '\n' + sanitizePlainText(text) + '\n';
  const ops = [{ op: 'append', text: clean }];
  withTempFile('.json', JSON.stringify(ops), (tmp) => {
    runCli('gdocs', ['mutate', 'batch', docId, '-f', tmp]);
  });
}

function parseFolderIdFromOut(out) {
  const m = out.match(/"id"\s*:\s*"([^"]+)"/) || out.match(/ID:\s*([A-Za-z0-9_-]+)/);
  if (!m) throw new Error(`Failed to parse folder ID from: ${out}`);
  return m[1];
}

function ensureMonthFolder(cfg, configPath, isoDate) {
  const [y, m] = isoDate.split('-');
  const key = `${y}.${m}`;
  if (cfg.monthFolders[key]) return cfg.monthFolders[key];
  const out = runCli('gdrive', ['mutate', 'mkdir', key, '--parent', cfg.rootFolderId, '--json']);
  cfg.monthFolders[key] = parseFolderIdFromOut(out);
  saveConfig(configPath, cfg);
  return cfg.monthFolders[key];
}

function ensureArchiveDoc(cfg, configPath, halfKey) {
  if (cfg.archiveDocs[halfKey]) return cfg.archiveDocs[halfKey];
  const title = `ARCHIVE_${halfKey}`;
  const out = runCli('gdocs', ['mutate', 'create', '--title', title, '--folder', cfg.rootFolderId, '--json']);
  const parsed = JSON.parse(out);
  cfg.archiveDocs[halfKey] = parsed.id;
  saveConfig(configPath, cfg);
  writeDocPlain(parsed.id, renderArchiveIndex(halfKey, [], []));
  return parsed.id;
}

function archiveEntries(cfg, configPath, toArchive) {
  if (toArchive.length === 0) return 0;
  const byHalf = new Map();
  for (const e of toArchive) {
    const hk = halfYearKey(e.updated);
    if (!byHalf.has(hk)) byHalf.set(hk, []);
    byHalf.get(hk).push(e);
  }
  for (const [hk, list] of byHalf.entries()) {
    const arcId = ensureArchiveDoc(cfg, configPath, hk);
    const { entries, passthrough } = parseIndex(readDocText(arcId));
    const map = new Map(entries.map((e) => [e.docId, e]));
    for (const item of list) {
      map.set(item.docId, { ...item, status: 'ARCHIVED' });
    }
    writeDocPlain(arcId, renderArchiveIndex(hk, [...map.values()], passthrough));
  }
  return toArchive.length;
}

function applyRollingArchive(cfg, entries, refDate) {
  const sorted = [...entries].sort((a, b) => b.updated.localeCompare(a.updated));
  const keep = [];
  const cold = [];
  for (const e of sorted) {
    const expiredDone = e.status === 'DONE' && daysBetween(e.updated, refDate) > cfg.doneArchiveDays;
    if (expiredDone) cold.push(e);
    else keep.push(e);
  }
  while (keep.length > cfg.maxHotItems) {
    cold.push(keep.pop());
  }
  return { keep, cold };
}

function parseFlags(argv) {
  const flags = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      pos.push(a);
    }
  }
  return { flags, pos };
}

function cmdInit(configPath, flags) {
  const rootName = flags.name || 'AI_Shared_Memory';
  const date = todayIso();
  const monthKey = `${date.slice(0, 4)}.${date.slice(5, 7)}`;
  const halfKey = halfYearKey(date);

  const rootOut = runCli('gdrive', ['mutate', 'mkdir', rootName, '--json']);
  const rootFolderId = parseFolderIdFromOut(rootOut);
  sleepMs(1200);

  const projOut = runCli('gdrive', ['mutate', 'mkdir', 'Projects', '--parent', rootFolderId, '--json']);
  const projectsFolderId = parseFolderIdFromOut(projOut);
  sleepMs(1200);

  const monthOut = runCli('gdrive', ['mutate', 'mkdir', monthKey, '--parent', rootFolderId, '--json']);
  const monthFolderId = parseFolderIdFromOut(monthOut);
  sleepMs(1200);

  const coreProfileId = JSON.parse(
    runCli('gdocs', ['mutate', 'create', '--title', 'CORE_PROFILE', '--folder', rootFolderId, '--json'])
  ).id;
  const latestIndexId = JSON.parse(
    runCli('gdocs', ['mutate', 'create', '--title', 'LATEST_INDEX', '--folder', rootFolderId, '--json'])
  ).id;
  const archiveId = JSON.parse(
    runCli('gdocs', ['mutate', 'create', '--title', `ARCHIVE_${halfKey}`, '--folder', rootFolderId, '--json'])
  ).id;

  const profileStarter = fs.existsSync(path.join(TEMPLATES_DIR, 'CORE_PROFILE.txt'))
    ? fs.readFileSync(path.join(TEMPLATES_DIR, 'CORE_PROFILE.txt'), 'utf8')
    : '[STYLE_AND_PREFS]\n- Language: match user conversation language\n\n[DEVICES_AND_ENV]\n- (add your devices/tools)\n\n[INSIDE_JOKES_AND_HOOKS]\n- (add recurring jokes or cues)\n';

  const cfg = {
    rootFolderName: rootName,
    rootFolderId,
    coreProfileId,
    latestIndexId,
    projectsFolderId,
    monthFolders: { [monthKey]: monthFolderId },
    archiveDocs: { [halfKey]: archiveId },
    maxHotItems: 25,
    doneArchiveDays: 14,
    staleActiveDays: 30,
    maxProfileLines: 30,
  };

  writeDocPlain(coreProfileId, profileStarter);
  writeDocPlain(latestIndexId, renderHotIndex([], [], cfg));
  writeDocPlain(archiveId, renderArchiveIndex(halfKey, [], []));
  saveConfig(configPath, cfg);

  console.log(JSON.stringify({
    initialized: true,
    configPath,
    rootFolderUrl: folderUrl(rootFolderId),
    coreProfileUrl: docUrl(coreProfileId),
    latestIndexUrl: docUrl(latestIndexId),
    archiveDoc: `ARCHIVE_${halfKey}`,
    archiveUrl: docUrl(archiveId),
    nextStep: 'Run "node cli/mem.mjs render-skill --lang en" (or --lang zh) to generate your Gemini App Skill.',
  }, null, 2));
}

function findStaleEntries(cfg, indexText, refDate) {
  const staleDays = cfg.staleActiveDays ?? 30;
  const { entries } = parseIndex(indexText);
  const flagged = [];
  for (const e of entries) {
    if (e.status !== 'ACTIVE') continue;
    const idleDays = daysBetween(e.updated, refDate);
    const ddlMatch = (e.summary || '').match(/DDL:(\d{4}-\d{2}-\d{2})/i);
    const ddlDate = ddlMatch ? ddlMatch[1] : null;
    const ddlExpired = Boolean(ddlDate && ddlDate < refDate);
    if (idleDays >= staleDays || ddlExpired) {
      flagged.push({ ...e, idleDays, ddlDate, ddlExpired });
    }
  }
  return flagged;
}

function syncDocFolder(cfg, configPath, docId, slug, date, targetStatus, explicitProjectScope) {
  const raw = runCli('gdrive', ['readonly', 'info', docId, '--json']);
  const info = JSON.parse(raw);
  const parents = Array.isArray(info.parents) ? info.parents : [];
  const name = info.name || '';
  if (targetStatus === 'DONE' || targetStatus === 'ARCHIVED') {
    if (parents.includes(cfg.projectsFolderId)) {
      const monthKey = `${date.slice(0, 4)}.${date.slice(5, 7)}`;
      const monthFolderId = ensureMonthFolder(cfg, configPath, date);
      runCli('gdrive', ['mutate', 'mv', docId, monthFolderId]);
      let renamedTo = null;
      const mmdd = date.slice(5, 7) + date.slice(8, 10);
      const base = cleanTitle(slug);
      if (!/^\d{4}_/.test(name)) {
        renamedTo = `${mmdd}_${base}`;
        runCli('gdrive', ['mutate', 'rename', docId, renamedTo]);
      }
      return { movedTo: monthKey, renamedTo };
    }
  } else if (targetStatus === 'ACTIVE' && explicitProjectScope) {
    if (!parents.includes(cfg.projectsFolderId)) {
      runCli('gdrive', ['mutate', 'mv', docId, cfg.projectsFolderId]);
      let renamedTo = null;
      if (/^\d{4}_/.test(name)) {
        renamedTo = cleanTitle(name.replace(/^\d{4}_/, ''));
        runCli('gdrive', ['mutate', 'rename', docId, renamedTo]);
      }
      return { movedTo: 'Projects', renamedTo };
    }
  }
  return null;
}

function cmdBoot(cfg) {
  const profile = readDocText(cfg.coreProfileId).trim();
  const index = readDocText(cfg.latestIndexId).trim();
  console.log('=== CORE_PROFILE ===');
  console.log(profile);
  console.log('\n=== LATEST_INDEX ===');
  console.log(index);
  const stale = findStaleEntries(cfg, index, todayIso());
  if (stale.length > 0) {
    console.log('\n=== STALE_CHECK ===');
    for (const e of stale) {
      const extra = e.ddlExpired ? `, DDL:${e.ddlDate} expired` : '';
      console.log(`[STALE] ${e.slug} (updated ${e.updated}, ${e.idleDays}d idle${extra}) -> ask user if done; run \`mem.mjs close "${e.slug}"\``);
    }
  }
}

function cmdRead(cfg, target) {
  if (!target) throw new Error('Usage: mem.mjs read <docId_or_slug>');
  let docId = extractDocId(target);
  if (!docId) {
    const want = normSlug(target);
    const hot = parseIndex(readDocText(cfg.latestIndexId)).entries;
    const hit = hot.find((e) => normSlug(e.slug) === want || normSlug(e.slug).includes(want));
    if (hit) {
      docId = hit.docId;
    } else {
      for (const arcId of Object.values(cfg.archiveDocs)) {
        const arc = parseIndex(readDocText(arcId)).entries;
        const ahit = arc.find((e) => normSlug(e.slug) === want || normSlug(e.slug).includes(want));
        if (ahit) { docId = ahit.docId; break; }
      }
    }
  }
  if (!docId) throw new Error(`No memory found matching "${target}"`);
  console.log(readDocText(docId).trim());
}

function cmdSearch(cfg, keyword, deep) {
  if (!keyword) throw new Error('Usage: mem.mjs search <keyword> [--deep]');
  const q = keyword.toLowerCase();
  const hits = [];
  const hot = parseIndex(readDocText(cfg.latestIndexId)).entries;
  for (const e of hot) {
    const hay = `${e.slug} ${e.summary} ${e.tags}`.toLowerCase();
    if (hay.includes(q)) hits.push({ layer: 'HOT', line: formatEntry(e) });
  }
  for (const [hk, arcId] of Object.entries(cfg.archiveDocs)) {
    const arc = parseIndex(readDocText(arcId)).entries;
    for (const e of arc) {
      const hay = `${e.slug} ${e.summary} ${e.tags}`.toLowerCase();
      if (hay.includes(q)) hits.push({ layer: `ARCHIVE_${hk}`, line: formatEntry(e) });
    }
  }
  if (hits.length === 0) console.log('NO_INDEX_HITS');
  else for (const h of hits) console.log(`[${h.layer}] ${h.line}`);
  if (deep) {
    console.log('\n=== DRIVE_FULLTEXT ===');
    console.log(runCli('gdrive', ['readonly', 'search', '--content-contains', keyword]).trim());
  }
}

function cmdSave(cfg, configPath, flags) {
  const slug = cleanTitle(flags.slug || '');
  if (!slug) throw new Error('Missing --slug');
  const status = (flags.status || 'ACTIVE').toUpperCase();
  if (!['ACTIVE', 'DONE'].includes(status)) throw new Error('--status must be ACTIVE or DONE');
  const summary = (flags.summary || '').trim();
  if (!summary) throw new Error('Missing --summary');
  const tags = (flags.tags || '').trim();
  const scope = (flags.scope || 'month').toLowerCase();
  const date = flags.date || todayIso();
  const source = flags.source || 'Antigravity';

  let bodyText = '';
  if (flags.file === '-') bodyText = fs.readFileSync(0, 'utf8');
  else if (flags.file) bodyText = fs.readFileSync(flags.file, 'utf8');
  else throw new Error('Missing --file <entry.txt> (or --file - for stdin)');

  const block = `=== ${date} | ${source} ===\n${sanitizePlainText(bodyText)}`;

  const hotParsed = parseIndex(readDocText(cfg.latestIndexId));
  const want = normSlug(slug);
  let targetDocId = extractDocId(flags['doc-id']);
  let matchedSlug = slug;
  let existingTags = '';
  let action = 'appended';

  if (targetDocId) {
    const hotById = hotParsed.entries.find((e) => e.docId === targetDocId);
    if (hotById) {
      matchedSlug = hotById.slug;
      existingTags = hotById.tags || '';
    } else {
      for (const [hk, arcId] of Object.entries(cfg.archiveDocs)) {
        const arcParsed = parseIndex(readDocText(arcId));
        const arcById = arcParsed.entries.find((e) => e.docId === targetDocId);
        if (arcById) {
          matchedSlug = arcById.slug;
          existingTags = arcById.tags || '';
          const remaining = arcParsed.entries.filter((e) => e.docId !== arcById.docId);
          writeDocPlain(arcId, renderArchiveIndex(hk, remaining, arcParsed.passthrough));
          break;
        }
      }
    }
  } else {
    const scannedEntries = hotParsed.entries.map((entry) => ({ layer: 'HOT', entry }));
    const hotHit = hotParsed.entries.find((e) => normSlug(e.slug) === want);
    if (hotHit) {
      targetDocId = hotHit.docId;
      matchedSlug = hotHit.slug;
      existingTags = hotHit.tags || '';
    } else {
      for (const [hk, arcId] of Object.entries(cfg.archiveDocs)) {
        const arcParsed = parseIndex(readDocText(arcId));
        for (const entry of arcParsed.entries) {
          scannedEntries.push({ layer: `ARCHIVE_${hk}`, entry });
        }
        const arcHit = arcParsed.entries.find((e) => normSlug(e.slug) === want);
        if (arcHit) {
          targetDocId = arcHit.docId;
          matchedSlug = arcHit.slug;
          existingTags = arcHit.tags || '';
          const remaining = arcParsed.entries.filter((e) => e.docId !== arcHit.docId);
          writeDocPlain(arcId, renderArchiveIndex(hk, remaining, arcParsed.passthrough));
          break;
        }
      }
    }

    if (!targetDocId && !flags['force-new']) {
      const candidates = findDuplicateCandidates({ slug, summary, tags, date }, scannedEntries);
      if (candidates.length > 0) {
        console.error(JSON.stringify({
          error: 'POSSIBLE_DUPLICATE',
          message: 'Found similar existing memory doc(s). Re-run with --doc-id <docId> to append to an existing doc, or pass --force-new to confirm creating a brand-new doc.',
          requested: { slug, tags, date },
          candidates,
        }, null, 2));
        process.exit(2);
      }
    }
  }

  const effectiveTags = tags || existingTags;

  let folderSync = null;
  if (targetDocId) {
    appendDocPlain(targetDocId, block);
    folderSync = syncDocFolder(cfg, configPath, targetDocId, matchedSlug, date, status, flags.scope === 'project');
  } else {
    action = 'created';
    const isMonthLayout = scope !== 'project' || status === 'DONE';
    const folderId = isMonthLayout ? ensureMonthFolder(cfg, configPath, date) : cfg.projectsFolderId;
    const mmdd = date.slice(5, 7) + date.slice(8, 10);
    const docTitle = isMonthLayout ? (/^\d{4}_/.test(slug) ? slug : `${mmdd}_${slug}`) : slug;
    const created = JSON.parse(runCli('gdocs', ['mutate', 'create', '--title', docTitle, '--folder', folderId, '--json']));
    targetDocId = created.id;
    writeDocPlain(targetDocId, block);
  }

  const fresh = parseIndex(readDocText(cfg.latestIndexId));
  const filtered = fresh.entries.filter((e) => e.docId !== targetDocId && normSlug(e.slug) !== normSlug(matchedSlug));
  filtered.unshift({ status, slug: matchedSlug, updated: date, url: docUrl(targetDocId), docId: targetDocId, summary, tags: effectiveTags });

  const { keep, cold } = applyRollingArchive(cfg, filtered, date);
  for (const c of cold) {
    syncDocFolder(cfg, configPath, c.docId, c.slug, c.updated, 'ARCHIVED', false);
  }
  const archivedCount = archiveEntries(cfg, configPath, cold);
  writeDocPlain(cfg.latestIndexId, renderHotIndex(keep, fresh.passthrough, cfg));

  const receipt = {
    action,
    slug: matchedSlug,
    docId: targetDocId,
    url: docUrl(targetDocId),
    hotCount: keep.length,
    archivedCount,
  };
  if (folderSync) receipt.folderSync = folderSync;
  console.log(JSON.stringify(receipt));
}

function cmdClose(cfg, configPath, target, flags) {
  if (!target) throw new Error('Usage: mem.mjs close <slug_or_docId> [--summary "..."] [--date YYYY-MM-DD] [--archive]');
  const fresh = parseIndex(readDocText(cfg.latestIndexId));
  const explicitId = extractDocId(target);
  const want = normSlug(target);
  const entry = explicitId
    ? fresh.entries.find((e) => e.docId === explicitId)
    : fresh.entries.find((e) => normSlug(e.slug) === want || normSlug(e.slug).includes(want));
  if (!entry) throw new Error(`No active memory found in LATEST_INDEX matching "${target}"`);

  const effectiveDate = flags.date || entry.updated;
  const nextStatus = flags.archive ? 'ARCHIVED' : 'DONE';
  const folderSync = syncDocFolder(cfg, configPath, entry.docId, entry.slug, effectiveDate, nextStatus, false);
  const updatedEntry = {
    ...entry,
    status: nextStatus,
    updated: effectiveDate,
    summary: flags.summary ? flags.summary.trim() : entry.summary,
  };

  const others = fresh.entries.filter((e) => e.docId !== entry.docId);
  let hotCount = 0;
  let archivedCount = 0;
  if (flags.archive) {
    archivedCount = archiveEntries(cfg, configPath, [updatedEntry]);
    hotCount = others.length;
    writeDocPlain(cfg.latestIndexId, renderHotIndex(others, fresh.passthrough, cfg));
  } else {
    const { keep, cold } = applyRollingArchive(cfg, [updatedEntry, ...others], todayIso());
    for (const c of cold) {
      if (c.docId !== entry.docId) {
        syncDocFolder(cfg, configPath, c.docId, c.slug, c.updated, 'ARCHIVED', false);
      }
    }
    archivedCount = archiveEntries(cfg, configPath, cold);
    hotCount = keep.length;
    writeDocPlain(cfg.latestIndexId, renderHotIndex(keep, fresh.passthrough, cfg));
  }

  console.log(JSON.stringify({
    action: 'closed',
    slug: entry.slug,
    docId: entry.docId,
    url: docUrl(entry.docId),
    status: nextStatus,
    folderSync,
    hotCount,
    archivedCount,
  }));
}

function cmdProfile(cfg, flags) {
  if (!flags.file) throw new Error('Usage: mem.mjs profile --file <profile.txt>');
  const raw = sanitizePlainText(fs.readFileSync(flags.file, 'utf8'));
  const nonEmpty = raw.split('\n').filter((l) => l.trim().length > 0);
  if (nonEmpty.length > cfg.maxProfileLines) {
    throw new Error(`CORE_PROFILE exceeds hard limit (${nonEmpty.length} > ${cfg.maxProfileLines} lines). Trim older entries first.`);
  }
  writeDocPlain(cfg.coreProfileId, raw);
  console.log(JSON.stringify({ updated: 'CORE_PROFILE', lines: nonEmpty.length, limit: cfg.maxProfileLines }));
}

function cmdMerge(cfg, configPath, dupTarget, flags) {
  if (!dupTarget || !flags.into) {
    throw new Error('Usage: mem.mjs merge <duplicate_slug_or_docId> --into <target_slug_or_docId> [--summary "..."] [--status ACTIVE|DONE]');
  }
  const dup = resolveEntry(cfg, dupTarget);
  const target = resolveEntry(cfg, flags.into);
  assertNotProtectedDoc(cfg, dup.docId);
  assertNotProtectedDoc(cfg, target.docId);
  if (dup.docId === target.docId) {
    throw new Error('Cannot merge a document into itself.');
  }

  const dupBody = readDocText(dup.docId).trim();
  if (dupBody) {
    const mergeBlock = dupBody.startsWith('=== ')
      ? dupBody
      : `=== ${todayIso()} | Merged (${dup.entry?.slug || dup.docId}) ===\n${dupBody}`;
    appendDocPlain(target.docId, mergeBlock);
  }

  runCli('gdrive', ['mutate', 'trash', dup.docId]);

  for (const arcId of Object.values(cfg.archiveDocs || {})) {
    const arcParsed = parseIndex(readDocText(arcId));
    const remaining = arcParsed.entries.filter((e) => e.docId !== dup.docId && e.docId !== target.docId);
    if (remaining.length !== arcParsed.entries.length) {
      const hk = Object.keys(cfg.archiveDocs).find((k) => cfg.archiveDocs[k] === arcId);
      writeDocPlain(arcId, renderArchiveIndex(hk, remaining, arcParsed.passthrough));
    }
  }

  const fresh = parseIndex(readDocText(cfg.latestIndexId));
  const baseTarget = target.entry || fresh.entries.find((e) => e.docId === target.docId) || {
    status: 'ACTIVE',
    slug: target.docId,
    updated: todayIso(),
    url: docUrl(target.docId),
    docId: target.docId,
    summary: '',
    tags: '',
  };
  const mergedStatus = flags.status ? String(flags.status).toUpperCase() : baseTarget.status;
  if (!['ACTIVE', 'DONE'].includes(mergedStatus)) throw new Error('--status must be ACTIVE or DONE');
  const mergedUpdated = (dup.entry?.updated && dup.entry.updated > baseTarget.updated)
    ? dup.entry.updated
    : baseTarget.updated;
  const mergedEntry = {
    ...baseTarget,
    status: mergedStatus,
    updated: mergedUpdated,
    summary: flags.summary ? flags.summary.trim() : baseTarget.summary,
    tags: mergeTagLists(baseTarget.tags, dup.entry?.tags || ''),
    url: docUrl(target.docId),
    docId: target.docId,
  };

  if (flags.status && mergedStatus !== baseTarget.status) {
    syncDocFolder(cfg, configPath, target.docId, mergedEntry.slug, mergedUpdated, mergedStatus, false);
  }

  const others = fresh.entries.filter((e) => e.docId !== dup.docId && e.docId !== target.docId);
  const nextEntries = [mergedEntry, ...others];
  writeDocPlain(cfg.latestIndexId, renderHotIndex(nextEntries, fresh.passthrough, cfg));

  console.log(JSON.stringify({
    action: 'merged',
    trashedDocId: dup.docId,
    trashedSlug: dup.entry?.slug || dup.docId,
    intoDocId: target.docId,
    intoSlug: mergedEntry.slug,
    url: docUrl(target.docId),
    hotCount: nextEntries.length,
  }));
}

function cmdDrop(cfg, target) {
  if (!target) throw new Error('Usage: mem.mjs drop <slug_or_docId>');
  const item = resolveEntry(cfg, target);
  assertNotProtectedDoc(cfg, item.docId);

  runCli('gdrive', ['mutate', 'trash', item.docId]);

  const removedFrom = [];
  const fresh = parseIndex(readDocText(cfg.latestIndexId));
  const nextHot = fresh.entries.filter((e) => e.docId !== item.docId);
  if (nextHot.length !== fresh.entries.length) {
    writeDocPlain(cfg.latestIndexId, renderHotIndex(nextHot, fresh.passthrough, cfg));
    removedFrom.push('LATEST_INDEX');
  }
  for (const [hk, arcId] of Object.entries(cfg.archiveDocs || {})) {
    const arcParsed = parseIndex(readDocText(arcId));
    const remaining = arcParsed.entries.filter((e) => e.docId !== item.docId);
    if (remaining.length !== arcParsed.entries.length) {
      writeDocPlain(arcId, renderArchiveIndex(hk, remaining, arcParsed.passthrough));
      removedFrom.push(`ARCHIVE_${hk}`);
    }
  }

  console.log(JSON.stringify({
    action: 'dropped',
    trashedDocId: item.docId,
    slug: item.entry?.slug || item.docId,
    removedFrom,
  }));
}

function cmdGc(cfg, configPath) {
  const refDate = todayIso();
  const fresh = parseIndex(readDocText(cfg.latestIndexId));
  const { keep, cold } = applyRollingArchive(cfg, fresh.entries, refDate);
  const folderMoves = [];
  if (cold.length > 0) {
    for (const c of cold) {
      const moved = syncDocFolder(cfg, configPath, c.docId, c.slug, c.updated, 'ARCHIVED', false);
      if (moved) folderMoves.push({ slug: c.slug, ...moved });
    }
    archiveEntries(cfg, configPath, cold);
    writeDocPlain(cfg.latestIndexId, renderHotIndex(keep, fresh.passthrough, cfg));
  }
  console.log(JSON.stringify({ hotCount: keep.length, archivedCount: cold.length, folderMoves }));
}

function cmdRenderSkill(cfg, flags) {
  const lang = (flags.lang || 'en').toLowerCase();
  const templateFile = lang.startsWith('zh') ? 'SKILL.zh-CN.md' : 'SKILL.md';
  const templatePath = path.join(TEMPLATES_DIR, 'gemini-app', templateFile);
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Template not found: ${templatePath}`);
  }
  const latestHalf = Object.keys(cfg.archiveDocs || {}).sort().pop() || halfYearKey(todayIso());
  const latestArchiveId = (cfg.archiveDocs && cfg.archiveDocs[latestHalf]) || '<ARCHIVE_DOC_ID>';
  const rendered = fs.readFileSync(templatePath, 'utf8')
    .replaceAll('{{ROOT_FOLDER_NAME}}', cfg.rootFolderName || 'AI_Shared_Memory')
    .replaceAll('{{ROOT_FOLDER_URL}}', folderUrl(cfg.rootFolderId))
    .replaceAll('{{CORE_PROFILE_URL}}', docUrl(cfg.coreProfileId))
    .replaceAll('{{LATEST_INDEX_URL}}', docUrl(cfg.latestIndexId))
    .replaceAll('{{ARCHIVE_NAME}}', `ARCHIVE_${latestHalf}`)
    .replaceAll('{{ARCHIVE_URL}}', docUrl(latestArchiveId));

  if (flags.out) {
    fs.writeFileSync(flags.out, rendered, 'utf8');
    console.log(JSON.stringify({ rendered: flags.out, lang }));
  } else {
    console.log(rendered);
  }
}

function printHelp() {
  console.log(`drive-episodic-memory CLI (v2.2)

Usage:
  node cli/mem.mjs <command> [options]

Commands:
  init [--name "AI_Shared_Memory"]               Bootstrap Drive folder & 3-layer docs, save config.json
  boot                                           Load CORE_PROFILE + LATEST_INDEX in 1 call (+ STALE_CHECK)
  read <docId_or_slug>                           Read a single topic document
  search <keyword> [--deep]                      Search HOT + ARCHIVE cold indexes (--deep for Drive full-text)
  save --slug <name> --summary <text> --file <p> Dedup guard, append plain text, update 1 index line & auto-archive
       [--status ACTIVE|DONE] [--scope project|month] [--tags a,b] [--date YYYY-MM-DD] [--source Antigravity]
       [--doc-id <id>] [--force-new]             Append to explicit doc ID, or bypass POSSIBLE_DUPLICATE guard
  close <slug_or_docId> [--summary <text>]       Mark DONE/ARCHIVED and move from Projects/ to YYYY.MM/
        [--date YYYY-MM-DD] [--archive]
  merge <dup_slug_or_docId> --into <target>      Append duplicate into target, trash duplicate, and clean index
        [--summary <text>] [--status ACTIVE|DONE]
  drop <slug_or_docId>                           Move a mistaken doc to Drive Trash and remove its index line
  profile --file <profile.txt>                   Update CORE_PROFILE (hard limit: 30 lines)
  gc                                             Archive DONE > 14d or HOT > 25 items into ARCHIVE_YYYYH1/H2
  render-skill [--lang en|zh] [--out file.md]    Fill Gemini App Skill template with your real Drive URLs

Global options:
  --config <path>                                Custom config.json path (default: cli/config.json)`);
}

export { TRANSIENT_ERR_RE, normSlug, parseIndex, parseTagList, findDuplicateCandidates };

const isMain = process.argv[1] && (IS_WIN
  ? path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()
  : path.resolve(process.argv[1]) === fileURLToPath(import.meta.url));

if (isMain) {
  try {
    const [cmd, ...rest] = process.argv.slice(2);
    if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
      printHelp();
      process.exit(0);
    }
    const { flags, pos } = parseFlags(rest);
    const configPath = resolveConfigPath(cmd, flags.config);

    if (cmd === 'init') {
      cmdInit(configPath, flags);
    } else {
      const cfg = loadConfig(configPath);
      switch (cmd) {
        case 'boot': cmdBoot(cfg); break;
        case 'read': cmdRead(cfg, pos[0]); break;
        case 'search': cmdSearch(cfg, pos[0], Boolean(flags.deep)); break;
        case 'save': cmdSave(cfg, configPath, flags); break;
        case 'close': cmdClose(cfg, configPath, pos[0], flags); break;
        case 'merge': cmdMerge(cfg, configPath, pos[0], flags); break;
        case 'drop': cmdDrop(cfg, pos[0]); break;
        case 'profile': cmdProfile(cfg, flags); break;
        case 'gc': cmdGc(cfg, configPath); break;
        case 'render-skill': cmdRenderSkill(cfg, flags); break;
        default:
          printHelp();
          process.exit(1);
      }
    }
  } catch (err) {
    console.error('ERROR:', err.message);
    process.exit(1);
  }
}
