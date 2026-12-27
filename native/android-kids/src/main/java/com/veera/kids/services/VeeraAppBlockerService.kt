package com.veera.kids.services

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import com.veera.kids.data.VeeraPrefs
import org.json.JSONArray
import java.util.Calendar
import java.util.concurrent.ConcurrentHashMap

/**
 * Enforces real-time app blocking policies, Focus Mode, and Downtime schedules synced from
 * Veera Parental Control. When a restricted app launches in the foreground, it returns to
 * the Home screen without reading window text, URLs, or passwords.
 */
class VeeraAppBlockerService : AccessibilityService() {

    companion object {
        private val blockedPackages = ConcurrentHashMap.newKeySet<String>()
        private val parentAllowedPackages = ConcurrentHashMap.newKeySet<String>()

        @Volatile
        var isDeviceLocked: Boolean = false

        @Volatile
        var isFocusModeActive: Boolean = false

        @Volatile
        var schedulesJson: String = "[]"

        private val systemSafePackages = setOf(
            "com.veera.kids",
            "com.veera.parental",
            "com.android.dialer",
            "com.google.android.dialer",
            "com.android.emergency",
            "com.google.android.apps.messaging",
            "com.android.settings",
            "com.android.systemui",
            "com.android.permissioncontroller",
            "com.google.android.permissioncontroller"
        )

        fun updatePolicy(
            blocked: Set<String>,
            alwaysAllowed: Set<String>,
            locked: Boolean,
            schedules: String
        ) {
            blockedPackages.clear()
            blockedPackages.addAll(blocked)
            parentAllowedPackages.clear()
            parentAllowedPackages.addAll(alwaysAllowed)
            isDeviceLocked = locked
            schedulesJson = schedules
        }

        fun setFocusMode(enabled: Boolean) {
            isFocusModeActive = enabled
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        // Hydrate cached policy so blocking & Focus Mode work immediately after reboot
        updatePolicy(
            blocked = VeeraPrefs.getBlockedPackages(this),
            alwaysAllowed = VeeraPrefs.getAllowedPackages(this),
            locked = VeeraPrefs.isLocked(this),
            schedules = VeeraPrefs.getSchedulesJson(this)
        )
        isFocusModeActive = VeeraPrefs.isFocusModeEnabled(this)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val packageName = event.packageName?.toString() ?: return
        if (packageName in systemSafePackages) return
        if (packageName in parentAllowedPackages) return

        // Never trap the user on the home launcher itself
        if (packageName.contains("launcher", ignoreCase = true)) return

        val shouldBlock = isDeviceLocked ||
            isFocusModeActive ||
            packageName in blockedPackages ||
            isInsideDowntimeWindow(schedulesJson)

        if (shouldBlock) {
            performGlobalAction(GLOBAL_ACTION_HOME)
        }
    }

    private fun isInsideDowntimeWindow(rawSchedules: String): Boolean {
        return runCatching {
            val arr = JSONArray(rawSchedules)
            val cal = Calendar.getInstance()
            val currentMins = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
            val day = cal.get(Calendar.DAY_OF_WEEK) - 1 // 0=Sun..6=Sat
            val prevDay = (day + 6) % 7

            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                if (!obj.optBoolean("enabled", false)) continue
                val startParts = obj.optString("startTime", "").split(":")
                val endParts = obj.optString("endTime", "").split(":")
                if (startParts.size != 2 || endParts.size != 2) continue
                val startMins = startParts[0].toInt() * 60 + startParts[1].toInt()
                val endMins = endParts[0].toInt() * 60 + endParts[1].toInt()
                if (startMins == endMins) continue

                val daysArr = obj.optJSONArray("days") ?: continue
                val days = mutableSetOf<Int>()
                for (d in 0 until daysArr.length()) days.add(daysArr.optInt(d, -1))

                if (startMins < endMins) {
                    if (day in days && currentMins in startMins until endMins) return true
                } else {
                    if (currentMins >= startMins && day in days) return true
                    if (currentMins < endMins && prevDay in days) return true
                }
            }
            false
        }.getOrDefault(false)
    }

    override fun onInterrupt() {
        // No persistent background buffers held
    }
}
