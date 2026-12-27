import { toNumber, formatMetric, shortClock } from './metrics'
import { memo, useMemo, useState } from 'react'
import { Gauge } from 'lucide-react-native'
import { ActivityIndicator, Text, View } from 'react-native'
import Svg, { Circle as SvgCircle, Defs, G, Line, LinearGradient as SvgLinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg'
import { useTheme } from '../../state/ThemeProvider'
import * as W from '../../services/washpayer'

function nicePowerMax(maxValue: number): { top: number; step: number } {
  if (!Number.isFinite(maxValue) || maxValue <= 0) return { top: 30, step: 10 }
  const rawStep = maxValue / 3
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const candidates = [1, 2, 2.5, 5, 10]
  const niceStep = (candidates.find((m) => m * magnitude >= rawStep) ?? 10) * magnitude
  const top = Math.max(niceStep, Math.ceil(maxValue / niceStep) * niceStep)
  return { top, step: top / Math.max(1, Math.ceil(top / niceStep)) }
}

export const PowerChart = memo(function PowerChart({
  points,
  loading,
}: {
  points: W.WpPowerPoint[]
  loading: boolean
}) {
  const { colors, mode } = useTheme()
  const [width, setWidth] = useState(0)
  const height = 166
  const padLeft = 36
  const padRight = 12
  const padTop = 14
  const padBottom = 24

  const data = useMemo(
    () =>
      points.map((point) => ({
        label: shortClock(point.time),
        value: toNumber(point.power2),
      })),
    [points],
  )
  const finiteValues = useMemo(
    () => data.map((item) => item.value).filter((value): value is number => value !== null),
    [data],
  )

  const chart = useMemo(() => {
    if (width <= 0 || data.length === 0 || finiteValues.length === 0) return null
    const maxValue = Math.max(...finiteValues)
    const { top, step } = nicePowerMax(maxValue)
    const plotW = Math.max(10, width - padLeft - padRight)
    const plotH = Math.max(10, height - padTop - padBottom)
    const bottom = padTop + plotH
    const xAt = (index: number) =>
      data.length <= 1 ? padLeft + plotW / 2 : padLeft + (index / (data.length - 1)) * plotW
    const yAt = (value: number) => bottom - (Math.max(0, value) / top) * plotH
    const ticks: number[] = []
    for (let v = 0; v <= top + 0.0001; v += step) ticks.push(Number(v.toFixed(4)))

    type PlotPoint = { x: number; y: number; value: number }
    const segments: PlotPoint[][] = []
    let current: PlotPoint[] = []
    data.forEach((item, index) => {
      if (item.value === null) {
        if (current.length) {
          segments.push(current)
          current = []
        }
        return
      }
      current.push({ x: xAt(index), y: yAt(item.value), value: item.value })
    })
    if (current.length) segments.push(current)

    const linePath = (pts: PlotPoint[]) => {
      if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
      if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`
      let d = `M ${pts[0].x} ${pts[0].y}`
      for (let i = 0; i < pts.length - 1; i += 1) {
        const p0 = pts[i - 1] ?? pts[i]
        const p1 = pts[i]
        const p2 = pts[i + 1]
        const p3 = pts[i + 2] ?? p2
        const cp1x = p1.x + (p2.x - p0.x) / 6
        const cp1y = Math.max(padTop, Math.min(bottom, p1.y + (p2.y - p0.y) / 6))
        const cp2x = p2.x - (p3.x - p1.x) / 6
        const cp2y = Math.max(padTop, Math.min(bottom, p2.y - (p3.y - p1.y) / 6))
        d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`
      }
      return d
    }

    const lastIndex = (() => {
      for (let i = data.length - 1; i >= 0; i -= 1) {
        if (data[i].value !== null) return i
      }
      return -1
    })()
    const lastPoint =
      lastIndex >= 0 && data[lastIndex].value !== null
        ? { x: xAt(lastIndex), y: yAt(data[lastIndex].value as number), value: data[lastIndex].value as number }
        : null
    const average = finiteValues.reduce((sum, value) => sum + value, 0) / finiteValues.length
    const xLabels = Array.from(
      new Set(
        data.length <= 2
          ? data.map((_, index) => index)
          : [0, Math.floor((data.length - 1) / 2), data.length - 1],
      ),
    )
    return {
      top,
      step,
      ticks,
      bottom,
      segments,
      linePath,
      lastPoint,
      average,
      max: maxValue,
      plotLeft: padLeft,
      plotRight: padLeft + plotW,
      xAt,
      xLabels,
    }
  }, [data, finiteValues, width])

  const gridColor = mode === 'dark' ? 'rgba(148,163,184,0.16)' : 'rgba(100,116,139,0.14)'
  const axisColor = colors.subtle
  return (
    <View>
      {chart ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4, marginBottom: 2 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.subtle, fontSize: 8.5 }}>最大功率</Text>
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800', marginTop: 1 }}>
              {formatMetric(chart.max, 1)} W
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.subtle, fontSize: 8.5 }}>平均功率</Text>
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800', marginTop: 1 }}>
              {formatMetric(chart.average, 1)} W
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.subtle, fontSize: 8.5 }}>当前功率</Text>
            <Text style={{ color: colors.green, fontSize: 12, fontWeight: '800', marginTop: 1 }}>
              {formatMetric(chart.lastPoint?.value ?? null, 1)} W
            </Text>
          </View>
        </View>
      ) : null}
      <View
        style={{ height, marginTop: 2, width: '100%' }}
        onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
      >
        {loading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <ActivityIndicator size="small" color={colors.green} />
            <Text style={{ color: colors.subtle, fontSize: 10 }}>正在读取功率曲线…</Text>
          </View>
        ) : !chart ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Gauge size={22} color={colors.subtle} />
            <Text style={{ color: colors.subtle, fontSize: 10 }}>
              {points.length ? '暂无有效功率采样点' : '暂无功率采样数据，设备上报后会自动显示'}
            </Text>
          </View>
        ) : (
          <Svg width={width} height={height}>
            <Defs>
              <SvgLinearGradient id="hgtPowerArea" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.green} stopOpacity={0.32} />
                <Stop offset="0.65" stopColor={colors.green} stopOpacity={0.1} />
                <Stop offset="1" stopColor={colors.green} stopOpacity={0.01} />
              </SvgLinearGradient>
            </Defs>
            {chart.xLabels.map((index) => {
              const x = chart.xAt(index)
              return (
                <Line
                  key={`vg-${index}`}
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={chart.bottom}
                  stroke={gridColor}
                  strokeWidth={1}
                  strokeDasharray={index === 0 || index === data.length - 1 ? undefined : '3 4'}
                />
              )
            })}
            {chart.ticks.map((tick) => {
              const y = chart.bottom - (tick / chart.top) * (chart.bottom - padTop)
              return (
                <G key={`hg-${tick}`}>
                  <Line
                    x1={padLeft}
                    y1={y}
                    x2={chart.plotRight}
                    y2={y}
                    stroke={tick === 0 ? (mode === 'dark' ? 'rgba(148,163,184,0.3)' : 'rgba(100,116,139,0.28)') : gridColor}
                    strokeWidth={1}
                  />
                  <SvgText
                    x={padLeft - 6}
                    y={y + 3}
                    fontSize={8}
                    fill={axisColor}
                    textAnchor="end"
                  >
                    {formatMetric(tick, 0)}
                  </SvgText>
                </G>
              )
            })}
            {chart.segments.map((segment, index) => {
              if (segment.length < 2) return null
              const line = chart.linePath(segment)
              const area = `${line} L ${segment[segment.length - 1].x} ${chart.bottom} L ${segment[0].x} ${chart.bottom} Z`
              return (
                <G key={`seg-${index}`}>
                  <Path d={area} fill="url(#hgtPowerArea)" />
                  <Path
                    d={line}
                    fill="none"
                    stroke={colors.green}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </G>
              )
            })}
            {chart.segments.map((segment, index) =>
              segment.length === 1 ? (
                <SvgCircle
                  key={`dot-${index}`}
                  cx={segment[0].x}
                  cy={segment[0].y}
                  r={3.2}
                  fill={colors.green}
                />
              ) : null,
            )}
            {chart.lastPoint ? (
              <G>
                <SvgCircle
                  cx={chart.lastPoint.x}
                  cy={chart.lastPoint.y}
                  r={7}
                  fill={colors.green}
                  fillOpacity={0.16}
                />
                <SvgCircle
                  cx={chart.lastPoint.x}
                  cy={chart.lastPoint.y}
                  r={3.6}
                  fill={colors.green}
                  stroke={mode === 'dark' ? '#0b1220' : '#ffffff'}
                  strokeWidth={1.6}
                />
              </G>
            ) : null}
            {chart.xLabels.map((index) => {
              const x = Math.max(16, Math.min(width - 16, chart.xAt(index)))
              return (
                <SvgText
                  key={`xl-${index}`}
                  x={x}
                  y={height - 6}
                  fontSize={8}
                  fill={axisColor}
                  textAnchor="middle"
                >
                  {data[index]?.label || ''}
                </SvgText>
              )
            })}
          </Svg>
        )}
      </View>
    </View>
  )
})
