#!/usr/bin/env node
//
// 校验 PR 正文是否符合 docs/agents/pull-requests.md 的三段模板：
// ## Summary、## Evidence、## Merge Danger 按顺序出现，且每段有实质内容。
// 命中即 exit 1；输入读取失败或用法错误退出 2。
//
// 用法：node scripts/check-pr-body.mjs [正文文件]
//   不带参数时从 stdin 读取；--help 打印帮助并退出 0。

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REQUIRED_SECTIONS = ['Summary', 'Evidence', 'Merge Danger'];

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const H2 = /^##\s+(.*?)\s*$/;

function stripHtmlComments(text) {
  return text.replace(/<!--[\s\S]*?-->/g, '');
}

function hasSubstantiveContent(lines) {
  return stripHtmlComments(lines.join('\n')).trim().length > 0;
}

function collectHeadings(lines) {
  const headings = [];
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const f = line.match(FENCE);
    if (f) {
      if (!fence) fence = f[1];
      else if (f[1][0] === fence[0] && f[1].length >= fence.length) fence = null;
      continue;
    }
    if (fence) continue;

    const m = line.match(H2);
    if (m) {
      headings.push({ text: m[1].replace(/\s+#+\s*$/, '').trim(), line: i + 1, index: i });
    }
  }
  return headings;
}

export function checkPrBody(body) {
  const text = String(body ?? '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const headings = collectHeadings(lines);
  const issues = [];

  const byName = new Map();
  for (const name of REQUIRED_SECTIONS) {
    const found = headings.filter((h) => h.text === name);
    if (found.length === 0) {
      const other = headings.filter((h) => !REQUIRED_SECTIONS.includes(h.text)).map((h) => `## ${h.text}`);
      const hint = other.length
        ? `（发现非模板标题：${other.join('、')}）`
        : '';
      issues.push({
        code: 'missing-heading',
        section: name,
        message: `缺少标题 ## ${name}${hint}`,
      });
    } else {
      byName.set(name, found[0]);
    }
  }

  const present = REQUIRED_SECTIONS.filter((name) => byName.has(name));
  const presentOrder = present.map((name) => byName.get(name)).sort((a, b) => a.index - b.index).map((h) => h.text);
  const expectedOrder = present;
  if (presentOrder.join('|') !== expectedOrder.join('|')) {
    issues.push({
      code: 'heading-order',
      message: `标题顺序错误：应为 ${REQUIRED_SECTIONS.map((n) => `## ${n}`).join(' → ')}，实际为 ${presentOrder.map((n) => `## ${n}`).join(' → ')}`,
    });
  }

  for (const name of present) {
    const heading = byName.get(name);
    const next = headings.find((h) => h.index > heading.index);
    const end = next ? next.index : lines.length;
    if (!hasSubstantiveContent(lines.slice(heading.index + 1, end))) {
      issues.push({
        code: 'empty-section',
        section: name,
        message: `段落 ## ${name} 为空，需写实质内容`,
      });
    }
  }

  return { ok: issues.length === 0, issues, headings };
}

function usage() {
  return `用法: node scripts/check-pr-body.mjs [正文文件]

校验 PR 正文模板：## Summary、## Evidence、## Merge Danger 按顺序出现，且每段非空。
不带正文文件时从 stdin 读取；--help 打印本帮助并退出 0。

退出码:
  0  符合模板
  1  缺少标题、顺序错误或段落为空
  2  用法错误或读取输入失败
`;
}

function main(argv) {
  if (argv[0] === '--help' || argv[0] === '-h') {
    process.stdout.write(usage());
    return 0;
  }

  let body;
  if (argv.length > 1) {
    process.stderr.write('错误：只接受一个正文文件参数。\n' + usage());
    return 2;
  }
  try {
    body = argv.length === 1 ? readFileSync(argv[0], 'utf8') : readFileSync(0, 'utf8');
  } catch (err) {
    process.stderr.write(`错误：读取 PR 正文失败：${err.message}\n`);
    return 2;
  }

  const result = checkPrBody(body);
  if (!result.ok) {
    for (const issue of result.issues) {
      process.stderr.write(`错误：${issue.message}\n`);
    }
    process.stderr.write(`PR 正文模板检查未通过（共 ${result.issues.length} 项），模板见 docs/agents/pull-requests.md。\n`);
    return 1;
  }

  process.stdout.write('PR 正文模板检查通过：## Summary / ## Evidence / ## Merge Danger 齐全、顺序正确且非空。\n');
  return 0;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  process.exit(main(process.argv.slice(2)));
}
