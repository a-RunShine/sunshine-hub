#!/usr/bin/env node
//
// 扫 docs/wiki/*.md 里的「文件:行号」引用，校验目标文件存在且行号不超过文件行数。
// 命中即 exit 1。只读、只用标准库，不下载也不调用外部命令。
//
// 支持四种写法：`路径:行号`（可带区间 `:起-止`，在反引号里或裸写）、
// `[ADR-0009](../adr/0009-real-name-at-purchase.md):3`、`[check-all.sh:71](...)`、
// `ADR-0013:31` 这类 ADR 简写。代码围栏里的示例不扫。
//
// 路径先按仓库根目录解析，再按 docs/wiki/ 解析，最后按唯一 basename 找。
// basename 有多个候选时不猜，直接报无法解析。确实无法解析的引用必须放进
// ALLOWED_UNRESOLVED 并写明原因，不静默跳过。
//
// 用法：node scripts/check-wiki-refs.mjs [仓库根目录]

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const defaultRoot = resolve(join(here, '..'));

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'target', 'dist', '.oil-ui', '.verify']);
const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const LINK = /\[([^\]]*)\]\(([^)\s]+)\)(?::(\d+)(?:-(\d+))?)?/g;
const TOKEN = /(?<![A-Za-z0-9_./-])((?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.(?:md|java|ts|tsx|js|mjs|json|sh|yml|yaml|xml)):(\d+)(?:-(\d+))?/g;
const ADR = /(?<![A-Za-z0-9-])(ADR-\d{4}):(\d+)(?:-(\d+))?/g;
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

export const ALLOWED_UNRESOLVED = new Map([
  // 键是「docs/wiki/<页>|<原文>」，值是必须写清的原因。
]);

function walkFiles(dir, root, out) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    if (entry.name === '.git' || IGNORED_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, root, out);
    else if (entry.isFile()) out.push(relative(root, full).split(sep).join('/'));
  }
}

