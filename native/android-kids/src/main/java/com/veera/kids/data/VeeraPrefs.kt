package com.veera.kids.data

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import com.veera.kids.BuildConfig
import java.util.Calendar

/**
 * Stores non-secret device pairing configuration, child profile, onboarding progress,
 * and cached policy state locally so Veera Kids resumes cleanly after restarts and reboots.
 * Short-lived session tokens are NEVER written to SharedPreferences.
 */
object VeeraPrefs {
    private const val PREFS_NAME = "veera_kids_config"
    private const val KEY_SERVER_URL = "server_url"
    private const val KEY_DEVICE_ID = "device_id"
    private const val KEY_CHILD_NAME = "child_name"
    private const val KEY_AVATAR_ID = "child_avatar_id"
    private const val KEY_BIRTH_YEAR = "child_birth_year"
    private const val KEY_BIRTH_MONTH = "child_birth_month"
    private const val KEY_GUARDIAN_LABEL = "guardian_label"
    private const val KEY_IS_PAIRED = "is_paired"
    private const val KEY_CONSENT_ACCEPTED = "consent_accepted"
    private const val KEY_ONBOARDING_DONE = "onboarding_done"
    private const val KEY_IS_LOCKED = "is_locked"
    private const val KEY_FOCUS_MODE = "focus_mode_enabled"
    private const val KEY_LOCATION_ENABLED = "location_enabled"
    private const val KEY_CALL_SMS_ENABLED = "call_sms_enabled"
    private const val KEY_LAST_CALL_SYNC_MS = "last_call_sync_ms"
    private const val KEY_LAST_SMS_SYNC_MS = "last_sms_sync_ms"
    private const val KEY_BLOCKED_PKGS = "blocked_packages"
    private const val KEY_ALLOWED_PKGS = "allowed_packages"
    private const val KEY_BLOCKED_DOMAINS = "blocked_domains"
    private const val KEY_SCHEDULES_JSON = "schedules_json"

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun defaultDeviceLabel(): String =
        listOf(Build.MANUFACTURER.orEmpty(), Build.MODEL.orEmpty())
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .joinToString(" ")
            .ifBlank { "Child Device" }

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
        prefs(context).getString(KEY_CHILD_NAME, null).takeUnless { it.isNullOrBlank() } ?: defaultDeviceLabel()

    fun getAvatarId(context: Context): String =
        prefs(context).getString(KEY_AVATAR_ID, "pineapple") ?: "pineapple"

    fun getBirthYear(context: Context): Int {
        val fallback = Calendar.getInstance().get(Calendar.YEAR) - 9
        return prefs(context).getInt(KEY_BIRTH_YEAR, fallback).coerceIn(2005, Calendar.getInstance().get(Calendar.YEAR) - 3)
    }

    fun getBirthMonth(context: Context): Int =
        prefs(context).getInt(KEY_BIRTH_MONTH, 1).coerceIn(1, 12)

    fun computeAge(birthYear: Int, birthMonth: Int): Int {
        val cal = Calendar.getInstance()
        val nowYear = cal.get(Calendar.YEAR)
        val nowMonth = cal.get(Calendar.MONTH) + 1
        var age = nowYear - birthYear
        if (nowMonth < birthMonth) age -= 1
        return age.coerceIn(4, 17)
    }

    fun getChildAge(context: Context): Int =
        computeAge(getBirthYear(context), getBirthMonth(context))

    fun saveChildProfile(context: Context, name: String, avatarId: String, birthYear: Int, birthMonth: Int) {
        val cleanName = name.trim().ifBlank { defaultDeviceLabel() }.take(40)
        prefs(context).edit()
            .putString(KEY_CHILD_NAME, cleanName)
            .putString(KEY_AVATAR_ID, avatarId)
            .putInt(KEY_BIRTH_YEAR, birthYear)
            .putInt(KEY_BIRTH_MONTH, birthMonth.coerceIn(1, 12))
            .apply()
    }

    fun getGuardianLabel(context: Context): String =
        prefs(context).getString(KEY_GUARDIAN_LABEL, null).takeUnless { it.isNullOrBlank() } ?: "Your Guardian"

