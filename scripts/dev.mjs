// Rebuilds the package on every change and runs the test site in dev/ against it.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'

mkdirSync('dev/.data', { recursive: true })
const port = process.env.PORT ?? '3220'
const env = { ...process.env, PORT: port }
const run = (...args) => spawn('pnpm', ['exec', ...args], { stdio: 'inherit', env })
const build = run('tsc', '-p', 'tsconfig.build.json', '--watch', '--preserveWatchOutput')
const site = run('next', 'dev', 'dev', '-p', port)
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { build.kill(); site.kill() })
site.on('exit', () => build.kill())
