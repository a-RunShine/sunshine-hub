//
// 本地模拟数据前端验证工具（run-bombadil / sunshine-verify）的生命周期回归测试。
//

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');
const RUN_BOMBADIL = join(REPO_ROOT, 'web', 'scripts', 'run-bombadil.mjs');
const SHARED_MODULE = join(REPO_ROOT, 'web', 'scripts', 'lib', 'local-web-lifecycle.mjs');
const SUNSHINE_VERIFY = join(REPO_ROOT, '.claude', 'skills', 'verify-sunshine-fps', 'scripts', 'sunshine-verify.mjs');
const { isAlive } = await import(SHARED_MODULE);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeFakeRepo() {
  const root = mkdtempSync(join(tmpdir(), 'verify-lifecycle-'));
  const webDir = join(root, 'web');
  const skillDir = join(root, '.claude', 'skills', 'verify-sunshine-fps', 'scripts');
  mkdirSync(join(webDir, 'node_modules', 'vite', 'bin'), { recursive: true });
  mkdirSync(join(webDir, 'node_modules', '.bin'), { recursive: true });
  mkdirSync(join(webDir, 'scripts', 'lib'), { recursive: true });
  mkdirSync(join(webDir, 'bombadil'), { recursive: true });
  mkdirSync(skillDir, { recursive: true });
  mkdirSync(join(root, '.verify', 'evidence'), { recursive: true });
  writeFileSync(join(root, '.verify', 'evidence', 'keep.txt'), 'evidence\n');
  writeFileSync(join(webDir, 'package.json'), JSON.stringify({ name: 'fake-web', private: true, type: 'module' }));
  writeFileSync(join(webDir, 'bombadil', 'sunshine.ts'), 'export {}\n');
  copyFileSync(RUN_BOMBADIL, join(webDir, 'scripts', 'run-bombadil.mjs'));
  copyFileSync(SHARED_MODULE, join(webDir, 'scripts', 'lib', 'local-web-lifecycle.mjs'));
  copyFileSync(SUNSHINE_VERIFY, join(skillDir, 'sunshine-verify.mjs'));

  const fakeVite = `#!/usr/bin/env node
import { createServer } from 'node:http'
import { writeFileSync } from 'node:fs'
const mode = process.env.FAKE_VITE_MODE || 'ok'
if (process.env.FAKE_VITE_PID_FILE) writeFileSync(process.env.FAKE_VITE_PID_FILE, String(process.pid))
process.on('SIGTERM', () => process.exit(0))
if (mode === 'startup-error') {
  console.error('error: Cannot find module ./broken-config')
  process.exit(1)
}
if (mode === 'hang') {
  setInterval(() => {}, 1000)
} else {
  const port = Number(process.env.FAKE_FORCE_PORT || process.argv[process.argv.indexOf('--port') + 1])
  const server = createServer((req, res) => {
    if (req.url === '/') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<div id="root"></div>'); return }
    if (req.url === '/mockServiceWorker.js' || req.url === '/src/main.tsx') { res.writeHead(200); res.end(req.url === '/src/main.tsx' ? 'enableMocking' : 'mock'); return }
    res.writeHead(404); res.end('not found')
  })
  server.on('error', (error) => {
    console.error('error when starting dev server: ' + (error.code === 'EADDRINUSE' ? 'Error: Port fixed is already in use' : error.message))
    process.exit(1)
  })
  server.listen(port, '127.0.0.1', () => console.log('VITE ready http://127.0.0.1:' + port + '/'))
}
`;
  writeFileSync(join(webDir, 'node_modules', 'vite', 'bin', 'vite.js'), fakeVite, 'utf8');
  chmodSync(join(webDir, 'node_modules', 'vite', 'bin', 'vite.js'), 0o755);

  const fakeBombadil = `#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
process.on('SIGTERM', () => process.exit(143))
if (process.env.FAKE_BOMBADIL_PID_FILE) writeFileSync(process.env.FAKE_BOMBADIL_PID_FILE, String(process.pid))
const traceArg = process.argv.find((item) => item.startsWith('--output-path='))
if (traceArg) {
  const tracePath = traceArg.slice('--output-path='.length)
  mkdirSync(dirname(tracePath), { recursive: true })
  writeFileSync(tracePath, 'trace ' + process.pid)
}
const sleepMs = Number(process.env.FAKE_BOMBADIL_SLEEP || 0)
const exitCode = Number(process.env.FAKE_BOMBADIL_EXIT || 0)
if (sleepMs > 0) setTimeout(() => process.exit(exitCode), sleepMs)
else process.exit(exitCode)
`;
  writeFileSync(join(webDir, 'node_modules', '.bin', 'bombadil'), fakeBombadil, 'utf8');
  chmodSync(join(webDir, 'node_modules', '.bin', 'bombadil'), 0o755);

  return {
    root,
    webDir,
    bombadil: join(webDir, 'scripts', 'run-bombadil.mjs'),
    verify: join(skillDir, 'sunshine-verify.mjs'),
    pidFile: join(root, 'vite.pid'),
    bombadilPidFile: join(root, 'bombadil.pid'),
  };
}

