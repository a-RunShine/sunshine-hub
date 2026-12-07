//
// pr-preflight.sh 的离线回归测试：用临时假 gh 注入 PATH，
// 不访问网络、不依赖真实 gh 登录。
//

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PREFLIGHT = resolve(HERE, 'pr-preflight.sh');

const HINT =
  'hint: if you need to wait for this pull request to be reviewed, you can use `gh pr merge --auto` to enable auto-merge.';

function shellQuote(value) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function fakeGhSource({ stdout = '', stderr = '', status = 0 }) {
  return `#!/usr/bin/env bash
set -u
if [ "\${1:-}" = "auth" ] && [ "\${2:-}" = "status" ]; then
  exit 0
fi
if [ "\${1:-}" = "pr" ] && [ "\${2:-}" = "view" ]; then
  printf '%s' ${shellQuote(stderr)} >&2
  printf '%s' ${shellQuote(stdout)}
  exit ${status}
fi
exit 0
`;
}

function runPreflight({ stdout = '', stderr = '', status = 0 }) {
  const dir = mkdtempSync(join(tmpdir(), 'pr-preflight-'));
  try {
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    const gh = join(bin, 'gh');
    writeFileSync(gh, fakeGhSource({ stdout, stderr, status }), 'utf8');
    chmodSync(gh, 0o755);

    return spawnSync('/bin/bash', [PREFLIGHT, '42'], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:/usr/bin:/bin` },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('gh 在 stderr 打 hint 时仍能解析 stdout 的 OPEN 状态', () => {
  const res = runPreflight({
    stdout: '42|OPEN|abc123def456|https://github.com/a-RunShine/sunshine-hub/pull/42\n',
    stderr: `${HINT}\n`,
  });

  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /PR #42 处于 OPEN/);
  assert.match(res.stdout, /abc123def456/);
  assert.doesNotMatch(res.stdout, /hint:/);
});

test('gh 在 stderr 打 hint 时仍能识别 MERGED 并退出 2', () => {
  const res = runPreflight({
    stdout: '42|MERGED|abc123def456|https://github.com/a-RunShine/sunshine-hub/pull/42\n',
    stderr: `${HINT}\n`,
  });

  assert.equal(res.status, 2);
  assert.match(res.stderr, /PR #42 已 MERGED/);
});

test('gh 在 stderr 打 hint 时仍能识别 CLOSED 并退出 3', () => {
  const res = runPreflight({
    stdout: '42|CLOSED|abc123def456|https://github.com/a-RunShine/sunshine-hub/pull/42\n',
    stderr: `${HINT}\n`,
  });

  assert.equal(res.status, 3);
  assert.match(res.stderr, /PR #42 已 CLOSED/);
});

test('查不到 PR 时退出 4', () => {
  const res = runPreflight({
    status: 1,
    stderr:
      'GraphQL: Could not resolve to a PullRequest with the number of 42. (repository.pullRequest)\n',
  });

  assert.equal(res.status, 4);
  assert.match(res.stderr, /PR #42 不存在/);
});

test('其他查询失败时退出 1 并回显 stderr', () => {
  const res = runPreflight({ status: 1, stderr: 'HTTP 502: Bad Gateway\n' });

  assert.equal(res.status, 1);
  assert.match(res.stderr, /查询 PR #42 失败/);
  assert.match(res.stderr, /HTTP 502: Bad Gateway/);
});
