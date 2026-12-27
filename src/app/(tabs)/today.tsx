import { HomeEditor, useHomeLayout } from '../../features/home/HomeEditor'
import { serviceSummary, chargeLabel } from '../../utils/serviceStatus'
import { memo, useMemo, useState } from 'react'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  CalendarDays,
  ChevronRight,
  Droplet,
  LayoutGrid,
  Library,
  MapPin,
  Zap,
  WashingMachine,
} from 'lucide-react-native'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  GlassSurface,
  PaperLedger,
  PaperPageHeader,
  PaperSectionHeader,
} from '../../components/PaperUI'
import { PressableScale } from '../../components/PressableScale'
import { TabBlurTarget } from '../../components/TabBlurTarget'
import { TimetableBannerHost } from '../../components/TimetableBanner'
import { WeatherIcon } from '../../components/WeatherIcon'
import { WEATHER_TEXT } from '../../services/weather'
import { useApp } from '../../state/AppProvider'
import { useCharge } from '../../state/ChargeProvider'
import { useLaundry } from '../../state/LaundryProvider'
import { useTheme } from '../../state/ThemeProvider'
import { useUtility } from '../../state/UtilityProvider'
import {
  PAPER_BODY_FONT,
  PAPER_FONT,
  PAPER_LABEL_FONT,
  PAPER_SERIF_FONT,
  PAPER_SPACE,
  PAPER_TYPE,
} from '../../theme/paper'
import {
  isoDate,
  weekDates,
  weekdayCN,
  weekNumberFor,
} from '../../utils/date'
import {
  buildPeriodTimes,
  weekCounts,
  slotClock,
  countdownLabel,
  prepareCourseDay,
  courseFocusAt,
  type SessionSlot,
} from '../../utils/schedule'

import { useVisibleClock } from '../../hooks/useVisibleClock'

function Countdown({ target }: { target: Date }) {
  const now = useVisibleClock(1000)
  return <>{countdownLabel(target, now)}</>
}

const goLife = (segment: 'water' | 'laundry' | 'charge') => {
  router.push({ pathname: '/(tabs)/life', params: { segment } })
}

const LifeStatus = memo(function LifeStatus({ ids }: { ids: string[] }) {
  const { colors } = useTheme()
  const { card, elec, hbeu, life798, life798Wallet, cardError, cardLoading, elecError, elecLoading, life798Loading, life798Error } = useUtility()
  const { token, currentUse, binds, orderStatus } = useCharge()
  const { savedDevices, deviceStatuses } = useLaundry()
  // 798 控水扣的是一卡通：登录了一卡通就显示一卡通余额，否则退回 798 钱包
  const life798CardBalance = life798 && hbeu && card
  const hotWaterValue = life798
    ? life798CardBalance && card
      ? `¥${card.balance.toFixed(2)}`
      : life798Wallet
        ? `¥${life798Wallet.balance.toFixed(2)}`
        : null
    : card
      ? `¥${card.balance.toFixed(2)}`
      : null
  const hotWaterSub = life798
    ? life798CardBalance
      ? '一卡通余额'
      : '慧生活钱包'
    : '一卡通余额'
  const wallet = life798 && !life798CardBalance
  const water = serviceSummary(hotWaterValue, hotWaterSub,
    wallet ? life798Loading : cardLoading, wallet ? life798Error : cardError)
  const electricity = serviceSummary(elec ? elec.surplus.toFixed(1) + ' 度' : null,
    elec ? '已用 ' + elec.usedAmp.toFixed(1) + ' 度' : '查看宿舍电费', elecLoading, elecError)
  const chargingValue = chargeLabel(Boolean(token), orderStatus, currentUse.length)
  const chargingSub = token ? `${Object.keys(binds).length} 个常用设备` : '绑定后查看余额'
  const onlineLaundry = savedDevices.filter(
    (device) => deviceStatuses[device.id]?.tone === 'green' && !deviceStatuses[device.id].stale,
  ).length
  const incomplete = savedDevices.some(({ id }) => {
    const status = deviceStatuses[id]
    return !status || status.tone === 'grey' || status.stale
  })
  const laundryValue = !savedDevices.length ? '未绑定'
    : incomplete && !onlineLaundry ? '状态未知' : onlineLaundry + ' 台可用'
  const laundrySub = incomplete ? '部分状态未知' : savedDevices.length ? `共 ${savedDevices.length} 台设备` : 'U净 / 社慧通'

  const availableCells = [
    {
      key: 'water',
      label: '热水',
      value: water.value,
      sub: water.sub,
      icon: Droplet,
      onPress: () => goLife('water'),
    },
    {
      key: 'elec',
      label: '电量',
      value: electricity.value,
      sub: electricity.sub,
      icon: Zap,
      onPress: () => goLife('water'),
    },
    {
      key: 'charge',
      label: '充电',
      value: chargingValue,
      sub: chargingSub,
      icon: Zap,
      onPress: () => goLife('charge'),
    },
    {
      key: 'laundry',
      label: '洗衣',
      value: laundryValue,
      sub: laundrySub,
      icon: WashingMachine,
      onPress: () => goLife('laundry'),
    },
  ]

  const statusCells = ids.flatMap(id => availableCells.filter(cell => cell.key === id))
  return (
    <>
      {statusCells.length > 0 && <PaperSectionHeader
        title="生活状态"
        note="全部  →"
        onPress={() => goLife('water')}
      />}
      {statusCells.length > 0 && <PaperLedger>
        <View style={styles.statusGrid}>
          {statusCells.map((item, index) => {
            const Icon = item.icon
            return (
              <PressableScale
                key={item.key}
                scaleTo={0.975}
                onPress={item.onPress}
                style={[
                  styles.statusCell,
                  index % 2 === 0 && index === statusCells.length - 1 && { width: '100%' },
                  index % 2 === 0 && index < statusCells.length - 1 && {
                    borderRightWidth: StyleSheet.hairlineWidth,
                    borderRightColor: colors.line,
                  },
                  index < 2 && statusCells.length > 2 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.line,
                  },
                ]}
              >
                <View style={styles.statusLabelRow}>
                  <Icon size={15} color={colors.indigo} />
                  <Text style={[styles.statusLabel, { color: colors.muted }]}>{item.label}</Text>
                </View>
                <Text style={[styles.statusValue, { color: colors.text }]} numberOfLines={1}>
                  {item.value}
                </Text>
                <Text style={[styles.statusSub, { color: colors.muted }]} numberOfLines={1}>
                  {item.sub}
                </Text>
              </PressableScale>
            )
          })}
        </View>
      </PaperLedger>}

    </>
  )
})

