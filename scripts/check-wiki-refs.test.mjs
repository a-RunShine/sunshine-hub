//
// check-wiki-refs.mjs 的离线单元测试（node:test + node:assert/strict）。
//

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkWikiRefs } from './check-wiki-refs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'check-wiki-refs.mjs');
const REPO_ROOT = resolve(HERE, '..');

function makeSandbox() {
  const root = mkdtempSync(join(tmpdir(), 'check-wiki-refs-'));
  mkdirSync(join(root, 'docs', 'wiki'), { recursive: true });
  mkdirSync(join(root, 'docs', 'adr'), { recursive: true });
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'demo.ts'), 'line1\nline2\nline3\n', 'utf8');
  writeFileSync(join(root, 'docs', 'adr', '0009-demo.md'), '# Demo\n\ntext\n', 'utf8');
  return root;
}

function writeWiki(root, name, content) {
  writeFileSync(join(root, 'docs', 'wiki', name), content, 'utf8');
}

test('实仓 docs/wiki 的行号引用全部有效', () => {
  const res = checkWikiRefs(REPO_ROOT);
  assert.equal(res.ok, true, `期望零失效，实际：${JSON.stringify({ unresolved: res.unresolved, outOfRange: res.outOfRange })}`);
  assert.ok(res.refs.length > 0);
});

test('合规引用通过，CLI 退出 0', () => {
  const root = makeSandbox();
  try {
    writeWiki(root, 'index.md', '# Wiki\n- 见 `src/demo.ts:1-3` 与 [ADR-0009](../adr/0009-demo.md):2。\n');
    const res = checkWikiRefs(root);
    assert.equal(res.ok, true, JSON.stringify({ unresolved: res.unresolved, outOfRange: res.outOfRange }));
    const cli = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' });
    assert.equal(cli.status, 0, cli.stderr);
    assert.match(cli.stdout, /全部有效/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('目标文件不存在时失败并指出引用位置', () => {
  const root = makeSandbox();
  try {
    writeWiki(root, 'index.md', '# Wiki\n见 `src/missing.ts:1`。\n');
    const res = checkWikiRefs(root);
    assert.equal(res.ok, false);
    assert.equal(res.unresolved.length, 1);
    assert.match(res.unresolved[0].reason, /目标文件不存在/);
    const cli = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' });
    assert.equal(cli.status, 1);
    assert.match(cli.stderr, /无法解析 docs\/wiki\/index\.md:2/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('行号越界时失败并给出实际行数', () => {
  const root = makeSandbox();
  try {
    writeWiki(root, 'index.md', '# Wiki\n见 `src/demo.ts:4`。\n');
    const res = checkWikiRefs(root);
    assert.equal(res.ok, false);
    assert.equal(res.outOfRange.length, 1);
    assert.equal(res.outOfRange[0].targetLines, 3);
    const cli = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' });
    assert.equal(cli.status, 1);
    assert.match(cli.stderr, /行号越界 docs\/wiki\/index\.md:2/);
    assert.match(cli.stderr, /只有 3 行/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('行号区间起点大于终点也失败', () => {
  const root = makeSandbox();
  try {
    writeWiki(root, 'index.md', '# Wiki\n见 `src/demo.ts:3-2`。\n');
    const res = checkWikiRefs(root);
    assert.equal(res.ok, false);
    assert.equal(res.outOfRange.length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('代码围栏里的示例不扫描', () => {
  const root = makeSandbox();
  try {
    writeWiki(root, 'index.md', '# Wiki\n\n```text\nsrc/missing.ts:99\n```\n\n正文引用 `src/demo.ts:2`。\n');
    const res = checkWikiRefs(root);
    assert.equal(res.ok, true, JSON.stringify({ unresolved: res.unresolved, outOfRange: res.outOfRange }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('basename 有多个候选时报告歧义，不猜', () => {
  const root = makeSandbox();
  try {
    mkdirSync(join(root, 'other'), { recursive: true });
    writeFileSync(join(root, 'other', 'demo.ts'), 'line1\n', 'utf8');
    writeWiki(root, 'index.md', '# Wiki\n见 `demo.ts:1`。\n');
    const res = checkWikiRefs(root);
    assert.equal(res.ok, false);
    assert.equal(res.unresolved.length, 1);
    assert.match(res.unresolved[0].reason, /basename 不唯一/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('允许清单命中时跳过并打印原因，未登记的仍失败', () => {
  const root = makeSandbox();
  try {
    writeWiki(root, 'index.md', '# Wiki\n见 `src/missing.ts:1` 与 `src/also-missing.ts:2`。\n');
    const allowed = new Map([['docs/wiki/index.md|src/missing.ts:1', '测试原因']]);
    const okRes = checkWikiRefs(root, { allowed });
    assert.equal(okRes.ok, false);
    assert.equal(okRes.allowed.length, 1);
    assert.equal(okRes.unresolved.length, 1);

    const allAllowed = new Map([
      ['docs/wiki/index.md|src/missing.ts:1', '测试原因'],
      ['docs/wiki/index.md|src/also-missing.ts:2', '测试原因 2'],
    ]);
    assert.equal(checkWikiRefs(root, { allowed: allAllowed }).ok, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('支持 md 链接尾随行号、链接文字行号与 ADR 简写', () => {
  const root = makeSandbox();
  try {
    writeWiki(
      root,
      'index.md',
      '# Wiki\n[ADR-0009](../adr/0009-demo.md):2 与 [demo.ts:1](src/demo.ts) 与 ADR-0009:3。\n',
    );
    const res = checkWikiRefs(root);
    assert.equal(res.ok, true, JSON.stringify({ unresolved: res.unresolved, outOfRange: res.outOfRange }));
    assert.equal(res.refs.length, 3);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
