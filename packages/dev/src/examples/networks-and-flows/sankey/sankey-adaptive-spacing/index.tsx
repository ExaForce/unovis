import React, { useRef, useState } from 'react'
import { VisSingleContainer, VisSankey } from '@unovis/react'
import { Position, Sankey, Sizing } from '@unovis/ts'
import { ExampleViewerDurationProps } from '@src/components/ExampleViewer/index'

import s from './style.module.css'

export const title = 'Sankey: Adaptive Horizontal Spacing'
export const subTitle = 'Extended size with a scale'

type Node = { id: string; label: string }
type Link = { source: string; target: string; value: number }

const layers = [
  ['Web', 'Mobile', 'Partner API'],
  ['Authentication and session management', 'Catalog search', 'Order processing and fulfilment', 'Billing', 'Notifications'],
  ['GET', 'POST', 'PUT', 'DELETE'],
  ['Succeeded', 'Rejected by the validation rules', 'Failed'],
]

const nodes: Node[] = layers.flatMap((labels, layer) => labels.map((label, i) => ({ id: `${layer}-${i}`, label })))
const links: Link[] = layers.slice(1).flatMap((labels, layer) =>
  layers[layer].flatMap((_, i) => labels
    .map((_, j) => ({ source: `${layer}-${i}`, target: `${layer + 1}-${j}`, value: 1 + (i * 7 + j * 5 + layer * 3) % 9 }))
    .filter((_, j) => (i + j + layer) % 3 !== 0)
  )
)
const data = { nodes, links }

export const component = (props: ExampleViewerDurationProps): React.ReactNode => {
  const sankeyRef = useRef<{ component?: Sankey<Node, Link> }>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const [isAdaptive, setIsAdaptive] = useState(true)
  const [scale, setScale] = useState(1)
  const [size, setSize] = useState([0, 0])

  const fit = (): void => {
    const viewport = viewportRef.current
    const sankey = sankeyRef.current?.component
    if (viewport && sankey) setScale(sankey.getExtendedSizeFitScale(viewport.clientWidth, viewport.clientHeight))
  }

  return (
    <>
      <div className={s.controls}>
        <label>
          <input type="checkbox" checked={isAdaptive} onChange={e => setIsAdaptive(e.target.checked)}/>
          nodeAdaptiveHorizontalSpacing
        </label>
        <label>
          extendedSizeScale
          <input type="range" min={0.1} max={4} step={0.05} value={scale} onChange={e => setScale(+e.target.value)}/>
          {scale.toFixed(2)}
        </label>
        <button onClick={fit}>Fit the viewport</button>
        <button onClick={() => setScale(1)}>Reset</button>
        <span>{Math.round(size[0])} × {Math.round(size[1])} px</span>
      </div>
      <div ref={viewportRef} className={s.viewport}>
        <VisSingleContainer data={data} sizing={Sizing.Extend}>
          <VisSankey<Node, Link>
            ref={sankeyRef}
            label={d => d.label}
            labelPosition={Position.Right}
            labelMaxWidth={180}
            nodeAdaptiveHorizontalSpacing={isAdaptive}
            nodeHorizontalSpacing={isAdaptive ? 60 : 150}
            nodePadding={16}
            extendedSizeScale={scale}
            duration={props.duration}
            onLayoutCalculated={(nodes, links, depth, width, height) => {
              if (width !== size[0] || height !== size[1]) setSize([width, height])
            }}
          />
        </VisSingleContainer>
      </div>
    </>
  )
}
