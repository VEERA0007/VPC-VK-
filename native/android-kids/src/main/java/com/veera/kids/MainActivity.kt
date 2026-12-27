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
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.*
import androidx.lifecycle.lifecycleScope
import com.veera.kids.data.PermissionSnapshot
import com.veera.kids.data.VeeraPermissionHelper
import com.veera.kids.data.VeeraPrefs
import com.veera.kids.network.VeeraSecureClient
import com.veera.kids.services.VeeraAppBlockerService
import com.veera.kids.services.VeeraCallSmsReporter
import com.veera.kids.services.VeeraDeviceAdminReceiver
import com.veera.kids.services.VeeraLocationService
import com.veera.kids.services.VeeraMediaStreamService
import com.veera.kids.services.VeeraScreenMirrorService
import com.veera.kids.services.VeeraUsageReporter
import com.veera.kids.ui.VeeraKidsScreen
import com.veera.kids.ui.WizardStep
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

class MainActivity : ComponentActivity() {
    private lateinit var secureClient: VeeraSecureClient
    private val mirrorActiveState = mutableStateOf(false)
    private val mediaActiveState = mutableStateOf(false)
    private val statusState = mutableStateOf<String?>(null)
    private val permissionsState = mutableStateOf(PermissionSnapshot())
    private val callSmsEnabledState = mutableStateOf(false)
    private var lastMediaKey: String = ""
    private var lastSyncedPerms: PermissionSnapshot? = null

    private val coreRuntimeLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { granted ->
        val count = granted.values.count { it }
        refreshPermissions(syncToServer = true)
        statusState.value = "Granted $count of ${granted.size} core permissions."
    }

