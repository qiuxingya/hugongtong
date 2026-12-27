export const choices = {
  status: ['water', 'elec', 'charge', 'laundry'],
  quick: ['charge', 'water', 'library', 'laundry', 'timetable'],
}
export type Group = keyof typeof choices
export type Layout = Record<Group, string[]>
export const defaults: Layout = { status: choices.status, quick: choices.quick.slice(0, 3) }
export const storageKey = 'hugongtong.home.layout.v1'

export function parseLayout(raw: string | null): Layout {
  try {
    const data = JSON.parse(raw ?? 'null')
    function group(key: Group) {
      const list = data?.[key]
      if (!Array.isArray(list)) return defaults[key]
      const valid = [...new Set(list.filter(id => choices[key].includes(id)))]
      if (list.length && !valid.length) return defaults[key]
      return valid.slice(0, key === 'quick' ? 3 : 4)
    }
    return { status: group('status'), quick: group('quick') }
  } catch {
    return defaults
  }
}

export function move(ids: string[], index: number, offset: number) {
  const target = index + offset
  if (!ids[index] || !ids[target]) return ids
  const copy = [...ids]
  copy[index] = ids[target]
  copy[target] = ids[index]
  return copy
}
