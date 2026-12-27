package com.veera.kids

import android.Manifest
import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.RingtoneManager
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.*
import androidx.lifecycle.lifecycleScope
import com.veera.kids.data.VeeraPrefs
import com.veera.kids.network.VeeraSecureClient
import com.veera.kids.services.VeeraAppBlockerService
import com.veera.kids.services.VeeraDeviceAdminReceiver
import com.veera.kids.services.VeeraLocationService
import com.veera.kids.services.VeeraMediaStreamService
import com.veera.kids.services.VeeraScreenMirrorService
import com.veera.kids.services.VeeraUsageReporter
import com.veera.kids.ui.VeeraKidsScreen
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

class MainActivity : ComponentActivity() {
    private lateinit var secureClient: VeeraSecureClient
    private var mirrorActiveState = mutableStateOf(false)
    private var mediaActiveState = mutableStateOf(false)
    private var statusState = mutableStateOf<String?>(null)
    private var lastMediaKey: String = ""

    private val runtimePermissionsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { granted ->
        val count = granted.values.count { it }
        statusState.value = "Granted $count of ${granted.size} runtime permissions."
    }

    private val screenCaptureLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val intent = Intent(this, VeeraScreenMirrorService::class.java).apply {
                putExtra(VeeraScreenMirrorService.EXTRA_RESULT_CODE, result.resultCode)
                putExtra(VeeraScreenMirrorService.EXTRA_RESULT_DATA, result.data)
            }
            startFgServiceSafe(intent)
            mirrorActiveState.value = true
            statusState.value = "Live screen mirroring started (visible notification active)."
        } else {
            statusState.value = "Screen capture permission was canceled."
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        secureClient = VeeraSecureClient(VeeraPrefs.getServerUrl(this))

        setContent {
            var serverUrl by remember { mutableStateOf(VeeraPrefs.getServerUrl(this)) }
            var childName by remember { mutableStateOf(VeeraPrefs.getChildName(this)) }
            var deviceId by remember { mutableStateOf(VeeraPrefs.getDeviceId(this)) }
            var isPaired by remember { mutableStateOf(VeeraPrefs.isPaired(this)) }
            var isConnected by remember { mutableStateOf(false) }
            val mirrorActive by mirrorActiveState
            val mediaActive by mediaActiveState
            val statusMessage by statusState

            fun reconnectSocket() {
                lifecycleScope.launch {
                    runCatching {
                        secureClient.connectWebSocket(
                            onMessage = { text ->
                                val activeId = VeeraPrefs.getDeviceId(this@MainActivity)
                                if (secureClient.isRingPulseForDevice(text, activeId)) {
                                    playRingtoneAlert()
                                    statusState.value = "Parent is ringing this device!"
                                }
                                val policy = secureClient.parsePolicyForDevice(text, activeId)
                                if (policy != null) {
                                    VeeraPrefs.savePolicySnapshot(
                                        context = this@MainActivity,
                                        isLocked = policy.isLocked,
                                        blockedPackages = policy.blockedPackages,
                                        alwaysAllowedPackages = policy.alwaysAllowedPackages,
                                        schedulesJson = policy.schedulesJson
                                    )
                                    VeeraAppBlockerService.updatePolicy(
                                        blocked = policy.blockedPackages,
                                        alwaysAllowed = policy.alwaysAllowedPackages,
                                        locked = policy.isLocked,
                                        schedules = policy.schedulesJson
                                    )
                                    // If parent toggled Instant Block and Device Admin is active, lock screen cleanly
                                    if (policy.isLocked) {
                                        runCatching {
                                            val dpm = getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
                                            val comp = ComponentName(this@MainActivity, VeeraDeviceAdminReceiver::class.java)
                                            if (dpm.isAdminActive(comp)) dpm.lockNow()
                                        }
                                    }
                                    // Sync live camera lens / audio state only when it actually changes
                                    val nextMediaKey = "${policy.cameraActive}:${policy.audioActive}:${policy.cameraFacing}"
                                    if (mediaActiveState.value && nextMediaKey != lastMediaKey) {
                                        lastMediaKey = nextMediaKey
                                        if (policy.cameraActive || policy.audioActive) {
                                            val intent = Intent(this@MainActivity, VeeraMediaStreamService::class.java).apply {
                                                putExtra(VeeraMediaStreamService.EXTRA_CAMERA_ENABLED, policy.cameraActive)
                                                putExtra(VeeraMediaStreamService.EXTRA_AUDIO_ENABLED, policy.audioActive)
                                                putExtra(VeeraMediaStreamService.EXTRA_CAMERA_FACING, policy.cameraFacing)
                                            }
                                            startFgServiceSafe(intent)
                                        } else {
                                            stopService(Intent(this@MainActivity, VeeraMediaStreamService::class.java))
                                            mediaActiveState.value = false
                                        }
                                    }
                                }
                            },
                            onStatusChanged = { connected ->
                                isConnected = connected
                            }
                        )
                    }.onFailure { err ->
                        statusState.value = "Connection error: ${err.message}"
                    }
                }
            }

            LaunchedEffect(serverUrl) {
                reconnectSocket()
                while (true) {
                    delay(60_000L)
                    if (VeeraPrefs.isPaired(this@MainActivity)) {
                        syncTelemetry(VeeraPrefs.getDeviceId(this@MainActivity), showNotice = false)
                    }
                }
            }

            VeeraKidsScreen(
                serverUrl = serverUrl,
                childName = childName,
                deviceId = deviceId,
                isPaired = isPaired,
                isConnected = isConnected,
                mirrorActive = mirrorActive,
                mediaActive = mediaActive,
                statusMessage = statusMessage,
                onSaveServerUrl = { nextUrl ->
                    VeeraPrefs.setServerUrl(this, nextUrl)
                    val saved = VeeraPrefs.getServerUrl(this)
                    serverUrl = saved
                    secureClient.updateBaseUrl(saved)
                    reconnectSocket()
                    statusState.value = "Saved server URL and reconnected over HTTPS/WSS."
                },
                onPairDevice = { code, name, consent ->
                    lifecycleScope.launch {
                        secureClient.bindDevice(code, name, android.os.Build.MODEL, consent)
                            .onSuccess { res ->
                                val returnedId = res["data"]?.jsonObject?.get("id")?.jsonPrimitive?.contentOrNull
                                    ?: deviceId
                                VeeraPrefs.savePairing(this@MainActivity, returnedId, name)
                                deviceId = returnedId
                                childName = name
                                isPaired = true
                                startLocationService(returnedId)
                                syncTelemetry(returnedId, showNotice = false)
                                statusState.value = "Paired $name ($returnedId) securely with Veera Parental Control."
                            }
                            .onFailure { statusState.value = it.message ?: "Pairing failed." }
                    }
                },
                onTriggerSos = {
                    lifecycleScope.launch {
                        secureClient.triggerSos(VeeraPrefs.getDeviceId(this@MainActivity))
                            .onSuccess { statusState.value = "SOS sent to your guardian with GPS location." }
                            .onFailure { statusState.value = it.message ?: "SOS could not be sent." }
                    }
                },
                onRequestAiCheck = {
                    lifecycleScope.launch {
                        secureClient.requestAiSafetyBriefing(VeeraPrefs.getDeviceId(this@MainActivity))
                            .onSuccess { statusState.value = "AI safety check-in sent to parent dashboard." }
                            .onFailure { statusState.value = it.message ?: "AI check-in unavailable." }
                    }
                },
                onSyncTelemetryNow = {
                    syncTelemetry(VeeraPrefs.getDeviceId(this@MainActivity), showNotice = true)
                },
                onStartLocationService = {
                    startLocationService(VeeraPrefs.getDeviceId(this@MainActivity))
                    statusState.value = "Location foreground service active."
                },
                onToggleMirror = {
                    if (mirrorActive) {
                        stopService(Intent(this, VeeraScreenMirrorService::class.java))
                        mirrorActiveState.value = false
                        statusState.value = "Screen mirroring stopped."
                    } else {
                        val mpm = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                        screenCaptureLauncher.launch(mpm.createScreenCaptureIntent())
                    }
                },
                onToggleMediaStream = {
                    if (mediaActive) {
                        stopService(Intent(this, VeeraMediaStreamService::class.java))
                        mediaActiveState.value = false
                        statusState.value = "Camera & audio stream stopped."
                    } else {
                        val hasCam = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                        val hasMic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                        if (!hasCam && !hasMic) {
                            statusState.value = "Grant Camera and Microphone permissions first (Setup step 1)."
                        } else {
                            val intent = Intent(this, VeeraMediaStreamService::class.java).apply {
                                putExtra(VeeraMediaStreamService.EXTRA_CAMERA_ENABLED, hasCam)
                                putExtra(VeeraMediaStreamService.EXTRA_AUDIO_ENABLED, hasMic)
                                putExtra(VeeraMediaStreamService.EXTRA_CAMERA_FACING, "rear")
                            }
                            lastMediaKey = "$hasCam:$hasMic:rear"
                            startFgServiceSafe(intent)
                            mediaActiveState.value = true
                            statusState.value = "Camera & audio foreground stream active."
                        }
                    }
                },
                onOpenUsageSettings = {
                    startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                },
                onOpenAccessibilitySettings = {
                    startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                },
                onOpenNotificationSettings = {
                    startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                },
                onRequestRuntimePermissions = {
                    val perms = mutableListOf(
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION,
                        Manifest.permission.CAMERA,
                        Manifest.permission.RECORD_AUDIO
                    )
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        perms.add(Manifest.permission.POST_NOTIFICATIONS)
                    }
                    runtimePermissionsLauncher.launch(perms.toTypedArray())
                },
                onOpenBatterySettings = {
                    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                    if (!pm.isIgnoringBatteryOptimizations(packageName)) {
                        runCatching {
                            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                                data = Uri.parse("package:$packageName")
                            }
                            startActivity(intent)
                        }.onFailure {
                            startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                        }
                    } else {
                        statusState.value = "Battery optimization is already unrestricted."
                    }
                },
                onEnableDeviceAdmin = {
                    val component = ComponentName(this, VeeraDeviceAdminReceiver::class.java)
                    val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                        putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, component)
                        putExtra(
                            DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                            "Protects Veera Kids from accidental removal on this managed family device."
                        )
                    }
                    startActivity(intent)
                }
            )
        }
    }

    private fun startLocationService(deviceId: String) {
        val hasFine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!hasFine && !hasCoarse) {
            statusState.value = "Grant Location permission first (Setup step 1)."
            return
        }
        val intent = Intent(this, VeeraLocationService::class.java).apply {
            putExtra("deviceId", deviceId)
        }
        startFgServiceSafe(intent)
    }

    private fun startFgServiceSafe(intent: Intent) {
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(intent)
            } else {
                startService(intent)
            }
        }.onFailure {
            statusState.value = "Grant required Android permissions first: ${it.message}"
        }
    }

    private fun syncTelemetry(deviceId: String, showNotice: Boolean) {
        lifecycleScope.launch {
            val snap = VeeraUsageReporter.collect(this@MainActivity)
            secureClient.pushTelemetry(
                deviceId = deviceId,
                battery = snap.battery,
                charging = snap.charging,
                network = snap.network,
                model = snap.model,
                osVersion = snap.osVersion,
                totalUsedMinutesToday = snap.totalUsedMinutesToday,
                appUsage = snap.appUsage
            ).onSuccess {
                if (showNotice) {
                    statusState.value = "Synced ${snap.totalUsedMinutesToday}m usage & ${snap.battery}% battery."
                }
            }.onFailure {
                if (showNotice) {
                    statusState.value = it.message ?: "Telemetry sync failed."
                }
            }
        }
    }

    private fun playRingtoneAlert() {
        runCatching {
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
            val ringtone = RingtoneManager.getRingtone(this, uri)
            ringtone?.play()
        }
    }

    override fun onDestroy() {
        secureClient.disconnect()
        super.onDestroy()
    }
}
