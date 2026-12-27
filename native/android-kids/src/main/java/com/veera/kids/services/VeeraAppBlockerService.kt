package com.veera.kids.services

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import java.util.concurrent.ConcurrentHashMap

/**
 * Enforces real-time app blocking policies synced from Veera Parental Control.
 * When a blocked package launches in the foreground, it returns the child to
 * the Home screen immediately without reading window text or passwords.
 */
class VeeraAppBlockerService : AccessibilityService() {

    companion object {
        private val blockedPackages = ConcurrentHashMap.newKeySet<String>()

        @Volatile
        var isDeviceLocked: Boolean = false

        private val alwaysAllowedPackages = setOf(
            "com.veera.kids",
            "com.android.dialer",
            "com.google.android.dialer",
            "com.android.emergency",
            "com.google.android.apps.messaging",
            "com.android.settings"
        )

        fun updateBlockedPackages(packages: Set<String>) {
            blockedPackages.clear()
            blockedPackages.addAll(packages)
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val packageName = event.packageName?.toString() ?: return
        if (packageName in alwaysAllowedPackages) return

        val shouldBlock = isDeviceLocked || packageName in blockedPackages
        if (shouldBlock) {
            performGlobalAction(GLOBAL_ACTION_HOME)
        }
    }

    override fun onInterrupt() {
        // No persistent background buffers held
    }
}
