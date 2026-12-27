package com.veera.kids.services

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.veera.kids.data.VeeraPrefs
import com.veera.kids.network.VeeraSecureClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Syncs non-ongoing notifications to Veera Parental Control when Notification Access
 * is explicitly granted by the guardian. Automatically skips Veera Kids and system UI.
 */
class VeeraNotificationService : NotificationListenerService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var secureClient: VeeraSecureClient? = null

    override fun onCreate() {
        super.onCreate()
        secureClient = VeeraSecureClient(VeeraPrefs.getServerUrl(this))
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        sbn ?: return
        if (sbn.isOngoing) return
        val pkg = sbn.packageName ?: return
        if (pkg == packageName || pkg == "android" || pkg == "com.android.systemui") return
        if (!VeeraPrefs.isPaired(this)) return

        val extras = sbn.notification?.extras ?: return
        val sender = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        if (text.isBlank()) return

        val appName = runCatching {
            val info = packageManager.getApplicationInfo(pkg, 0)
            packageManager.getApplicationLabel(info).toString()
        }.getOrDefault(pkg.substringAfterLast('.'))

        val deviceId = VeeraPrefs.getDeviceId(this)
        val client = secureClient ?: return
        client.updateBaseUrl(VeeraPrefs.getServerUrl(this))

        scope.launch {
            client.pushNotification(
                deviceId = deviceId,
                appName = appName,
                packageName = pkg,
                sender = sender.ifBlank { appName },
                preview = text.take(240)
            )
        }
    }

    override fun onDestroy() {
        secureClient?.disconnect()
        scope.cancel()
        super.onDestroy()
    }
}
