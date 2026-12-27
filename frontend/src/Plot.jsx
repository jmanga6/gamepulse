import { useId } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { names, colors, units, fmt, time } from './metrics'

export default function Plot({ data, fields, mini = false }) {
  const id = useId().replaceAll(':', '')
  const percent = fields.includes('ram_usage')
  const points =
    data.length > 1000
      ? data.filter(
          (_, i) =>
            i % Math.ceil(data.length / 1000) === 0 || i === data.length - 1,
        )
      : data
  return (
    <div className={mini ? 'spark' : 'plot'}>
      <ResponsiveContainer
        minHeight={1}
        width="100%"
        height="100%"
        minWidth={0}
      >
        <AreaChart
          data={points}
          margin={{ top: 8, right: mini ? 0 : 12, left: 0, bottom: 0 }}
          accessibilityLayer={!mini}
        >
          <defs>
            {fields.map((k) => (
              <linearGradient key={k} id={id + k} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colors[k]} stopOpacity={0.4} />
                <stop offset="100%" stopColor={colors[k]} stopOpacity={0.01} />
              </linearGradient>
            ))}
          </defs>
          {!mini && (
            <>
              <CartesianGrid
                vertical={false}
                stroke="#30303e"
                strokeDasharray="4 4"
              />
              <XAxis
                dataKey="timestamp"
                tickFormatter={time}
                axisLine={false}
                tickLine={false}
                tickMargin={10}
                minTickGap={40}
                padding={{ left: 8, right: 12 }}
              />
              <YAxis
                width={42}
                domain={percent ? [0, 100] : [0, 'auto']}
                tickCount={5}
                axisLine={false}
                tickLine={false}
                tickFormatter={fmt}
              />
              <Tooltip
                labelFormatter={time}
                formatter={(v, k) => [fmt(v) + ' ' + units[k], names[k]]}
                contentStyle={{
                  background: '#20202f',
                  border: '1px solid #38384a',
                  borderRadius: 10,
                }}
              />
            </>
          )}
          {mini && <YAxis hide domain={['dataMin', 'dataMax']} />}
          {fields.map((k) => (
            <Area
              key={k}
              dataKey={k}
              type="linear"
              stroke={colors[k]}
              strokeWidth={mini ? 1.6 : 2}
              fill={'url(#' + id + k + ')'}
              isAnimationActive={false}
              dot={data.length === 1}
              activeDot={mini ? false : { r: 4 }}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
