import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { select } from 'd3-selection'
import type { ElkNode } from 'elkjs/lib/elk-api.js'
import type { ZoomBehavior } from 'd3-zoom'

// Types
import type { GraphConfigInterface } from './config'

// Local
import { Graph } from './index'
import { GraphLayoutType } from './types'

type NodeDatum = { id: string }
type LinkDatum = { source: string; target: string }

const getData = (...ids: string[]): { nodes: NodeDatum[]; links: LinkDatum[] } => ({ nodes: ids.map(id => ({ id })), links: [] })
const flush = (): Promise<void> => new Promise(resolve => setTimeout(resolve))

/** Every layout waits for its `finish` call. The nodes of the n-th layout get `x` from n * 1000 */
function getManualEngine (): { layout: (graph: ElkNode) => Promise<ElkNode>; finish: ((error?: Error) => void)[] } {
  const finish: ((error?: Error) => void)[] = []
  return {
    finish,
    layout: graph => new Promise((resolve, reject) => {
      const offset = (finish.length + 1) * 1000
      finish.push(error => error
        ? reject(error)
        : resolve({ ...graph, x: 0, y: 0, children: graph.children.map((n, i) => ({ ...n, x: offset + i * 100, y: 0 })) }))
    }),
  }
}

function createGraph (config: GraphConfigInterface<NodeDatum, LinkDatum>): Graph<NodeDatum, LinkDatum> {
  const graph = new Graph<NodeDatum, LinkDatum>({ duration: 0, nodeSize: 0, nodeStrokeWidth: 0, ...config })
  // jsdom doesn't implement the SVG lengths d3-zoom reads its default extent from
  ;(graph as unknown as { _zoomBehavior: ZoomBehavior<SVGGElement, unknown> })._zoomBehavior.extent([[0, 0], [600, 400]])
  select(document.body).append('svg').node().appendChild(graph.element)
  graph.setSize(600, 400, 600, 400)
  return graph
}

describe('Graph update during a layout calculation', () => {
  const onLayoutCalculated = vi.fn()
  const onRenderComplete = vi.fn()
  const getDrawnNodes = (graph: Graph<NodeDatum, LinkDatum>): (string | null)[] =>
    [...graph.element.querySelectorAll(`.${Graph.selectors.node}`)].map(n => n.getAttribute('transform'))

  // jsdom doesn't lay out SVG
  beforeAll(() => {
    Object.defineProperty(SVGElement.prototype, 'getBBox', { configurable: true, value: () => ({ x: 0, y: 0, width: 0, height: 0 }) })
  })

  afterEach(() => {
    document.body.innerHTML = ''
    vi.clearAllMocks()
  })

  it('renders only the layout of the last data', async () => {
    const engine = getManualEngine()
    const graph = createGraph({ layoutType: GraphLayoutType.Elk, layoutElkEngine: engine, onLayoutCalculated, onRenderComplete })
    graph.setData(getData('a'))
    graph.render(0)
    await flush()
    graph.setData(getData('a', 'b'))
    graph.render(0)
    await flush()

    engine.finish[0]()
    await flush()
    expect(getDrawnNodes(graph)).toHaveLength(0)

    engine.finish[1]()
    await flush()
    expect(graph.datamodel.nodes.map(n => n.x)).toEqual([2000, 2100])
    expect(getDrawnNodes(graph)).toHaveLength(2)
    expect(onLayoutCalculated).toHaveBeenCalledOnce()
    expect(onRenderComplete).toHaveBeenCalledOnce()
  })

  it('calculates the layout of the new data when the previous layout ends before the next render', async () => {
    const engine = getManualEngine()
    const graph = createGraph({ layoutType: GraphLayoutType.Elk, layoutElkEngine: engine, onLayoutCalculated, onRenderComplete })
    graph.setData(getData('a'))
    graph.render(0)
    await flush()
    graph.setData(getData('a', 'b'))
    engine.finish[0]()
    await flush()
    expect(onRenderComplete).not.toHaveBeenCalled()

    graph.render(0)
    await flush()
    engine.finish[1]()
    await flush()
    expect(graph.datamodel.nodes.map(n => n.x)).toEqual([2000, 2100])
    expect(onRenderComplete).toHaveBeenCalledOnce()
  })

  it.each([
    ['ends', undefined],
    ['fails', new Error('Layout failed')],
  ])('keeps the positions of a newer layout type when the previous layout %s after it', async (_, error) => {
    const engine = getManualEngine()
    const graph = createGraph({ layoutType: GraphLayoutType.Elk, layoutElkEngine: engine, onLayoutCalculated, onRenderComplete })
    graph.setData(getData('a', 'b'))
    graph.render(0)
    await flush()
    graph.setConfig({ ...graph.config, layoutType: GraphLayoutType.Parallel })
    graph.render(0)
    await flush()
    const positions = graph.datamodel.nodes.map(n => [n.x, n.y])

    engine.finish[0](error)
    await flush()
    expect(graph.datamodel.nodes.map(n => [n.x, n.y])).toEqual(positions)
    expect(onRenderComplete).toHaveBeenCalledOnce()
  })

  it('does not restart the layout when only a render is requested', async () => {
    const engine = getManualEngine()
    const graph = createGraph({ layoutType: GraphLayoutType.Elk, layoutElkEngine: engine, onLayoutCalculated, onRenderComplete })
    graph.setData(getData('a'))
    graph.render(0)
    graph.render(0)
    await flush()
    expect(engine.finish).toHaveLength(1)

    engine.finish[0]()
    await flush()
    expect(onLayoutCalculated).toHaveBeenCalledOnce()
    expect(getDrawnNodes(graph)).toHaveLength(1)
  })
})