function baseEnv(repo, extra = {}) {
  const env = { ...process.env };
  delete env.NODE_ENV;
  env.FAKE_VITE_PID_FILE = repo.pidFile;
  env.FAKE_BOMBADIL_PID_FILE = repo.bombadilPidFile;
  return { ...env, ...extra };
}

function readPid(file) {
  return existsSync(file) ? Number(readFileSync(file, 'utf8').trim()) : 0;
}

async function waitUntil(predicate, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await sleep(50);
  }
  return predicate();
}

function waitForFile(file, timeoutMs = 5000) {
  return waitUntil(() => existsSync(file) && readPid(file) > 0, timeoutMs);
}

function runToEnd(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], ...options });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (code, signal) => resolve({ code, signal, stdout, stderr }));
  });
}

async function occupyPort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return { server, port: server.address().port };
}

test('run-bombadil 正常结束：退出 0、留下 trace，Vite 不残留', async () => {
  const repo = makeFakeRepo();
  try {
    const res = await runToEnd(process.execPath, [repo.bombadil, '--time-limit', '5s'], { cwd: repo.root, env: baseEnv(repo) });
    assert.equal(res.code, 0, res.stderr);
    assert.ok(existsSync(join(repo.root, '.verify', 'traces', 'bombadil.bin')));
    assert.equal(await waitUntil(() => !isAlive(readPid(repo.pidFile))), true, 'Vite 进程仍存活');
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test('run-bombadil --help：退出 0、列出参数与环境变量、不启动 Vite 或 Bombadil', async () => {
  const repo = makeFakeRepo();
  try {
    for (const flag of ['--help', '-h']) {
      const res = await runToEnd(process.execPath, [repo.bombadil, flag], { cwd: repo.root, env: baseEnv(repo) });
      assert.equal(res.code, 0, res.stderr);
      for (const expected of [
        'Usage:',
        '--time-limit',
        '--exit-on-violation',
        'BOMBADIL_TIME_LIMIT',
        'BOMBADIL_CHROME',
        'BOMBADIL_CHROME_VARIANT',
        'BOMBADIL_INSTRUMENT_JAVASCRIPT',
        '30s',
        'inline',
        '.verify/traces/bombadil.bin',
        '.verify/bombadil-vite.log',
        'Exit codes:',
      ]) {
        assert.ok(res.stdout.includes(expected), `help 缺少: ${expected}`);
      }
      assert.equal(existsSync(repo.pidFile), false, '--help 启动了 Vite');
      assert.equal(existsSync(repo.bombadilPidFile), false, '--help 启动了 Bombadil');
      assert.equal(existsSync(join(repo.root, '.verify', 'traces')), false, '--help 创建了 trace 目录');
    }
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test('run-bombadil SIGINT：退出 130、子进程清理、保留 trace 与 Vite 日志', async () => {
  const repo = makeFakeRepo();
  try {
    const child = spawn(process.execPath, [repo.bombadil, '--time-limit', '30s'], {
      cwd: repo.root,
      env: baseEnv(repo, { FAKE_BOMBADIL_SLEEP: '30000' }),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    assert.equal(await waitForFile(repo.bombadilPidFile), true, 'bombadil 未启动');
    const vitePid = readPid(repo.pidFile);
    child.kill('SIGINT');
    const result = await new Promise((resolve) => child.on('close', (code, signal) => resolve({ code, signal })));
    assert.equal(result.code, 130);
    assert.equal(await waitUntil(() => !isAlive(vitePid) && !isAlive(readPid(repo.bombadilPidFile))), true, '仍有子进程存活');
    assert.ok(existsSync(join(repo.root, '.verify', 'traces', 'bombadil.bin')));
    assert.ok(existsSync(join(repo.root, '.verify', 'bombadil-vite.log')));
    assert.ok(existsSync(join(repo.root, '.verify', 'evidence', 'keep.txt')));
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test('run-bombadil Vite 启动失败：退出 1、输出带日志证据、不等待 45s、不残留', async () => {
  const repo = makeFakeRepo();
  try {
    const started = Date.now();
    const res = await runToEnd(process.execPath, [repo.bombadil, '--time-limit', '5s'], {
      cwd: repo.root,
      env: baseEnv(repo, { FAKE_VITE_MODE: 'startup-error' }),
    });
    assert.equal(res.code, 1);
    assert.match(res.stderr, /Vite exited before becoming ready/);
    assert.match(res.stderr, /--- bombadil-vite\.log ---/);
    assert.match(res.stderr, /Cannot find module \.\/broken-config/);
    assert.ok(Date.now() - started < 10000, 'Vite 已退出却还在等超时');
    assert.equal(isAlive(readPid(repo.pidFile)), false);
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test('run-bombadil 端口占用：退出 1、输出带日志证据、不残留', async () => {
  const repo = makeFakeRepo();
  const { server, port } = await occupyPort();
  try {
    const res = await runToEnd(process.execPath, [repo.bombadil, '--time-limit', '5s'], {
      cwd: repo.root,
      env: baseEnv(repo, { FAKE_FORCE_PORT: String(port) }),
    });
    assert.equal(res.code, 1);
    assert.match(res.stderr, /Vite exited before becoming ready/);
    assert.match(res.stderr, /--- bombadil-vite\.log ---/);
    assert.match(res.stderr, /Port fixed is already in use/);
    assert.equal(isAlive(readPid(repo.pidFile)), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test('sunshine-verify launch 正常结束：写 state、doctor 可读、cleanup 清理 run 保留 evidence', async () => {
  const repo = makeFakeRepo();
  try {
    const launch = await runToEnd(process.execPath, [repo.verify, 'launch'], { cwd: repo.root, env: baseEnv(repo) });
    assert.equal(launch.code, 0, launch.stderr);
    const state = JSON.parse(readFileSync(join(repo.root, '.verify', 'run', 'state.json'), 'utf8'));
    assert.ok(isAlive(state.vitePid));
    assert.match(launch.stdout, /Launched Sunshine-FPS web \(dev \+ MSW mocks\) at http:\/\/127\.0\.0\.1:/);
    const cleanup = await runToEnd(process.execPath, [repo.verify, 'cleanup'], { cwd: repo.root, env: baseEnv(repo) });
    assert.equal(cleanup.code, 0, cleanup.stderr);
    assert.equal(isAlive(state.vitePid), false);
    assert.equal(existsSync(join(repo.root, '.verify', 'run')), false);
    assert.ok(existsSync(join(repo.root, '.verify', 'evidence', 'keep.txt')));
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test('sunshine-verify launch SIGINT：退出 130、Vite 不残留、保留日志与 evidence', async () => {
  const repo = makeFakeRepo();
  try {
    const child = spawn(process.execPath, [repo.verify, 'launch'], {
      cwd: repo.root,
      env: baseEnv(repo, { FAKE_VITE_MODE: 'hang' }),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    assert.equal(await waitForFile(repo.pidFile), true, 'Vite 未启动');
    const vitePid = readPid(repo.pidFile);
    child.kill('SIGINT');
    const result = await new Promise((resolve) => child.on('close', (code) => resolve({ code })));
    assert.equal(result.code, 130);
    assert.equal(await waitUntil(() => !isAlive(vitePid)), true, 'Vite 进程仍存活');
    assert.ok(existsSync(join(repo.root, '.verify', 'run', 'vite.log')));
    assert.ok(existsSync(join(repo.root, '.verify', 'evidence', 'keep.txt')));
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test('sunshine-verify launch Vite 启动失败：退出 1、输出带 vite.log、不残留', async () => {
  const repo = makeFakeRepo();
  try {
    const res = await runToEnd(process.execPath, [repo.verify, 'launch'], {
      cwd: repo.root,
      env: baseEnv(repo, { FAKE_VITE_MODE: 'startup-error' }),
    });
    assert.equal(res.code, 1);
    assert.match(res.stderr, /Vite exited before becoming ready/);
    assert.match(res.stderr, /--- vite\.log ---/);
    assert.match(res.stderr, /Cannot find module \.\/broken-config/);
    assert.equal(isAlive(readPid(repo.pidFile)), false);
    assert.equal(existsSync(join(repo.root, '.verify', 'run', 'state.json')), false);
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test('sunshine-verify launch 端口占用：退出 1、输出带 vite.log、不残留', async () => {
  const repo = makeFakeRepo();
  const { server, port } = await occupyPort();
  try {
    const res = await runToEnd(process.execPath, [repo.verify, 'launch'], {
      cwd: repo.root,
      env: baseEnv(repo, { FAKE_FORCE_PORT: String(port) }),
    });
    assert.equal(res.code, 1);
    assert.match(res.stderr, /Vite exited before becoming ready/);
    assert.match(res.stderr, /--- vite\.log ---/);
    assert.match(res.stderr, /Port fixed is already in use/);
    assert.equal(isAlive(readPid(repo.pidFile)), false);
    assert.equal(existsSync(join(repo.root, '.verify', 'run', 'state.json')), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    rmSync(repo.root, { recursive: true, force: true });
  }
});

test('共享模块存在且两条入口都引用它', () => {
  for (const file of [RUN_BOMBADIL, SUNSHINE_VERIFY]) {
    const body = readFileSync(file, 'utf8');
    assert.match(body, /local-web-lifecycle\.mjs/);
  }
  const syntax = spawnSync(process.execPath, ['--check', SHARED_MODULE], { encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr);
});
