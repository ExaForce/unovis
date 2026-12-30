import { pointer } from 'd3-selection'
import type { D3DragEvent } from 'd3-drag'

/** Returns the drag position in the `node` coordinates. A `TouchEvent` has no coordinates of its own, so for a touch drag
 * the position comes from the touch that d3-drag tracks. `touchend` lists the lifted touch only in `changedTouches` */
export function getDragPointer<Datum> (event: D3DragEvent<SVGGElement, Datum, unknown>, node: Element): [number, number] {
  const touches: Touch[] = Array.from(event.sourceEvent.changedTouches ?? [])
  return pointer(touches.find(t => t.identifier === event.identifier) ?? event, node)
}
