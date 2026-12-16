#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, openSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const webDir = path.resolve(scriptDir, '..')
const repoRoot = path.resolve(webDir, '..')
const verifyDir = path.join(repoRoot, '.verify')
const traceDir = path.join(verifyDir, 'traces')
const specFile = path.join(webDir, 'bombadil/sunshine.ts')

function fail(message) {
  console.error(message)
  process.exit(1)
}

function parseArgs(argv) {
  const flags = {}
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index]
    if (!item.startsWith('--')) fail(`Unknown argument: ${item}`)
    const key = item.slice(2)
    const next = argv[index + 1]
    if (next === undefined || next.startsWith('--')) {
      flags[key] = true
    } else {
      flags[key] = next
      index += 1
    }
  }
  return flags
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isAlive(pid) {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

async function waitForHttp(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  let lastError = ''
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)
      if (response.ok) return response
      lastError = `HTTP ${response.status}`
    } catch (error) {
      lastError = error.message
    }
    await sleep(200)
  }
  throw new Error(`Timed out waiting for ${url}: ${lastError}`)
}

function killGroup(pid) {
  if (!pid || !isAlive(pid)) return
  try {
    process.kill(-pid, 'SIGTERM')
  } catch {
    try {
      process.kill(pid, 'SIGTERM')
    } catch {}
  }
}

async function stopVite(pid) {
  killGroup(pid)
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (!isAlive(pid)) return
    await sleep(100)
  }
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {}
  }
}

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', ...options })
    child.on('error', reject)
    child.on('close', (code) => resolve(code ?? 1))
  })
}

async function ensureDependencies() {
  if (existsSync(path.join(webDir, 'node_modules/vite/bin/vite.js'))) return
  const code = await run('pnpm', ['install', '--frozen-lockfile'], {
    cwd: webDir,
    env: { ...process.env, NODE_ENV: undefined },
  })
  if (code !== 0) fail('pnpm install failed; run: env -u NODE_ENV pnpm --dir web install --frozen-lockfile')
}

async function startVite(port, logPath) {
  const logFd = openSync(logPath, 'w')
  const env = { ...process.env }
  delete env.NODE_ENV
  const vite = spawn(
    process.execPath,
    [path.join(webDir, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: webDir, env, detached: true, stdio: ['ignore', logFd, logFd] },
  )
  vite.unref()
  return vite.pid
}

async function main() {
  const flags = parseArgs(process.argv.slice(2))
  const timeLimit = String(flags['time-limit'] ?? process.env.BOMBADIL_TIME_LIMIT ?? '30s')
  const tracePath = path.join(traceDir, 'bombadil.bin')
  const logPath = path.join(verifyDir, 'bombadil-vite.log')

  mkdirSync(traceDir, { recursive: true })
  await ensureDependencies()

  const port = await freePort()
  const baseUrl = `http://127.0.0.1:${port}`
  const vitePid = await startVite(port, logPath)
  let exitCode = 1

  const stop = () => stopVite(vitePid)
  process.on('SIGINT', () => {
    void stop().finally(() => process.exit(130))
  })

  try {
    await waitForHttp(`${baseUrl}/`, 45000)
    await waitForHttp(`${baseUrl}/mockServiceWorker.js`, 15000)
    const bombadil = path.join(webDir, 'node_modules/.bin/bombadil')
    const args = [
      'browser',
      'test',
      '--headless',
      '--no-sandbox',
      `--instrument-javascript=${process.env.BOMBADIL_INSTRUMENT_JAVASCRIPT ?? 'inline'}`,
      `--time-limit=${timeLimit}`,
      `--output-path=${tracePath}`,
      '--output-path-overwrite',
    ]
    const variant = process.env.BOMBADIL_CHROME_VARIANT
    if (variant) args.push('--chrome-variant', variant)
    if (flags['exit-on-violation']) args.push('--exit-on-violation')
    args.push(baseUrl, specFile)
    const env = { ...process.env }
    delete env.NODE_ENV
    if (process.env.BOMBADIL_CHROME) env.CHROME = process.env.BOMBADIL_CHROME
    console.log(`[bombadil] ${timeLimit} against ${baseUrl}`)
    console.log(`[bombadil] trace: ${path.relative(repoRoot, tracePath)}`)
    exitCode = await run(bombadil, args, { cwd: repoRoot, env })
  } catch (error) {
    console.error(error.message)
  } finally {
    await stop()
  }
  process.exit(exitCode)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
