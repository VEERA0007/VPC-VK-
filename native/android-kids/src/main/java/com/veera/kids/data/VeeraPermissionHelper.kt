package com.veera.kids.data

import android.Manifest
import android.app.AppOpsManager
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import com.veera.kids.services.VeeraAppBlockerService
import com.veera.kids.services.VeeraDeviceAdminReceiver
import com.veera.kids.services.VeeraNotificationService

const val VEERA_PARENT_PACKAGE = "com.veera.parental"

data class PermissionSnapshot(
    val locationGranted: Boolean = false,
    val backgroundLocationGranted: Boolean = false,
    val cameraGranted: Boolean = false,
    val audioGranted: Boolean = false,
    val postNotificationsGranted: Boolean = true,
    val callLogGranted: Boolean = false,
    val smsGranted: Boolean = false,
    val overlayGranted: Boolean = false,
    val usageAccessGranted: Boolean = false,
    val accessibilityEnabled: Boolean = false,
    val notificationListenerEnabled: Boolean = false,
    val ignoringBatteryOptimizations: Boolean = false,
    val deviceAdminActive: Boolean = false,
    val powerSaveModeActive: Boolean = false
) {
    val callSmsGranted: Boolean
        get() = callLogGranted && smsGranted

    val grantedCoreCount: Int
        get() = listOf(
            accessibilityEnabled,
            overlayGranted,
            cameraGranted,
            audioGranted,
            usageAccessGranted,
            notificationListenerEnabled,
            locationGranted,
            postNotificationsGranted
        ).count { it }

    val totalCoreCount: Int = 8

    val persistenceGrantedCount: Int
        get() = listOf(
            deviceAdminActive,
            ignoringBatteryOptimizations,
            !powerSaveModeActive
        ).count { it }
}

/**
 * Checks real Android permission and system-service states and launches safe Settings intents.
 */
object VeeraPermissionHelper {

    fun snapshot(context: Context): PermissionSnapshot {
        val hasFine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        val hasCoarse = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        val hasBg = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            context.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) ==
                PackageManager.PERMISSION_GRANTED
        } else {
            hasFine || hasCoarse
        }
        val hasPostNotif = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) ==
                PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
        val adminComponent = ComponentName(context, VeeraDeviceAdminReceiver::class.java)

        return PermissionSnapshot(
            locationGranted = hasFine || hasCoarse,
            backgroundLocationGranted = hasBg,
            cameraGranted = context.checkSelfPermission(Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED,
            audioGranted = context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) ==
                PackageManager.PERMISSION_GRANTED,
            postNotificationsGranted = hasPostNotif,
            callLogGranted = context.checkSelfPermission(Manifest.permission.READ_CALL_LOG) ==
                PackageManager.PERMISSION_GRANTED,
            smsGranted = context.checkSelfPermission(Manifest.permission.READ_SMS) ==
                PackageManager.PERMISSION_GRANTED,
            overlayGranted = Settings.canDrawOverlays(context),
            usageAccessGranted = hasUsageAccess(context),
            accessibilityEnabled = isAccessibilityEnabled(context),
            notificationListenerEnabled = isNotificationListenerEnabled(context),
            ignoringBatteryOptimizations = pm?.isIgnoringBatteryOptimizations(context.packageName) == true,
            deviceAdminActive = dpm?.isAdminActive(adminComponent) == true,
            powerSaveModeActive = pm?.isPowerSaveMode == true
        )
    }

    fun isParentAppInstalled(context: Context): Boolean =
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageInfo(
                    VEERA_PARENT_PACKAGE,
                    PackageManager.PackageInfoFlags.of(0L)
                )
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageInfo(VEERA_PARENT_PACKAGE, 0)
            }
            true
        }.getOrDefault(false)

    fun openParentApp(context: Context): Boolean =
        runCatching {
            val intent = context.packageManager.getLaunchIntentForPackage(VEERA_PARENT_PACKAGE)
                ?: return false
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            true
        }.getOrDefault(false)

    private fun hasUsageAccess(context: Context): Boolean =
        runCatching {
            val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            }
            mode == AppOpsManager.MODE_ALLOWED
        }.getOrDefault(false)

    private fun isAccessibilityEnabled(context: Context): Boolean =
        runCatching {
            val expected = ComponentName(context, VeeraAppBlockerService::class.java).flattenToString()
            val expectedShort = "${context.packageName}/${VeeraAppBlockerService::class.java.name}"
            val raw = Settings.Secure.getString(
                context.contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ).orEmpty()
            raw.split(':').any {
                it.equals(expected, ignoreCase = true) ||
                    it.equals(expectedShort, ignoreCase = true) ||
                    it.contains(VeeraAppBlockerService::class.java.simpleName, ignoreCase = true) &&
                    it.contains(context.packageName, ignoreCase = true)
            }
        }.getOrDefault(false)

    private fun isNotificationListenerEnabled(context: Context): Boolean =
        runCatching {
            val expected = ComponentName(context, VeeraNotificationService::class.java).flattenToString()
            val raw = Settings.Secure.getString(
                context.contentResolver,
                "enabled_notification_listeners"
            ).orEmpty()
            raw.split(':').any {
                it.equals(expected, ignoreCase = true) ||
                    it.contains(VeeraNotificationService::class.java.simpleName, ignoreCase = true) &&
                    it.contains(context.packageName, ignoreCase = true)
            }
        }.getOrDefault(false)

    fun openOverlaySettings(context: Context) {
        safeStart(
            context,
            Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}")),
            Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION)
        )
    }

    fun openUsageAccessSettings(context: Context) {
        safeStart(context, Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
    }

    fun openAccessibilitySettings(context: Context) {
        safeStart(context, Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
    }

    fun openNotificationListenerSettings(context: Context) {
        safeStart(context, Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
    }

    fun openBatteryOptimizationSettings(context: Context) {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        if (pm?.isIgnoringBatteryOptimizations(context.packageName) == true) {
            safeStart(context, Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            return
        }
        safeStart(
            context,
            Intent(
                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:${context.packageName}")
            ),
            Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
        )
    }

    fun openPowerSavingSettings(context: Context) {
        safeStart(
            context,
            Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS),
            Intent(Settings.ACTION_SETTINGS)
        )
    }

    fun openDeviceAdminPrompt(context: Context) {
        val component = ComponentName(context, VeeraDeviceAdminReceiver::class.java)
        val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
            putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, component)
            putExtra(
                DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                "Protects Veera Kids from accidental removal on this managed family device."
            )
        }
        safeStart(context, intent, Intent(Settings.ACTION_SECURITY_SETTINGS))
    }

    fun openAppDetails(context: Context) {
        safeStart(
            context,
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")),
            Intent(Settings.ACTION_SETTINGS)
        )
    }

    fun requestUninstall(context: Context) {
        safeStart(
            context,
            Intent(Intent.ACTION_DELETE, Uri.parse("package:${context.packageName}")),
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
        )
    }

    private fun safeStart(context: Context, primary: Intent, fallback: Intent? = null) {
        runCatching {
            primary.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(primary)
        }.onFailure {
            if (fallback != null) {
                runCatching {
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(fallback)
                }
            }
        }
    }
}
