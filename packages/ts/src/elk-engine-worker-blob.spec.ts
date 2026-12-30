import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getElkWorkerBlobEngine, terminateElkWorkerBlobEngine } from './elk-engine-worker-blob'

const graph = { id: 'root' }

/** jsdom has no `Worker`. This one never answers, like a worker that the CSP has refused */
class SilentWorker extends EventTarget {
  static instances: SilentWorker[] = []
  postMessage = vi.fn()
  terminate = vi.fn()
  constructor () {
    super()
    SilentWorker.instances.push(this)
  }
}

describe('getElkWorkerBlobEngine', () => {
  beforeEach(() => {
    SilentWorker.instances = []
    vi.stubGlobal('Worker', SilentWorker)
    URL.createObjectURL = () => 'blob:elk'
  })

  afterEach(() => {
    terminateElkWorkerBlobEngine()
    vi.unstubAllGlobals()
  })

  it('shares one worker', async () => {
    expect(await getElkWorkerBlobEngine()).toBe(await getElkWorkerBlobEngine())
    expect(SilentWorker.instances).toHaveLength(1)
  })

  it('rejects the layouts when the worker fails, and starts a new worker for the next one', async () => {
    const engine = await getElkWorkerBlobEngine()
    const layout = engine.layout(graph)
    SilentWorker.instances[0].dispatchEvent(new Event('error'))
    await expect(layout).rejects.toThrow('worker-src')
    await expect(engine.layout(graph)).rejects.toThrow('worker-src')

    expect(await getElkWorkerBlobEngine()).not.toBe(engine)
    expect(SilentWorker.instances).toHaveLength(2)
  })

  it('rejects the layouts when the worker is terminated, and starts a new worker for the next one', async () => {
    const engine = await getElkWorkerBlobEngine()
    const layout = engine.layout(graph)
    terminateElkWorkerBlobEngine()
    const nextEngine = getElkWorkerBlobEngine()
    await expect(layout).rejects.toThrow('terminated')
    expect(SilentWorker.instances[0].terminate).toHaveBeenCalledOnce()

    expect(await nextEngine).not.toBe(engine)
    expect(SilentWorker.instances).toHaveLength(2)
    expect(SilentWorker.instances[1].terminate).not.toHaveBeenCalled()
  })
})
