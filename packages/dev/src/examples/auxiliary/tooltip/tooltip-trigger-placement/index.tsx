import React, { useCallback, useMemo, useRef, useState } from 'react'
import { css } from '@emotion/css'
import { getTransformValues, Graph, GraphConfigInterface, Position } from '@unovis/ts'
import { VisSingleContainer, VisGraph, VisTooltip } from '@unovis/react'
import { ExampleViewerDurationProps } from '@src/components/ExampleViewer/index'

export const title = 'Tooltip Trigger Placement'
export const subTitle = 'Per-trigger placement and hide on click'

type NodeDatum = { id: string; label: string; lane: string; x: number; y: number }
type LinkDatum = { source: string; target: string }
type Header = { id: string; label: string; x: number }
type GraphSelection = Parameters<NonNullable<GraphConfigInterface<NodeDatum, LinkDatum>['onRenderComplete']>>[0]

const headerWidth = 120
const headerHeight = 28

const headerClass = css`
  overflow: visible;
  cursor: pointer;

  div {
    box-sizing: border-box;
    height: 100%;
    padding: 4px 8px;
    border: 1px solid #888;
    border-radius: 4px;
    font: 12px sans-serif;
    line-height: 18px;
    white-space: nowrap;
    user-select: none;
  }
`

const headers: Header[] = [
  { id: 'users', label: 'Users', x: 0 },
  { id: 'roles', label: 'Roles', x: 200 },
  { id: 'resources', label: 'Resources', x: 400 },
  { id: 'secrets', label: 'Secrets', x: 600 },
]

const data: { nodes: NodeDatum[]; links: LinkDatum[] } = {
  nodes: [
    { id: 'u1', label: 'jdoe', lane: 'users', x: 0, y: 0 },
    { id: 'u2', label: 'asmith', lane: 'users', x: 0, y: 100 },
    { id: 'r1', label: 'Admin', lane: 'roles', x: 200, y: 50 },
    { id: 'res1', label: 'bucket-a', lane: 'resources', x: 400, y: 0 },
    { id: 'res2', label: 'vm-1', lane: 'resources', x: 400, y: 100 },
    { id: 's1', label: 'api-key', lane: 'secrets', x: 600, y: 50 },
  ],
  links: [
    { source: 'u1', target: 'r1' },
    { source: 'u2', target: 'r1' },
    { source: 'r1', target: 'res1' },
    { source: 'r1', target: 'res2' },
    { source: 'res2', target: 's1' },
  ],
}

const positionHeaders = (g: GraphSelection): void => {
  const graphGroup = g.select<SVGGElement>(`.${Graph.selectors.graphGroup}`).node()
  if (!graphGroup) return
  const { translate, scale } = getTransformValues(graphGroup)
  g.selectAll<SVGForeignObjectElement, Header>(`.${headerClass}`)
    .attr('x', h => translate.x + h.x * scale.x - headerWidth / 2)
}

export const component = (props: ExampleViewerDurationProps): React.ReactNode => {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const graphSelectionRef = useRef<GraphSelection | null>(null)

  const onRenderComplete = useCallback((g: GraphSelection): void => {
    graphSelectionRef.current = g
    const headersEnter = g.selectAll<SVGForeignObjectElement, Header>(`.${headerClass}`)
      .data(headers, h => h.id)
      .enter()
      .append('foreignObject')
      .attr('class', headerClass)
      .attr('y', 8)
      .attr('width', headerWidth)
      .attr('height', headerHeight)
      .on('click', (event: MouseEvent, h: Header) => setCollapsed(c => ({ ...c, [h.id]: !c[h.id] })))

    headersEnter.append('xhtml:div')

    g.selectAll<SVGForeignObjectElement, Header>(`.${headerClass}`)
      .select('div')
      .text(h => `${collapsed[h.id] ? '+' : '-'} ${h.label}`)

    positionHeaders(g)
  }, [collapsed])

  const onZoom = useCallback(() => {
    if (graphSelectionRef.current) positionHeaders(graphSelectionRef.current)
  }, [])

  const getHeaderTooltip = (h: Header): string => `${h.label}: anchored below the header, click to ${collapsed[h.id] ? 'expand' : 'collapse'}`

  return (
    <VisSingleContainer data={data} height={500}>
      <VisGraph<NodeDatum, LinkDatum>
        layoutType="precalculated"
        nodeIcon={useCallback((n: NodeDatum) => n.label[0], [])}
        nodeFill={useCallback((n: NodeDatum) => collapsed[n.lane] ? '#bbb' : undefined, [collapsed])}
        fitViewPadding={useMemo(() => ({ top: 80, right: 80, bottom: 40, left: 80 }), [])}
        onRenderComplete={onRenderComplete}
        onZoom={onZoom}
        duration={props.duration}
      />
      <VisTooltip
        triggers={{
          [Graph.selectors.node]: n => `${n.label} (follows the cursor)`,
          [headerClass]: {
            template: getHeaderTooltip,
            followCursor: false,
            horizontalPlacement: Position.Center,
            verticalPlacement: Position.Bottom,
            hideOnClick: true,
          },
        }}
        verticalShift={5}
      />
    </VisSingleContainer>
  )
}
