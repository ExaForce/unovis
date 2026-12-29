import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { select, Selection } from 'd3-selection'
import { arc } from 'd3-shape'

import { DonutConfigInterface, DonutDefaultConfig } from './config'
import { ArcNode, createArc, updateArc } from './modules/arc'
import { DonutArcAnimState, DonutArcDatum } from './types'

vi.hoisted(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
})

afterAll(() => vi.useRealTimers())

describe('Donut segments on a render without animation', () => {
  const config = { ...DonutDefaultConfig, value: (d: number) => d } as DonutConfigInterface<number>
  const arcGen = arc<DonutArcAnimState>()
  let svg: Selection<SVGSVGElement, unknown, null, undefined>
  let segment: Selection<SVGPathElement, DonutArcDatum<number>, SVGGElement, unknown>

  function getDatum (outerRadius: number): DonutArcDatum<number> {
    return { data: 1, index: 0, value: 1, startAngle: 0, endAngle: Math.PI, padAngle: 0, innerRadius: outerRadius - 10, outerRadius }
  }

  function render (outerRadius: number, duration: number): void {
    segment.datum(getDatum(outerRadius)).call(updateArc, config, arcGen, duration)
  }

  function getAnimState (): DonutArcAnimState {
    return (segment.node() as ArcNode)._animState
  }

  function setup (outerRadius: number): void {
    svg = select(document.body).append('svg')
    segment = svg.append('g').selectAll<SVGPathElement, DonutArcDatum<number>>('path')
      .data([getDatum(outerRadius)])
      .enter()
      .append('path')
      .call(createArc, config)
  }

  afterEach(() => {
    segment.interrupt()
    svg.remove()
  })

  it('stops a running animation and keeps the new size', async () => {
    setup(50)
    render(100, 600)
    await vi.advanceTimersByTimeAsync(100)

    render(60, 0)
    await vi.advanceTimersByTimeAsync(1000)

    expect(segment.attr('d')).toBe(arcGen(getDatum(60)))
    expect(getAnimState().outerRadius).toBe(60)
  })

  it('starts the next animation from the arc it drew', async () => {
    setup(50)
    render(100, 0)
    render(100, 600)
    await vi.advanceTimersByTimeAsync(100)

    expect(getAnimState().outerRadius).toBeCloseTo(100)
  })
})
