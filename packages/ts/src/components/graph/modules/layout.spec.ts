import { afterEach, describe, expect, it, vi } from 'vitest'

// Core
import { GraphDataModel } from '@/data-models/graph'

// Utils
import { getElkEngine } from '@/elk-engine'

// Types
import type { GraphElkEngine, GraphLink, GraphNode } from '../types'

// Config
import { GraphDefaultConfig } from '../config'
import type { GraphConfigInterface } from '../config'

// Modules
import { applyELKLayout } from './layout'

type NodeDatum = { id: string; group?: string; subGroup?: string; onClick: () => void }
type LinkDatum = { source: string; target: string }
type Config = GraphConfigInterface<NodeDatum, LinkDatum>
type Model = GraphDataModel<NodeDatum, LinkDatum, GraphNode<NodeDatum, LinkDatum>, GraphLink<NodeDatum, LinkDatum>>

const node = (id: string, group?: string, subGroup?: string): NodeDatum => ({ id, group, subGroup, onClick: () => undefined })
const data = {
  nodes: [
    node('root'),
    node('a1', 'a', 'x'), node('a2', 'a', 'x'), node('a3', 'a', 'y'), node('a4', 'a'),
    node('b1', 'b', 'x'), node('b2', 'b', 'x'),
    node('alone'),
  ],
  links: [
    ['root', 'a1'], ['root', 'a2'], ['root', 'b1'], ['a1', 'a3'], ['a2', 'a3'], ['a3', 'a4'], ['a4', 'b2'], ['b1', 'b2'],
  ].map(([source, target]) => ({ source, target })),
}
const layoutElkNodeGroups: Config['layoutElkNodeGroups'] = [d => d.group, d => d.subGroup]

async function layout (config: Config): Promise<[string | number, number, number][]> {
  const model: Model = new GraphDataModel()
  model.data = data
  await applyELKLayout(model, { ...GraphDefaultConfig, ...config } as Config, 800, 600, () => false)
  return model.nodes.map(n => [n._id, n.x, n.y])
}

// The way a Web Worker gets and returns the graph. `structuredClone` throws on functions
const clonedEngine: GraphElkEngine = {
  layout: async graph => structuredClone(await (await getElkEngine()).layout(structuredClone(graph))),
}

describe('applyELKLayout', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // The expected positions were recorded when the component imported `elkjs` itself and read them from the graph it had passed to ELK
  describe.each([['the shared engine', getElkEngine], ['an engine that works on a copy of the graph', clonedEngine]])('with %s', (_, layoutElkEngine) => {
    it('lays out a flat graph', async () => {
      expect(await layout({ layoutElkEngine })).toEqual([
        ['root', 31.5, 115], ['a1', 174.5, 211], ['a2', 174.5, 141], ['a3', 307.5, 170], ['a4', 390.5, 170],
        ['b1', 307.5, 100], ['b2', 523.5, 110], ['alone', 31.5, 45],
      ])
    })

    it('lays out nested groups', async () => {
      expect(await layout({ layoutElkEngine, layoutElkNodeGroups })).toEqual([
        ['root', 31.5, 115], ['a1', 214.5, 241], ['a2', 214.5, 171], ['a3', 387.5, 231], ['a4', 490.5, 231],
        ['b1', 683.5, 100], ['b2', 816.5, 130], ['alone', 31.5, 45],
      ])
    })

    it('applies custom node shapes and per-group settings', async () => {
      expect(await layout({
        layoutElkEngine,
        layoutElkNodeGroups,
        layoutElkGetNodeShape: d => ({ width: d.id.length * 20, height: 24 }),
        layoutElkSettings: group => ({ 'elk.direction': group === 'root' ? 'DOWN' : 'RIGHT' }),
      })).toEqual([
        ['root', 165, 27], ['a1', 256, 201], ['a2', 206, 201], ['a3', 249, 365], ['a4', 249, 459],
        ['b1', 145, 643], ['b2', 168, 767], ['alone', 65, 27],
      ])
    })
  })

  it('warns once and uses the circular layout when no engine is set', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const positions = await layout({})
    await layout({})
    expect(positions.flat().every(v => v !== undefined && !Number.isNaN(v))).toBe(true)
    expect(warn).toHaveBeenCalledOnce()
  })

  it('reports a failed layout and uses the circular layout', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const error = new Error('No worker')
    const circular = await layout({})
    expect(await layout({ layoutElkEngine: { layout: () => Promise.reject(error) } })).toEqual(circular)
    expect(await layout({ layoutElkEngine: () => Promise.reject(error) })).toEqual(circular)
    expect(consoleError).toHaveBeenCalledTimes(2)
    expect(consoleError).toHaveBeenCalledWith(expect.any(String), error)
  })
})