    private val callSmsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { granted ->
        val allGranted = granted.values.all { it }
        VeeraPrefs.setCallSmsSyncEnabled(this, allGranted)
        callSmsEnabledState.value = allGranted
        refreshPermissions(syncToServer = true)
        statusState.value = if (allGranted) {
            "Calls & SMS safety sync enabled."
        } else {
            "Calls & SMS permission was not granted."
        }
        if (allGranted && VeeraPrefs.isPaired(this)) {
            syncTelemetry(VeeraPrefs.getDeviceId(this), showNotice = false)
        }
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
            syncPermissionFlag("screenCapture", true)
        } else {
            statusState.value = "Screen capture permission was canceled."
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        secureClient = VeeraSecureClient(VeeraPrefs.getServerUrl(this))
        permissionsState.value = VeeraPermissionHelper.snapshot(this)
        callSmsEnabledState.value = VeeraPrefs.isCallSmsSyncEnabled(this)

        // Hydrate Focus Mode into the Accessibility blocker immediately on launch
        VeeraAppBlockerService.setFocusMode(VeeraPrefs.isFocusModeEnabled(this))

        setContent {
            var step by remember { mutableStateOf(WizardStep.SPLASH) }
            var serverUrl by remember { mutableStateOf(VeeraPrefs.getServerUrl(this)) }
            var childName by remember { mutableStateOf(VeeraPrefs.getChildName(this)) }
            var avatarId by remember { mutableStateOf(VeeraPrefs.getAvatarId(this)) }
            var birthYear by remember { mutableStateOf(VeeraPrefs.getBirthYear(this)) }
            var birthMonth by remember { mutableStateOf(VeeraPrefs.getBirthMonth(this)) }
            var deviceId by remember { mutableStateOf(VeeraPrefs.getDeviceId(this)) }
            var guardianLabel by remember { mutableStateOf(VeeraPrefs.getGuardianLabel(this)) }
            var isPaired by remember { mutableStateOf(VeeraPrefs.isPaired(this)) }
            var isConnected by remember { mutableStateOf(false) }
            var isPairingBusy by remember { mutableStateOf(false) }
            var pairingError by remember { mutableStateOf<String?>(null) }
            var focusModeEnabled by remember { mutableStateOf(VeeraPrefs.isFocusModeEnabled(this)) }
            var blockedAppsCount by remember { mutableStateOf(VeeraPrefs.getBlockedPackages(this).size) }
            var blockedDomainsCount by remember { mutableStateOf(VeeraPrefs.getBlockedDomains(this).size) }

            val mirrorActive by mirrorActiveState
            val mediaActive by mediaActiveState
            val statusMessage by statusState
            val permissions by permissionsState
            val callSmsEnabled by callSmsEnabledState
            val childAge = VeeraPrefs.computeAge(birthYear, birthMonth)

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
                                    if (!policy.parentName.isNullOrBlank()) {
                                        VeeraPrefs.setGuardianLabel(this@MainActivity, policy.parentName)
                                        guardianLabel = policy.parentName
                                    }
                                    VeeraPrefs.savePolicySnapshot(
                                        context = this@MainActivity,
                                        isLocked = policy.isLocked,
                                        blockedPackages = policy.blockedPackages,
                                        alwaysAllowedPackages = policy.alwaysAllowedPackages,
                                        blockedDomains = policy.blockedDomains,
                                        schedulesJson = policy.schedulesJson
                                    )
                                    blockedAppsCount = policy.blockedPackages.size
                                    blockedDomainsCount = policy.blockedDomains.size
                                    VeeraAppBlockerService.updatePolicy(
                                        blocked = policy.blockedPackages,
                                        alwaysAllowed = policy.alwaysAllowedPackages,
                                        locked = policy.isLocked,
                                        schedules = policy.schedulesJson
                                    )
                                    if (policy.isLocked) {
                                        runCatching {
                                            val dpm = getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
                                            val comp = ComponentName(this@MainActivity, VeeraDeviceAdminReceiver::class.java)
                                            if (dpm.isAdminActive(comp)) dpm.lockNow()
                                        }
                                    }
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
                step = step,
                versionName = BuildConfig.VERSION_NAME,
                serverUrl = serverUrl,
                childName = childName,
                avatarId = avatarId,
                birthYear = birthYear,
                birthMonth = birthMonth,
                childAge = childAge,
                deviceId = deviceId,
                guardianLabel = guardianLabel,
                isPaired = isPaired,
                isConnected = isConnected,
                isPairingBusy = isPairingBusy,
                pairingError = pairingError,
                focusModeEnabled = focusModeEnabled,
                mirrorActive = mirrorActive,
                mediaActive = mediaActive,
                callSmsEnabled = callSmsEnabled,
                blockedAppsCount = blockedAppsCount,
                blockedDomainsCount = blockedDomainsCount,
                permissions = permissions,
                statusMessage = statusMessage,
                onStepChange = { next ->
                    pairingError = null
                    step = next
                },
                onSplashFinished = {
                    step = when {
                        VeeraPrefs.isPaired(this) && VeeraPrefs.isOnboardingDone(this) -> WizardStep.HOME
                        VeeraPrefs.isPaired(this) -> WizardStep.PERMISSIONS
                        VeeraPermissionHelper.isParentAppInstalled(this) -> WizardStep.DUAL_APP
                        VeeraPrefs.isConsentAccepted(this) -> WizardStep.PAIR
                        else -> WizardStep.CONSENT
                    }
                },
                onOpenParentApp = {
                    val opened = VeeraPermissionHelper.openParentApp(this)
                    if (!opened) {
                        statusState.value = "Veera Parental Control could not be opened."
                    }
                },
                onAcceptConsent = {
                    VeeraPrefs.setConsentAccepted(this, true)
                    step = WizardStep.PAIR
                },
                onSaveServerUrl = { nextUrl ->
                    VeeraPrefs.setServerUrl(this, nextUrl)
                    val saved = VeeraPrefs.getServerUrl(this)
                    serverUrl = saved
                    secureClient.updateBaseUrl(saved)
                    reconnectSocket()
                    statusState.value = "Saved server URL and reconnected over HTTPS/WSS."
                },
                onPairDevice = { code ->
                    isPairingBusy = true
                    pairingError = null
                    val currentAge = VeeraPrefs.computeAge(birthYear, birthMonth)
                    lifecycleScope.launch {
                        secureClient.bindDevice(
                            code = code,
                            childName = childName,
                            model = Build.MODEL,
                            guardianConsent = true,
                            age = currentAge
                        ).onSuccess { res ->
                            val returnedId = res["data"]?.jsonObject?.get("id")?.jsonPrimitive?.contentOrNull
                                ?: deviceId
                            VeeraPrefs.savePairing(this@MainActivity, returnedId, childName)
                            deviceId = returnedId
                            isPaired = true
                            isPairingBusy = false
                            pairingError = null
                            step = WizardStep.PROFILE
                        }.onFailure { err ->
                            isPairingBusy = false
                            val rawMsg = err.message.orEmpty()
                            pairingError = when {
                                rawMsg.contains("match", ignoreCase = true) -> "Binding code incorrect. Check Veera Parental Control."
                                rawMsg.contains("expired", ignoreCase = true) -> "Binding code expired. Regenerate a new code in the parent app."
                                else -> rawMsg.ifBlank { "Unable to bind device. Check server URL and try again." }
                            }
                        }
                    }
                },
                onSaveProfile = { name, nextAvatar, nextYear, nextMonth ->
                    VeeraPrefs.saveChildProfile(this, name, nextAvatar, nextYear, nextMonth)
                    childName = name
                    avatarId = nextAvatar
                    birthYear = nextYear
                    birthMonth = nextMonth
                    statusState.value = "Child profile saved."
                    step = if (VeeraPrefs.isOnboardingDone(this)) WizardStep.HOME else WizardStep.PERMISSIONS
                },
                onToggleFocusMode = { enabled ->
                    focusModeEnabled = enabled
                    VeeraPrefs.setFocusModeEnabled(this, enabled)
                    VeeraAppBlockerService.setFocusMode(enabled)
                    statusState.value = if (enabled) {
                        "Focus Mode enabled — distracting apps are paused."
                    } else {
                        "Focus Mode turned off."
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
                            statusState.value = "Grant Camera or Microphone permission in Parental Settings first."
                            step = WizardStep.PERMISSIONS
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
                onRequestCoreRuntime = {
                    val perms = mutableListOf(
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION,
                        Manifest.permission.CAMERA,
                        Manifest.permission.RECORD_AUDIO
                    )
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        perms.add(Manifest.permission.POST_NOTIFICATIONS)
                    }
                    coreRuntimeLauncher.launch(perms.toTypedArray())
                },
                onToggleCallSms = {
                    val snap = VeeraPermissionHelper.snapshot(this)
                    if (snap.callSmsGranted) {
                        val next = !VeeraPrefs.isCallSmsSyncEnabled(this)
                        VeeraPrefs.setCallSmsSyncEnabled(this, next)
                        callSmsEnabledState.value = next
                        statusState.value = if (next) "Calls & SMS sync enabled." else "Calls & SMS sync paused."
                    } else {
                        callSmsLauncher.launch(
                            arrayOf(
                                Manifest.permission.READ_CALL_LOG,
                                Manifest.permission.READ_SMS
                            )
                        )
                    }
                },
                onRequestOverlay = {
                    VeeraPermissionHelper.openOverlaySettings(this)
                },
                onOpenUsageSettings = {
                    VeeraPermissionHelper.openUsageAccessSettings(this)
                },
                onOpenAccessibilitySettings = {
                    VeeraPermissionHelper.openAccessibilitySettings(this)
                },
                onOpenNotificationSettings = {
                    VeeraPermissionHelper.openNotificationListenerSettings(this)
                },
                onOpenBatterySettings = {
                    VeeraPermissionHelper.openBatteryOptimizationSettings(this)
                },
                onOpenPowerSavingSettings = {
                    VeeraPermissionHelper.openPowerSavingSettings(this)
                },
                onEnableDeviceAdmin = {
                    VeeraPermissionHelper.openDeviceAdminPrompt(this)
                },
                onFinishOnboarding = {
                    VeeraPrefs.setOnboardingDone(this, true)
                    refreshPermissions(syncToServer = true)
                    if (VeeraPrefs.isPaired(this)) {
                        startLocationService(VeeraPrefs.getDeviceId(this))
                        syncTelemetry(VeeraPrefs.getDeviceId(this), showNotice = false)
                    }
                    step = WizardStep.HOME
                },
                onRePair = {
                    pairingError = null
                    step = WizardStep.PAIR
                },
                onUninstallApp = {
                    VeeraPermissionHelper.requestUninstall(this)
                }
            )
        }
    }

