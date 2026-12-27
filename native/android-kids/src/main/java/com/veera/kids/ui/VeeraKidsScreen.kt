package com.veera.kids.ui

import androidx.compose.runtime.*
import com.veera.kids.data.PermissionSnapshot

/**
 * Root Jetpack Compose router for Veera Kids.
 * Coordinates the full multi-step setup wizard (Splash -> Dual-App Check -> Consent ->
 * Segmented 9-Digit Pairing -> Child Profile -> Grouped Live Permissions ->
 * Background Reliability -> Active Home & Family tabs) with strictly visible monitoring.
 */
@Composable
fun VeeraKidsScreen(
    step: WizardStep,
    versionName: String,
    serverUrl: String,
    childName: String,
    avatarId: String,
    birthYear: Int,
    birthMonth: Int,
    childAge: Int,
    deviceId: String,
    guardianLabel: String,
    isPaired: Boolean,
    isConnected: Boolean,
    isPairingBusy: Boolean,
    pairingError: String?,
    focusModeEnabled: Boolean,
    mirrorActive: Boolean,
    mediaActive: Boolean,
    callSmsEnabled: Boolean,
    blockedAppsCount: Int,
    blockedDomainsCount: Int,
    permissions: PermissionSnapshot,
    statusMessage: String?,
    onStepChange: (WizardStep) -> Unit,
    onSplashFinished: () -> Unit,
    onOpenParentApp: () -> Unit,
    onAcceptConsent: () -> Unit,
    onSaveServerUrl: (String) -> Unit,
    onPairDevice: (code: String) -> Unit,
    onSaveProfile: (name: String, avatarId: String, birthYear: Int, birthMonth: Int) -> Unit,
    onToggleFocusMode: (Boolean) -> Unit,
    onTriggerSos: () -> Unit,
    onRequestAiCheck: () -> Unit,
    onSyncTelemetryNow: () -> Unit,
    onStartLocationService: () -> Unit,
    onToggleMirror: () -> Unit,
    onToggleMediaStream: () -> Unit,
    onRequestCoreRuntime: () -> Unit,
    onToggleCallSms: () -> Unit,
    onRequestOverlay: () -> Unit,
    onOpenUsageSettings: () -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    onOpenNotificationSettings: () -> Unit,
    onOpenBatterySettings: () -> Unit,
    onOpenPowerSavingSettings: () -> Unit,
    onEnableDeviceAdmin: () -> Unit,
    onFinishOnboarding: () -> Unit,
    onRePair: () -> Unit,
    onUninstallApp: () -> Unit
) {
    var showServerDialog by remember { mutableStateOf(false) }
    var showBindingHelp by remember { mutableStateOf(false) }
    var showPermissionsHelp by remember { mutableStateOf(false) }
    var showAboutDialog by remember { mutableStateOf(false) }

    VeeraKidsTheme {
        when (step) {
            WizardStep.SPLASH -> SplashScreen(onFinished = onSplashFinished)

            WizardStep.DUAL_APP -> DualAppDetectedScreen(
                onContinueAsChild = { onStepChange(WizardStep.CONSENT) },
                onOpenParentApp = onOpenParentApp,
                onOpenServerSettings = { showServerDialog = true },
                onOpenAbout = { showAboutDialog = true },
                onOpenUninstall = onUninstallApp
            )

            WizardStep.CONSENT -> GuardianConsentScreen(
                initialAccepted = isPaired,
                onAccept = onAcceptConsent,
                onOpenServerSettings = { showServerDialog = true },
                onOpenAbout = { showAboutDialog = true },
                onOpenUninstall = onUninstallApp
            )

            WizardStep.PAIR -> FamilyBindingScreen(
                serverUrl = serverUrl,
                isConnected = isConnected,
                isBusy = isPairingBusy,
                errorMessage = pairingError,
                onBack = {
                    if (isPaired) onStepChange(WizardStep.HOME) else onStepChange(WizardStep.CONSENT)
                },
                onSubmitCode = onPairDevice,
                onOpenHelp = { showBindingHelp = true },
                onOpenServerSettings = { showServerDialog = true },
                onOpenAbout = { showAboutDialog = true },
                onOpenUninstall = onUninstallApp,
                onSkipToHomeIfPaired = if (isPaired) {
                    { onStepChange(WizardStep.HOME) }
                } else {
                    null
                }
            )

            WizardStep.PROFILE -> ChildProfileScreen(
                initialName = childName,
                initialAvatarId = avatarId,
                initialBirthYear = birthYear,
                initialBirthMonth = birthMonth,
                showBack = isPaired,
                onBack = { onStepChange(WizardStep.HOME) },
                onSave = onSaveProfile
            )

            WizardStep.PERMISSIONS -> PermissionsChecklistScreen(
                permissions = permissions,
                callSmsEnabled = callSmsEnabled,
                showBack = isPaired,
                onBack = { onStepChange(WizardStep.HOME) },
                onOpenHelp = { showPermissionsHelp = true },
                onRequestAccessibility = onOpenAccessibilitySettings,
                onRequestOverlay = onRequestOverlay,
                onRequestCoreRuntime = onRequestCoreRuntime,
                onToggleCallSms = onToggleCallSms,
                onRequestUsageAccess = onOpenUsageSettings,
                onRequestNotificationListener = onOpenNotificationSettings,
                onStartScreenMirror = onToggleMirror,
                mirrorActive = mirrorActive,
                onDone = { onStepChange(WizardStep.BACKGROUND) },
                onSkip = { onStepChange(WizardStep.BACKGROUND) }
            )

            WizardStep.BACKGROUND -> BackgroundSetupScreen(
                permissions = permissions,
                onBack = { onStepChange(WizardStep.PERMISSIONS) },
                onRequestDeviceAdmin = onEnableDeviceAdmin,
                onRequestBatteryOptimization = onOpenBatterySettings,
                onOpenPowerSaving = onOpenPowerSavingSettings,
                onDone = onFinishOnboarding
            )

            WizardStep.HOME -> VeeraKidsHomeScreen(
                childName = childName,
                avatarId = avatarId,
                childAge = childAge,
                deviceId = deviceId,
                guardianLabel = guardianLabel,
                serverUrl = serverUrl,
                isPaired = isPaired,
                isConnected = isConnected,
                focusModeEnabled = focusModeEnabled,
                mirrorActive = mirrorActive,
                mediaActive = mediaActive,
                blockedAppsCount = blockedAppsCount,
                blockedDomainsCount = blockedDomainsCount,
                permissions = permissions,
                statusMessage = statusMessage,
                onToggleFocusMode = onToggleFocusMode,
                onTriggerSos = onTriggerSos,
                onRequestAiCheck = onRequestAiCheck,
                onSyncTelemetryNow = onSyncTelemetryNow,
                onStartLocationService = onStartLocationService,
                onToggleMirror = onToggleMirror,
                onToggleMediaStream = onToggleMediaStream,
                onOpenPermissions = { onStepChange(WizardStep.PERMISSIONS) },
                onOpenEditProfile = { onStepChange(WizardStep.PROFILE) },
                onOpenServerSettings = { showServerDialog = true },
                onOpenAbout = { showAboutDialog = true },
                onOpenUninstall = onUninstallApp,
                onRePair = onRePair
            )
        }

        if (showServerDialog) {
            ServerUrlDialog(
                currentUrl = serverUrl,
                onDismiss = { showServerDialog = false },
                onSave = onSaveServerUrl
            )
        }
        if (showBindingHelp) {
            BindingHelpDialog(onDismiss = { showBindingHelp = false })
        }
        if (showPermissionsHelp) {
            PermissionsHelpDialog(onDismiss = { showPermissionsHelp = false })
        }
        if (showAboutDialog) {
            AboutVeeraKidsDialog(
                versionName = versionName,
                deviceId = deviceId,
                serverUrl = serverUrl,
                onDismiss = { showAboutDialog = false }
            )
        }
    }
}
