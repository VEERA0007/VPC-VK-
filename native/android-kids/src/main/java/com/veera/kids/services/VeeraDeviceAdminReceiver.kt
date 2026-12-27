package com.veera.kids.services

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent

/**
 * Standard, visible Android Device Admin receiver giving guardians optional
 * tamper/uninstall protection enabled openly in Android Security settings.
 */
class VeeraDeviceAdminReceiver : DeviceAdminReceiver() {
    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
    }

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        return "Disabling Veera Kids admin protection turns off anti-uninstall safeguards."
    }
}
