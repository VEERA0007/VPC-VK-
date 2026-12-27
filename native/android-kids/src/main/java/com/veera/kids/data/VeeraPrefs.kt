package com.veera.kids.data

import android.content.Context
import android.content.SharedPreferences
import com.veera.kids.BuildConfig

/**
 * Stores non-secret device pairing configuration and cached policy state locally
 * so Veera Kids resumes cleanly after restarts and phone reboots.
 * Short-lived session tokens are NEVER written to SharedPreferences.
 */
object VeeraPrefs {
    private const val PREFS_NAME = "veera_kids_config"
    private const val KEY_SERVER_URL = "server_url"
    private const val KEY_DEVICE_ID = "device_id"
    private const val KEY_CHILD_NAME = "child_name"
    private const val KEY_IS_PAIRED = "is_paired"
    private const val KEY_IS_LOCKED = "is_locked"
    private const val KEY_LOCATION_ENABLED = "location_enabled"
    private const val KEY_BLOCKED_PKGS = "blocked_packages"
    private const val KEY_ALLOWED_PKGS = "allowed_packages"
    private const val KEY_SCHEDULES_JSON = "schedules_json"

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun getServerUrl(context: Context): String {
        val raw = prefs(context).getString(KEY_SERVER_URL, null)
        return if (!raw.isNullOrBlank() && raw.startsWith("https://")) raw else BuildConfig.VEERA_SERVER_URL
    }

    fun setServerUrl(context: Context, url: String) {
        val trimmed = url.trim().trimEnd('/')
        if (trimmed.startsWith("https://")) {
            prefs(context).edit().putString(KEY_SERVER_URL, trimmed).apply()
        }
    }

    fun getDeviceId(context: Context): String =
        prefs(context).getString(KEY_DEVICE_ID, null).takeUnless { it.isNullOrBlank() } ?: "kid-arav"

    fun getChildName(context: Context): String =
        prefs(context).getString(KEY_CHILD_NAME, null).takeUnless { it.isNullOrBlank() } ?: "Arav"

    fun isPaired(context: Context): Boolean =
        prefs(context).getBoolean(KEY_IS_PAIRED, false)

    fun savePairing(context: Context, deviceId: String, childName: String) {
        prefs(context).edit()
            .putString(KEY_DEVICE_ID, deviceId)
            .putString(KEY_CHILD_NAME, childName)
            .putBoolean(KEY_IS_PAIRED, true)
            .putBoolean(KEY_LOCATION_ENABLED, true)
            .apply()
    }

    fun isLocationEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_LOCATION_ENABLED, true)

    fun setLocationEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_LOCATION_ENABLED, enabled).apply()
    }

    fun isLocked(context: Context): Boolean =
        prefs(context).getBoolean(KEY_IS_LOCKED, false)

    fun getBlockedPackages(context: Context): Set<String> =
        prefs(context).getStringSet(KEY_BLOCKED_PKGS, emptySet())?.toSet() ?: emptySet()

    fun getAllowedPackages(context: Context): Set<String> =
        prefs(context).getStringSet(KEY_ALLOWED_PKGS, emptySet())?.toSet() ?: emptySet()

    fun getSchedulesJson(context: Context): String =
        prefs(context).getString(KEY_SCHEDULES_JSON, "[]") ?: "[]"

    fun savePolicySnapshot(
        context: Context,
        isLocked: Boolean,
        blockedPackages: Set<String>,
        alwaysAllowedPackages: Set<String>,
        schedulesJson: String
    ) {
        prefs(context).edit()
            .putBoolean(KEY_IS_LOCKED, isLocked)
            .putStringSet(KEY_BLOCKED_PKGS, blockedPackages)
            .putStringSet(KEY_ALLOWED_PKGS, alwaysAllowedPackages)
            .putString(KEY_SCHEDULES_JSON, schedulesJson)
            .apply()
    }
}
