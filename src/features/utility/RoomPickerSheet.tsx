import { useStyles } from './styles'
import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, RefreshCw } from 'lucide-react-native'
import { ActivityIndicator, Text, View } from 'react-native'
import { appAlert } from '../../components/AppDialog'
import { PressableScale } from '../../components/PressableScale'
import { Sheet } from '../../components/ui'
import { useTheme } from '../../state/ThemeProvider'
import { useUtility } from '../../state/UtilityProvider'
import * as H from '../../services/hbeu'
import * as EM from '../../utils/elecMeters'
import { friendlyError } from '../../utils/errors'

function RoomPickerSheet({
  visible,
  onClose,
  mode = 'replace',
}: {
  visible: boolean
  onClose: () => void
  mode?: 'replace' | 'add'
}) {
  const { hbeu, room, setRoom, refreshElec, addElecMeter, elecMeters } = useUtility()
  const { colors } = useTheme()
  const styles = useStyles()
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [areas, setAreas] = useState<H.ChargeOption[]>([])
  const [buildings, setBuildings] = useState<H.ChargeOption[]>([])
  const [rooms, setRooms] = useState<H.ChargeOption[]>([])
  const [zonePick, setZonePick] = useState<H.ChargeOption | null>(null)
  const [buildingPick, setBuildingPick] = useState<H.ChargeOption | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadStep = useCallback(
    async (
      target: 0 | 1 | 2,
      zone?: H.ChargeOption | null,
      building?: H.ChargeOption | null,
    ) => {
      if (!hbeu) return
      setLoading(true)
      setError(null)
      try {
        if (target === 0) {
          const list = await H.fetchChargeAreas(hbeu)
          setAreas(list)
        } else if (target === 1 && zone) {
          const list = await H.fetchChargeBuildings(hbeu, zone.value)
          setBuildings(list)
        } else if (target === 2 && zone && building) {
          const list = await H.fetchChargeRooms(hbeu, zone.value, building.value)
          setRooms(list)
        }
        setStep(target)
      } catch (err) {
        setError(friendlyError(err, '房间列表获取失败，请稍后重试。'))
      } finally {
        setLoading(false)
      }
    },
    [hbeu],
  )

  useEffect(() => {
    if (!visible || !hbeu) return undefined
    const timer = setTimeout(() => {
      setZonePick(null)
      setBuildingPick(null)
      void loadStep(0)
    }, 0)
    return () => clearTimeout(timer)
  }, [visible, hbeu, loadStep])

  const chooseZone = (item: H.ChargeOption) => {
    setZonePick(item)
    setBuildingPick(null)
    void loadStep(1, item)
  }

  const chooseBuilding = (item: H.ChargeOption) => {
    setBuildingPick(item)
    void loadStep(2, zonePick, item)
  }

  const chooseRoom = async (item: H.ChargeOption) => {
    if (!zonePick || !buildingPick) return
    const nextRoom = {
      xiaoqu: zonePick.value,
      xiaoquName: zonePick.label,
      loudong: buildingPick.value,
      loudongName: buildingPick.label,
      room: item.value,
      roomName: item.label,
    }
    if (mode === 'add') {
      const status = await addElecMeter(nextRoom)
      if (status === 'limit') {
        appAlert(
          '电表数量已达上限',
          `最多同时保存 ${EM.MAX_ELEC_METERS} 块电表，请先长按删除一块再添加。`,
        )
        return
      }
      if (status === 'invalid') {
        setError('房间信息不完整，请重新选择。')
        return
      }
    } else {
      await setRoom(nextRoom)
    }
    onClose()
  }

  const currentList = step === 0 ? areas : step === 1 ? buildings : rooms
  const stepTitle = step === 0 ? '选择校区' : step === 1 ? '选择楼栋' : '选择房间'

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={
        mode === 'add'
          ? elecMeters.length === 0
            ? '选择电费房间'
            : '添加电表房间'
          : room.room
            ? '切换电费房间'
            : '选择电费房间'
      }
      subtitle={
        mode === 'add'
          ? elecMeters.length === 0
            ? '请选择校区、楼栋和房间'
            : '选择第二块电表（如空调表 / 照明表）所在的房间'
          : room.room
            ? `当前：${room.loudongName} ${room.roomName}`
            : '请选择校区、楼栋和房间'
      }
    >
      <View style={styles.roomStepRow}>
        <Text style={styles.roomStepTitle}>
          {stepTitle}
          {step === 1 && zonePick ? ` · ${zonePick.label}` : ''}
          {step === 2 && buildingPick ? ` · ${buildingPick.label}` : ''}
        </Text>
        {step > 0 ? (
          <PressableScale
            onPress={() => {
              setZonePick(null)
              setBuildingPick(null)
              void loadStep(0)
            }}
            style={styles.roomBack}
          >
            <ChevronLeft size={14} color={colors.indigo} />
            <Text style={styles.roomBackText}>重选</Text>
          </PressableScale>
        ) : null}
      </View>
      {error ? <Text style={styles.smallError}>{error}</Text> : null}
      {loading ? (
        <View style={styles.roomLoading}>
          <ActivityIndicator size="small" color={colors.indigo} />
          <Text style={styles.loadingText}>正在读取房间列表…</Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 }}>
          {currentList.map((item) => (
            <PressableScale
              key={item.value}
              onPress={() =>
                step === 0
                  ? chooseZone(item)
                  : step === 1
                    ? chooseBuilding(item)
                    : void chooseRoom(item)
              }
              style={styles.roomOption}
            >
              <Text style={styles.roomOptionText}>{item.label}</Text>
            </PressableScale>
          ))}
          {!currentList.length && !loading ? (
            <Text style={styles.emptyText}>没有可选项</Text>
          ) : null}
        </View>
      )}
      <PressableScale
        onPress={() => {
          void refreshElec()
          onClose()
        }}
        style={styles.roomCurrentBtn}
      >
        <RefreshCw size={14} color={colors.indigo} />
        <Text style={styles.roomCurrentText}>使用当前房间并刷新</Text>
      </PressableScale>
    </Sheet>
  )
}

export { RoomPickerSheet }
