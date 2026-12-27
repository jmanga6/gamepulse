// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Recording, Alerts, Settings } from '../src/Pages'
import { subscribeMetrics } from '../src/subscribeMetrics'

// jsdom does not implement the browser's modal dialog API.
HTMLDialogElement.prototype.showModal ??= function () { this.open = true }

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('recording trims the game name and recovers from a session conflict', async () => {
  const user = userEvent.setup()
  const setSessions = vi.fn()
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ error: 'Already recording' }, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ id: 'new', game: 'Demo' }, { status: 201 }))
  vi.stubGlobal('fetch', request)
  render(<Recording current={null} setSessions={setSessions} />)
  await user.click(screen.getByText('Start session'))
  expect(screen.getByText(/agent is offline/)).toBeTruthy()
  await user.type(screen.getByLabelText('Game name'), ' Demo ')
  await user.click(screen.getByText('Start recording'))
  expect((await screen.findByRole('alert')).textContent).toBe('Already recording')
  expect(setSessions).not.toHaveBeenCalled()
  await user.click(screen.getByText('Start recording'))
  expect(request).toHaveBeenCalledWith('/api/sessions', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ game: 'Demo' }),
  }))
  expect(setSessions.mock.calls[0][0]([])).toEqual([{ id: 'new', game: 'Demo' }])
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('timer advances past an hour and stop sends the active ID', async () => {
  const user = userEvent.setup()
  const request = vi.fn().mockResolvedValue(Response.json({ id: 'a' }))
  vi.stubGlobal('fetch', request)
  render(<Recording active={{id:'a', game:'Demo', started_at:new Date(0).toISOString()}}
    now={3661000} setSessions={vi.fn()} />)
  expect(screen.getByText('01:01:01')).toBeTruthy()
  await user.click(screen.getByText('Stop session'))
  await user.click(screen.getByText('Stop & save'))
  expect(request).toHaveBeenCalledWith('/api/sessions/a/stop', expect.objectContaining({method:'POST'}))
})

test('alerts distinguish an empty list from measured packet loss', () => {
  const view = render(<Alerts items={[]} />)
  expect(screen.getByText('No alerts to show.')).toBeTruthy()
  view.rerender(<Alerts items={[{ metric:'packet_loss', value:4.5, severity:'warning', timestamp:0 }]} />)
  expect(screen.getByText(/Packet loss reached 4.5 %/)).toBeTruthy()
})

test('settings update the alert filter', async () => {
  const change = vi.fn()
  render(<Settings prefs={{ range:1, severity:'all', showAlerts:true }} change={change} />)
  await userEvent.selectOptions(screen.getByLabelText(/Alert visibility/), 'critical')
  expect(change).toHaveBeenCalledWith({severity:'critical'})
})

test('stream reconnects with backoff, delivers new samples and stops after unmount', () => {
  vi.useFakeTimers()
  const sockets = []
  vi.stubGlobal('WebSocket', class {
    constructor() { sockets.push(this) }
    close() { this.onclose() }
  })
  const receive = vi.fn()
  const stop = subscribeMetrics(receive)
  vi.advanceTimersByTime(0)
  sockets[0].close()
  vi.advanceTimersByTime(1000)
  sockets[1].close()
  vi.advanceTimersByTime(1999)
  expect(sockets).toHaveLength(2)
  vi.advanceTimersByTime(1)
  sockets[2].onopen()
  sockets[2].onmessage({ data: '{"ping":42}' })
  expect(receive).toHaveBeenCalledWith({ping:42})
  sockets[2].close()
  stop()
  vi.advanceTimersByTime(20000)
  expect(sockets).toHaveLength(3)
})