    override fun onResume() {
        super.onResume()
        refreshPermissions(syncToServer = VeeraPrefs.isPaired(this))
    }

    private fun refreshPermissions(syncToServer: Boolean) {
        val snap = VeeraPermissionHelper.snapshot(this)
        permissionsState.value = snap
        callSmsEnabledState.value = VeeraPrefs.isCallSmsSyncEnabled(this)

        if (syncToServer && VeeraPrefs.isPaired(this) && snap != lastSyncedPerms) {
            lastSyncedPerms = snap
            val deviceId = VeeraPrefs.getDeviceId(this)
            lifecycleScope.launch {
                secureClient.updatePermission(deviceId, "locationTracking", snap.locationGranted)
                secureClient.updatePermission(deviceId, "appUsageAccess", snap.usageAccessGranted)
                secureClient.updatePermission(deviceId, "notificationMirror", snap.notificationListenerEnabled)
                secureClient.updatePermission(deviceId, "cameraAccess", snap.cameraGranted)
                secureClient.updatePermission(deviceId, "micAccess", snap.audioGranted)
            }
        }
    }

    private fun syncPermissionFlag(key: String, enabled: Boolean) {
        if (!VeeraPrefs.isPaired(this)) return
        val deviceId = VeeraPrefs.getDeviceId(this)
        lifecycleScope.launch {
            secureClient.updatePermission(deviceId, key, enabled)
        }
    }

    private fun startLocationService(deviceId: String) {
        val snap = VeeraPermissionHelper.snapshot(this)
        if (!snap.locationGranted) {
            statusState.value = "Grant Location permission in Parental Settings first."
            return
        }
        val intent = Intent(this, VeeraLocationService::class.java).apply {
            putExtra("deviceId", deviceId)
        }
        startFgServiceSafe(intent)
        statusState.value = "Location foreground service active."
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
            val result = secureClient.pushTelemetry(
                deviceId = deviceId,
                battery = snap.battery,
                charging = snap.charging,
                network = snap.network,
                model = snap.model,
                osVersion = snap.osVersion,
                totalUsedMinutesToday = snap.totalUsedMinutesToday,
                appUsage = snap.appUsage
            )
            val callSmsCount = VeeraCallSmsReporter.syncNewEntries(this@MainActivity, secureClient, deviceId)
            result.onSuccess {
                if (showNotice) {
                    val extra = if (callSmsCount > 0) " & $callSmsCount call/SMS log(s)" else ""
                    statusState.value = "Synced ${snap.totalUsedMinutesToday}m usage, ${snap.battery}% battery$extra."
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
