import { useEffect, useState } from 'react'
import { AppState, Linking, PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { agenda, syncAgenda } from '../services/agenda'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import { Sheet } from './ui'
import { AnimatedSwitch } from './AnimatedSwitch'

async function canNotify() {
  if (Number(Platform.Version) < 33) return true
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
  return await PermissionsAndroid.check(permission) ||
    await PermissionsAndroid.request(permission) === PermissionsAndroid.RESULTS.GRANTED
}

export function AgendaSettings({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme()
  const { courses, semesterStart, schedule, hydrated } = useApp()
  const [minutes, setMinutes] = useState<number | null>(null)
  const [allowed, setAllowed] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    let mounted = true
    function refresh() {
      void agenda?.status().then(status => {
        if (!mounted) return
        setAllowed(status.allowed)
        setMinutes(status.minutes)
      }).catch(() => setMessage('读取提醒设置失败，请重新打开面板。'))
    }
    refresh()
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh()
    })
    return () => { mounted = false; listener.remove() }
  }, [])

  const disabled = busy || !hydrated || minutes === null
  async function run(action: 'pin' | 'test' | 'sync' | number) {
    if (!agenda || disabled) return
    setBusy(true)
    setMessage('')
    try {
      if (action === 0) {
        await agenda.configure(0)
        setMinutes(0)
        setMessage('已取消上课提醒。')
        return
      }
      if (action === 'pin' || action === 'sync') {
        await syncAgenda(courses, semesterStart, schedule)
        if (action === 'sync') setMessage('本机课表已更新。')
        else setMessage(await agenda.pin() ? '请在桌面确认添加。' : '请长按桌面空白处，在小组件中找到湖工通。')
        return
      }
      if (!await canNotify() || !(await agenda.status()).allowed) {
        setAllowed(false)
        setMessage('请在系统设置中允许湖工通发送通知，再重试。')
        return
      }
      setAllowed(true)
      if (action === 'test') {
        await agenda.preview()
        setMessage('已发送测试通知，请查看通知栏。')
      } else {
        await syncAgenda(courses, semesterStart, schedule)
        await agenda.configure(action)
        setMinutes(action)
        setMessage('已设置为提前 ' + action + ' 分钟提醒。')
      }
    } catch {
      setMessage('操作未完成，请检查系统权限后重试。')
    } finally {
      setBusy(false)
    }
  }
  function button(label: string, onPress: () => void, selected = false) {
    return (
      <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected, disabled }}
        disabled={disabled} onPress={onPress}
        style={[styles.button, { backgroundColor: selected ? colors.indigoSoft : colors.surface,
          borderColor: selected ? colors.indigo : colors.line }]}>
        <Text style={{ color: selected ? colors.indigo : colors.text, fontWeight: '600' }}>{label}</Text>
      </Pressable>
    )
  }
  const heading = [styles.heading, { color: colors.text }]
  const hint = [styles.hint, { color: colors.muted }]
  return (
    <Sheet visible onClose={onClose} title="桌面课表与上课提醒">
      <Text style={heading}>桌面课表</Text>
      <Text style={hint}>{courses.length ? '显示当前或下一节课的时间和地点，点击可打开课表。' : '当前暂无课程，导入课表后将自动更新。'}
        也可以长按桌面空白处，在小组件中选择湖工通。</Text>
      <View style={styles.row}>
        {button('添加到桌面', () => void run('pin'))}
        {button('刷新课表快照', () => void run('sync'))}
      </View>
      <View style={[styles.row, { marginTop: 20 }]}>
        <Text style={[heading, { flex: 1 }]}>上课提醒</Text>
        <AnimatedSwitch accessibilityLabel="上课提醒" value={Boolean(minutes)} disabled={disabled}
          onValueChange={on => void run(on ? 10 : 0)} />
      </View>
      <Text style={hint}>仅按本机课表发送系统通知。省电模式可能延迟提醒，过了上课时间不再补发。</Text>
      {!!minutes && (
        <View style={styles.row}>
          {[5, 10, 15, 30].map(n => button(n + ' 分钟', () => void run(n), n === minutes))}
        </View>
      )}
      <View style={styles.row}>
        {button('测试通知', () => void run('test'))}
        {button('系统设置', () => void Linking.openSettings().catch(() => setMessage('请手动打开系统设置。')))}
      </View>
      {!allowed && <Text style={hint}>系统通知权限未开启，请检查应用和“上课提醒”通知类别。</Text>}
      {!!message && <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.indigo }]}>{message}</Text>}
    </Sheet>
  )
}

const styles = StyleSheet.create({
  heading: { fontSize: 17, fontWeight: '700' },
  hint: { marginVertical: 10, fontSize: 14, lineHeight: 22 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginVertical: 5 },
  button: { flexGrow: 1, minHeight: 46, borderRadius: 14, borderWidth: 1, paddingHorizontal: 10,
    alignItems: 'center', justifyContent: 'center' },
})
