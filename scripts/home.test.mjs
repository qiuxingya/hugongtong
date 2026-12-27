import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaults, move, parseLayout } from '../src/features/home/layout.ts'

test('首次使用和损坏的设置回退到原首页', () => {
  for (const raw of [null, 'broken', '{}', '{"quick":["unknown"]}']) {
    assert.deepEqual(parseLayout(raw), defaults)
  }
  assert.deepEqual(defaults.quick, ['charge', 'water', 'library'])
})
test('保存再读取保留用户排序和全隐藏状态', () => {
  for (const layout of [{ status: [], quick: [] }, { status: ['elec'], quick: ['timetable', 'laundry'] }]) {
    assert.deepEqual(parseLayout(JSON.stringify(layout)), layout)
  }
})
test('过滤重复及失效项目并限制快捷操作数量', () => {
  const quick = ['water', 'water', 'bad', 'charge', 'library', 'laundry']
  assert.deepEqual(parseLayout(JSON.stringify({ quick })).quick, ['water', 'charge', 'library'])
})
test('排序不会越界或修改原数组', () => {
  const ids = ['water', 'charge']
  assert.deepEqual(move(ids, 0, 1), ['charge', 'water'])
  assert.deepEqual(move(ids, 1, -1), ['charge', 'water'])
  assert.equal(move(ids, 0, -1), ids)
  assert.equal(move(ids, 1, 1), ids)
  assert.deepEqual(ids, ['water', 'charge'])
})
