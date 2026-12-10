// Types
import { Position } from '@/types/position'

export type TooltipTemplate = (data: any, i: number, elements: (HTMLElement | SVGElement)[]) => string | HTMLElement | undefined | null | void

export type TooltipTriggerConfig = {
  /** Defines the content of the tooltip, the same function as a plain trigger */
  template: TooltipTemplate;
  /** Overrides the Tooltip's `followCursor` for this trigger. Falls back to the Tooltip setting when not set */
  followCursor?: boolean;
  /** Overrides the Tooltip's `horizontalPlacement` for this trigger. Falls back to the Tooltip setting when not set */
  horizontalPlacement?: Position | string | undefined;
  /** Overrides the Tooltip's `horizontalShift` for this trigger. Falls back to the Tooltip setting when not set */
  horizontalShift?: number;
  /** Overrides the Tooltip's `verticalPlacement` for this trigger. Falls back to the Tooltip setting when not set */
  verticalPlacement?: Position | string | undefined;
  /** Overrides the Tooltip's `verticalShift` for this trigger. Falls back to the Tooltip setting when not set */
  verticalShift?: number;
  /** Hide the tooltip when the trigger element is pressed with a mouse and keep it hidden until the pointer leaves the element.
   * Touch and pen show the tooltip on `pointerdown`, so this setting doesn't change them. Default: `false` */
  hideOnClick?: boolean;
}

export type TooltipTrigger = TooltipTemplate | TooltipTriggerConfig
