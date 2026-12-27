package expo.modules.agenda

import android.app.*
import android.appwidget.*
import android.content.*
import android.net.Uri
import android.os.Build
import android.widget.RemoteViews
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class AgendaModule : Module() {
  private fun context() = requireNotNull(appContext.reactContext).applicationContext
  override fun definition() = ModuleDefinition {
    Name("CampusAgenda")
    AsyncFunction("sync") { rows: String -> Agenda.sync(context(), rows) }
    AsyncFunction("configure") { minutes: Int -> Agenda.configure(context(), minutes) }
    AsyncFunction("status") { Agenda.status(context()) }
    AsyncFunction("pin") {
      val c = context()
      val manager = AppWidgetManager.getInstance(c)
      Build.VERSION.SDK_INT >= 26 && manager.isRequestPinAppWidgetSupported &&
        manager.requestPinAppWidget(ComponentName(c, CourseWidget::class.java), null, null)
    }
    AsyncFunction("preview") { Agenda.preview(context()) }
  }
}

class CourseWidget : AppWidgetProvider() {
  override fun onUpdate(c: Context, manager: AppWidgetManager, ids: IntArray) = Agenda.refresh(c)
  override fun onDisabled(c: Context) = Agenda.refresh(c)
}

class AgendaReceiver : BroadcastReceiver() {
  override fun onReceive(c: Context, intent: Intent) = Agenda.refresh(c)
}

