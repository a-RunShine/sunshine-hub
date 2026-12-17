import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkPrBody } from './check-pr-body.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'check-pr-body.mjs');

const VALID = `## Summary

为 sunshine-hub 增加 PR 正文模板检查。

## Evidence

before: CI 全绿但 PR #132 用了通用标题。
after: \`node scripts/check-pr-body.mjs\` 退出 1 并指出缺少的标题。

## Merge Danger

双向门，可 \`git revert\`。Blast Radius: \`single-module\`。
`;

function codes(result) {
  return result.issues.map((i) => i.code);
}

test('合法正文通过，CLI 退出 0', () => {
  assert.equal(checkPrBody(VALID).ok, true);

  const res = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', input: VALID });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /检查通过/);
});

test('支持从文件读取正文', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-pr-body-'));
  try {
    const file = join(dir, 'body.md');
    writeFileSync(file, VALID, 'utf8');
    const res = spawnSync(process.execPath, [SCRIPT, file], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('缺标题时失败并指出缺少哪一段', () => {
  const body = VALID.replace(/## Evidence\n\n[\s\S]*?(?=## Merge Danger)/, '');
  const result = checkPrBody(body);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['missing-heading']);
  assert.equal(result.issues[0].section, 'Evidence');
  assert.match(result.issues[0].message, /缺少标题 ## Evidence/);

  const res = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', input: body });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /缺少标题 ## Evidence/);
});

test('标题顺序错误时失败并指出正确顺序', () => {
  const body = `## Evidence

before/after。

## Summary

给树。

## Merge Danger

双向门。
`;
  const result = checkPrBody(body);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['heading-order']);
  assert.match(result.issues[0].message, /## Summary → ## Evidence → ## Merge Danger/);

  const res = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', input: body });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /标题顺序错误/);
});

test('空段落失败并指出为空的是哪一段', () => {
  const body = `## Summary

有内容。

## Evidence

<!-- 占位 -->

## Merge Danger

双向门。
`;
  const result = checkPrBody(body);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['empty-section']);
  assert.equal(result.issues[0].section, 'Evidence');
  assert.match(result.issues[0].message, /段落 ## Evidence 为空/);

  const res = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', input: body });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /段落 ## Evidence 为空/);
});

test('PR #132 式通用标题失败并指出全部缺失标题', () => {
  const generic = `## Why

老模板。

## What changed

改了脚本。

## Scope

single-module

## Verification

测试通过。
`;
  const result = checkPrBody(generic);
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), [
    'missing-heading',
    'missing-heading',
    'missing-heading',
  ]);
  for (const section of ['Summary', 'Evidence', 'Merge Danger']) {
    assert.ok(result.issues.some((i) => i.section === section));
  }
  assert.match(result.issues[0].message, /非模板标题/);

  const res = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', input: generic });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /PR 正文模板检查未通过/);
});

test('代码块里的二级标题不当作模板标题', () => {
  const body = VALID.replace('双向门。', '```markdown\n## Summary\n```\n\n双向门。');
  const result = checkPrBody(body);
  assert.equal(result.ok, true, JSON.stringify(result.issues));
});

test('空输入和空 stdin 失败且不崩溃', () => {
  const result = checkPrBody('');
  assert.equal(result.ok, false);
  assert.ok(result.issues.every((i) => i.code === 'missing-heading'));

  const res = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', input: '' });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /缺少标题 ## Summary/);
  assert.ok(!res.stderr.includes('TypeError'));
});

test('读取不存在的文件退出 2', () => {
  const res = spawnSync(process.execPath, [SCRIPT, '/nonexistent/pr-body.md'], { encoding: 'utf8' });
  assert.equal(res.status, 2);
  assert.match(res.stderr, /读取 PR 正文失败/);
});

test('脚本带可执行位且 --help 退出 0', () => {
  const res = spawnSync(process.execPath, [SCRIPT, '--help'], { encoding: 'utf8' });
  assert.equal(res.status, 0);
  assert.match(res.stdout, /check-pr-body\.mjs/);
});
