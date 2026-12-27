export function serviceSummary(
  value: string | null,
  detail: string,
  loading: boolean,
  error: string | null,
) {
  if (loading) return { value: value ?? '查询中', sub: value ? '更新中' : detail }
  if (error) return { value: value ?? '查询失败', sub: value ? '更新失败 · 上次数据' : '点击查看详情' }
  return { value: value ?? '未查询', sub: detail }
}

export function chargeLabel(loggedIn: boolean, status: string, count: number) {
  if (!loggedIn) return '未登录'
  if (status === 'error') return '查询失败'
  if (status !== 'ready') return status === 'loading' ? '查询中' : '未查询'
  return count ? '充电中' : '空闲'
}