private object Agenda {
  private const val CHANNEL = "hgt_courses_v1"
  private const val ID = 47219
  private fun prefs(c: Context) = c.getSharedPreferences("agenda_v1", Context.MODE_PRIVATE)
  private fun notifications(c: Context) = c.getSystemService(NotificationManager::class.java)
  private fun allowed(c: Context): Boolean {
    val nm = notifications(c)
    return nm.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 26 ||
      nm.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE)
  }

  fun status(c: Context) = mapOf("minutes" to prefs(c).getInt("minutes", 0), "allowed" to allowed(c))

  @Synchronized fun configure(c: Context, minutes: Int) {
    require(minutes in listOf(0, 5, 10, 15, 30))
    if (minutes > 0) {
      channel(c)
      check(allowed(c))
    }
    prefs(c).edit().putInt("minutes", minutes).apply()
    notifications(c).cancel(ID)
    refresh(c)
  }

  @Synchronized fun sync(c: Context, rows: String) {
    val p = prefs(c)
    if (rows != p.getString("rows", null)) {
      JSONArray(rows)
      p.edit().putString("rows", rows).apply()
      notifications(c).cancel(ID)
    }
    refresh(c)
  }

  private fun open(c: Context): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("hugongtong:///timetable"))
      .setPackage(c.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    return PendingIntent.getActivity(c, ID, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  private fun channel(c: Context) {
    if (Build.VERSION.SDK_INT >= 26) {
      notifications(c).createNotificationChannel(NotificationChannel(CHANNEL, "上课提醒", NotificationManager.IMPORTANCE_HIGH))
    }
  }

  @Suppress("DEPRECATION")
  private fun post(c: Context, title: String, body: String, duration: Long, id: Int) {
    channel(c)
    check(allowed(c))
    val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, CHANNEL).setTimeoutAfter(duration)
      else Notification.Builder(c).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_SOUND)
    notifications(c).notify(id, b.setSmallIcon(R.drawable.hgt_book).setContentTitle(title)
      .setContentText(body).setStyle(Notification.BigTextStyle().bigText(body))
      .setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).setContentIntent(open(c)).build())
  }

  fun preview(c: Context) = post(c, "湖工通 · 测试提醒", "通知已开启，点击查看课表。", 60000L, ID + 1)

  // 桌面刷新不唤醒设备，提醒独立调度，避免桌面刷新延迟影响下一次提醒。重启、改时间、课表变化均从当前快照重新计算。
  @Synchronized fun refresh(c: Context) {
    val p = prefs(c)
    val manager = AppWidgetManager.getInstance(c)
    val widget = ComponentName(c, CourseWidget::class.java)
    val visible = manager.getAppWidgetIds(widget).isNotEmpty()
    val lead = p.getInt("minutes", 0) * 60000L
    val alarm = c.getSystemService(AlarmManager::class.java)
    val tick = PendingIntent.getBroadcast(c, ID, Intent(c, AgendaReceiver::class.java), PendingIntent.FLAG_IMMUTABLE)
    val redraw = PendingIntent.getBroadcast(c, ID + 2, Intent(c, AgendaReceiver::class.java), PendingIntent.FLAG_IMMUTABLE)
    if (!visible && lead == 0L) {
      alarm.cancel(redraw)
      alarm.cancel(tick)
      return
    }
    val now = System.currentTimeMillis()
    val rows = runCatching { JSONArray(p.getString("rows", "[]")) }.getOrElse { JSONArray() }
    val day = SimpleDateFormat("yyyyMMdd", Locale.CHINA)
    val clock = SimpleDateFormat("HH:mm", Locale.CHINA)
    val today = day.format(Date(now))
    var next = Long.MAX_VALUE
    var redrawAt = Long.MAX_VALUE
    var first: JSONArray? = null
    var count = 0
    val due = mutableListOf<String>()
    var dueAt = 0L
    val last = p.getLong("posted", 0L)
    for (i in 0 until rows.length()) {
      val row = rows.optJSONArray(i) ?: continue
      val start = row.optLong(0)
      val end = row.optLong(1)
      if (end <= now) continue
      if (visible) {
        if (first == null) first = row
        if (day.format(Date(start)) == today) count++
        redrawAt = minOf(redrawAt, if (start > now) start else end)
      }
      if (lead > 0 && start > now && start > last) {
        if (start - lead > now) next = minOf(next, start - lead)
        else if (dueAt == 0L || dueAt == start) {
          dueAt = start
          due.add(row.optString(2) + "  " + row.optString(3))
        } else next = minOf(next, dueAt)
      }
    }
    if (due.isNotEmpty() && allowed(c)) {
      runCatching {
        post(c, clock.format(Date(dueAt)) + " 上课", due.joinToString(" · "), dueAt - now, ID)
        p.edit().putLong("posted", dueAt).apply()
      }
    }
    if (next == Long.MAX_VALUE) alarm.cancel(tick)
    else if (Build.VERSION.SDK_INT < 31 || alarm.canScheduleExactAlarms()) {
      try {
        alarm.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, tick)
      } catch (_: SecurityException) {
        alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, tick)
      }
    } else alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, tick)
    if (redrawAt == Long.MAX_VALUE) alarm.cancel(redraw)
    else alarm.set(AlarmManager.RTC, redrawAt, redraw)
    if (visible) {
      val v = RemoteViews(c.packageName, R.layout.hgt_agenda)
      val start = first?.optLong(0) ?: 0L
      val live = first != null && start <= now
      val title = when {
        live -> "正在上课"
        count > 0 -> "下一节 · 今日剩余 ${count} 节"
        else -> "今日暂无后续课程"
      }
      val date = if (day.format(Date(start)) == today) "" else SimpleDateFormat("M月d日 ", Locale.CHINA).format(Date(start))
      v.setTextViewText(R.id.hgt_heading, "湖工通    /    " + title)
      v.setTextViewText(R.id.hgt_course, first?.optString(2) ?: if (rows.length() == 0) "暂无课表" else "课程已结束")
      v.setTextViewText(R.id.hgt_detail, if (first == null) "点击查看课表" else
        date + clock.format(Date(start)) + "–" + clock.format(Date(first.optLong(1))) + "  " + first.optString(3))
      v.setOnClickPendingIntent(R.id.hgt_panel, open(c))
      manager.updateAppWidget(widget, v)
    }
  }
}
