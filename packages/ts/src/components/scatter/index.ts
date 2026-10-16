import { Selection, select } from 'd3-selection'
import { max, min } from 'd3-array'

// Core
import { XYComponentCore } from '@/core/xy-component'

// Utils
import { isNumber, getExtent, getNumber, getSeriesKeys, getString, isArray, flatten, getValue, areArraysShallowEqual } from '@/utils/data'
import { getColor } from '@/utils/color'
import { getPattern, getFillPatternValue } from '@/utils/pattern'
import { smartTransition, seriesJoinKey, UNOVIS_SERIES_KEY_ATTR } from '@/utils/d3'
import { getCSSVariableValueInPixels } from '@/utils/misc'

// Types
import { Spacing } from '@/types/spacing'
import { SymbolType } from '@/types/symbol'
import { NumericAccessor } from '@/types/accessor'
import { Position } from '@/types/position'
import { ContinuousScale } from '@/types/scale'
import { ScaleDimension } from '@/types/scale-dimension'
import { CrosshairPointOffset } from '@/core/xy-component/types'

// Local Types
import { ScatterPointGroupNode, ScatterPoint } from './types'

// Config
import { ScatterDefaultConfig, ScatterConfigInterface } from './config'

// Modules
import { createPoints, updatePoints, updateLabels, removePoints } from './modules/point'
import { collideLabels, getEstimatedLabelBBox } from './modules/utils'
import { spread, getSpreadBleed, getSpreadExtent } from './modules/spread'

// Styles
import * as s from './style'


export class Scatter<Datum> extends XYComponentCore<Datum, ScatterConfigInterface<Datum>> {
  static selectors = s
  protected _defaultConfig = ScatterDefaultConfig as ScatterConfigInterface<Datum>
  public config: ScatterConfigInterface<Datum> = this._defaultConfig

  events = {
    [Scatter.selectors.point]: {
      mouseenter: this._onPointMouseOver.bind(this),
      mouseleave: this._onPointMouseOut.bind(this),
    },
  }

  private _pointData: ScatterPoint<Datum>[][] = []
  private _pointDataCacheKey: unknown[] | undefined
  private _pointOffsets: Map<number, [number, number]>[] = []
  private _points: Selection<SVGGElement, ScatterPoint<Datum>, SVGGElement, ScatterPoint<Datum>[]>
  private _sizeScale: ContinuousScale
  private _collideLabelsAnimFrameId: ReturnType<typeof requestAnimationFrame>

  constructor (config?: ScatterConfigInterface<Datum>) {
    super()
    this.setConfig(config)
  }

  setConfig (config: ScatterConfigInterface<Datum>): void {
    super.setConfig(config)
    this._updateSizeScale()
  }

  setData (data: Datum[]): void {
    super.setData(data)
    this._updateSizeScale()
  }

  /** Recomputes the on-screen point data unless nothing relevant has changed.
   * The container evaluates `bleed` (which needs this data) several times per render cycle,
   * and rebuilding all point objects on every call is expensive for large datasets */
  private _updatePointData (): void {
    const cacheKey = [
      this.datamodel.data, this.config, this._width, this._height,
      ...this.xScale.domain(), ...this.xScale.range(),
      ...this.yScale.domain(), ...this.yScale.range(),
    ]

    if (!this._pointDataCacheKey || !areArraysShallowEqual(cacheKey, this._pointDataCacheKey)) {
      this._pointData = this._getOnScreenData()
      this._pointDataCacheKey = cacheKey
    }
  }

  getCrosshairPointOffset (index: number, yAccessorIndex: number): CrosshairPointOffset | undefined {
    const circle = this.config.spreadAxis ? this._pointOffsets[yAccessorIndex]?.get(index) : undefined
    return circle && { circle, lines: [0, 0] }
  }

