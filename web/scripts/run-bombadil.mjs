#!/usr/bin/env node
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { startLocalWeb, stopProcessGroup } from './lib/local-web-lifecycle.mjs'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const webDir = path.resolve(scriptDir, '..')
const repoRoot = path.resolve(webDir, '..')
const verifyDir = path.join(repoRoot, '.verify')
const traceDir = path.join(verifyDir, 'traces')
const specFile = path.join(webDir, 'bombadil/sunshine.ts')
const DEFAULT_TIME_LIMIT = '30s'
const DEFAULT_INSTRUMENT_JAVASCRIPT = 'inline'

function fail(message) {
  console.error(message)
  process.exit(1)
}

function printHelp() {
  console.log(`Usage: node web/scripts/run-bombadil.mjs [options]

Runs the headless Bombadil property-based browser test against the local Vite + MSW
frontend (web/bombadil/sunshine.ts).

Options:
  --time-limit <duration>   Test time limit (default: ${DEFAULT_TIME_LIMIT}; e.g. 15s, 1m)
  --exit-on-violation       Exit immediately on the first property violation
  --help, -h                Print this help and exit without installing or starting anything

Environment:
  BOMBADIL_TIME_LIMIT               Time limit when --time-limit is not given (default: ${DEFAULT_TIME_LIMIT})
  BOMBADIL_CHROME                   Chrome/chrome-headless-shell executable, passed to Bombadil as CHROME
  BOMBADIL_CHROME_VARIANT           Passed to Bombadil as --chrome-variant (e.g. headless-shell)
  BOMBADIL_INSTRUMENT_JAVASCRIPT    Passed to Bombadil as --instrument-javascript (default: ${DEFAULT_INSTRUMENT_JAVASCRIPT})

Outputs:
  .verify/traces/bombadil.bin    Bombadil trace
  .verify/bombadil-vite.log      Vite dev server log

Exit codes:
  0    Test finished within the time limit, no property violations
  2    At least one property violation
  1    Runner or Bombadil error (Vite failed to start, no usable browser, no actions available)
  130  Interrupted with SIGINT (child processes stopped; trace and Vite log kept)

Requirements:
  - Node.js. If web/node_modules/vite is missing, the runner first installs web/ dependencies
    with env -u NODE_ENV pnpm --dir web install --frozen-lockfile.
  - A Chrome or chrome-headless-shell executable. By default Bombadil looks for system Chrome
    (/Applications/Google Chrome.app on macOS); set BOMBADIL_CHROME if it lives elsewhere.`)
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

async function main() {
  const argv = process.argv.slice(2)
  if (argv.includes('--help') || argv.includes('-h')) {
    printHelp()
    return
  }
  const flags = parseArgs(argv)
  const timeLimit = String(flags['time-limit'] ?? process.env.BOMBADIL_TIME_LIMIT ?? DEFAULT_TIME_LIMIT)
  const tracePath = path.join(traceDir, 'bombadil.bin')
  const logPath = path.join(verifyDir, 'bombadil-vite.log')

  mkdirSync(traceDir, { recursive: true })
  let exitCode = 1
  let server = null
  try {
    server = await startLocalWeb({ webDir, logPath })
    const bombadil = path.join(webDir, 'node_modules/.bin/bombadil')
    const args = [
      'browser',
      'test',
      '--headless',
      '--no-sandbox',
      `--instrument-javascript=${process.env.BOMBADIL_INSTRUMENT_JAVASCRIPT ?? DEFAULT_INSTRUMENT_JAVASCRIPT}`,
      `--time-limit=${timeLimit}`,
      `--output-path=${tracePath}`,
      '--output-path-overwrite',
    ]
    const variant = process.env.BOMBADIL_CHROME_VARIANT
    if (variant) args.push('--chrome-variant', variant)
    if (flags['exit-on-violation']) args.push('--exit-on-violation')
    args.push(server.baseUrl, specFile)
    const env = { ...process.env }
    delete env.NODE_ENV
    if (process.env.BOMBADIL_CHROME) env.CHROME = process.env.BOMBADIL_CHROME
    console.log(`[bombadil] ${timeLimit} against ${server.baseUrl}`)
    console.log(`[bombadil] trace: ${path.relative(repoRoot, tracePath)}`)
    exitCode = await server.run(bombadil, args, { cwd: repoRoot, env })
  } catch (error) {
    console.error(error.message)
  } finally {
    await server?.stop()
  }
  process.exit(exitCode)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
