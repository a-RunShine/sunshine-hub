#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '../../../..')
const verifyRoot = path.join(repoRoot, '.verify')
const runDir = path.join(verifyRoot, 'run')
const evidenceRoot = path.join(verifyRoot, 'evidence')
const stateFile = path.join(runDir, 'state.json')

function fail(message) {
  console.error(message)
  process.exit(1)
}

function parseArgs(argv) {
  const positional = []
  const flags = {}
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i]
    if (item.startsWith('--')) {
      const key = item.slice(2)
      const next = argv[i + 1]
      if (next === undefined || next.startsWith('--')) {
        flags[key] = true
      } else {
        flags[key] = next
        i += 1
      }
    } else {
      positional.push(item)
    }
  }
  return { positional, flags }
}

function readState() {
  if (!existsSync(stateFile)) fail('No running verification instance. Run: node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs launch')
  return JSON.parse(readFileSync(stateFile, 'utf8'))
}

function writeState(state) {
  mkdirSync(runDir, { recursive: true })
  writeFileSync(stateFile, JSON.stringify(state, null, 2))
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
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

async function waitForHttp(url, timeoutMs = 30000) {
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
    } catch {
      return
    }
  }
}

async function ensureDead(pid) {
  if (!pid) return
  for (let i = 0; i < 20; i += 1) {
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
  await sleep(200)
}

function chromePath() {
  const candidates = [
    process.env.VERIFY_CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean)
  const found = candidates.find((candidate) => existsSync(candidate))
  if (found) return found
  fail('No Chrome/Chromium found. Set VERIFY_CHROME to a Chrome or Chromium binary.')
}

async function launch() {
  if (existsSync(stateFile)) {
    const existing = readState()
    if (isAlive(existing.vitePid)) {
      const response = await fetch(`http://127.0.0.1:${existing.port}/`).catch(() => null)
      if (response?.ok) {
        console.log(`Already running at http://127.0.0.1:${existing.port} (pid ${existing.vitePid})`)
        return
      }
    }
    await cleanup({ quiet: true })
  }

  mkdirSync(runDir, { recursive: true })
  mkdirSync(evidenceRoot, { recursive: true })

  if (!existsSync(path.join(repoRoot, 'web/node_modules'))) {
    const installLog = path.join(runDir, 'install.log')
    const install = spawn('pnpm', ['--dir', 'web', 'install', '--frozen-lockfile'], {
      cwd: repoRoot,
      env: { ...process.env, NODE_ENV: undefined },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let installOutput = ''
    install.stdout.on('data', (chunk) => {
      installOutput += chunk
    })
    install.stderr.on('data', (chunk) => {
      installOutput += chunk
    })
    const code = await new Promise((resolve) => install.on('close', resolve))
    writeFileSync(installLog, installOutput)
    if (code !== 0) fail(`pnpm install failed, see ${installLog}`)
  }

  const port = await freePort()
  const logPath = path.join(runDir, 'vite.log')
  const logFd = await import('node:fs').then((fs) => fs.openSync(logPath, 'w'))
  const env = { ...process.env }
  delete env.NODE_ENV
  const vite = spawn(
    'pnpm',
    ['--dir', 'web', 'dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: repoRoot, env, detached: true, stdio: ['ignore', logFd, logFd] },
  )
  vite.unref()

  const baseUrl = `http://127.0.0.1:${port}`
  try {
    await waitForHttp(`${baseUrl}/`, 45000)
    await waitForHttp(`${baseUrl}/mockServiceWorker.js`, 15000)
  } catch (error) {
    killGroup(vite.pid)
    await ensureDead(vite.pid)
    const log = existsSync(logPath) ? readFileSync(logPath, 'utf8') : ''
    fail(`${error.message}\n--- vite.log ---\n${log}`)
  }

  const state = {
    vitePid: vite.pid,
    port,
    baseUrl,
    viteLog: logPath,
    startedAt: new Date().toISOString(),
  }
  writeState(state)
  console.log(`Launched Sunshine-FPS web (dev + MSW mocks) at ${baseUrl}`)
  console.log(`State: ${stateFile}`)
  console.log(`Vite log: ${logPath}`)
}

async function cleanup({ quiet = false } = {}) {
  if (!existsSync(stateFile)) {
    if (!quiet) console.log('No verification instance recorded; nothing to clean up.')
    return
  }
  const state = JSON.parse(readFileSync(stateFile, 'utf8'))
  killGroup(state.chromePid)
  killGroup(state.vitePid)
  await ensureDead(state.chromePid)
  await ensureDead(state.vitePid)
  rmSync(runDir, { recursive: true, force: true })
  if (!quiet) {
    console.log('Stopped verification Chrome and Vite processes and removed .verify/run.')
    if (existsSync(evidenceRoot)) {
      console.log(`Kept evidence at ${path.relative(repoRoot, evidenceRoot)}`)
    }
  }
}

function listeningPid(port) {
  return new Promise((resolve) => {
    const child = spawn('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], { stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''
    child.stdout.on('data', (chunk) => {
      out += chunk
    })
    child.on('close', () => {
      const pids = out.trim().split(/\s+/).filter(Boolean).map(Number)
      resolve(pids)
    })
    child.on('error', () => resolve([]))
  })
}

function parentPid(pid) {
  return new Promise((resolve) => {
    const child = spawn('ps', ['-o', 'ppid=', '-p', String(pid)], { stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''
    child.stdout.on('data', (chunk) => {
      out += chunk
    })
    child.on('close', () => resolve(Number(out.trim()) || 0))
    child.on('error', () => resolve(0))
  })
}

async function isDescendant(pid, ancestor) {
  let current = pid
  for (let i = 0; i < 10 && current > 1; i += 1) {
    if (current === ancestor) return true
    current = await parentPid(current)
  }
  return false
}

async function doctor() {
  if (!existsSync(stateFile)) fail('FAIL no state file; run launch first')
  const state = readState()
  let ok = true
  const report = (passed, label, detail) => {
    console.log(`${passed ? 'OK  ' : 'FAIL'} ${label}${detail ? `: ${detail}` : ''}`)
    if (!passed) ok = false
  }

  report(isAlive(state.vitePid), 'vite process', `pid ${state.vitePid}`)
  const pids = await listeningPid(state.port)
  let ownerOk = false
  for (const pid of pids) {
    if (pid === state.vitePid || (await isDescendant(pid, state.vitePid))) ownerOk = true
  }
  report(ownerOk, 'port owned by launched process', `127.0.0.1:${state.port} -> ${pids.join(',') || 'none'}`)

  let rootOk = false
  let detail = ''
  try {
    const root = await fetch(`${state.baseUrl}/`)
    const html = await root.text()
    rootOk = root.ok && html.includes('id="root"')
    detail = `HTTP ${root.status}`
    const worker = await fetch(`${state.baseUrl}/mockServiceWorker.js`)
    report(worker.ok, 'MSW mock worker served', `HTTP ${worker.status}`)
    const entry = await fetch(`${state.baseUrl}/src/main.tsx`)
    const entryText = await entry.text()
    report(entry.ok && entryText.includes('enableMocking'), 'Vite dev entry served', `HTTP ${entry.status}`)
  } catch (error) {
    detail = error.message
  }
  report(rootOk, 'app shell served', detail)

  const head = await new Promise((resolve) => {
    const child = spawn('git', ['rev-parse', '--short', 'HEAD'], { cwd: repoRoot, stdio: ['ignore', 'pipe', 'ignore'] })
    let out = ''
    child.stdout.on('data', (chunk) => {
      out += chunk
    })
    child.on('close', () => resolve(out.trim()))
  })
  report(Boolean(head), 'repository revision', head)
  report(existsSync(path.join(repoRoot, 'web/node_modules')), 'web dependencies installed', 'web/node_modules')
  console.log(
    `INFO parent shell NODE_ENV=${process.env.NODE_ENV || 'unset'} (ignored: launch strips NODE_ENV for Vite)`,
  )
  if (state.chromePid) {
    report(isAlive(state.chromePid), 'verification Chrome', `pid ${state.chromePid}, cdp ${state.cdpPort}`)
  } else {
    console.log('INFO verification Chrome not started yet (starts on first browser command)')
  }
  if (!ok) process.exit(1)
  console.log(`READY ${state.baseUrl}`)
}

class CDP {
  constructor(url) {
    this.url = url
    this.nextId = 1
    this.pending = new Map()
    this.ws = null
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url)
      this.ws = ws
      ws.addEventListener('open', () => resolve())
      ws.addEventListener('error', (event) => reject(new Error(`CDP websocket error: ${event.message || 'unknown'}`)))
      ws.addEventListener('message', (event) => {
        const message = JSON.parse(event.data)
        if (message.id && this.pending.has(message.id)) {
          const { resolve: res, reject: rej } = this.pending.get(message.id)
          this.pending.delete(message.id)
          if (message.error) rej(new Error(`${message.error.message} (${message.error.code})`))
          else res(message.result)
        }
      })
    })
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.nextId
      this.nextId += 1
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  close() {
    this.ws?.close()
  }
}

async function ensureChrome(state) {
  if (state.chromePid && isAlive(state.chromePid) && state.cdpPort) {
    try {
      const version = await fetch(`http://127.0.0.1:${state.cdpPort}/json/version`)
      if (version.ok) return state
    } catch {}
  }
  const cdpPort = await freePort()
  const profileDir = path.join(runDir, 'chrome-profile')
  mkdirSync(profileDir, { recursive: true })
  const chromeLog = path.join(runDir, 'chrome.log')
  const logFd = await import('node:fs').then((fs) => fs.openSync(chromeLog, 'w'))
  const chrome = spawn(
    chromePath(),
    [
      '--headless=new',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${profileDir}`,
      '--window-size=1440,900',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--hide-scrollbars',
      '--disable-background-networking',
      '--disable-extensions',
      '--disable-sync',
      '--disable-features=Translate,BackForwardCache',
      'about:blank',
    ],
    { cwd: repoRoot, detached: true, stdio: ['ignore', logFd, logFd] },
  )
  chrome.unref()
  try {
    await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`, 15000)
  } catch (error) {
    killGroup(chrome.pid)
    await ensureDead(chrome.pid)
    const log = existsSync(chromeLog) ? readFileSync(chromeLog, 'utf8') : ''
    fail(`${error.message}\n--- chrome.log ---\n${log}`)
  }
  state.chromePid = chrome.pid
  state.cdpPort = cdpPort
  writeState(state)
  return state
}

async function connectPage(state) {
  const targets = await fetch(`http://127.0.0.1:${state.cdpPort}/json/list`).then((r) => r.json())
  let target = targets.find((item) => item.type === 'page')
  if (!target) {
    target = await fetch(`http://127.0.0.1:${state.cdpPort}/json/new?about:blank`, { method: 'PUT' }).then((r) => r.json())
  }
  const cdp = new CDP(target.webSocketDebuggerUrl)
  await cdp.connect()
  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  return cdp
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  })
  if (result.exceptionDetails) {
    const detail = result.exceptionDetails.exception?.description || result.exceptionDetails.text
    throw new Error(detail)
  }
  return result.result?.value
}

const PAGE_HELPERS = `
  function __norm(value) { return (value || '').replace(/\\s+/g, ' ').trim() }
  function __labelText(label) {
    const clone = label.cloneNode(true)
    for (const control of clone.querySelectorAll('input,textarea,select,button')) control.remove()
    return __norm(clone.textContent || '')
  }
  function __accName(el) {
    const aria = el.getAttribute('aria-label')
    if (aria) return __norm(aria)
    const labelledBy = el.getAttribute('aria-labelledby')
    if (labelledBy) {
      const text = labelledBy.split(/\\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ')
      if (__norm(text)) return __norm(text)
    }
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
      if (el.labels && el.labels.length) {
        const labelText = [...el.labels].map(__labelText).join(' ')
        return __norm(labelText)
      }
      const placeholder = el.getAttribute('placeholder')
      if (placeholder) return __norm(placeholder)
      return __norm(el.value || '')
    }
    if (el.tagName === 'IMG') return __norm(el.getAttribute('alt') || '')
    return __norm(el.innerText || el.textContent || '')
  }
  function __role(el) {
    const explicit = el.getAttribute('role')
    if (explicit) return explicit
    const tag = el.tagName.toLowerCase()
    if (tag === 'button') return 'button'
    if (tag === 'a' && el.hasAttribute('href')) return 'link'
    if (tag === 'select') return 'combobox'
    if (tag === 'textarea') return 'textbox'
    if (tag === 'input') {
      const type = (el.getAttribute('type') || 'text').toLowerCase()
      if (type === 'search') return 'searchbox'
      if (type === 'checkbox') return 'checkbox'
      if (type === 'radio') return 'radio'
      if (['button', 'submit', 'reset'].includes(type)) return 'button'
      return 'textbox'
    }
    if (/^h[1-6]$/.test(tag)) return 'heading'
    if (tag === 'nav') return 'navigation'
    if (tag === 'main') return 'main'
    if (tag === 'ul' || tag === 'ol') return 'list'
    if (tag === 'li') return 'listitem'
    if (tag === 'img') return 'img'
    if (tag === 'form') return 'form'
    if (tag === 'fieldset') return 'group'
    return ''
  }
  function __visible(el) {
    if (!el.getClientRects().length) return false
    const style = getComputedStyle(el)
    return style.visibility !== 'hidden' && style.display !== 'none'
  }
  function __findByRole(role, name, exact, root) {
    const scope = root || document
    const all = [...scope.querySelectorAll('*')].filter((el) => __role(el) === role)
    const visible = all.filter(__visible)
    const pool = visible.length ? visible : all
    const exactMatches = pool.filter((el) => __accName(el) === name)
    if (exactMatches.length) return exactMatches[0]
    if (exact) throw new Error('No ' + role + ' exactly named "' + name + '"; visible: ' + pool.slice(0, 12).map((el) => __accName(el)).join(' | '))
    const matches = pool.filter((el) => __accName(el).includes(name))
    if (!matches.length) throw new Error('No ' + role + ' named "' + name + '"; visible: ' + pool.slice(0, 12).map((el) => __accName(el)).join(' | '))
    matches.sort((a, b) => __accName(a).length - __accName(b).length)
    return matches[0]
  }
  function __findContainer(text) {
    const nodes = [...document.querySelectorAll('li,article,section,tr')].filter((el) => __visible(el) && __norm(el.innerText).includes(text))
    if (!nodes.length) throw new Error('No visible list item/region containing "' + text + '"')
    nodes.sort((a, b) => __norm(a.innerText).length - __norm(b.innerText).length)
    return nodes[0]
  }
  function __findByLabel(label) {
    const labels = [...document.querySelectorAll('label')].filter((el) => __visible(el))
    const exact = labels.find((el) => __norm(el.textContent) === label || __norm(el.textContent).startsWith(label + ' ') || __norm(el.textContent).startsWith(label))
    if (!exact) throw new Error('No visible label starting with "' + label + '"; labels: ' + labels.slice(0, 20).map((el) => __norm(el.textContent)).join(' | '))
    const control = exact.control || exact.querySelector('input, textarea, select')
    if (!control) throw new Error('Label "' + label + '" has no form control')
    return control
  }
`

async function browserCommand(command, flags) {
  const state = await ensureChrome(readState())
  const cdp = await connectPage(state)
  try {
    const baseUrl = state.baseUrl
    if (command === 'open') {
      const target = flags.url || `${baseUrl}${flags.path || '/'}`
      await cdp.send('Page.navigate', { url: target })
      const deadline = Date.now() + 15000
      let ready = false
      while (Date.now() < deadline) {
        await sleep(120)
        try {
          const info = await evaluate(cdp, `(() => {
            const root = document.getElementById('root')
            return {
              readyState: document.readyState,
              href: location.href,
              hasContent: Boolean(root && root.children.length > 0),
              textLength: (document.body.innerText || '').trim().length,
            }
          })()`)
          if (info.readyState === 'complete' && info.hasContent && info.textLength > 0) {
            ready = true
            break
          }
        } catch {}
      }
      if (!ready) throw new Error(`Timed out rendering ${target}`)
      await sleep(350)
      const info = await evaluate(cdp, `(() => ({ href: location.href, title: document.title, heading: document.querySelector('h1')?.innerText || '' }))()`)
      console.log(`OPENED ${info.href}${info.heading ? ` | h1: ${info.heading}` : ''}`)
    } else if (command === 'click') {
      let expression
      if (flags.selector) {
        expression = `(() => { const el = document.querySelector(${JSON.stringify(flags.selector)}); if (!el) throw new Error('No element for selector ${flags.selector}'); el.scrollIntoView({block:'center'}); el.click(); return true })()`
      } else if (flags.role && flags.name) {
        const exact = Boolean(flags.exact)
        const within = flags.within
        expression = `${PAGE_HELPERS}; (() => {
          const scope = ${within ? `__findContainer(${JSON.stringify(within)})` : 'document'}
          const el = __findByRole(${JSON.stringify(flags.role)}, ${JSON.stringify(flags.name)}, ${exact}, scope)
          el.scrollIntoView({block:'center'})
          el.click()
          return __role(el) + ':' + __accName(el)
        })()`
      } else {
        throw new Error('click requires --selector or --role plus --name')
      }
      const label = await evaluate(cdp, expression)
      await sleep(200)
      console.log(`CLICKED ${label}`)
    } else if (command === 'fill') {
      if (!flags.value && flags.value !== '') throw new Error('fill requires --value')
      let finder
      if (flags.selector) finder = `document.querySelector(${JSON.stringify(flags.selector)})`
      else if (flags.label) finder = `__findByLabel(${JSON.stringify(flags.label)})`
      else if (flags.role && flags.name) finder = `__findByRole(${JSON.stringify(flags.role)}, ${JSON.stringify(flags.name)}, false)`
      else if (flags.placeholder) finder = `document.querySelector('[placeholder=' + ${JSON.stringify(JSON.stringify(flags.placeholder))} + ']')`
      else throw new Error('fill requires --label, --selector, --placeholder, or --role plus --name')
      const expression = `${PAGE_HELPERS}; (() => {
        const el = ${finder}
        if (!el) throw new Error('Form control not found')
        el.scrollIntoView({block:'center'})
        el.focus()
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
        const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
        setter.call(el, ${JSON.stringify(flags.value)})
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return el.tagName.toLowerCase() + ':' + (el.id || el.getAttribute('aria-label') || '')
      })()`
      const label = await evaluate(cdp, expression)
      await sleep(120)
      console.log(`FILLED ${label} = ${JSON.stringify(flags.value)}`)
    } else if (command === 'select') {
      if (flags.value === undefined) throw new Error('select requires --value')
      let finder
      if (flags.selector) finder = `document.querySelector(${JSON.stringify(flags.selector)})`
      else if (flags.label) finder = `__findByLabel(${JSON.stringify(flags.label)})`
      else if (flags.role && flags.name) finder = `__findByRole(${JSON.stringify(flags.role)}, ${JSON.stringify(flags.name)}, ${Boolean(flags.exact)})`
      else throw new Error('select requires --selector, --label, or --role plus --name')
      const value = String(flags.value)
      const expression = `${PAGE_HELPERS}; (() => {
        const el = ${finder}
        if (!el) throw new Error('Form control not found')
        if (el.tagName !== 'SELECT') throw new Error('Target is not a <select>: ' + el.tagName.toLowerCase())
        const value = ${JSON.stringify(value)}
        const option = [...el.options].find((item) => item.value === value)
        if (!option) throw new Error('No option with value ' + JSON.stringify(value) + '; options: ' + [...el.options].map((item) => item.value).join(' | '))
        el.scrollIntoView({block:'center'})
        el.focus()
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
        setter.call(el, value)
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return el.tagName.toLowerCase() + ':' + (el.id || el.getAttribute('aria-label') || '') + ' = ' + el.value
      })()`
      const label = await evaluate(cdp, expression)
      await sleep(160)
      console.log(`SELECTED ${label}`)
    } else if (command === 'press') {
      if (!flags.key) throw new Error('press requires --key')
      const key = flags.key
      const map = {
        Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
        Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
        Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
        ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
        ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
      }
      const spec = map[key]
      if (!spec) throw new Error(`Unsupported key: ${key}`)
      await cdp.send('Input.dispatchKeyEvent', { type: spec.text ? 'keyDown' : 'rawKeyDown', ...spec })
      if (spec.text) await cdp.send('Input.dispatchKeyEvent', { type: 'char', text: spec.text })
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: spec.key, code: spec.code, windowsVirtualKeyCode: spec.windowsVirtualKeyCode })
      await sleep(200)
      console.log(`PRESSED ${key}`)
    } else if (command === 'wait') {
      const timeout = Number(flags.timeout || 8000)
      const deadline = Date.now() + timeout
      let passed = false
      while (Date.now() < deadline) {
        const stateNow = await evaluate(cdp, `(() => {
          const bodyText = document.body.innerText || ''
          const selector = ${JSON.stringify(flags.selector || '')}
          const text = ${JSON.stringify(flags.text || '')}
          const notText = ${JSON.stringify(flags['not-text'] || '')}
          return {
            selectorOk: selector ? Boolean(document.querySelector(selector)) : true,
            textOk: text ? bodyText.includes(text) : true,
            notTextOk: notText ? !bodyText.includes(notText) : true,
            href: location.href,
          }
        })()`)
        if (stateNow.selectorOk && stateNow.textOk && stateNow.notTextOk) {
          passed = true
          break
        }
        await sleep(150)
      }
      if (!passed) throw new Error(`wait timed out after ${timeout}ms for ${JSON.stringify(flags)}`)
      console.log(`WAITED ${flags.selector || flags.text || ''}${flags['not-text'] ? ` gone ${flags['not-text']}` : ''}`)
    } else if (command === 'text') {
      let expression
      if (flags.selector || flags.role || flags.body) {
        expression = `${PAGE_HELPERS}; (() => {
          if (${JSON.stringify(flags.body || false)}) return document.body.innerText
          const el = ${flags.selector ? `document.querySelector(${JSON.stringify(flags.selector)})` : `__findByRole(${JSON.stringify(flags.role)}, ${JSON.stringify(flags.name || '')}, false)`}
          if (!el) throw new Error('Element not found')
          return el.innerText
        })()`
      } else {
        expression = 'document.body.innerText'
      }
      const value = await evaluate(cdp, expression)
      console.log(value)
    } else if (command === 'url') {
      console.log(await evaluate(cdp, 'location.href'))
    } else if (command === 'eval') {
      if (!flags.js) throw new Error('eval requires --js')
      const value = await evaluate(cdp, flags.js)
      console.log(typeof value === 'string' ? value : JSON.stringify(value, null, 2))
    } else if (command === 'storage') {
      if (flags.get) {
        const key = flags.get
        const value = await evaluate(cdp, `localStorage.getItem(${JSON.stringify(key)})`)
        console.log(value === null ? 'null' : value)
      } else if (flags.set) {
        const [key, value] = String(flags.set).split('=', 2)
        await evaluate(cdp, `localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(value || '')})`)
        console.log(`SET localStorage ${key}`)
      } else {
        const all = await evaluate(cdp, `JSON.stringify(Object.fromEntries(Object.entries(localStorage)))`)
        console.log(all)
      }
    } else if (command === 'snapshot') {
      const snapshot = await evaluate(cdp, `${PAGE_HELPERS}; (() => {
        const lines = []
        lines.push('URL: ' + location.href)
        lines.push('TITLE: ' + document.title)
        const nodes = [...document.querySelectorAll('h1,h2,h3,button,a[href],input,textarea,select,[role],[aria-label]')]
        for (const el of nodes) {
          if (!__visible(el)) continue
          const role = __role(el)
          if (!role) continue
          const name = __accName(el)
          if (!name) continue
          let extra = ''
          if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') extra = ' value=' + JSON.stringify(el.value || '')
          if (el.getAttribute('aria-pressed') !== null) extra += ' pressed=' + el.getAttribute('aria-pressed')
          if (el.getAttribute('aria-expanded') !== null) extra += ' expanded=' + el.getAttribute('aria-expanded')
          lines.push('- ' + role + ' ' + JSON.stringify(name) + extra)
        }
        lines.push('')
        lines.push('BODY TEXT:')
        lines.push(document.body.innerText)
        return lines.join('\\n')
      })()`)
      const outPath = path.resolve(repoRoot, flags.path || `.verify/evidence/snapshot-${Date.now()}.txt`)
      mkdirSync(path.dirname(outPath), { recursive: true })
      writeFileSync(outPath, snapshot)
      console.log(`SNAPSHOT ${path.relative(repoRoot, outPath)}`)
    } else if (command === 'screenshot') {
      const outPath = path.resolve(repoRoot, flags.path || `.verify/evidence/screenshot-${Date.now()}.png`)
      mkdirSync(path.dirname(outPath), { recursive: true })
      const result = await cdp.send('Page.captureScreenshot', { format: 'png' })
      writeFileSync(outPath, Buffer.from(result.data, 'base64'))
      const dimensions = await evaluate(cdp, 'JSON.stringify({width: window.innerWidth, height: window.innerHeight})')
      console.log(`SCREENSHOT ${path.relative(repoRoot, outPath)} ${dimensions}`)
    } else if (command === 'close-browser') {
      await cdp.send('Browser.close').catch(() => {})
      state.chromePid = null
      state.cdpPort = null
      writeState(state)
      console.log('Closed verification Chrome')
    } else {
      throw new Error(`Unknown browser command: ${command}`)
    }
  } finally {
    cdp.close()
  }
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2))
  const command = positional[0]
  if (!command || command === 'help' || flags.help) {
    console.log(`Usage: node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs <command> [options]

Commands:
  launch                                  Start Vite dev server + MSW mocks on a free local port
  doctor                                  Check instance process, port ownership, app shell and deps
  cleanup                                 Stop recorded Chrome/Vite and remove .verify/run (keeps evidence)
  open --path /route | --url URL          Navigate the verification browser and wait for render
  click --role <role> --name <text>       Click visible element by ARIA role and accessible name
  click --selector <css>                  Click element by CSS selector
  click ... --within <text>               Restrict role/name click to smallest list item/region containing text
  fill --label <label> --value <text>     Fill input by label (also --selector, --placeholder, --role + --name)
  select --label <label> --value <value>  Choose an option in a <select> (also --selector, --role combobox --name)
  press --key Enter|Escape|Tab            Send a key to the focused element
  wait --text <text> | --selector <css>   Wait until text/selector appears (supports --not-text)
  text [--selector <css> | --body]        Print visible text of a region or body
  url                                     Print current URL
  eval --js <expression>                  Evaluate JS in the page and print result
  storage [--get key] [--set key=value]   Inspect or set localStorage
  snapshot --path <file>                  Save URL, controls outline and body text
  screenshot --path <file>                Save a 1440x900 viewport PNG
  close-browser                           Close only the verification browser

Environment:
  VERIFY_CHROME                 Override Chrome/Chromium executable
  .verify/run                   Runtime state and logs (removed by cleanup)
  .verify/evidence              Proof artifacts (preserved by cleanup)`)
    return
  }
  if (command === 'launch') await launch()
  else if (command === 'doctor') await doctor()
  else if (command === 'cleanup') await cleanup()
  else await browserCommand(command, flags)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