  get bleed (): Spacing {
    this._updatePointData()
    const pointDataFlat: ScatterPoint<Datum>[] = flatten(this._pointData)

    const yRangeStart = min(this.yScale.range())
    const yRangeEnd = max(this.yScale.range())
    const xRangeStart = this.xScale.range()[0]
    const xRangeEnd = this.xScale.range()[1]

    const fontSizePx = getCSSVariableValueInPixels('var(--vis-scatter-point-label-text-font-size)', this.element)

    const extent = pointDataFlat.reduce((ext, d) => {
      const x = this.xScale(d._point.xValue)
      const y = this.yScale(d._point.yValue)
      const r = d._point.sizePx / 2

      ext.minX = Math.min(ext.minX, x - r)
      ext.maxX = Math.max(ext.maxX, x + r)
      ext.minY = Math.min(ext.minY, y - r)
      ext.maxY = Math.max(ext.maxY, y + r)

      if (d._point.label) {
        const labelBBox = getEstimatedLabelBBox(d, d._point.labelPosition, this.xScale, this.yScale, fontSizePx)
        ext.minX = Math.min(ext.minX, labelBBox.x)
        ext.maxX = Math.max(ext.maxX, labelBBox.x + labelBBox.width)
        ext.minY = Math.min(ext.minY, labelBBox.y)
        ext.maxY = Math.max(ext.maxY, labelBBox.y + labelBBox.height)
      }
      return ext
    }, {
      minX: Number.POSITIVE_INFINITY,
      maxX: Number.NEGATIVE_INFINITY,
      minY: Number.POSITIVE_INFINITY,
      maxY: Number.NEGATIVE_INFINITY,
    })

    const coeff = 1.2 // Multiplier to take into account subsequent scale range changes and shape irregularities
    const top = extent.minY < yRangeStart ? coeff * (yRangeStart - extent.minY) : 0
    const bottom = extent.maxY > yRangeEnd ? coeff * (extent.maxY - yRangeEnd) : 0
    const left = extent.minX < xRangeStart ? coeff * (xRangeStart - extent.minX) : 0
    const right = extent.maxX > xRangeEnd ? coeff * (extent.maxX - xRangeEnd) : 0

    const spreadBleed = getSpreadBleed(pointDataFlat, this.config, this.xScale, this.yScale)
    return {
      top: Math.max(top, spreadBleed.top),
      bottom: Math.max(bottom, spreadBleed.bottom),
      left: Math.max(left, spreadBleed.left),
      right: Math.max(right, spreadBleed.right),
    }
  }

  _render (customDuration?: number): void {
    const { config } = this
    const duration = isNumber(customDuration) ? customDuration : config.duration
    this._updatePointData()

    if (config.spreadAxis) this._spreadPoints()

    // Groups
    const seriesKeys = getSeriesKeys(this._pointData.length, config.colorKeys)
    const getSeriesKey = (d: ScatterPoint<Datum>[], i: number): string => seriesKeys[i]
    const pointGroups = this.g
      .selectAll<SVGGElement, ScatterPoint<Datum>[]>(`.${s.pointGroup}`)
      .data(this._pointData, seriesJoinKey(getSeriesKey))

    const pointGroupsEnter = pointGroups
      .enter()
      .append('g')
      .attr('class', s.pointGroup)

    const pointGroupsMerged = pointGroupsEnter.merge(pointGroups).order()
      .attr(UNOVIS_SERIES_KEY_ATTR, getSeriesKey)
    smartTransition(pointGroupsMerged, duration)
      .style('opacity', 1)

    const pointGroupExit = pointGroups.exit().attr('class', s.pointGroupExit)
    smartTransition(pointGroupExit, duration).style('opacity', 0).remove()

    // Points
    const points = pointGroupsMerged
      .selectAll<SVGGElement, ScatterPoint<Datum>>(`.${s.point}`)
      .data(
        d => d,
        d => `${getString(d, config.id, d._point.pointIndex) ?? d._point.pointIndex}`
      )

    const pointsEnter = points.enter().append('g')
      .attr('class', s.point)
    createPoints(pointsEnter, this.xScale, this.yScale)

    this._points = pointsEnter.merge(points)
    updatePoints(this._points, config, this.xScale, this.yScale, duration)

    removePoints(points.exit<ScatterPoint<Datum>>(), this.xScale, this.yScale, duration)

    // Take care of overlapping labels
    this._resolveLabelOverlap()
  }

