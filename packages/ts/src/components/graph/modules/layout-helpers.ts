// Types
import type { ElkNode } from 'elkjs/lib/elk-api.js'
import { GraphInputLink, GraphInputNode } from '@/types/graph'
import { GenericAccessor } from '@/types/accessor'

// Utils
import { getValue, isPlainObject, merge } from '@/utils/data'

// Local Types
import { GraphNode, GraphElkLayoutSettings } from '../types'

export const DEFAULT_ELK_SETTINGS = {
  hierarchyHandling: 'INCLUDE_CHILDREN',
  'nodePlacement.strategy': 'NETWORK_SIMPLEX',
  'elk.padding': '[top=15.0,left=15.0,bottom=15.0,right=15.0]',
  'spacing.nodeNodeBetweenLayers': '50',
  'spacing.edgeNodeBetweenLayers': '50',
  'spacing.nodeNode': '10',
}

export function positionNonConnectedNodes<N extends GraphInputNode, L extends GraphInputLink> (
  nodes: GraphNode<N, L>[],
  y: number,
  spacing: number,
  width: number,
  xStart = 0
): void {
  nodes.forEach((d, i) => {
    const x = spacing / 2 + i * spacing
    const rowIdx = width ? Math.floor(x / width) : 0
    d.y = (y + rowIdx * spacing) || 0
    d.x = width ? x % width + xStart : x + xStart
  })
}

export type GraphElkHierarchyNodeMap = Map<string | undefined | null, ElkNode[] | GraphElkHierarchyNodeMap>

export function toElkHierarchy (
  d: GraphElkHierarchyNodeMap | ElkNode[],
  layoutOptions: GenericAccessor<GraphElkLayoutSettings, string> | undefined
): ElkNode[] {
  if (!(d instanceof Map)) return d

  const hierarchyNode = Array.from(d.entries()).map(([key, value]) => {
    const children = toElkHierarchy(value, layoutOptions)
    if (key) {
      const layoutOps = isPlainObject(layoutOptions) ? merge(DEFAULT_ELK_SETTINGS, layoutOptions) : merge(DEFAULT_ELK_SETTINGS, getValue(key, layoutOptions))
      return {
        id: key,
        layoutOptions: layoutOps,
        children,
      } as ElkNode
    } else {
      return children
    }
  }).flat()

  return hierarchyNode
}

export function adjustElkHierarchyCoordinates (node: ElkNode): void {
  const parentX = node.x
  const parentY = node.y

  node.edges?.forEach(edge => {
    edge.sections?.forEach(section => {
      section.startPoint.x += parentX
      section.startPoint.y += parentY
      section.endPoint.x += parentX
      section.endPoint.y += parentY
      section.bendPoints?.forEach(bendPoint => {
        bendPoint.x += parentX
        bendPoint.y += parentY
      })
    })

    edge.labels?.forEach(label => {
      label.x += parentX
      label.y += parentY
    })
  })

  node.children?.forEach(child => {
    child.x += parentX
    child.y += parentY
    adjustElkHierarchyCoordinates(child)
  })
}

/** The graph nodes of a laid-out ELK graph, without the groups that contain them */
export function getElkLeafNodes (node: ElkNode): ElkNode[] {
  return node.children?.length ? node.children.flatMap(getElkLeafNodes) : [node]
}
