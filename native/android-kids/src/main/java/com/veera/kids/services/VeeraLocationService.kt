package com.veera.kids.services

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.Looper
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.veera.kids.data.VeeraPrefs
import com.veera.kids.network.VeeraSecureClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Foreground GPS service that reports verified coordinates and speed to Veera Parental Control.
 * Displays a persistent transparent notification so location sharing is always visible.
 */
class VeeraLocationService : Service() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var fusedClient: FusedLocationProviderClient
    private var secureClient: VeeraSecureClient? = null
    private var activeDeviceId: String = "kid-arav"
    private var lastTelemetryAtMs: Long = 0L

    private val locationCallback = object : LocationCallback() {
        override fun onLocationResult(result: LocationResult) {
            val location = result.lastLocation ?: return
            val client = secureClient ?: return
            val speedKmh = if (location.hasSpeed()) location.speed * 3.6 else 0.0
            scope.launch {
                client.pushLocation(
                    deviceId = activeDeviceId,
                    lat = location.latitude,
                    lng = location.longitude,
                    address = "Live GPS (${String.format("%.4f", location.latitude)}, ${String.format("%.4f", location.longitude)})",
                    speedKmh = speedKmh
                )
                // Also sync battery & UsageStats telemetry roughly every 60 seconds
                val now = System.currentTimeMillis()
                if (now - lastTelemetryAtMs >= 60_000L) {
                    lastTelemetryAtMs = now
                    val snap = VeeraUsageReporter.collect(this@VeeraLocationService)
                    client.pushTelemetry(
                        deviceId = activeDeviceId,
                        battery = snap.battery,
                        charging = snap.charging,
                        network = snap.network,
                        model = snap.model,
                        osVersion = snap.osVersion,
                        totalUsedMinutesToday = snap.totalUsedMinutesToday,
                        appUsage = snap.appUsage
                    )
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        fusedClient = LocationServices.getFusedLocationProviderClient(this)
        secureClient = VeeraSecureClient(VeeraPrefs.getServerUrl(this))
        activeDeviceId = VeeraPrefs.getDeviceId(this)
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(101, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            startForeground(101, notification)
        }
    }

    @SuppressLint("MissingPermission")
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        activeDeviceId = intent?.getStringExtra("deviceId") ?: VeeraPrefs.getDeviceId(this)
        secureClient?.updateBaseUrl(VeeraPrefs.getServerUrl(this))
        val request = LocationRequest.Builder(Priority.PRIORITY_BALANCED_POWER_ACCURACY, 15_000L)
            .setMinUpdateIntervalMillis(10_000L)
            .build()
        runCatching {
            fusedClient.requestLocationUpdates(request, locationCallback, Looper.getMainLooper())
        }
        return START_STICKY
    }

    private fun buildNotification(): Notification {
        val channelId = "veera_location_channel"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "Veera Location Safety",
                NotificationManager.IMPORTANCE_LOW
            )
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
        return Notification.Builder(this, channelId)
            .setContentTitle("Veera Kids Protection Active")
            .setContentText("Sharing live location and app safety status.")
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setOngoing(true)
            .build()
    }

    override fun onDestroy() {
        runCatching { fusedClient.removeLocationUpdates(locationCallback) }
        secureClient?.disconnect()
        scope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
