import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { packager } from '@electron/packager'
import { Resvg } from '@resvg/resvg-js'

process.chdir(import.meta.dirname)
if (process.platform !== 'darwin' || process.arch !== 'arm64')
  throw Error('Build on Apple Silicon macOS')
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' })
const stage = resolve('build/app')
rmSync(stage, { recursive: true, force: true })
mkdirSync(stage, { recursive: true })
run('npm', '--prefix', '../frontend', 'run', 'build')
run(
  '../agent/.venv/bin/python',
  '-m',
  'PyInstaller',
  '--noconfirm',
  '--log-level',
  'WARN',
  '--distpath',
  'build/bin',
  '--workpath',
  'build/work',
  '--specpath',
  'build',
  '--name',
  'GamePulseAgent',
  '../agent/main.py',
)
for (const file of [
  'src',
  'db/schema.sql',
  'package.json',
  'package-lock.json',
]) {
  cpSync('../backend/' + file, stage + '/backend/' + file, { recursive: true })
}
run(
  'npm',
  '--prefix',
  stage + '/backend',
  'ci',
  '--omit=dev',
  '--ignore-scripts',
  '--no-audit',
)
cpSync('../frontend/dist', stage + '/ui', { recursive: true })
for (const file of ['main.js', 'notifications.js'])
  cpSync(file, stage + '/' + file)
const { name, version, productName, main, type } = JSON.parse(
  readFileSync('package.json'),
)
writeFileSync(
  stage + '/package.json',
  JSON.stringify({ name, version, productName, main, type }),
)

const pulse =
  '<path d="M15 52H32L42 24L58 76L68 48H85" stroke-width="6" fill="none" stroke-linejoin="round" stroke-linecap="round"/>'
function icon(size, tray = false) {
  const background = tray
    ? ''
    : '<defs><linearGradient id="bg" x2="0.4" y2="1"><stop stop-color="#ac87ff"/><stop offset="1" stop-color="#5925d4"/></linearGradient></defs><rect x="6" y="6" width="88" height="88" rx="21" fill="url(#bg)"/>'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${tray ? '10 10 80 80' : '0 0 100 100'}" width="${size}" height="${size}" stroke="${tray ? 'black' : 'white'}">${background}${pulse}</svg>`
  return new Resvg(svg).render().asPng()
}
mkdirSync('build/GamePulse.iconset', { recursive: true })
for (const size of [16, 32, 128, 256, 512]) {
  for (const scale of [1, 2])
    writeFileSync(
      `build/GamePulse.iconset/icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`,
      icon(size * scale),
    )
}
run('iconutil', '-c', 'icns', 'build/GamePulse.iconset')
writeFileSync(stage + '/pulseTemplate.png', icon(18, true))
writeFileSync(stage + '/pulseTemplate@2x.png', icon(36, true))
const [dir] = await packager({
  dir: stage,
  name: productName,
  out: 'release',
  overwrite: true,
  platform: 'darwin',
  arch: 'arm64',
  electronVersion: JSON.parse(
    readFileSync('node_modules/electron/package.json'),
  ).version,
  appBundleId: 'com.jmanga6.gamepulse',
  appCategoryType: 'public.app-category.utilities',
  extraResource: [resolve('build/bin/GamePulseAgent')],
  icon: resolve('build/GamePulse.icns'),
  asar: false,
  prune: false,
  osxSign: false,
})
const bundle = resolve(dir, 'GamePulse.app')
run('codesign', '--force', '--deep', '--sign', '-', bundle)
run('codesign', '--verify', '--deep', '--strict', bundle)
console.log(bundle)
