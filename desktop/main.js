import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  Notification,
  dialog,
  nativeImage,
} from 'electron'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { createApiServer } from './backend/src/http.js'
import { openDatabase } from './backend/src/services/database.js'
import { createStore } from './backend/src/services/store.js'
import { alertFilter } from './notifications.js'

const testing = process.argv.includes('--smoke-test')
let win, tray, db, server, agent, retry, maintenance
let quitting = false
let samples = 0
let notifications = true
let origin
const filter = alertFilter()

function show() {
  if (!win || win.isDestroyed()) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function notify(body) {
  if (!notifications || !Notification.isSupported()) return
  const note = new Notification({ title: 'GamePulse', body, silent: true })
  note.on('click', show)
  note.on('failed', (_event, error) =>
    console.warn('Notification unavailable', error),
  )
  note.show()
}

function startAgent() {
  if (quitting) return
  const binary = join(process.resourcesPath, 'GamePulseAgent', 'GamePulseAgent')
  agent = spawn(binary, ['--api-url', origin], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  agent.stderr.on('data', (line) => console.warn(line.toString()))
  agent.on('error', (error) => console.error(error))
  agent.once('close', () => {
    agent = undefined
    if (quitting) return
    tray.setToolTip('GamePulse · Restarting monitor')
    retry = setTimeout(startAgent, 5000)
  })
}

async function quit(code = 0) {
  if (quitting) return
  quitting = true
  clearTimeout(retry)
  clearInterval(maintenance)
  tray?.destroy()
  win?.destroy()
  const fallback = setTimeout(() => app.exit(1), 8000)
  try {
    if (agent) {
      const child = agent
      const stopped = once(child, 'close')
      child.kill('SIGINT')
      const force = setTimeout(() => child.kill('SIGKILL'), 3500)
      await stopped
      clearTimeout(force)
    }
    server?.close()
    server?.closeAllConnections()
    await db?.close()
  } catch (error) {
    console.error(error)
    code = 1
  }
  clearTimeout(fallback)
  app.exit(code)
}

async function launch() {
  const folder = app.getPath('userData')
  const muted = join(folder, 'notifications-off')
  notifications = !existsSync(muted)
  db = await openDatabase({
    path: testing ? 'memory://' : join(folder, 'postgres'),
  })
  const store = createStore(db)
  await store.prune(30)
  maintenance = setInterval(
    () => store.prune(30).catch(console.error),
    86400000,
  )
  server = createApiServer(store, {
    ui: join(import.meta.dirname, 'ui'),
    origin: () => origin,
  })
  // Chromium stores dashboard preferences per origin. Reuse the port when free.
  const portFile = join(folder, 'dashboard-port')
  const saved = !testing && existsSync(portFile) ? Number(readFileSync(portFile, 'utf8')) : 0
  const port = Number.isInteger(saved) && saved >= 1024 && saved <= 65535 ? saved : 0
  try {
    server.listen(port, '127.0.0.1')
    await once(server, 'listening')
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
  }
  if (!testing) writeFileSync(portFile, String(server.address().port))
  origin = 'http://127.0.0.1:' + server.address().port

  const image = nativeImage.createFromPath(
    join(import.meta.dirname, 'pulseTemplate.png'),
  )
  image.setTemplateImage(true)
  tray = new Tray(image)
  tray.setToolTip('GamePulse · Starting monitor')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Show GamePulse', click: show },
      { label: 'Hide dashboard', click: () => win.hide() },
      { type: 'separator' },
      {
        label: 'Performance notifications',
        type: 'checkbox',
        checked: notifications,
        click: (item) => {
          notifications = item.checked
          if (!notifications) writeFileSync(muted, '')
          else if (existsSync(muted)) unlinkSync(muted)
        },
      },
      {
        label: 'Test notification',
        click: () => notify('Desktop notifications are enabled.'),
      },
      { type: 'separator' },
      { label: 'Quit GamePulse', click: () => app.quit() },
    ]),
  )
  const broadcast = store.onSample
  store.onSample = (sample) => {
    broadcast(sample)
    samples++
    tray.setToolTip(
      `GamePulse · Ping ${sample.ping == null ? '—' : Math.round(sample.ping) + ' ms'} · CPU ${Math.round(sample.cpu_usage)}%`,
    )
    const message = filter(sample)
    if (message && !testing) notify(message)
  }

  win = new BrowserWindow({
    title: 'GamePulse',
    width: 1280,
    height: 870,
    minWidth: 680,
    minHeight: 520,
    backgroundColor: '#09090f',
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== origin) event.preventDefault()
  })
  win.on('minimize', (event) => {
    event.preventDefault()
    win.hide()
  })
  win.on('close', (event) => {
    if (!quitting) {
      event.preventDefault()
      win.hide()
    }
  })
  startAgent()
  await win.loadURL(origin)
  show()
  if (testing) {
    for (let n = 0; n < 30 && samples < 2; n++) await wait(500)
    const ready = await win.webContents.executeJavaScript(
      "document.body.innerText.includes('Live') && !!document.querySelector('.recharts-area-curve')",
    )
    if (!ready || samples < 2 || tray.isDestroyed())
      throw Error('Live dashboard did not initialize')
    win.minimize()
    await wait(1200)
    if (win.isVisible()) throw Error('Minimize to menu bar failed')
    show()
    await wait(1000)
    if (!win.isVisible() || win.isMinimized())
      throw Error('Restore after minimize failed')
    win.close()
    const before = samples
    await wait(3200)
    if (win.isVisible() || samples <= before)
      throw Error('Background monitoring failed')
    show()
    if (!win.isVisible()) throw Error('Restore failed')
    console.log('Notification support:', Notification.isSupported())
    console.log('GamePulse smoke test passed', samples, 'live samples')
    await quit()
  }
}

if (!app.requestSingleInstanceLock()) app.exit(0)
else {
  process.once('SIGTERM', () => quit())
  process.once('SIGINT', () => quit())
  app.on('second-instance', show)
  app.on('activate', show)
  app.on('before-quit', (event) => {
    event.preventDefault()
    quit()
  })
  app
    .whenReady()
    .then(launch)
    .catch((error) => {
      console.error(error)
      if (!testing)
        dialog.showErrorBox('GamePulse could not start', error.message)
      quit(1)
    })
}
