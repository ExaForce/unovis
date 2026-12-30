// Types
import type { GraphElkEngine } from '@/components/graph/types'

let elkEngine: Promise<GraphElkEngine> | undefined

async function createElkEngine (): Promise<GraphElkEngine> {
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js')
  return new ELK()
}

/** Resolves to a shared ELK engine that runs the layout on the main thread, loading `elkjs` as a lazy chunk on the first call.
 * Pass it to `Graph` as `layoutElkEngine` */
export function getElkEngine (): Promise<GraphElkEngine> {
  elkEngine ??= createElkEngine().catch(error => {
    elkEngine = undefined // Let the next layout load it again
    throw error
  })
  return elkEngine
}
