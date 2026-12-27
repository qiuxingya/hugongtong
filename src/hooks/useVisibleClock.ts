import { useCallback, useState } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'

/** 页面离焦或应用进入后台时清理任务，返回时重新启动。 */
export function useVisibleEffect(start: () => void | (() => void)) {
  useFocusEffect(useCallback(() => {
    let cleanup: void | (() => void)
    let running = false
    function sync(state: string | null | undefined) {
      const active = state === 'active' || state == null
      if (active === running) return
      running = active
      if (active) cleanup = start()
      else cleanup?.()
    }
    sync(AppState.currentState)
    const listener = AppState.addEventListener('change', sync)
    return () => {
      listener.remove()
      if (running) cleanup?.()
    }
  }, [start]))
}

export function useVisibleClock(interval = 60000, enabled = true) {
  const [now, setNow] = useState(() => new Date())
  useVisibleEffect(useCallback(() => {
    if (!enabled) return
    let timer: ReturnType<typeof setTimeout>
    function tick() {
      const time = new Date()
      setNow(time)
      timer = setTimeout(tick, interval - time.getTime() % interval)
    }
    tick()
    return () => clearTimeout(timer)
  }, [interval, enabled]))
  return now
}
