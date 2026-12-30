import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { select } from 'd3-selection'
import type { ZoomBehavior } from 'd3-zoom'

// Types
import type { GraphNode } from './types'

// Local
import { Graph } from './index'
import { GraphLayoutType } from './types'

type NodeDatum = { id: string; x: number; y: number }
type LinkDatum = { source: string; target: string }
type TouchPoint = { identifier: number; clientX: number; clientY: number }

const WIDTH = 600
const HEIGHT = 400
const data = { nodes: [{ id: 'a', x: 100, y: 100 }, { id: 'b', x: 300, y: 200 }], links: [] as LinkDatum[] }

/** jsdom has no `Touch`, so we attach the touch lists to a plain cancelable event, which has no `clientX` like a real `TouchEvent` */
function dispatchTouch (node: Element, type: string, changedTouches: TouchPoint[]): void {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : changedTouches })
  Object.defineProperty(event, 'changedTouches', { value: changedTouches })
  node.dispatchEvent(event)
}

// jsdom doesn't lay out SVG and isn't a touch device
beforeAll(() => {
  Object.defineProperty(SVGElement.prototype, 'getBBox', { configurable: true, value: () => ({ x: 0, y: 0, width: 0, height: 0 }) })
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 })
})

describe('Graph node drag', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  // jsdom has no `getScreenCTM`, so the zoom transform isn't covered here: the graph and the client coordinates are the same
  it('moves the nodes with the touches that started on them', async () => {
    const onNodeDragEnd = vi.fn()
    const graph = new Graph<NodeDatum, LinkDatum>({ layoutType: GraphLayoutType.Precalculated, duration: 0, onNodeDragEnd })
    // jsdom doesn't implement the SVG lengths d3-zoom reads its default extent from
    ;(graph as unknown as { _zoomBehavior: ZoomBehavior<SVGGElement, unknown> })._zoomBehavior.extent([[0, 0], [WIDTH, HEIGHT]])
    select(document.body).append('svg').node().appendChild(graph.element)
    graph.setData(data)
    graph.setSize(WIDTH, HEIGHT, WIDTH, HEIGHT)
    graph.render(0)
    await vi.waitFor(() => expect(graph.element.querySelectorAll(`.${Graph.selectors.node}`)).toHaveLength(2))

    const [a, b] = graph.element.querySelectorAll(`.${Graph.selectors.node}`)
    dispatchTouch(a, 'touchstart', [{ identifier: 3, clientX: 100, clientY: 100 }])
    dispatchTouch(b, 'touchstart', [{ identifier: 7, clientX: 300, clientY: 200 }])
    const moved = [{ identifier: 7, clientX: 340, clientY: 160 }, { identifier: 3, clientX: 150, clientY: 170 }]
    dispatchTouch(a, 'touchmove', moved)
    dispatchTouch(b, 'touchmove', moved)
    dispatchTouch(a, 'touchend', [moved[1]])

    expect(onNodeDragEnd).toHaveBeenCalledOnce()
    const dropped: GraphNode<NodeDatum, LinkDatum> = onNodeDragEnd.mock.calls[0][0]
    expect([dropped.id, dropped._state.fx, dropped._state.fy]).toEqual(['a', 150, 170])
    expect(graph.datamodel.nodes[1]._state).toMatchObject({ fx: 340, fy: 160, isDragged: true })
  })
})