  private _resolveLabelOverlap (): void {
    // If label config is not defined, no labels will be shown
    if (!this.config.label) return

    if (!this.config.labelHideOverlapping) {
      const label = this._points.selectAll<SVGTextElement, ScatterPoint<Datum>>('text')
      label.attr('opacity', null)
      return
    }

    cancelAnimationFrame(this._collideLabelsAnimFrameId)
    this._collideLabelsAnimFrameId = requestAnimationFrame(() => {
      const fontSizePx = getCSSVariableValueInPixels('var(--vis-scatter-point-label-text-font-size)', this.element)
      collideLabels(this._points, this.xScale, this.yScale, fontSizePx, { x: 0, y: 0, width: this._width, height: this._height })
      updateLabels(this._points.filter(d => !!d._point.label), this.config)
    })
  }

  /** Lays the points out at the final scale ranges, which are set only after `bleed` has prepared the points.
   * Rebuilds the points first, so that every render shrinks the configured sizes rather than the shrunk ones */
  private _spreadPoints (): void {
    const { config } = this
    const isSpreadX = config.spreadAxis === ScaleDimension.X

    this._pointData = this._getOnScreenData()
    this._pointDataCacheKey = undefined
    const points = flatten(this._pointData)
    const items = points.map(d => {
      const x = this.xScale(d._point.xValue)
      const y = this.yScale(d._point.yValue)
      const [extentStart, extentEnd] = getSpreadExtent(d, config, this.xScale, this.yScale) ?? [0, isSpreadX ? this._width : this._height]
      const radius = (d._point.sizePx + (d._point.strokeWidthPx ?? 0)) / 2
      return { anchor: isSpreadX ? x : y, value: isSpreadX ? y : x, radius, min: extentStart, max: extentEnd }
    })

    const { offsets, scale } = spread(items, config.spreadPadding ?? 0)
    points.forEach((d, i) => {
      d._point.sizePx *= scale
      if (isSpreadX) d._point.xOffsetPx = offsets[i]
      else d._point.yOffsetPx = offsets[i]
    })
    this._pointOffsets = this._pointData.map(group => new Map(group.map(d => [d._point.pointIndex, [d._point.xOffsetPx, d._point.yOffsetPx]])))
  }

  private _updateSizeScale (): void {
    const { config, datamodel } = this

    this._sizeScale = config.sizeScale.copy()
    this._sizeScale.domain(getExtent(datamodel.data, config.size))
    this._sizeScale.range(config.sizeRange ?? [0, 0])
  }

