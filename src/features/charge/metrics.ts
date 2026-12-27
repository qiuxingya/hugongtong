import type { WpPowerPoint } from '../../services/washpayer'

export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'string' && value.trim() === '-') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

export function formatMetric(value: number | null, digits = 1): string {
  if (value === null) return '--'
  const fixed = value.toFixed(digits)
  return fixed.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')
}

export function shortClock(value?: string): string {
  if (!value) return ''
  const match = /(\d{1,2}):(\d{2})/.exec(value)
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : value
}

// 不同字段可能分批上报，分别保留最近一次有效读数。同时间取最后一条。
export function latestReadings(points: WpPowerPoint[]) {
  let latestPoint: WpPowerPoint | null = null
  let latestConsumePoint: WpPowerPoint | null = null
  let latestLeftPoint: WpPowerPoint | null = null
  for (const point of points) {
    const time = point.time || ''
    if (!latestPoint || time >= (latestPoint.time || '')) latestPoint = point
    if ((!latestConsumePoint || time >= (latestConsumePoint.time || '')) && toNumber(point.consume) !== null) {
      latestConsumePoint = point
    }
    if ((!latestLeftPoint || time >= (latestLeftPoint.time || '')) && toNumber(point.left_money) !== null) {
      latestLeftPoint = point
    }
  }
  return { latestPoint, latestConsumePoint, latestLeftPoint }
}
