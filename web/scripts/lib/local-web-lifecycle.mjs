import { spawn } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function isAlive(pid) {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

export function freePort() {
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

function groupAlive(pid) {
  if (!pid) return false
  try {
    process.kill(-pid, 0)
    return true
  } catch {
    return isAlive(pid)
  }
}

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal)
  } catch {
    try {
      process.kill(pid, signal)
    } catch {}
  }
}

export async function stopProcessGroup(pid, graceMs = 3000) {
  if (!groupAlive(pid)) return
  signalGroup(pid, 'SIGTERM')
  for (const wait of [graceMs, 1000]) {
    const deadline = Date.now() + wait
    while (Date.now() < deadline) {
      if (!groupAlive(pid)) return
      await sleep(50)
    }
    signalGroup(pid, 'SIGKILL')
  }
}

export async function waitForHttp(url, timeoutMs = 30000) {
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
    await sleep(150)
  }
  throw new Error(`Timed out waiting for ${url}: ${lastError}`)
}

async function installIfMissing(webDir, tracked, installLogPath) {
  const viteBin = path.join(webDir, 'node_modules/vite/bin/vite.js')
  if (existsSync(viteBin)) return viteBin
  const env = { ...process.env }
  delete env.NODE_ENV
  let output = ''
  const install = spawn('pnpm', ['install', '--frozen-lockfile'], {
    cwd: webDir,
    env,
    stdio: installLogPath ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  })
  tracked.add(install.pid)
  install.once('close', () => tracked.delete(install.pid))
  if (installLogPath) {
    install.stdout.on('data', (chunk) => { output += chunk })
    install.stderr.on('data', (chunk) => { output += chunk })
  }
  const code = await new Promise((resolve, reject) => {
    install.on('error', reject)
    install.on('close', (exitCode) => resolve(exitCode ?? 1))
  })
  if (installLogPath) writeFileSync(installLogPath, output)
  if (code !== 0) {
    const where = installLogPath ? `, see ${installLogPath}` : ''
    throw new Error(`pnpm install failed${where}; run: env -u NODE_ENV pnpm --dir web install --frozen-lockfile`)
  }
  if (!existsSync(viteBin)) throw new Error(`Vite binary missing after pnpm install: ${viteBin}`)
  return viteBin
}

async function waitForReady(baseUrl, state) {
  for (const [readyPath, timeoutMs] of [['/', 45000], ['/mockServiceWorker.js', 15000]]) {
    const deadline = Date.now() + timeoutMs
    let lastError = ''
    let ready = false
    while (Date.now() < deadline) {
      if (state.signalHandled) return
      if (state.childFailure) throw state.childFailure
      try {
        const response = await fetch(`${baseUrl}${readyPath}`)
        if (response.ok) {
          ready = true
          break
        }
        lastError = `HTTP ${response.status}`
      } catch (error) {
        lastError = error.message
      }
      await sleep(200)
    }
    if (!ready) throw new Error(`Timed out waiting for ${baseUrl}${readyPath}: ${lastError}`)
  }
}

export async function startLocalWeb({ webDir, logPath, leaveRunning = false, installLogPath = null }) {
  mkdirSync(path.dirname(logPath), { recursive: true })
  const tracked = new Set()
  const state = { childFailure: null, signalHandled: false }
  let vitePid = null
  let viteStarted = false
  let stopped = false

  const stop = async () => {
    if (stopped) return
    stopped = true
    process.off('SIGINT', onSigint)
    process.off('SIGTERM', onSigterm)
    const pids = new Set(tracked)
    if (vitePid) pids.add(vitePid)
    await Promise.all([...pids].map((pid) => stopProcessGroup(pid)))
  }
  const handleSignal = (signal) => {
    if (state.signalHandled) return
    state.signalHandled = true
    void stop().finally(() => process.exit(signal === 'SIGINT' ? 130 : 143))
  }
  const onSigint = () => handleSignal('SIGINT')
  const onSigterm = () => handleSignal('SIGTERM')

  const run = (command, args, options = {}) =>
    new Promise((resolve, reject) => {
      if (state.signalHandled) return
      const child = spawn(command, args, { detached: true, stdio: 'inherit', ...options })
      tracked.add(child.pid)
      child.on('error', (error) => {
        tracked.delete(child.pid)
        reject(error)
      })
      child.on('close', (code) => {
        tracked.delete(child.pid)
        if (!state.signalHandled) resolve(code ?? 1)
      })
    })

  process.on('SIGINT', onSigint)
  process.on('SIGTERM', onSigterm)
  try {
    const viteBin = await installIfMissing(webDir, tracked, installLogPath)
    const port = await freePort()
    const logFd = openSync(logPath, 'w')
    const env = { ...process.env }
    delete env.NODE_ENV
    let vite
    try {
      vite = spawn(
        process.execPath,
        [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
        { cwd: webDir, env, detached: true, stdio: ['ignore', logFd, logFd] },
      )
    } finally {
      closeSync(logFd)
    }
    vitePid = vite.pid
    viteStarted = true
    vite.once('error', (error) => {
      state.childFailure = new Error(`Failed to start Vite: ${error.message}`)
    })
    vite.once('exit', (code, signal) => {
      if (!state.childFailure) state.childFailure = new Error(`Vite exited before becoming ready (code ${code}, signal ${signal})`)
    })
    vite.unref()
    tracked.add(vitePid)
    const baseUrl = `http://127.0.0.1:${port}`
    await waitForReady(baseUrl, state)
    if (state.signalHandled) return await new Promise(() => {})
    if (leaveRunning) {
      process.off('SIGINT', onSigint)
      process.off('SIGTERM', onSigterm)
    }
    return { pid: vitePid, port, baseUrl, run, stop }
  } catch (error) {
    await stop()
    if (!viteStarted) throw error
    const log = existsSync(logPath) ? readFileSync(logPath, 'utf8') : ''
    throw new Error(`${error.message}\n--- ${path.basename(logPath)} ---\n${log}`)
  }
}
