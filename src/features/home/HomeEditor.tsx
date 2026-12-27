import AsyncStorage from '@react-native-async-storage/async-storage'
import { ChevronDown, ChevronUp } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import { Sheet } from '../../components/ui'
import { useTheme } from '../../state/ThemeProvider'
import { choices, defaults, move, parseLayout, storageKey, type Group, type Layout } from './layout'

const labels: Record<string, string> = {
  water: '热水', elec: '电量', charge: '充电', laundry: '洗衣', library: '图书馆', timetable: '课表',
}

export function useHomeLayout() {
  const [layout, setLayout] = useState(defaults)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let mounted = true
    AsyncStorage.getItem(storageKey).then(raw => {
      if (mounted) setLayout(parseLayout(raw))
    }).catch(() => {
      // 读取失败时保留默认布局，只有用户主动保存才覆盖本机设置。
    }).finally(() => {
      if (mounted) setReady(true)
    })
    return () => { mounted = false }
  }, [])
  return { layout, setLayout, ready }
}

export function HomeEditor({ layout, onSave, onClose }: {
  layout: Layout
  onSave: (next: Layout) => void
  onClose: () => void
}) {
  const { colors } = useTheme()
  const [draft, setDraft] = useState(layout)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const busy = useRef(false)
  async function save() {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(draft))
      onSave(draft)
    } catch {
      busy.current = false
      setSaving(false)
      setError(true)
    }
  }
  function section(group: Group) {
    const ids = draft[group]
    const quick = group === 'quick'
    const update = (next: string[]) => setDraft({ ...draft, [group]: next })
    return (
      <View>
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
          {quick ? '快捷操作' : '生活状态'} · {ids.length}/{quick ? 3 : 4}
        </Text>
        {quick && <Text style={{ color: colors.muted }}>最多选三项，另保留“全部服务”。先关闭一项即可替换。</Text>}
        {[...ids, ...choices[group].filter(id => !ids.includes(id))].map(id => {
          const index = ids.indexOf(id)
          const shown = index >= 0
          const label = labels[id]
          return (
            <View key={id} style={[styles.row, { borderColor: colors.line }]}>
              <Text style={{ flex: 1, color: shown ? colors.text : colors.muted }}>{label}</Text>
              {shown && [-1, 1].map(offset => {
                const Icon = offset < 0 ? ChevronUp : ChevronDown
                const disabled = saving || !ids[index + offset]
                return (
                  <Pressable key={offset} disabled={disabled} accessibilityRole="button"
                    accessibilityLabel={(offset < 0 ? '上移' : '下移') + label + '，当前第' + (index + 1) + '项'}
                    accessibilityState={{ disabled }} style={styles.arrow}
                    onPress={() => update(move(ids, index, offset))}>
                    <Icon size={20} color={disabled ? colors.line : colors.indigo} />
                  </Pressable>
                )
              })}
              <Switch accessibilityLabel={'显示' + label} value={shown}
                disabled={saving || (quick && !shown && ids.length >= 3)}
                onValueChange={enabled => update(enabled ? [...ids, id] : ids.filter(item => item !== id))} />
            </View>
          )
        })}
      </View>
    )
  }
  return (
    <Sheet visible title="编辑首页" subtitle="用上下箭头调整顺序，设置仅保存在本机。"
      onClose={() => { if (!busy.current) onClose() }}>
      {section('status')}
      {section('quick')}
      {error && <Text accessibilityRole="alert" style={{ color: colors.text }}>保存失败，请重试。原布局已保留。</Text>}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={saving} style={styles.action} onPress={() => setDraft(defaults)}>
          <Text style={{ color: colors.muted }}>恢复默认</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={saving} style={[styles.action, { backgroundColor: colors.indigo }]} onPress={save}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>{saving ? '保存中…' : '保存布局'}</Text>
        </Pressable>
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  heading: { marginTop: 16, marginBottom: 8, fontWeight: '700', fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 50, borderBottomWidth: StyleSheet.hairlineWidth },
  arrow: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', marginTop: 20, gap: 12 },
  action: { flex: 1, minHeight: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
})
