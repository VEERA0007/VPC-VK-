package com.veera.kids.services

import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.util.Calendar

data class DeviceTelemetrySnapshot(
    val battery: Int,
    val charging: Boolean,
    val network: String,
    val model: String,
    val osVersion: String,
    val totalUsedMinutesToday: Int,
    val appUsage: JsonArray
)

/**
 * Reads battery status, active network type, and daily foreground app usage
 * via Android UsageStatsManager (requires explicit Usage Access permission).
 */
object VeeraUsageReporter {

    fun collect(context: Context): DeviceTelemetrySnapshot {
        val batteryIntent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = batteryIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = batteryIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val batteryPct = if (level >= 0 && scale > 0) ((level * 100) / scale).coerceIn(0, 100) else 80
        val status = batteryIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val charging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL

        val network = detectNetwork(context)
        val (totalMinutes, appUsageArray) = queryTodayUsage(context)

        return DeviceTelemetrySnapshot(
            battery = batteryPct,
            charging = charging,
            network = network,
            model = "${Build.MANUFACTURER} ${Build.MODEL}".trim(),
            osVersion = "Android ${Build.VERSION.RELEASE}",
            totalUsedMinutesToday = totalMinutes,
            appUsage = appUsageArray
        )
    }

    private fun detectNetwork(context: Context): String {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return "Wi-Fi"
        val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return "LTE"
        return when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "5G"
            else -> "LTE"
        }
    }

    private fun queryTodayUsage(context: Context): Pair<Int, JsonArray> {
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: return 0 to buildJsonArray { }

        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val start = cal.timeInMillis
        val end = System.currentTimeMillis()
        val stats = runCatching {
            usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, end)
        }.getOrNull().orEmpty()

        val pm = context.packageManager
        val aggregated = mutableMapOf<String, Long>()
        for (item in stats) {
            val pkg = item.packageName ?: continue
            if (pkg == context.packageName) continue
            val ms = item.totalTimeInForeground
            if (ms > 0L) {
                aggregated[pkg] = (aggregated[pkg] ?: 0L) + ms
            }
        }

        val sorted = aggregated.entries.sortedByDescending { it.value }.take(40)
        var totalMins = 0
        val arr = buildJsonArray {
            for ((pkg, ms) in sorted) {
                val mins = (ms / 60_000L).toInt().coerceIn(0, 1440)
                if (mins <= 0) continue
                totalMins += mins
                val label = runCatching {
                    val info = pm.getApplicationInfo(pkg, 0)
                    pm.getApplicationLabel(info).toString()
                }.getOrDefault(pkg.substringAfterLast('.'))
                add(buildJsonObject {
                    put("packageName", pkg)
                    put("name", label)
                    put("usedMinutesToday", mins)
                })
            }
        }
        return totalMins.coerceIn(0, 1440) to arr
    }
}
