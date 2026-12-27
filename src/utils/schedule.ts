import type {
  Course,
  CourseSession,
  PeriodTime,
  ScheduleSettings,
} from '../types'
import { addDays, isoDate, parseISODate, weekDates, weekNumberFor, weekdayIndex } from './date'
import { isActive } from './course'

export const DEFAULT_SCHEDULE: ScheduleSettings = {
  lessonMinutes: 45,
  breakMinutes: 10,
  courseGapMinutes: 30,
  weekStart: 7,
  morningStart: '08:00',
  afternoonStart: '14:00',
  eveningStart: '19:00',
  morningPeriods: 4,
  afternoonPeriods: 4,
  eveningPeriods: 3,
}

export function totalPeriods(schedule: ScheduleSettings): number {
  return Math.max(
    1,
    Math.round(
      schedule.morningPeriods + schedule.afternoonPeriods + schedule.eveningPeriods,
    ),
  )
}

/**
 * 小节课按两节一门课分组；节数为奇数时，最后一门课安排三小节。
 */
export function courseGroupSizes(count: number): number[] {
  const total = Math.max(0, Math.round(count))
  if (total === 0) return []
  if (total === 1) return [1]

  const pairs = Math.floor(total / 2)
  if (total % 2 === 0) {
    return Array.from({ length: pairs }, () => 2)
  }
  return [...Array.from({ length: pairs - 1 }, () => 2), 3]
}

/**
 * 兼容旧版本：旧数据没有课程间隔字段，夜晚上课节数默认由 4 小节迁移为 3 小节。
 */
