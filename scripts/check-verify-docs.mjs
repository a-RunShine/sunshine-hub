#!/usr/bin/env node
//
// 只读检查 .claude/skills 下验证技能文档里手抄的命令、选项、表单控件 id、Mock 场景 id
// 是否与 helper、前端源码、web/src/mocks/scenarios.ts 一致。
//
// 命令与选项以 helper 的 --help 输出为准，并用源码里的 command === / flags. 兜底：
// --exact、--timeout 等选项只出现在源码中，--help 没有单列。
// 表单控件 id 从前端源码（排除 *.test.*）里的 id="..." 字面量收集。
// 场景 id 从 scenarios.ts 的 id: '...' 与 DEFAULT_SCENARIO_ID 收集，支持前缀通配符如 claim-*。
//
// 无法从源码可靠解析的 kebab 短语放进 ALLOWLIST，逐条写原因；不在三处来源也不在
// ALLOWLIST 里的 kebab 标识一律报错，不静默跳过。
//
// 用法：node scripts/check-verify-docs.mjs [仓库根目录]

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const defaultRoot = resolve(join(here, '..'));

const SKILLS_DIR = '.claude/skills';
const HELPER = '.claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs';
const HELPER_SKILL_PREFIX = '.claude/skills/verify-sunshine-fps/';
const SCENARIOS = 'web/src/mocks/scenarios.ts';

const ALLOWLIST = new Map([
  ['aria-label', 'HTML 无障碍属性名，不是控件 id 或场景 id'],
  ['chrome-headless-shell', '外部浏览器二进制名，来自 Puppeteer，不归本仓库源码管'],
  ['verify-sunshine-fps', '同目录下另一个验证技能的名字'],
]);

const FLAG_RE = /--[a-z][a-z0-9-]*/g;
const KEBAB_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9*]+)+$/;
const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})/;

function walkFiles(dir, filter) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, filter));
    else if (entry.isFile() && filter(entry.name, full)) out.push(full);
  }
  return out;
}

export function collectSkillDocs(root) {
  return walkFiles(join(resolve(root), SKILLS_DIR), (name) => name.endsWith('.md'));
}

function collectFrontendIds(root) {
  const src = join(resolve(root), 'web', 'src');
  const files = walkFiles(src, (name) => /\.(tsx?|jsx?)$/.test(name) && !/\.test\.[tj]sx?$/.test(name));
  const ids = new Set();
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/\bid=["']([a-z][a-z0-9-]*)["']/g)) ids.add(m[1]);
  }
  return ids;
}

function collectScenarioIds(root) {
  const file = join(resolve(root), SCENARIOS);
  if (!existsSync(file)) return new Set();
  const text = readFileSync(file, 'utf8');
  const ids = new Set();
  for (const m of text.matchAll(/\bid:\s*['"]([^'"]+)['"]/g)) ids.add(m[1]);
  const def = text.match(/DEFAULT_SCENARIO_ID\s*=\s*['"]([^'"]+)['"]/);
  if (def) ids.add(def[1]);
  return ids;
}

function collectFeatureIds(root) {
  const ids = new Set();
  for (const file of collectSkillDocs(root)) {
    let inSubFeatures = false;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (/^## /.test(line)) inSubFeatures = /^## Sub-features\s*$/.test(line);
      if (!inSubFeatures) continue;
      const m = line.match(/^- `([a-z][a-z0-9-]+)`/);
      if (m) ids.add(m[1]);
    }
  }
  return ids;
}

function parseHelp(helpText) {
  const commands = new Set();
  const flags = new Set();
  const lines = helpText.split('\n');
  let inCommands = false;
  for (const line of lines) {
    if (/^Commands:\s*$/.test(line)) {
      inCommands = true;
      continue;
    }
    if (/^\S/.test(line) && !/^Commands:/.test(line)) {
      inCommands = line.trim() !== '';
      if (!inCommands) continue;
    }
    if (inCommands) {
      const m = line.match(/^ {2}([a-z][a-z0-9-]*)\s/);
      if (m) commands.add(m[1]);
    }
    for (const f of line.matchAll(FLAG_RE)) flags.add(f[0].slice(2));
  }
  return { commands, flags };
}

