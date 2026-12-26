import React, { useState } from 'react'
import { VisXYContainer, VisStackedBar, VisAxis, VisTooltip, VisCrosshair } from '@unovis/react'

import { ExampleViewerDurationProps } from '@src/components/ExampleViewer/index'

type BucketRecord = { x: number; y: number; y1: number }

const data: BucketRecord[] = [1, 850, 2, 1000, 0, 3, 620, 1, 940, 2].map((y, x) => ({ x, y, y1: y > 100 ? 200 : 0 }))
const accessors = [(d: BucketRecord) => d.y, (d: BucketRecord) => d.y1]

export const title = 'Crosshair Click'
export const subTitle = 'Selecting buckets with tiny bars'
export const component = (props: ExampleViewerDurationProps): React.ReactNode => {
  const [clicked, setClicked] = useState('none')

  return (
    <>
      <VisXYContainer<BucketRecord> data={data} margin={{ top: 5, left: 5 }} height={300}>
        <VisStackedBar x={d => d.x} y={accessors} duration={props.duration}/>
        <VisAxis type='x' numTicks={data.length} duration={props.duration}/>
        <VisAxis type='y' duration={props.duration}/>
        <VisCrosshair<BucketRecord>
          template={(d: BucketRecord) => `Bucket ${d.x}: ${d.y + d.y1}`}
          onCrosshairClick={(x, d, i) => setClicked(`x: ${(+x).toFixed(2)}, bucket: ${d?.x}, index: ${i}, value: ${d && d.y + d.y1}`)}
        />
        <VisTooltip/>
      </VisXYContainer>
      <div>Last clicked: {clicked}</div>
    </>
  )
}