export function normalizeSchedule(
  raw?: Partial<ScheduleSettings> | null,
): ScheduleSettings {
  const merged = { ...DEFAULT_SCHEDULE, ...raw }
  if (
    raw &&
    raw.courseGapMinutes === undefined &&
    raw.morningPeriods === 4 &&
    raw.afternoonPeriods === 4 &&
    raw.eveningPeriods === 4
  ) {
    merged.eveningPeriods = DEFAULT_SCHEDULE.eveningPeriods
  }
  return merged
}

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function formatMinutes(total: number): string {
  const normalized = ((total % 1440) + 1440) % 1440
  const h = Math.floor(normalized / 60)
  const m = normalized % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * 按上午 / 下午 / 晚上三段生成作息时间，各段以配置的开始时间锚定。
 * 同一门课的小节之间使用课间时间，两门课之间使用课程间隔。
 */
export function buildPeriodTimes(schedule: ScheduleSettings): PeriodTime[] {
  const blocks = [
    { start: schedule.morningStart, count: schedule.morningPeriods },
    { start: schedule.afternoonStart, count: schedule.afternoonPeriods },
    { start: schedule.eveningStart, count: schedule.eveningPeriods },
  ]
  const times: PeriodTime[] = []

  for (const block of blocks) {
    const groups = courseGroupSizes(block.count)
    let cursor = toMinutes(block.start)

    groups.forEach((size, groupIndex) => {
      for (let i = 0; i < size; i++) {
        times.push({
          start: formatMinutes(cursor),
          end: formatMinutes(cursor + schedule.lessonMinutes),
        })
        cursor += schedule.lessonMinutes
        if (i < size - 1) cursor += schedule.breakMinutes
      }
      if (groupIndex < groups.length - 1) cursor += schedule.courseGapMinutes
    })
  }

  return times
}

export function periodHour(time: PeriodTime | undefined): number {
  return time ? Number(time.start.slice(0, 2)) : 8
}

export interface SessionSlot {
  course: Course
  session: CourseSession
  date: Date
  start: Date
  end: Date
}

function buildSlot(
  course: Course,
  session: CourseSession,
  date: Date,
  times: PeriodTime[],
): SessionSlot {
  const startTime = times[session.start - 1] ?? times[times.length - 1]
  const endTime = times[Math.min(session.end, times.length) - 1] ?? startTime
  const [sh, sm] = startTime.start.split(':').map(Number)
  const [eh, em] = endTime.end.split(':').map(Number)

  const start = new Date(date)
  start.setHours(sh, sm, 0, 0)
  const end = new Date(date)
  end.setHours(eh, em, 0, 0)
  if (end <= start) end.setDate(end.getDate() + 1)

  return { course, session, date, start, end }
}

/** 只在日期、课表或作息变动时准备今天的课和下一个有课日的首节课。 */
export function prepareCourseDay(
  courses: Course[], semesterStart: string, times: PeriodTime[], today: string, weekStart = 1,
) {
  const base = parseISODate(today)
  const slots: SessionSlot[] = []
  if (!courses.length || !times.length) return slots
  const byDay = Array.from({ length: 8 }, () => [] as { course: Course; session: CourseSession }[])
  for (const course of courses) {
    for (const session of course.sessions) {
      if (session.start <= times.length) byDay[session.day]?.push({ course, session })
    }
  }
  for (let offset = 0; offset < 21; offset++) {
    const date = addDays(base, offset)
    const entries = byDay[weekdayIndex(date) + 1]
    if (!entries.length) continue
    const week = weekNumberFor(date, semesterStart, weekStart)
    if (week < 1) continue
    let first: SessionSlot | undefined
    for (const { course, session } of entries) {
      if (!isActive(session.weeks, week)) continue
      const slot = buildSlot(course, session, date, times)
      if (!offset) slots.push(slot)
      else if (!first || slot.start < first.start) first = slot
    }
    if (first) {
      slots.push(first)
      break
    }
  }
  return slots.sort((a, b) => a.start.getTime() - b.start.getTime())
}

export function courseFocusAt(slots: SessionSlot[], now: Date) {
  let live: SessionSlot | null = null
  for (const slot of slots) {
    if (slot.start > now) return { live, next: slot }
    if (!live && slot.end > now) live = slot
  }
  return { live, next: null }
}

export function findLiveAndNext(
  courses: Course[], semesterStart: string, times: PeriodTime[], now: Date, weekStart = 1,
) {
  return courseFocusAt(prepareCourseDay(courses, semesterStart, times, isoDate(now), weekStart), now)
}

export function weekCounts(courses: Course[], week: number, periods: number) {
  const counts = Array<number>(8).fill(0)
  if (week < 1) return counts
  for (const course of courses) {
    for (const s of course.sessions) {
      if (s.day >= 1 && s.day <= 7 && s.start <= periods && isActive(s.weeks, week)) counts[s.day]++
    }
  }
  return counts
}

export function classCountOn(courses: Course[], day: number, week: number, periods: number) {
  return weekCounts(courses, week, periods)[day] ?? 0
}

export function slotClock(date: Date, now: Date) {
  const stamp = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  const days = (stamp(date) - stamp(now)) / 86400000
  const prefix = ['','明天 ','后天 '][days] ?? (date.getMonth() + 1) + '月' + date.getDate() + '日 '
  return prefix + String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0')
}

export function countdownLabel(target: Date, now: Date): string {
  const diff = Math.ceil((target.getTime() - now.getTime()) / 1000) * 1000
  if (diff <= 0) return '即将开始'

  const totalMinutes = Math.floor(diff / 60000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours >= 24) return `${Math.floor(hours / 24)} 天后`
  if (hours > 0) return `${hours} 小时 ${minutes} 分`

  const seconds = Math.floor((diff % 60000) / 1000)
  return `${minutes} 分 ${String(seconds).padStart(2, '0')} 秒`
}
// 本机小组件和提醒共用课程起止时间。只传递展示所需的四个字段。
export function agendaRows(courses: Course[], semesterStart: string, schedule: ScheduleSettings) {
  const periods = buildPeriodTimes(schedule)
  const rows: [number, number, string, string][] = []
  const seen = new Set<string>()
  const firstWeek = weekDates(1, semesterStart, schedule.weekStart)
  for (const course of courses) {
    for (const session of course.sessions) {
      const first = firstWeek.find(d => weekdayIndex(d) + 1 === session.day)
      if (!first || !periods[session.start - 1] || session.end < session.start) continue
      // 限制异常导入数据，避免错误周次导致无限循环。
      for (let week = Math.max(1, session.weeks.from); week <= Math.min(104, session.weeks.to); week++) {
        if (!isActive(session.weeks, week)) continue
        const date = addDays(first, (week - 1) * 7)
        const { start, end } = buildSlot(course, session, date, periods)
        if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) continue
        const row: [number, number, string, string] = [
          start.getTime(), end.getTime(), course.name, course.location || '地点待定',
        ]
        const key = JSON.stringify(row)
        if (seen.has(key)) continue
        seen.add(key)
        rows.push(row)
      }
    }
  }
  return rows.sort((a, b) => a[0] - b[0])
}
