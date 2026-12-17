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

async function main() {
  const flags = parseArgs(process.argv.slice(2))
  const timeLimit = String(flags['time-limit'] ?? process.env.BOMBADIL_TIME_LIMIT ?? '30s')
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
      `--instrument-javascript=${process.env.BOMBADIL_INSTRUMENT_JAVASCRIPT ?? 'inline'}`,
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
