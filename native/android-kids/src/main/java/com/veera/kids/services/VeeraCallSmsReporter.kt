package com.veera.kids.services

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.provider.CallLog
import android.provider.Telephony
import com.veera.kids.data.VeeraPrefs
import com.veera.kids.network.VeeraSecureClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Syncs recent Call Log and SMS metadata to Veera Parental Control only when
 * the guardian has explicitly enabled Calls & SMS Monitoring and granted
 * READ_CALL_LOG / READ_SMS runtime permissions.
 */
object VeeraCallSmsReporter {

    suspend fun syncNewEntries(
        context: Context,
        client: VeeraSecureClient,
        deviceId: String
    ): Int = withContext(Dispatchers.IO) {
        if (!VeeraPrefs.isCallSmsSyncEnabled(context)) return@withContext 0
        var syncedCount = 0

        if (context.checkSelfPermission(Manifest.permission.READ_CALL_LOG) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            syncedCount += syncCallLogs(context, client, deviceId)
        }

        if (context.checkSelfPermission(Manifest.permission.READ_SMS) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            syncedCount += syncSmsMessages(context, client, deviceId)
        }

        syncedCount
    }

    private suspend fun syncCallLogs(
        context: Context,
        client: VeeraSecureClient,
        deviceId: String
    ): Int {
        val lastSynced = VeeraPrefs.getLastCallSyncMs(context)
        val cutoff = if (lastSynced > 0L) lastSynced else System.currentTimeMillis() - 24 * 60 * 60 * 1000L
        var newestTs = lastSynced
        var sent = 0

        runCatching {
            val projection = arrayOf(
                CallLog.Calls.NUMBER,
                CallLog.Calls.TYPE,
                CallLog.Calls.DATE,
                CallLog.Calls.DURATION
            )
            context.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                projection,
                "${CallLog.Calls.DATE} > ?",
                arrayOf(cutoff.toString()),
                "${CallLog.Calls.DATE} DESC"
            )?.use { cursor ->
                val numIdx = cursor.getColumnIndex(CallLog.Calls.NUMBER)
                val typeIdx = cursor.getColumnIndex(CallLog.Calls.TYPE)
                val dateIdx = cursor.getColumnIndex(CallLog.Calls.DATE)
                val durIdx = cursor.getColumnIndex(CallLog.Calls.DURATION)
                var count = 0
                while (cursor.moveToNext() && count < 10) {
                    count++
                    val number = if (numIdx >= 0) cursor.getString(numIdx).orEmpty().ifBlank { "Unknown" } else "Unknown"
                    val callType = if (typeIdx >= 0) cursor.getInt(typeIdx) else CallLog.Calls.INCOMING_TYPE
                    val dateMs = if (dateIdx >= 0) cursor.getLong(dateIdx) else 0L
                    val durationSec = if (durIdx >= 0) cursor.getLong(durIdx) else 0L
                    val direction = when (callType) {
                        CallLog.Calls.OUTGOING_TYPE -> "out"
                        CallLog.Calls.MISSED_TYPE, CallLog.Calls.REJECTED_TYPE -> "missed"
                        else -> "in"
                    }
                    val summary = when (direction) {
                        "missed" -> "Missed call"
                        "out" -> "Outgoing call (${durationSec}s)"
                        else -> "Incoming call (${durationSec}s)"
                    }
                    val ok = client.pushCallSmsLog(
                        deviceId = deviceId,
                        kind = "call",
                        direction = direction,
                        contact = number.take(64),
                        summary = summary
                    ).isSuccess
                    if (ok) {
                        sent++
                        if (dateMs > newestTs) newestTs = dateMs
                    }
                }
            }
        }
        if (newestTs > lastSynced) {
            VeeraPrefs.setLastCallSyncMs(context, newestTs)
        }
        return sent
    }

    private suspend fun syncSmsMessages(
        context: Context,
        client: VeeraSecureClient,
        deviceId: String
    ): Int {
        val lastSynced = VeeraPrefs.getLastSmsSyncMs(context)
        val cutoff = if (lastSynced > 0L) lastSynced else System.currentTimeMillis() - 24 * 60 * 60 * 1000L
        var newestTs = lastSynced
        var sent = 0

        runCatching {
            val projection = arrayOf(
                Telephony.Sms.ADDRESS,
                Telephony.Sms.BODY,
                Telephony.Sms.TYPE,
                Telephony.Sms.DATE
            )
            context.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                projection,
                "${Telephony.Sms.DATE} > ?",
                arrayOf(cutoff.toString()),
                "${Telephony.Sms.DATE} DESC"
            )?.use { cursor ->
                val addrIdx = cursor.getColumnIndex(Telephony.Sms.ADDRESS)
                val bodyIdx = cursor.getColumnIndex(Telephony.Sms.BODY)
                val typeIdx = cursor.getColumnIndex(Telephony.Sms.TYPE)
                val dateIdx = cursor.getColumnIndex(Telephony.Sms.DATE)
                var count = 0
                while (cursor.moveToNext() && count < 10) {
                    count++
                    val address = if (addrIdx >= 0) cursor.getString(addrIdx).orEmpty().ifBlank { "Unknown" } else "Unknown"
                    val body = if (bodyIdx >= 0) cursor.getString(bodyIdx).orEmpty().trim() else ""
                    val msgType = if (typeIdx >= 0) cursor.getInt(typeIdx) else Telephony.Sms.MESSAGE_TYPE_INBOX
                    val dateMs = if (dateIdx >= 0) cursor.getLong(dateIdx) else 0L
                    if (body.isBlank()) continue
                    val direction = if (msgType == Telephony.Sms.MESSAGE_TYPE_SENT) "out" else "in"
                    val ok = client.pushCallSmsLog(
                        deviceId = deviceId,
                        kind = "sms",
                        direction = direction,
                        contact = address.take(64),
                        summary = body.take(200)
                    ).isSuccess
                    if (ok) {
                        sent++
                        if (dateMs > newestTs) newestTs = dateMs
                    }
                }
            }
        }
        if (newestTs > lastSynced) {
            VeeraPrefs.setLastSmsSyncMs(context, newestTs)
        }
        return sent
    }
}
