import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setupMaplibreWorker } from './map'

function createMaplibre (workerUrl = ''): { getWorkerUrl: () => string; setWorkerUrl: (url: string) => void } {
  let url = workerUrl
  return {
    getWorkerUrl: vi.fn(() => url),
    setWorkerUrl: vi.fn((value: string) => { url = value }),
  }
}

describe('setupMaplibreWorker', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps a worker URL that is already set', async () => {
    const maplibre = createMaplibre('/own-worker.js')
    const workerUrl = vi.fn(() => '/config-worker.js')
    await setupMaplibreWorker(maplibre, workerUrl)
    expect(workerUrl).not.toHaveBeenCalled()
    expect(maplibre.setWorkerUrl).not.toHaveBeenCalled()
  })

  it('sets the configured worker URL string', async () => {
    const maplibre = createMaplibre()
    await setupMaplibreWorker(maplibre, '/config-worker.js')
    expect(maplibre.getWorkerUrl()).toBe('/config-worker.js')
  })

  it('sets the worker URL that the configured function returns or resolves to', async () => {
    const syncMaplibre = createMaplibre()
    await setupMaplibreWorker(syncMaplibre, () => '/sync-worker.js')
    expect(syncMaplibre.getWorkerUrl()).toBe('/sync-worker.js')

    const asyncMaplibre = createMaplibre()
    await setupMaplibreWorker(asyncMaplibre, async () => 'blob:worker')
    expect(asyncMaplibre.getWorkerUrl()).toBe('blob:worker')
  })

  it('warns once and leaves the worker resolution to maplibre-gl when no worker URL is set', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const maplibre = createMaplibre()
    await setupMaplibreWorker(maplibre, undefined)
    await setupMaplibreWorker(maplibre, undefined)
    expect(maplibre.setWorkerUrl).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledOnce()
  })

  it('references no worker file, so bundlers do not emit one for every LeafletMap', () => {
    const source = readFileSync(resolve(__dirname, 'map.ts'), 'utf8')
    expect(source).not.toContain('virtual:maplibre-worker-source')
    expect(source).not.toContain('new URL(')
  })
})
