import { requireOptionalNativeModule } from 'expo'
import { Platform } from 'react-native'
import type { Course, ScheduleSettings } from '../types'
import { agendaRows } from '../utils/schedule'

interface Agenda {
  status(): Promise<{ minutes: number; allowed: boolean }>
  configure(minutes: number): Promise<void>
  sync(rows: string): Promise<void>
  pin(): Promise<boolean>
  preview(): Promise<void>
}

export const agenda = Platform.OS === 'android'
  ? requireOptionalNativeModule<Agenda>('CampusAgenda') : null

export async function syncAgenda(courses: Course[], start: string, schedule: ScheduleSettings) {
  if (agenda) await agenda.sync(JSON.stringify(agendaRows(courses, start, schedule)))
}