    fun setGuardianLabel(context: Context, label: String) {
        val cleaned = label.trim().take(60)
        if (cleaned.isNotEmpty()) {
            prefs(context).edit().putString(KEY_GUARDIAN_LABEL, cleaned).apply()
        }
    }

    fun isConsentAccepted(context: Context): Boolean =
        prefs(context).getBoolean(KEY_CONSENT_ACCEPTED, false)

    fun setConsentAccepted(context: Context, accepted: Boolean) {
        prefs(context).edit().putBoolean(KEY_CONSENT_ACCEPTED, accepted).apply()
    }

    fun isOnboardingDone(context: Context): Boolean =
        prefs(context).getBoolean(KEY_ONBOARDING_DONE, false)

    fun setOnboardingDone(context: Context, done: Boolean) {
        prefs(context).edit().putBoolean(KEY_ONBOARDING_DONE, done).apply()
    }

    fun isPaired(context: Context): Boolean =
        prefs(context).getBoolean(KEY_IS_PAIRED, false)

    fun savePairing(context: Context, deviceId: String, childName: String) {
        prefs(context).edit()
            .putString(KEY_DEVICE_ID, deviceId)
            .putString(KEY_CHILD_NAME, childName.trim().ifBlank { defaultDeviceLabel() }.take(40))
            .putBoolean(KEY_IS_PAIRED, true)
            .putBoolean(KEY_LOCATION_ENABLED, true)
            .apply()
    }

    fun resetPairingForSetup(context: Context) {
        prefs(context).edit()
            .putBoolean(KEY_IS_PAIRED, false)
            .putBoolean(KEY_ONBOARDING_DONE, false)
            .putBoolean(KEY_FOCUS_MODE, false)
            .apply()
    }

    fun isLocationEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_LOCATION_ENABLED, true)

    fun setLocationEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_LOCATION_ENABLED, enabled).apply()
    }

    fun isCallSmsSyncEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_CALL_SMS_ENABLED, false)

    fun setCallSmsSyncEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_CALL_SMS_ENABLED, enabled).apply()
    }

    fun getLastCallSyncMs(context: Context): Long =
        prefs(context).getLong(KEY_LAST_CALL_SYNC_MS, 0L)

    fun setLastCallSyncMs(context: Context, ts: Long) {
        prefs(context).edit().putLong(KEY_LAST_CALL_SYNC_MS, ts).apply()
    }

    fun getLastSmsSyncMs(context: Context): Long =
        prefs(context).getLong(KEY_LAST_SMS_SYNC_MS, 0L)

    fun setLastSmsSyncMs(context: Context, ts: Long) {
        prefs(context).edit().putLong(KEY_LAST_SMS_SYNC_MS, ts).apply()
    }

    fun isFocusModeEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_FOCUS_MODE, false)

    fun setFocusModeEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_FOCUS_MODE, enabled).apply()
    }

    fun isLocked(context: Context): Boolean =
        prefs(context).getBoolean(KEY_IS_LOCKED, false)

    fun getBlockedPackages(context: Context): Set<String> =
        prefs(context).getStringSet(KEY_BLOCKED_PKGS, emptySet())?.toSet() ?: emptySet()

    fun getAllowedPackages(context: Context): Set<String> =
        prefs(context).getStringSet(KEY_ALLOWED_PKGS, emptySet())?.toSet() ?: emptySet()

    fun getBlockedDomains(context: Context): Set<String> =
        prefs(context).getStringSet(KEY_BLOCKED_DOMAINS, emptySet())?.toSet() ?: emptySet()

    fun getSchedulesJson(context: Context): String =
        prefs(context).getString(KEY_SCHEDULES_JSON, "[]") ?: "[]"

    fun savePolicySnapshot(
        context: Context,
        isLocked: Boolean,
        blockedPackages: Set<String>,
        alwaysAllowedPackages: Set<String>,
        blockedDomains: Set<String>,
        schedulesJson: String
    ) {
        prefs(context).edit()
            .putBoolean(KEY_IS_LOCKED, isLocked)
            .putStringSet(KEY_BLOCKED_PKGS, blockedPackages)
            .putStringSet(KEY_ALLOWED_PKGS, alwaysAllowedPackages)
            .putStringSet(KEY_BLOCKED_DOMAINS, blockedDomains)
            .putString(KEY_SCHEDULES_JSON, schedulesJson)
            .apply()
    }
}
