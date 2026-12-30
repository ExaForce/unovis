// Types
import type { GraphElkEngine } from '@/components/graph/types'

type ElkWorkerEngine = GraphElkEngine & { stop: (reason: Error) => void }

let elkWorkerBlobUrl: string | undefined
let elkWorkerEngine: Promise<ElkWorkerEngine> | undefined

async function createElkWorkerEngine (): Promise<ElkWorkerEngine> {
  const [{ default: ELK }, { default: workerSource }] = await Promise.all([
    import('elkjs/lib/elk-api.js'),
    import('virtual:elk-worker-source'),
  ])
  // Created once and never revoked, because a new worker can be started after the previous one has ended
  elkWorkerBlobUrl ??= URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }))
  const worker = new Worker(elkWorkerBlobUrl)
  const elk = new ELK({ workerFactory: () => worker })

  // elkjs doesn't listen to worker errors and doesn't settle its promises on termination, so a layout would stay pending forever
  const pending = new Set<(reason: Error) => void>()
  let stopReason: Error | undefined
  const stop = (reason: Error): void => {
    stopReason = reason
    elk.terminateWorker()
    pending.forEach(reject => reject(reason))
  }
  worker.addEventListener('error', event => {
    elkWorkerEngine = undefined // Let the next layout start a new worker
    stop(new Error(`The ELK worker failed${event.message ? `: ${event.message}` : ' to start. Check that the CSP `worker-src` allows `blob:`'}`))
  })

  return {
    layout: graph => new Promise((resolve, reject) => {
      if (stopReason) throw stopReason
      pending.add(reject)
      elk.layout(graph).then(resolve, reject).finally(() => pending.delete(reject))
    }),
    stop,
  }
}

/** Resolves to a shared ELK engine that runs the layout in a Web Worker, loading `elkjs` and the worker source as lazy chunks on the first call.
 * Pass it to `Graph` as `layoutElkEngine`. The worker starts from a Blob URL, which requires `blob:` in the CSP `worker-src`.
 * All graphs share one worker. It lives until the page is closed or `terminateElkWorkerBlobEngine` is called */
export function getElkWorkerBlobEngine (): Promise<GraphElkEngine> {
  elkWorkerEngine ??= createElkWorkerEngine().catch(error => {
    elkWorkerEngine = undefined // Let the next layout start it again
    throw error
  })
  return elkWorkerEngine
}

/** Ends the worker of `getElkWorkerBlobEngine` and rejects the layouts that are still running in it. Graphs never call it themselves:
 * call it when no graph needs the ELK layout anymore. The next `getElkWorkerBlobEngine` call starts a new worker */
export function terminateElkWorkerBlobEngine (): void {
  elkWorkerEngine?.then(engine => engine.stop(new Error('The ELK worker was terminated')), () => undefined)
  elkWorkerEngine = undefined
}
