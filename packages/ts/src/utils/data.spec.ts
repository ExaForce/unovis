import { describe, expect, it } from 'vitest'
import { scaleLinear } from 'd3-scale'
import { cloneDeep, getNearest2D, getSeriesKeys, isAClassInstance, merge } from '@/utils/data'
import { SnapDirection } from '@/types/data'

type Datum = { x: number; a: number }

describe('getNearest2D', () => {
  it('reads the stacked values with the datum index', () => {
    const data: Datum[] = [{ x: 0, a: 1 }, { x: 1, a: 2 }, { x: 2, a: 3 }]
    const scale = scaleLinear()
    const yStacked = [(d: Datum, i: number) => i === 2 ? d.a : undefined]

    const nearest = getNearest2D(data, [2, 3], scale, scale, d => d.x, [], yStacked)
    expect(nearest?.index).toBe(2)
  })

  it('measures the distance to where the points are drawn', () => {
    const data: Datum[] = [{ x: 0, a: 0 }, { x: 10, a: 0 }]
    const scale = scaleLinear()
    const getSnapOffset = (i: number): { offset: [number, number] } | undefined => (i === 1 ? { offset: [-10, 5] } : undefined)

    const nearest = getNearest2D(data, [0, 5], scale, scale, d => d.x, [d => d.a], [], undefined, getSnapOffset)
    expect(nearest).toEqual({ datum: data[1], index: 1, seriesIndex: 0, distanceSq: 0 })
  })

  it('measures the distance along one axis only when asked, e.g. to pick a bar anywhere in its column or row', () => {
    const data: Datum[] = [{ x: 0, a: 0 }, { x: 10, a: 10 }]
    const scale = scaleLinear()
    const nearest = (point: [number, number], direction?: SnapDirection): { index: number; distanceSq: number } | undefined =>
      getNearest2D(data, point, scale, scale, d => d.x, [d => d.a], [], undefined, () => ({ offset: [0, 0], direction }))

    expect(nearest([6, 1])).toMatchObject({ index: 0, distanceSq: 37 })
    expect(nearest([6, 1], SnapDirection.X)).toMatchObject({ index: 1, distanceSq: 16 })
    expect(nearest([1, 6], SnapDirection.Y)).toMatchObject({ index: 1, distanceSq: 16 })
  })

  it('reports the series of the nearest point, counting the stacked ones first', () => {
    const data: Datum[] = [{ x: 0, a: 1 }, { x: 1, a: 2 }]
    const scale = scaleLinear()
    const nearest = getNearest2D(data, [1, 10], scale, scale, d => d.x, [d => d.a, d => d.a * 5], [d => d.a])
    expect(nearest).toMatchObject({ index: 1, seriesIndex: 2 })
  })
})

describe('isAClassInstance', () => {
  class Foo {}

  it('detects class instances', () => {
    expect(isAClassInstance(new Foo())).toBe(true)
    expect(isAClassInstance(new Date())).toBe(true)
  })

  it('returns false for plain objects and functions', () => {
    expect(isAClassInstance({})).toBe(false)
    expect(isAClassInstance(() => 1)).toBe(false)
  })

  it('returns false for values without a constructor', () => {
    expect(isAClassInstance(Object.create(null))).toBe(false)
    expect(isAClassInstance(null)).toBe(false)
    expect(isAClassInstance(undefined)).toBe(false)
  })
})

describe('null-prototype objects', () => {
  const createNullProtoObject = (): Record<string, unknown> => {
    const obj = Object.create(null) as Record<string, unknown>
    obj.a = 1
    return obj
  }

  it('are not treated as class instances and can be cloned', () => {
    const obj = createNullProtoObject()

    expect(() => cloneDeep({ obj })).not.toThrow()
    expect(cloneDeep({ obj }).obj).toBe(obj)
  })

  it('can be merged as a config value', () => {
    const obj = createNullProtoObject()
    let result: { b: number; obj: Record<string, unknown> } | undefined

    expect(() => { result = merge({ b: 2 }, { obj }) }).not.toThrow()
    expect(result?.b).toBe(2)
    expect(result?.obj.a).toBe(1)
  })
})

describe('getSeriesKeys', () => {
  it('keys every series by its index without colorKeys', () => {
    expect(getSeriesKeys(3)).toEqual(['index:0', 'index:1', 'index:2'])
  })

  it('keys a series by its colour key when the key is unique', () => {
    expect(getSeriesKeys(3, ['a', 'b', 'c'])).toEqual(['key:a', 'key:b', 'key:c'])
  })

  it('falls back to the index for series without a colour key', () => {
    expect(getSeriesKeys(3, ['a', 'b'])).toEqual(['key:a', 'key:b', 'index:2'])
  })

  it('falls back to the index for series sharing a colour key', () => {
    expect(getSeriesKeys(3, ['a', 'b', 'a'])).toEqual(['index:0', 'key:b', 'index:2'])
  })

  it('ignores colour keys beyond the series count', () => {
    expect(getSeriesKeys(2, ['a', 'b', 'a'])).toEqual(['key:a', 'key:b'])
  })
})