function parseHelperSource(source) {
  const commands = new Set();
  const flags = new Set();
  for (const m of source.matchAll(/command\s*===\s*['"]([a-z][a-z0-9-]*)['"]/g)) commands.add(m[1]);
  for (const m of source.matchAll(/flags\.([a-zA-Z][a-zA-Z0-9]*)/g)) flags.add(m[1]);
  for (const m of source.matchAll(/flags\[['"]([a-z][a-z0-9-]*)['"]\]/g)) flags.add(m[1]);
  return { commands, flags };
}

export function collectHelperSurface(root) {
  const helper = join(resolve(root), HELPER);
  if (!existsSync(helper)) throw new Error(`找不到 helper：${HELPER}`);
  let helpText;
  try {
    helpText = execFileSync(process.execPath, [helper, '--help'], { encoding: 'utf8', timeout: 10000 });
  } catch (error) {
    throw new Error(`运行 ${HELPER} --help 失败：${error.message}`);
  }
  const fromHelp = parseHelp(helpText);
  const fromSource = parseHelperSource(readFileSync(helper, 'utf8'));
  return {
    commands: new Set([...fromHelp.commands, ...fromSource.commands]),
    flags: new Set([...fromHelp.flags, ...fromSource.flags]),
  };
}

function extractCommandFlags(text) {
  return [...text.matchAll(FLAG_RE)].map((m) => m[0].slice(2));
}

function extractSelectValue(text) {
  const m = text.match(/--value\s+(?:"([^"]*)"|'([^']*)'|([^\s]+))/);
  if (!m) return null;
  const value = m[1] ?? m[2] ?? m[3];
  if (!value || value.startsWith('<') || value.startsWith('[')) return null;
  return value;
}

function analyzeCommandText({ text, line, isInline, docRel, helper, scenarios, errors, counts }) {
  const report = (message) => errors.push({ file: docRel, line, message });
  const checkFlag = (flag) => {
    counts.flags.add(flag);
    if (!helper.flags.has(flag)) report(`未知选项 --${flag}`);
  };
  const checkCommand = (command) => {
    counts.commands.add(command);
    if (!helper.commands.has(command)) report(`未知子命令 ${command}`);
  };
  const checkScene = (scene) => {
    counts.sceneIds.add(scene);
    if (scenarios.has(scene)) return;
    report(`未知 Mock 场景 id ${scene}`);
  };

  const scriptIndex = text.indexOf('sunshine-verify.mjs');
  if (scriptIndex !== -1) {
    const rest = text.slice(scriptIndex + 'sunshine-verify.mjs'.length).trim();
    const tokens = rest.split(/\s+/).filter(Boolean);
    const command = tokens[0] && !tokens[0].startsWith('--') ? tokens[0] : null;
    if (command && !/^[<[...]/.test(command)) checkCommand(command);
    for (const flag of extractCommandFlags(rest)) checkFlag(flag);
    if (command === 'select') {
      const value = extractSelectValue(rest);
      if (value) checkScene(value);
    }
    return;
  }

  if (isInline) {
    const first = text.trim().split(/\s+/)[0];
    const hasFlag = /--[a-z]/.test(text);
    if (hasFlag && helper.commands.has(first)) {
      checkCommand(first);
      for (const flag of extractCommandFlags(text)) checkFlag(flag);
      if (first === 'select') {
        const value = extractSelectValue(text);
        if (value) checkScene(value);
      }
      return;
    }
    if (docRel.startsWith(HELPER_SKILL_PREFIX) && /^--[a-z]/.test(first)) {
      for (const flag of extractCommandFlags(text)) checkFlag(flag);
    }
    return;
  }

  if (text.trimStart().startsWith('#')) {
    if (docRel.startsWith(HELPER_SKILL_PREFIX)) {
      for (const flag of extractCommandFlags(text)) checkFlag(flag);
    }
  }
}

function scanDocIds({ lines, docRel, controls, scenarios, helper, errors, counts, allowlistHits }) {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const m of line.matchAll(/`([^`\n]+)`/g)) {
      const token = m[1];
      if (token.startsWith('--') || !KEBAB_RE.test(token)) continue;
      if (token.endsWith('*')) {
        const prefix = token.slice(0, -1);
        counts.wildcardIds.add(token);
        if (![...scenarios].some((id) => id.startsWith(prefix))) {
          errors.push({ file: docRel, line: i + 1, message: `未知 Mock 场景通配符 ${token}` });
        }
        continue;
      }
      if (controls.has(token)) {
        counts.controlIds.add(token);
        continue;
      }
      if (scenarios.has(token)) {
        counts.sceneIds.add(token);
        continue;
      }
      if (helper.commands.has(token)) continue;
      if (counts.featureIds.has(token)) continue;
      if (ALLOWLIST.has(token)) {
        allowlistHits.set(token, ALLOWLIST.get(token));
        continue;
      }
      errors.push({ file: docRel, line: i + 1, message: `未知控件 id 或场景 id：${token}` });
    }
  }
}

export function checkVerifyDocs(root = defaultRoot) {
  const resolvedRoot = resolve(root);
  const docs = collectSkillDocs(resolvedRoot);
  const controls = collectFrontendIds(resolvedRoot);
  const scenarios = collectScenarioIds(resolvedRoot);
  const helper = collectHelperSurface(resolvedRoot);
  const featureIds = collectFeatureIds(resolvedRoot);
  const errors = [];
  const allowlistHits = new Map();
  const counts = {
    commands: new Set(),
    flags: new Set(),
    controlIds: new Set(),
    sceneIds: new Set(),
    wildcardIds: new Set(),
    featureIds,
  };

  for (const file of docs) {
    const docRel = relative(resolvedRoot, file).split(sep).join('/');
    const lines = readFileSync(file, 'utf8').split('\n');
    let fence = null;
    let fenceStartLine = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const f = line.match(FENCE_RE);
      if (f) {
        if (!fence) {
          fence = f[1];
          fenceStartLine = i + 1;
        } else if (f[1][0] === fence[0] && f[1].length >= fence.length) {
          fence = null;
        }
        continue;
      }
      if (fence) {
        analyzeCommandText({
          text: line,
          line: i + 1,
          isInline: false,
          docRel,
          helper,
          scenarios,
          errors,
          counts,
        });
      } else {
        for (const m of line.matchAll(/`([^`\n]+)`/g)) {
          analyzeCommandText({
            text: m[1],
            line: i + 1,
            isInline: true,
            docRel,
            helper,
            scenarios,
            errors,
            counts,
          });
        }
      }
    }
    if (fence) {
      errors.push({ file: docRel, line: fenceStartLine, message: '代码块没有闭合，无法完整检查文档' });
    }
    scanDocIds({ lines, docRel, controls, scenarios, helper, errors, counts, allowlistHits });
  }

  return {
    root: resolvedRoot,
    docs,
    controls,
    scenarios,
    helper,
    errors,
    allowlistHits,
    counts,
    ok: errors.length === 0,
  };
}

function main(argv) {
  const root = resolve(argv[0] ?? defaultRoot);
  const result = checkVerifyDocs(root);
  for (const error of result.errors) {
    console.error(`文档与源码不一致 ${error.file}:${error.line}  ${error.message}`);
  }
  console.log(
    `扫 ${result.docs.length} 份技能文档：命令 ${result.counts.commands.size} 个、选项 ${result.counts.flags.size} 个、控件 id ${result.counts.controlIds.size} 个、场景 id ${result.counts.sceneIds.size + result.counts.wildcardIds.size} 个；` +
      `源码侧控件 id ${result.controls.size} 个、场景 id ${result.scenarios.size} 个。` +
      (result.errors.length ? `${result.errors.length} 处不一致。` : '零不一致。'),
  );
  if (result.allowlistHits.size) {
    const entries = [...result.allowlistHits].map(([token, reason]) => `${token}（${reason}）`).join('、');
    console.log(`允许清单命中：${entries}。`);
  }
  return result.ok ? 0 : 1;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exit(main(process.argv.slice(2)));
