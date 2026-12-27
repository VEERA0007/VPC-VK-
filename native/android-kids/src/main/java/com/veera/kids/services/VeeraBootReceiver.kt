package com.veera.kids.services

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import com.veera.kids.data.VeeraPrefs

/**
 * Restarts the visible Veera Location foreground service after phone reboot
 * when the device is already paired and location consent is enabled.
 */
class VeeraBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        if (!VeeraPrefs.isPaired(context) || !VeeraPrefs.isLocationEnabled(context)) return

        val serviceIntent = Intent(context, VeeraLocationService::class.java).apply {
            putExtra("deviceId", VeeraPrefs.getDeviceId(context))
        }
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent)
            } else {
                context.startService(serviceIntent)
            }
        }
    }
}
