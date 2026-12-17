//
// check-verify-docs.mjs 的离线单元测试（node:test + node:assert/strict）。
//

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkVerifyDocs } from './check-verify-docs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'check-verify-docs.mjs');
const REPO_ROOT = resolve(HERE, '..');

const LIFECYCLE_STUB = `export const freePort = async () => 0;
export const isAlive = () => false;
export const startLocalWeb = async () => ({});
export const stopProcessGroup = async () => {};
export const waitForHttp = async () => {};
`;

function makeSandbox() {
  const root = mkdtempSync(join(tmpdir(), 'check-verify-docs-'));
  cpSync(join(REPO_ROOT, '.claude', 'skills'), join(root, '.claude', 'skills'), { recursive: true });
  mkdirSync(join(root, 'web', 'scripts', 'lib'), { recursive: true });
  writeFileSync(join(root, 'web', 'scripts', 'lib', 'local-web-lifecycle.mjs'), LIFECYCLE_STUB, 'utf8');
  cpSync(join(REPO_ROOT, 'web', 'src', 'mocks'), join(root, 'web', 'src', 'mocks'), { recursive: true });
  mkdirSync(join(root, 'web', 'src', 'views'), { recursive: true });
  const ids = [
    'login-username',
    'login-password',
    'register-username',
    'register-password',
    'register-confirm-password',
    'address-receiver',
    'address-phone',
    'address-province',
    'address-city',
    'address-district',
    'address-detail',
  ];
  writeFileSync(
    join(root, 'web', 'src', 'views', 'Page.tsx'),
    ids.map((id) => `<input id="${id}" />`).join('\n') + '\n',
    'utf8',
  );
  return root;
}

function docPath(root, rel) {
  return join(root, '.claude', 'skills', 'verify-sunshine-fps', rel);
}

function runCli(root) {
  return spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' });
}

test('实仓技能文档与 helper、前端源码、scenarios.ts 一致', () => {
  const res = checkVerifyDocs(REPO_ROOT);
  assert.equal(res.ok, true, JSON.stringify(res.errors, null, 2));
  assert.equal(res.errors.length, 0);
  assert.ok(res.counts.commands.size > 0);
  assert.ok(res.counts.flags.size > 0);
  assert.ok(res.counts.controlIds.size > 0);
  assert.ok(res.counts.sceneIds.size > 0);
  assert.ok(res.allowlistHits.size > 0, '允许清单命中应被显式打印');
});

test('绿灯样例退出 0 并打印覆盖统计与允许清单', () => {
  const root = makeSandbox();
  try {
    const cli = runCli(root);
    assert.equal(cli.status, 0, cli.stderr);
    assert.match(cli.stdout, /零不一致/);
    assert.match(cli.stdout, /允许清单命中：/);
    assert.match(cli.stdout, /aria-label（HTML 无障碍属性名/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('文档里写错 sunshine-verify.mjs 子命令名时失败并定位行号', () => {
  const root = makeSandbox();
  try {
    const file = docPath(root, 'SKILL.md');
    const body = readFileSync(file, 'utf8');
    const bad = body.replace(
      'sunshine-verify.mjs launch',
      'sunshine-verify.mjs lunch',
    );
    assert.notEqual(bad, body);
    writeFileSync(file, bad, 'utf8');
    const res = checkVerifyDocs(root);
    assert.equal(res.ok, false);
    assert.match(JSON.stringify(res.errors), /未知子命令 lunch/);
    const cli = runCli(root);
    assert.equal(cli.status, 1);
    assert.match(cli.stderr, /SKILL\.md:\d+/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('文档里写错 helper 选项时失败', () => {
  const root = makeSandbox();
  try {
    const file = docPath(root, 'features/campaign.md');
    const body = readFileSync(file, 'utf8');
    const bad = body.replace('--not-text "取消预约"', '--not-texts "取消预约"');
    assert.notEqual(bad, body);
    writeFileSync(file, bad, 'utf8');
    const res = checkVerifyDocs(root);
    assert.equal(res.ok, false);
    assert.match(JSON.stringify(res.errors), /未知选项 --not-texts/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('文档里写错表单控件 id 时失败', () => {
  const root = makeSandbox();
  try {
    const file = docPath(root, 'features/README.md');
    const body = readFileSync(file, 'utf8');
    const bad = body.replace('`address-phone`', '`address-fone`');
    assert.notEqual(bad, body);
    writeFileSync(file, bad, 'utf8');
    const res = checkVerifyDocs(root);
    assert.equal(res.ok, false);
    assert.match(JSON.stringify(res.errors), /未知控件 id 或场景 id：address-fone/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('文档里写错场景 id 时失败（正文与 --value 两处都查）', () => {
  const root = makeSandbox();
  try {
    const file = docPath(root, 'features/campaign.md');
    const body = readFileSync(file, 'utf8');
    const bad = body.replace(/"detail-cooldown"/, '"detail-cool-down"');
    assert.notEqual(bad, body);
    writeFileSync(file, bad, 'utf8');
    const res = checkVerifyDocs(root);
    assert.equal(res.ok, false);
    assert.match(JSON.stringify(res.errors), /未知 Mock 场景 id detail-cool-down/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('前端源码删掉控件 id 时文档引用失败', () => {
  const root = makeSandbox();
  try {
    writeFileSync(
      join(root, 'web', 'src', 'views', 'Page.tsx'),
      '<input id="login-username" />\n',
      'utf8',
    );
    const res = checkVerifyDocs(root);
    assert.equal(res.ok, false);
    assert.match(JSON.stringify(res.errors), /address-phone/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('scenarios.ts 删掉场景 id 时文档引用失败', () => {
  const root = makeSandbox();
  try {
    const file = join(root, 'web', 'src', 'mocks', 'scenarios.ts');
    const body = readFileSync(file, 'utf8');
    const bad = body.replace("id: 'detail-cooldown',", "id: 'detail-removed',");
    assert.notEqual(bad, body);
    writeFileSync(file, bad, 'utf8');
    const res = checkVerifyDocs(root);
    assert.equal(res.ok, false);
    assert.match(JSON.stringify(res.errors), /未知 Mock 场景 id detail-cooldown/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('不在源码也不在允许清单里的 kebab 标识报错，不静默跳过', () => {
  const root = makeSandbox();
  try {
    const file = docPath(root, 'SKILL.md');
    const body = readFileSync(file, 'utf8');
    writeFileSync(file, `${body}\n- 手滑写了 \`made-up-id\`。\n`, 'utf8');
    const res = checkVerifyDocs(root);
    assert.equal(res.ok, false);
    assert.match(JSON.stringify(res.errors), /未知控件 id 或场景 id：made-up-id/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