function TodayScreenBody() {
  const { colors, mode } = useTheme()
  const insets = useSafeAreaInsets()
  const { student, courses, schedule, semesterStart, weather } = useApp()
  const now = useVisibleClock()
  const periods = useMemo(() => buildPeriodTimes(schedule), [schedule])
  const week = weekNumberFor(now, semesterStart, schedule.weekStart)
  const dates = useMemo(
    () => weekDates(week, semesterStart, schedule.weekStart),
    [schedule.weekStart, semesterStart, week],
  )
  const todayIso = isoDate(now)
  const daySlots = useMemo(
    () => prepareCourseDay(courses, semesterStart, periods, todayIso, schedule.weekStart),
    [courses, semesterStart, periods, todayIso, schedule.weekStart],
  )
  const counts = useMemo(() => weekCounts(courses, week, periods.length), [courses, week, periods.length])
  const { live, next } = courseFocusAt(daySlots, now)
  const slot: SessionSlot | null = live ?? next
  const target = live?.end ?? next?.start
  const todayDay = ((now.getDay() + 6) % 7) + 1
  const classCount = counts[todayDay]

  const openTimetable = () => router.push('/timetable')

  const { layout, setLayout, ready } = useHomeLayout()
  const [editing, setEditing] = useState(false)
  const shortcuts = [
    { key: 'laundry', label: '洗衣', icon: WashingMachine, onPress: () => goLife('laundry') },
    { key: 'timetable', label: '课表', icon: CalendarDays, onPress: openTimetable },
    { key: 'charge', label: '充电', icon: Zap, onPress: () => goLife('charge') },
    { key: 'water', label: '热水', icon: Droplet, onPress: () => goLife('water') },
    { key: 'library', label: '图书馆', icon: Library, onPress: () => router.push('/(tabs)/services') },
  ]
  const quickActions = [
    ...layout.quick.flatMap(id => shortcuts.filter(item => item.key === id)),
    { label: '全部服务', icon: LayoutGrid, onPress: () => router.push('/(tabs)/services') },
  ]

  const greeting =
    now.getHours() < 11 ? '上午好' : now.getHours() < 18 ? '下午好' : '晚上好'
  const displayName = student?.name?.trim() || '同学'
  const currentWeather = weather.current
  const ticketKicker = live ? '正在上课' : next ? '下一节课' : '今日课程'

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 8) + 96 }}
      >
        <View style={[styles.content, { paddingTop: insets.top + 4 }]}>
          <PaperPageHeader
            micro={`${now.getMonth() + 1}.${now.getDate()} · ${week < 1 ? '未开学' : '第 ' + week + ' 周'}`}
            title={`${greeting}，${displayName}`}
            subtitle={
              classCount > 0
                ? `今天 ${classCount} 节课${slot && !live ? `，下一节 ${slotClock(slot.start, now)}` : ''}`
                : '今天没有课程'
            }
            right={
              currentWeather ? (
                <GlassSurface
                  style={styles.weatherPill}
                  contentStyle={styles.weatherPillContent}
                  blur={false}
                >
                  <WeatherIcon kind={currentWeather.kind} size={18} color={colors.amber} />
                  <View style={styles.weatherCopy}>
                    <Text style={[styles.weatherTemp, { color: colors.text }]}>
                      {Math.round(currentWeather.temp)}°
                    </Text>
                    <Text style={[styles.weatherDesc, { color: colors.muted }]}>
                      {WEATHER_TEXT[currentWeather.kind]}
                    </Text>
                  </View>
                </GlassSurface>
              ) : undefined
            }
          />

          <TimetableBannerHost style={styles.noticeStrip} />

          <PressableScale
            scaleTo={0.985}
            onPress={openTimetable}
            accessibilityRole="button"
            accessibilityLabel="打开课表"
            style={styles.classCardTouch}
          >
            <GlassSurface
              blur
              intensity={30}
              style={styles.classCard}
              contentStyle={styles.classCardContent}
            >
              <View style={styles.ticketTop}>
                <View style={styles.ticketKickerRow}>
                  <CalendarDays size={13} color={colors.amber} />
                  <Text style={[styles.ticketKicker, { color: colors.muted }]}>
                    {ticketKicker}
                  </Text>
                </View>
                {slot ? (
                  <Text style={[styles.ticketPeriod, { color: colors.muted }]}>
                    {slot.session.end - slot.session.start + 1} 节 · {slotClock(slot.start, now)}
                  </Text>
                ) : null}
              </View>

              {slot ? (
                <>
                  <Text style={[styles.ticketCourse, { color: colors.text }]} numberOfLines={2}>
                    {slot.course.name}
                  </Text>
                  <View style={styles.ticketPlaceRow}>
                    <MapPin size={13} color={colors.muted} />
                    <Text style={[styles.ticketPlace, { color: colors.muted }]} numberOfLines={1}>
                      {slot.course.location || '地点待定'}
                      {slot.course.teacher ? ` · ${slot.course.teacher}` : ''}
                    </Text>
                  </View>
                  <View style={[styles.ticketBottom, { borderTopColor: colors.line }]}>
                    <Text style={[styles.ticketCount, { color: colors.muted }]}>
                      {live ? '距下课还有 ' : '还有 '}
                      <Text style={[styles.ticketCountStrong, { color: colors.text }]}>
                        {target && (target.getTime() - now.getTime() > 3600000
                          ? countdownLabel(target, now)
                          : <Countdown target={target} />)}
                      </Text>
                    </Text>
                    <View style={[styles.ticketLink, { borderColor: colors.line }]}>
                      <Text style={[styles.ticketLinkText, { color: colors.indigo }]}>查看课表</Text>
                      <ChevronRight size={13} color={colors.indigo} />
                    </View>
                  </View>
                </>
              ) : (
                <View style={styles.emptyClassRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.emptyClassTitle, { color: colors.text }]}>{classCount ? '今日课程已结束' : '今日无课'}</Text>
                    <Text style={[styles.emptyClassSub, { color: colors.muted }]}>
                      点击查看本周完整安排
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.emptyClassLink,
                      { borderColor: colors.line, backgroundColor: colors.surfaceAlt },
                    ]}
                  >
                    <Text style={[styles.ticketLinkText, { color: colors.indigo }]}>查看课表</Text>
                    <ChevronRight size={14} color={colors.indigo} />
                  </View>
                </View>
              )}
            </GlassSurface>
          </PressableScale>

          <View style={styles.weekStrip}>
            {dates.map((date) => {
              const current = isoDate(date) === todayIso
              const hasClass = counts[((date.getDay() + 6) % 7) + 1] > 0
              return (
                <PressableScale
                  key={date.toISOString()}
                  scaleTo={0.92}
                  onPress={openTimetable}
                  style={styles.weekItem}
                >
                  <Text
                    style={[
                      styles.weekLabel,
                      { color: current ? colors.indigo : colors.muted },
                      current && styles.weekLabelCurrent,
                    ]}
                  >
                    {weekdayCN(date).replace('周', '')}
                  </Text>
                  <View
                    style={[
                      styles.weekDate,
                      current
                        ? { backgroundColor: colors.indigo }
                        : { backgroundColor: 'transparent' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.weekDateText,
                        { color: current ? colors.onAccent : colors.text },
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.weekDot,
                      hasClass && !current ? { backgroundColor: colors.amber } : null,
                    ]}
                  />
                </PressableScale>
              )
            })}
          </View>

          {layout.status.length > 0 && <LifeStatus ids={layout.status} />}

          <PaperSectionHeader title="快捷操作" note="编辑首页" style={{ minHeight: 44 }}
            onPress={ready ? () => setEditing(true) : undefined} />
          <View style={styles.quickRow}>
            {quickActions.map((item) => {
              const Icon = item.icon
              return (
                <PressableScale
                  key={item.label}
                  onPress={item.onPress}
                  scaleTo={0.92}
                  style={styles.quickItem}
                >
                  <View
                    style={[
                      styles.quickIcon,
                      { borderColor: colors.line, backgroundColor: colors.surface },
                    ]}
                  >
                    <Icon size={18} color={colors.indigo} strokeWidth={2} />
                  </View>
                  <Text style={[styles.quickLabel, { color: colors.text }]}>{item.label}</Text>
                </PressableScale>
              )
            })}
          </View>
        </View>
      </ScrollView>
      {editing && <HomeEditor layout={layout} onClose={() => setEditing(false)}
        onSave={next => { setLayout(next); setEditing(false) }} />}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: PAPER_SPACE.lg },
  weatherPill: { marginTop: 2, borderRadius: 20 },
  weatherPillContent: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 72,
  },
  weatherCopy: { alignItems: 'flex-end' },
  weatherTemp: {
    fontFamily: PAPER_FONT.numeric,
    fontSize: 20,
    lineHeight: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  weatherDesc: {
    marginTop: 1,
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 10,
    fontWeight: '600',
  },
  noticeStrip: { marginTop: 12, marginHorizontal: 0, marginBottom: 0 },
  classCardTouch: { marginTop: 14 },
  classCard: { borderRadius: 24 },
  classCardContent: { padding: 16 },
  ticketTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  ticketKickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ticketKicker: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: PAPER_TYPE.caption,
    fontWeight: '700',
    letterSpacing: 0.45,
  },
  ticketPeriod: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: PAPER_TYPE.caption,
    fontWeight: '600',
  },
  ticketCourse: {
    marginTop: 8,
    fontFamily: PAPER_SERIF_FONT,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
  },
  ticketPlaceRow: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 5 },
  ticketPlace: {
    flex: 1,
    fontFamily: PAPER_BODY_FONT,
    fontSize: PAPER_TYPE.label,
    fontWeight: '500',
  },
  ticketBottom: {
    marginTop: 13,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  ticketCount: { flex: 1, fontFamily: PAPER_BODY_FONT, fontSize: 12, fontWeight: '500' },
  ticketCountStrong: {
    fontFamily: PAPER_SERIF_FONT,
    fontSize: 17,
    fontWeight: '700',
  },
  ticketLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ticketLinkText: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 11,
    fontWeight: '700',
  },
  emptyClassRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emptyClassTitle: {
    fontFamily: PAPER_SERIF_FONT,
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '700',
  },
  emptyClassSub: {
    marginTop: 5,
    fontFamily: PAPER_BODY_FONT,
    fontSize: 12,
    lineHeight: 17,
  },
  emptyClassLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  weekStrip: { marginTop: 12, flexDirection: 'row' },
  weekItem: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 2 },
  weekLabel: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 11,
    fontWeight: '600',
  },
  weekLabelCurrent: { fontWeight: '700' },
  weekDate: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekDateText: {
    fontFamily: PAPER_FONT.numeric,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  weekDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'transparent' },
  statusGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  statusCell: { width: '50%', minHeight: 70, paddingHorizontal: 12, paddingVertical: 10 },
  statusLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusLabel: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 11.5,
    fontWeight: '600',
  },
  statusValue: {
    marginTop: 4,
    fontFamily: PAPER_FONT.numeric,
    fontSize: 16.5,
    lineHeight: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statusSub: {
    marginTop: 3,
    fontFamily: PAPER_BODY_FONT,
    fontSize: 10.5,
    lineHeight: 14,
  },
  quickRow: { flexDirection: 'row', gap: 6 },
  quickItem: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 2 },
  quickIcon: {
    width: 45,
    height: 45,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
})

export default function TodayScreen() {
  return (
    <TabBlurTarget name="today">
      <TodayScreenBody />
    </TabBlurTarget>
  )
}
