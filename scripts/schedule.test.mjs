import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { serviceSummary, chargeLabel } from '../src/utils/serviceStatus.ts'

registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.endsWith('/utils/schedule.ts') && ['./course', './date'].includes(id)) {
      return next(id + '.ts', context)
    }
    return next(id, context)
  },
})
const { findLiveAndNext, classCountOn, countdownLabel, slotClock } = await import('../src/utils/schedule.ts')
const periods = [{ start: '08:00', end: '08:45' }]
const session = { start: 1, end: 1, day: 1, weeks: { from: 1, to: 8, parity: 'odd' } }
const courses = [{ sessions: [session] }]
const lookup = date => findLiveAndNext(courses, '2026-09-07', periods, new Date(date))
test('开学前不计入第一周课程', () => {
  assert.equal(classCountOn(courses, 1, 0, 1), 0)
  assert.equal(lookup('2026-08-31T08:00').next.start.getDate(), 7)
})
test('单双周与节次过滤', () => {
  assert.equal(classCountOn(courses, 1, 1, 1), 1)
  assert.equal(classCountOn(courses, 1, 2, 1), 0)
  assert.equal(classCountOn(courses, 1, 1, 0), 0)
})
test('上课立即生效，下课跳至下一单周', () => {
  assert.ok(lookup('2026-09-07T08:00').live)
  const { live, next } = lookup('2026-09-07T08:45')
  assert.equal(live, null)
  assert.equal(next.start.getDate(), 21)
})
test('跨年显示明天、后天和具体日期', () => {
  const now = new Date(2026, 11, 31)
  for (const [day, label] of [[1, '明天'], [2, '后天'], [3, '1月3日']]) {
    assert.equal(slotClock(new Date(2027, 0, day, 8), now), label + ' 08:00')
  }
})
test('秒数向上取整', () => {
  assert.equal(countdownLabel(new Date(31001), new Date(0)), '0 分 32 秒')
  assert.equal(countdownLabel(new Date(1), new Date(0)), '0 分 01 秒')
})
test('查询失败不显示空闲，零余额可保留', () => {
  assert.equal(chargeLabel(true, 'error', 0), '查询失败')
  assert.equal(chargeLabel(true, 'ready', 0), '空闲')
  assert.equal(chargeLabel(true, 'ready', 1), '充电中')
  assert.equal(serviceSummary('0 度', '', false, '失败').value, '0 度')
  assert.equal(serviceSummary(null, '', true, null).value, '查询中')
})

test('前后台切换和页面离焦不会留下重复计时器', async () => {
  const { readFileSync } = await import('node:fs')
  const { runInNewContext } = await import('node:vm')
  const { default: ts } = await import('typescript')
  const source = readFileSync(new URL('../src/hooks/useVisibleClock.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  let change, blur
  const timers = new Set()
  const modules = {
    react: { useCallback: fn => fn, useState: init => [init(), () => {}] },
    'expo-router': { useFocusEffect: start => { blur = start() } },
    'react-native': { AppState: {
      currentState: 'active',
      addEventListener: (_, cb) => {
        change = cb
        return { remove: () => { change = null } }
      },
    } },
  }
  const api = {}
  runInNewContext(outputText, {
    exports: api, require: id => modules[id],
    setTimeout: fn => { timers.add(fn); return fn },
    clearTimeout: fn => timers.delete(fn),
  })
  api.useVisibleClock(1000)
  assert.equal(timers.size, 1)
  change('background')
  assert.equal(timers.size, 0)
  change('active')
  change('active')
  assert.equal(timers.size, 1)
  blur()
  assert.equal(timers.size, 0)
  assert.equal(change, null)
  api.useVisibleClock(1000, false)
  assert.equal(timers.size, 0)
  blur()
})

const { agendaRows, DEFAULT_SCHEDULE } = await import('../src/utils/schedule.ts')
const math = { name: '高数', location: 'A301', sessions: [session] }
test('桌面课表和主课表的单双周、时间、地点一致', () => {
  const rows = agendaRows([math], '2026-09-07', DEFAULT_SCHEDULE)
  assert.equal(rows.length, 4)
  assert.deepEqual(rows[0], [new Date(2026, 8, 7, 8).getTime(), new Date(2026, 8, 7, 8, 45).getTime(), '高数', 'A301'])
  assert.equal(rows[1][0], lookup('2026-09-07T08:45').next.start.getTime())
})
test('重复导入不会重复提醒，同时段不同课程保留', () => {
  const rows = agendaRows([math, math, { ...math, name: '物理' }], '2026-09-07', DEFAULT_SCHEDULE)
  assert.equal(rows.length, 8)
  assert.equal(rows[0][0], rows[1][0])
})
test('周日作为周首、跨日和自定义作息', () => {
  const sunday = { ...math, sessions: [{ ...session, day: 7 }] }
  const rows = agendaRows([sunday], '2026-09-07', { ...DEFAULT_SCHEDULE, morningStart: '23:45' })
  assert.equal(rows[0][0], new Date(2026, 8, 6, 23, 45).getTime())
  assert.equal(rows[0][1], new Date(2026, 8, 7, 0, 30).getTime())
})
test('清空课表或无效节次返回空快照', () => {
  assert.deepEqual(agendaRows([], '2026-09-07', DEFAULT_SCHEDULE), [])
  assert.deepEqual(agendaRows([{ ...math, sessions: [{ ...session, start: 99 }] }], '2026-09-07', DEFAULT_SCHEDULE), [])
})

const { prepareCourseDay, courseFocusAt, weekCounts } = await import('../src/utils/schedule.ts')
test('同一份当日数据可跨上课、下课边界复用，次日课程按时间顺序选取', () => {
  const later = { ...session, day: 2, start: 2, end: 2 }
  const earlier = { ...session, day: 2 }
  const list = [{ ...math, sessions: [later, session, earlier] }]
  const slots = prepareCourseDay(list, '2026-09-07', [...periods, { start: '09:00', end: '09:45' }], '2026-09-07')
  assert.equal(courseFocusAt(slots, new Date(2026, 8, 7, 7)).next.session, session)
  assert.equal(courseFocusAt(slots, new Date(2026, 8, 7, 8)).live.session, session)
  const after = courseFocusAt(slots, new Date(2026, 8, 7, 8, 45))
  assert.equal(after.live, null)
  assert.equal(after.next.session, earlier)
  assert.deepEqual(weekCounts(list, 1, 2), [0, 1, 2, 0, 0, 0, 0, 0])
  assert.deepEqual(weekCounts(list, 2, 2), Array(8).fill(0))
})
test('未来课程查询保留原有的 21 天窗口', () => {
  const upcoming = date => prepareCourseDay([math], '2026-09-07', periods, date)
  assert.equal(upcoming('2026-08-17').length, 0)
  assert.equal(upcoming('2026-08-18').length, 1)
  assert.equal(upcoming('2026-11-30').length, 0)
})

test('功率和金额读数独立取最新值，保留零值和同时间的最后一条', async () => {
  const { latestReadings } = await import('../src/features/charge/metrics.ts')
  const data = [
    { time: '12:01', consume: '0', left_money: '-' },
    { time: '12:02', consume: '-', left_money: '' },
    { time: '12:00', consume: '5', left_money: '4' },
    { time: '12:00', left_money: 0 },
  ]
  const result = latestReadings(data)
  assert.equal(result.latestPoint, data[1])
  assert.equal(result.latestConsumePoint, data[0])
  assert.equal(result.latestLeftPoint, data[3])
  assert.deepEqual(latestReadings([]), { latestPoint: null, latestConsumePoint: null, latestLeftPoint: null })
})