  private _getOnScreenData (): ScatterPoint<Datum>[][] {
    const { config, datamodel: { data } } = this

    const xDomain = this.xScale.domain().map((d: number | Date) => +d) // Convert Date to number
    const yDomain = this.yScale.domain().map((d: number | Date) => +d) // Convert Date to number
    const yAccessors = (isArray(config.y) ? config.y : [config.y]) as NumericAccessor<Datum>[]

    const maxSizeValue = max<number>(flatten(yAccessors.map((y, j) => data?.map(d => getNumber(d, config.size, j)))))
    const maxSizePx = config.sizeRange ? this._sizeScale(maxSizeValue) : maxSizeValue

    const maxSizeXDomain = (this.xScale.invert(maxSizePx) as number) - (this.xScale.invert(0) as number)
    const maxSizeYDomain = Math.abs((this.yScale.invert(maxSizePx) as number) - (this.yScale.invert(0) as number))

    const colorOptions = { colorFn: this._colorFunction }
    const colorOptionsNoFallback = { ...colorOptions, dontFallbackToCssVar: true }
    return yAccessors.map((y, j) => {
      return data?.reduce<ScatterPoint<Datum>[]>((acc, d, i) => {
        const xValue = getNumber(d, config.x, i)
        const yValue = getNumber(d, y, j)
        if (xValue == null || yValue == null) return acc

        const labelPosition = getValue(d, config.labelPosition, i)
        const labelPositions = isArray(labelPosition) ? labelPosition as Position[] : undefined

        const pointSize = getNumber(d, config.size, i)
        const pointSizeScaled = config.sizeRange ? this._sizeScale(pointSize) : pointSize
        const pointSizeXDomain = (this.xScale.invert(pointSizeScaled) as number) - (this.xScale.invert(0) as number)
        const pointSizeYDomain = Math.abs((this.yScale.invert(pointSizeScaled) as number) - (this.yScale.invert(0) as number))

        if (
          ((xValue - pointSizeXDomain / 2) >= (xDomain[0] - maxSizeXDomain / 2)) &&
          ((xValue + pointSizeXDomain / 2) <= (xDomain[1] + maxSizeXDomain / 2)) &&
          ((yValue - pointSizeYDomain / 2) >= (yDomain[0] - maxSizeYDomain / 2)) &&
          ((yValue + pointSizeYDomain / 2) <= (yDomain[1] + maxSizeYDomain / 2))
        ) {
          acc.push({
            ...d,
            _point: {
              xValue: xValue,
              yValue: yValue,
              sizePx: pointSizeScaled,
              color: getColor(d, config.color, j, config.colorKeys?.[j], colorOptions),
              mask: getFillPatternValue(getPattern(d, config.pattern, j)),
              strokeColor: getColor(d, config.strokeColor, j, config.colorKeys?.[j], colorOptionsNoFallback),
              strokeWidthPx: getNumber(d, config.strokeWidth, j),
              shape: getString(d, config.shape, j) as SymbolType,
              label: getString(d, config.label, j),
              labelColor: getColor(d, config.labelColor, j, config.colorKeys?.[j], colorOptionsNoFallback),
              labelPosition: (labelPositions ? labelPositions[0] : labelPosition) as Position,
              labelPositions,
              cursor: getString(d, config.cursor, j),
              groupIndex: j,
              pointIndex: i,
              xOffsetPx: 0,
              yOffsetPx: 0,
            },
          })
        }

        return acc
      }, []) ?? []
    }).map(points => config.cullOverlappingPoints && !config.spreadAxis ? this._cullOverlappingPoints(points) : points)
  }

  /** Keeps one point per pixel, dropping the ones that would be painted underneath */
  private _cullOverlappingPoints (points: ScatterPoint<Datum>[]): ScatterPoint<Datum>[] {
    const seen = new Set<string>()
    const kept: ScatterPoint<Datum>[] = []

    // Backwards, because in SVG the last element is the one painted on top
    for (let i = points.length - 1; i >= 0; i -= 1) {
      const { xValue, yValue, sizePx } = points[i]._point
      const key = `${Math.round(this.xScale(xValue))} ${Math.round(this.yScale(yValue))} ${Math.round(sizePx)}`
      if (seen.has(key)) continue
      seen.add(key)
      kept.push(points[i])
    }

    return kept.reverse()
  }

  // The D3 datum bound to each point is a `ScatterPoint<Datum>` wrapper, and the
  // DOM-derived index no longer matches the original row index: off-screen
  // points and points with missing values are filtered out, and points from
  // all y-accessor groups share the same selection. We restore the original
  // row index from `_point.pointIndex` while leaving the datum wrapper intact.
  // Todo: This can be revisited in Unovis 2.0, but the migration guide should contain a note about it.
  protected _mapEventDatum (d: ScatterPoint<Datum>): { datum: ScatterPoint<Datum>; index: number } {
    return {
      datum: d,
      index: d._point.pointIndex,
    }
  }

  private _onPointMouseOver (d: ScatterPoint<Datum>, event: MouseEvent): void {
    const point = select(event.target as SVGGElement)
    const pointNode = point.node() as ScatterPointGroupNode | null
    if (pointNode) pointNode._forceShowLabel = true

    point.raise()
    this._resolveLabelOverlap()
  }

  private _onPointMouseOut (d: ScatterPoint<Datum>, event: MouseEvent): void {
    const pointNode = select(event.target as SVGGElement).node() as ScatterPointGroupNode | null
    if (pointNode) delete pointNode._forceShowLabel

    this._resolveLabelOverlap()
  }
}
