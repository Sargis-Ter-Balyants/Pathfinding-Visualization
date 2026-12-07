import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { makeGrid } from '../src/engine/grid.ts'
import { idleSnapshot, Playback, type PlaybackFrame } from '../src/engine/playback.ts'

function harness() {
  let now = 0
  let nextId = 0
  let state = idleSnapshot()
  const frames: PlaybackFrame[] = []
  const queued = new Map<number, () => void>()
  const playback = new Playback(
    {
      request: (callback) => {
        queued.set(++nextId, callback)
        return nextId
      },
      // Simulate a callback that was already queued for dispatch before cancel.
      cancel: () => {},
      now: () => now,
    },
    (snapshot, frame) => {
      state = snapshot
      frames.push(frame)
    },
  )
  const tick = (ms = 16) => {
    now += ms
    const callbacks = [...queued.values()]
    queued.clear()
    for (const callback of callbacks) callback()
  }
  const flush = () => {
    for (let i = 0; i < 5000 && queued.size; i++) tick()
    assert.equal(queued.size, 0)
  }
  return { playback, frames, flush, tick, state: () => state }
}

test('pause, one step, speed changes, completion, and replay', () => {
  const { playback: player, state, tick: pulse, flush: finish, frames: recorded } = harness()
  const grid = makeGrid(10, 18)
  player.start(grid, 'dijkstra')
  pulse()
  player.pause()
  const previous = state().stats.expanded
  const elapsed = state().elapsed
  pulse(800)
  assert.equal(state().phase, 'paused')
  assert.equal(state().elapsed, elapsed)
  assert.equal(state().stats.expanded, previous)
  player.step()
  assert.ok(state().stats.expanded > previous)
  assert.equal(state().phase, 'paused')
  player.setSpeed(420)
  player.resume()
  finish()
  assert.equal(state().phase, 'completed')
  const path = state().result!.path
  const firstPath = recorded.findIndex((frame) => frame.path.length > 0)
  assert.ok(firstPath > 0)
  assert.equal(
    recorded.slice(firstPath + 1).some((frame) => frame.changes.length),
    false,
  )
  assert.deepEqual(
    recorded.flatMap((frame) => frame.path),
    path,
  )
  player.replay('instant')
  finish()
  assert.deepEqual(state().result!.path, path)
})

test('single-step can start paused and switching to instant finishes the same search', () => {
  const { playback, state, flush } = harness()
  const grid = makeGrid(25, 50)
  playback.start(grid, 'astar', '', 'step')
  assert.equal(state().phase, 'paused')
  assert.equal(state().stats.discovered, 1)
  playback.finishInstantly()
  flush()
  assert.equal(state().phase, 'completed')
  assert.ok(state().result!.path.length > 2)
})

test('stop, reset, disposal and rapid restarts invalidate queued work', () => {
  const { playback, state, frames, tick, flush } = harness()
  const old = makeGrid(35, 70)
  const next = makeGrid(1, 3)
  playback.start(old, 'bellman', '', 'instant')
  tick()
  playback.stop()
  const stopped = frames.length
  flush()
  assert.equal(frames.length, stopped)
  assert.equal(state().phase, 'stopped')

  playback.start(old, 'astar')
  playback.reset()
  playback.start(next, 'astar', '', 'instant')
  flush()
  assert.equal(state().phase, 'completed')
  assert.equal(state().result!.path.at(-1), next.goal)

  playback.start(old, 'dijkstra')
  playback.dispose()
  const disposed = frames.length
  flush()
  assert.equal(frames.length, disposed)
})

test('no path and incompatible selections have explicit terminal states', () => {
  const { playback, state, flush } = harness()
  const grid = { ...makeGrid(1, 3), start: 0, goal: 2 }
  grid.cells[1] = 0
  playback.start(grid, 'bfs', '', 'instant')
  flush()
  assert.equal(state().phase, 'no-path')
  assert.deepEqual(state().result!.path, [])
  playback.start(grid, 'theta')
  assert.equal(state().phase, 'error')
})