function lineCount(file) {
  const text = readFileSync(file, 'utf8');
  if (text.length === 0) return 0;
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

function extractRefs(file) {
  const refs = [];
  const lines = readFileSync(file, 'utf8').split('\n');
  let fence = null;

  const add = (line, raw, kind, base, start, end) => {
    refs.push({ line, raw, kind, base, start, end });
  };

  for (let i = 0; i < lines.length; i++) {
    const original = lines[i];
    const f = original.match(FENCE);
    if (f) {
      if (!fence) fence = f[1];
      else if (f[1][0] === fence[0] && f[1].length >= fence.length) fence = null;
      continue;
    }
    if (fence) continue;

    let masked = original;
    for (const m of original.matchAll(LINK)) {
      const [full, text, target, startRaw, endRaw] = m;
      const cleanTarget = target.replace(/^<|>$/g, '').split('#')[0];
      const linkStart = m.index;
      masked = masked.slice(0, linkStart) + ' '.repeat(full.length) + masked.slice(linkStart + full.length);

      if (startRaw && cleanTarget && !EXTERNAL.test(cleanTarget)) {
        add(i + 1, full, 'link', cleanTarget, Number(startRaw), endRaw ? Number(endRaw) : Number(startRaw));
      }
      for (const t of text.matchAll(TOKEN)) {
        if (cleanTarget && !EXTERNAL.test(cleanTarget)) {
          add(i + 1, t[0], 'link-text', cleanTarget, Number(t[2]), t[3] ? Number(t[3]) : Number(t[2]));
        }
      }
      for (const t of text.matchAll(ADR)) {
        if (cleanTarget && !EXTERNAL.test(cleanTarget)) {
          add(i + 1, t[0], 'link-text', cleanTarget, Number(t[2]), t[3] ? Number(t[3]) : Number(t[2]));
        }
      }
    }

    for (const m of masked.matchAll(TOKEN)) {
      add(i + 1, m[0], 'token', m[1], Number(m[2]), m[3] ? Number(m[3]) : Number(m[2]));
    }
    for (const m of masked.matchAll(ADR)) {
      add(i + 1, m[0], 'adr', m[1], Number(m[2]), m[3] ? Number(m[3]) : Number(m[2]));
    }
  }
  return refs;
}

function makeResolver(root, repoFiles) {
  const byBase = new Map();
  for (const file of repoFiles) {
    const name = basename(file);
    if (!byBase.has(name)) byBase.set(name, []);
    byBase.get(name).push(file);
  }
  const rootDir = resolve(root);

  return (wikiFile, base) => {
    if (base.startsWith('ADR-')) {
      const matches = repoFiles.filter((f) => f.startsWith(`docs/adr/${base.slice(4)}-`) && f.endsWith('.md'));
      if (matches.length === 1) return { path: matches[0] };
      return { reason: matches.length ? `ADR 简写匹配到多个文件：${matches.join('、')}` : `找不到 ${base} 对应的 ADR 文件` };
    }

    const candidates = [];
    if (base.startsWith('.')) candidates.push(resolve(dirname(wikiFile), base));
    candidates.push(resolve(rootDir, base));
    candidates.push(resolve(rootDir, 'docs', 'wiki', base));
    for (const candidate of candidates) {
      const rel = relative(rootDir, candidate).split(sep).join('/');
      if (rel.startsWith('..')) continue;
      if (existsSync(candidate) && statSync(candidate).isFile()) return { path: rel };
    }

    const matches = byBase.get(basename(base)) ?? [];
    if (matches.length === 1) return { path: matches[0] };
    if (matches.length > 1) return { reason: `basename 不唯一：${matches.join('、')}` };
    return { reason: '目标文件不存在' };
  };
}

export function checkWikiRefs(root = defaultRoot, options = {}) {
  const resolvedRoot = resolve(root);
  const wikiDir = join(resolvedRoot, 'docs', 'wiki');
  const wikiFiles = existsSync(wikiDir)
    ? readdirSync(wikiDir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith('.md'))
        .map((e) => e.name)
        .sort()
        .map((name) => join(wikiDir, name))
    : [];

  const repoFiles = [];
  walkFiles(resolvedRoot, resolvedRoot, repoFiles);
  const resolveRef = makeResolver(resolvedRoot, repoFiles);
  const allowedMap = options.allowed ?? ALLOWED_UNRESOLVED;

  const refs = [];
  const unresolved = [];
  const outOfRange = [];
  const allowed = [];

  for (const wikiFile of wikiFiles) {
    for (const ref of extractRefs(wikiFile)) {
      const relWiki = relative(resolvedRoot, wikiFile).split(sep).join('/');
      const entry = { file: relWiki, ...ref };
      refs.push(entry);
      const resolved = resolveRef(wikiFile, ref.base);
      if (resolved.reason) {
        const key = `${relWiki}|${ref.raw}`;
        const reason = allowedMap.get(key);
        if (reason) {
          allowed.push({ ...entry, reason });
        } else {
          unresolved.push({ ...entry, reason: resolved.reason });
        }
        continue;
      }
      entry.target = resolved.path;
      const count = lineCount(join(resolvedRoot, resolved.path));
      if (ref.start < 1 || ref.end < ref.start || ref.end > count) {
        outOfRange.push({ ...entry, targetLines: count });
      }
    }
  }

  return {
    root: resolvedRoot,
    files: wikiFiles.length,
    refs,
    unresolved,
    outOfRange,
    allowed,
    ok: unresolved.length === 0 && outOfRange.length === 0,
  };
}

function main(argv) {
  const root = resolve(argv[0] ?? defaultRoot);
  const result = checkWikiRefs(root);
  const loc = (r) => `${r.file}:${r.line}`;

  for (const r of result.unresolved) {
    console.error(`无法解析 ${loc(r)}  ${r.raw}  ${r.reason}`);
  }
  for (const r of result.outOfRange) {
    console.error(`行号越界 ${loc(r)}  ${r.raw}  ${r.target} 只有 ${r.targetLines} 行`);
  }
  for (const r of result.allowed) {
    console.log(`允许清单跳过 ${loc(r)}  ${r.raw}  ${r.reason}`);
  }

  const invalid = result.unresolved.length + result.outOfRange.length;
  console.log(`扫 docs/wiki/ ${result.files} 页、${result.refs.length} 处文件行号引用：${invalid ? `${invalid} 处失效` : '全部有效'}${result.allowed.length ? `（允许清单 ${result.allowed.length} 条）` : ''}。`);
  return result.ok ? 0 : 1;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  process.exit(main(process.argv.slice(2)));
}
