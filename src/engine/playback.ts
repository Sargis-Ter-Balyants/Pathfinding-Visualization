import type { Grid } from './grid.ts'
import { createSearch, newStats } from './search/run.ts'
import type { AlgorithmId } from './search/registry.ts'
import type { SearchChange, SearchResult, SearchStats } from './search/types.ts'

export type Phase =
  | 'idle'
  | 'search'
  | 'path'
  | 'paused'
  | 'completed'
  | 'no-path'
  | 'exhausted'
  | 'stopped'
  | 'error'
export type PlaybackSnapshot = {
  phase: Phase
  stats: Readonly<SearchStats>
  elapsed: number
  detail: string
  line?: number
  result?: SearchResult
  replayable: boolean
}

export type PlaybackFrame = {
  reset?: boolean
  changes: SearchChange[]
  path: number[]
  clearFocus?: boolean
}

export type Scheduler = {
  request: (callback: () => void) => number
  cancel: (handle: number) => void
  now: () => number
}

export const idleSnapshot = (): PlaybackSnapshot => ({
  phase: 'idle',
  stats: newStats(),
  elapsed: 0,
  detail: '',
  replayable: false,
})

const emptyFrame = (): PlaybackFrame => ({ changes: [], path: [] })
type Session = { grid: Grid; algorithm: AlgorithmId; seed: string }

export class Playback {
  private state = idleSnapshot()
  private search?: ReturnType<typeof createSearch>
  private last?: Session
  private phase: 'search' | 'path' = 'search'
  private instant = false
  private pathIndex = 0
  private handle?: number
  private version = 0
  private clockStart: number | null = null
  private time = 0
  private nextStep = 0
  private speed = 60

  constructor(
    scheduler: Scheduler,
    publish: (state: PlaybackSnapshot, frame: PlaybackFrame) => void,
  ) {
    this.scheduler = scheduler
    this.publish = publish
  }

  private readonly scheduler: Scheduler
  private readonly publish: (state: PlaybackSnapshot, frame: PlaybackFrame) => void

  get active() {
    return (
      this.state.phase === 'search' || this.state.phase === 'path' || this.state.phase === 'paused'
    )
  }

  setSpeed(speed: number) {
    this.speed = speed
    this.nextStep = this.scheduler.now()
  }

  start(grid: Grid, algorithm: AlgorithmId, seed = '', mode: 'play' | 'instant' | 'step' = 'play') {
    this.invalidate()
    this.last = { grid: { ...grid, cells: grid.cells.slice() }, algorithm, seed }
    this.phase = 'search'
    this.instant = mode === 'instant'
    this.pathIndex = 0
    this.time = 0
    this.clockStart = null
    this.nextStep = this.scheduler.now()
    this.state = {
      ...idleSnapshot(),
      phase: mode === 'step' ? 'paused' : 'search',
      replayable: true,
    }
    const frame = { ...emptyFrame(), reset: true }
    try {
      this.search = createSearch(this.last.grid, algorithm, seed, this.scheduler.now)
      if (mode === 'step') {
        this.clockStart = this.scheduler.now()
        this.advance(frame)
        this.freeze()
      } else {
        this.clockStart = this.scheduler.now()
        this.schedule()
      }
    } catch (error) {
      this.fail(error)
    }
    this.emit(frame)
  }

  pause() {
    if (this.state.phase !== 'search' && this.state.phase !== 'path') return
    this.invalidate()
    this.freeze()
    this.state.phase = 'paused'
    this.emit()
  }

  resume() {
    if (this.state.phase !== 'paused') return
    this.state.phase = this.phase
    this.nextStep = this.clockStart = this.scheduler.now()
    this.schedule()
    this.emit()
  }

  step() {
    if (this.state.phase !== 'paused') return
    const frame = emptyFrame()
    this.clockStart = this.scheduler.now()
    try {
      this.advance(frame)
    } catch (error) {
      this.fail(error)
    }
    this.freeze()
    this.emit(frame)
  }

  finishInstantly() {
    if (!this.active) return
    this.instant = true
    if (this.state.phase === 'paused') this.resume()
  }

  stop() {
    if (!this.active) return
    this.invalidate()
    this.freeze()
    this.search = undefined
    this.state = { ...this.state, phase: 'stopped', result: undefined, detail: '', line: undefined }
    this.emit({ ...emptyFrame(), clearFocus: true })
  }

  replay(mode: 'play' | 'instant' = 'play') {
    if (this.last && !this.active)
      this.start(this.last.grid, this.last.algorithm, this.last.seed, mode)
  }

  reset() {
    this.dispose()
    this.last = undefined
    this.time = 0
    this.state = idleSnapshot()
    this.emit({ ...emptyFrame(), reset: true })
  }

  dispose() {
    this.invalidate()
    this.clockStart = null
    this.search = undefined
  }

  private invalidate() {
    this.version++
    if (this.handle !== undefined) this.scheduler.cancel(this.handle)
    this.handle = undefined
  }

  private elapsed() {
    return this.time + (this.clockStart === null ? 0 : this.scheduler.now() - this.clockStart)
  }

  private freeze() {
    this.time = this.elapsed()
    this.clockStart = null
  }

  private emit(frame = emptyFrame()) {
    this.publish({ ...this.state, stats: { ...this.state.stats }, elapsed: this.elapsed() }, frame)
  }

  private schedule() {
    const version = this.version
    this.handle = this.scheduler.request(() => {
      if (version !== this.version) return
      this.handle = undefined
      this.tick()
    })
  }

  private tick() {
    const frame = emptyFrame()
    const began = this.scheduler.now()
    const due = this.instant
      ? 1024
      : Math.min(64, Math.floor(((began - this.nextStep) * this.speed) / 1000) + 1)
    if (due <= 0) {
      this.schedule()
      return
    }
    try {
      let count = 0
      while (count < due && this.active) {
        this.advance(frame)
        count++
        if (this.scheduler.now() - began >= 6) break
      }
      if (this.nextStep < began - 100) this.nextStep = began
      this.nextStep += (count * 1000) / this.speed
    } catch (error) {
      this.fail(error)
      frame.clearFocus = true
    }
    if (this.active) this.schedule()
    this.emit(frame)
  }

  private advance(frame: PlaybackFrame) {
    if (this.phase === 'search') {
      const step = this.search!.next()
      this.state.stats = this.search!.stats
      if (!step.done) {
        if (step.value.changes) frame.changes.push(...step.value.changes)
        this.state.detail = step.value.detail ?? ''
        this.state.line = step.value.line
        return
      }
      this.search = undefined
      this.state.result = step.value
      this.state.detail = ''
      this.state.line = undefined
      frame.clearFocus = true
      if (step.value.status === 'found') {
        this.phase = 'path'
        if (this.state.phase !== 'paused') this.state.phase = 'path'
      } else {
        this.state.phase = step.value.status === 'negative-cycle' ? 'error' : step.value.status
        if (step.value.status === 'negative-cycle')
          this.state.detail = 'A reachable negative cycle prevents a shortest route.'
        this.freeze()
      }
      return
    }
    const route = this.state.result!.path
    frame.path.push(route[this.pathIndex++])
    if (this.pathIndex === route.length) {
      this.state.phase = 'completed'
      this.freeze()
    }
  }

  private fail(error: unknown) {
    this.search = undefined
    this.state.phase = 'error'
    this.state.detail = error instanceof Error ? error.message : 'Search failed.'
    this.freeze()
  }
}

export const browserScheduler: Scheduler = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
  now: () => performance.now(),
}
