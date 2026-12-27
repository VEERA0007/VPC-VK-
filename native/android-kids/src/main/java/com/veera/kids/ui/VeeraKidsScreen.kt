package com.veera.kids.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Sos
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

/**
 * Veera Kids native UI built with Jetpack Compose & Material 3.
 * Includes visible device status, HTTPS server URL configuration for personal
 * self-hosted/cloud use, 9-digit pairing, SOS button, and one-tap permission setup.
 */
@Composable
fun VeeraKidsScreen(
    serverUrl: String,
    childName: String,
    deviceId: String,
    isPaired: Boolean,
    isConnected: Boolean,
    mirrorActive: Boolean,
    mediaActive: Boolean,
    onSaveServerUrl: (String) -> Unit,
    onPairDevice: (code: String, name: String, consent: Boolean) -> Unit,
    onTriggerSos: () -> Unit,
    onRequestAiCheck: () -> Unit,
    onSyncTelemetryNow: () -> Unit,
    onStartLocationService: () -> Unit,
    onToggleMirror: () -> Unit,
    onToggleMediaStream: () -> Unit,
    onOpenUsageSettings: () -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    onOpenNotificationSettings: () -> Unit,
    onRequestRuntimePermissions: () -> Unit,
    onOpenBatterySettings: () -> Unit,
    onEnableDeviceAdmin: () -> Unit,
    statusMessage: String?
) {
    var serverInput by remember(serverUrl) { mutableStateOf(serverUrl) }
    var pairingCode by remember { mutableStateOf("") }
    var nameInput by remember(childName) { mutableStateOf(childName) }
    var guardianConsent by remember { mutableStateOf(false) }

    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = Color(0xFF1E7CF2),
            secondary = Color(0xFF16A34A),
            error = Color(0xFFDC2626),
            surface = Color(0xFFFFFFFF),
            background = Color(0xFFF4F6FA)
        )
    ) {
        Scaffold(
            containerColor = MaterialTheme.colorScheme.background
        ) { padding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                // Header Status Card
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = MaterialTheme.colorScheme.surface,
                    tonalElevation = 1.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(18.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Shield,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.secondary
                                )
                                Text(
                                    text = "Veera Kids",
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            Text(
                                text = when {
                                    isConnected && isPaired -> "Paired ($deviceId) · Live sync active"
                                    isConnected -> "Connected · Ready to pair"
                                    else -> "Connecting over HTTPS/WSS..."
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFF64748B)
                            )
                        }

                        Button(
                            onClick = onTriggerSos,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.error
                            ),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Icon(Icons.Rounded.Sos, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("SOS", fontWeight = FontWeight.Bold)
                        }
                    }
                }

                if (!statusMessage.isNullOrBlank()) {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = Color(0xFFEFF6FF),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = statusMessage,
                            style = MaterialTheme.typography.bodySmall,
                            color = Color(0xFF1E3A8A),
                            modifier = Modifier.padding(14.dp)
                        )
                    }
                }

                // HTTPS Server Configuration Card (Personal Self-Hosted/Cloud)
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "Cloud Server URL (HTTPS)",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        OutlinedTextField(
                            value = serverInput,
                            onValueChange = { serverInput = it },
                            label = { Text("https://your-veera-server") },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedButton(
                            onClick = { onSaveServerUrl(serverInput) },
                            enabled = serverInput.trim().startsWith("https://"),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Save & Reconnect")
                        }
                    }
                }

                // Pairing Card
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "Pair with Veera Parental Control",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        OutlinedTextField(
                            value = nameInput,
                            onValueChange = { nameInput = it },
                            label = { Text("Child Name") },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = pairingCode,
                            onValueChange = { pairingCode = it.filter(Char::isDigit).take(9) },
                            label = { Text("9-Digit Pairing Code") },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Checkbox(
                                checked = guardianConsent,
                                onCheckedChange = { guardianConsent = it }
                            )
                            Text(
                                text = "Guardian consents to visible location, app limits, notification alerts, and revocable monitoring.",
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFF475569)
                            )
                        }
                        Button(
                            onClick = { onPairDevice(pairingCode, nameInput, guardianConsent) },
                            enabled = pairingCode.length == 9 && nameInput.isNotBlank() && guardianConsent,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Connect & Pair Device", fontWeight = FontWeight.SemiBold)
                        }
                    }
                }

                // Live Monitoring & Sync Controls
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "Live Services (Visible Notifications)",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Button(
                                onClick = onToggleMirror,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(if (mirrorActive) "Stop Screen" else "Share Screen")
                            }
                            Button(
                                onClick = onToggleMediaStream,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(if (mediaActive) "Stop Cam/Mic" else "Share Cam/Mic")
                            }
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = onStartLocationService,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Start GPS")
                            }
                            OutlinedButton(
                                onClick = onSyncTelemetryNow,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Sync Usage")
                            }
                        }
                        OutlinedButton(
                            onClick = onRequestAiCheck,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Run AI Safety Check-In")
                        }
                    }
                }

                // Full Permissions Wizard (Sideloaded Personal Setup)
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "Setup Permissions Checklist",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "Grant each permission below for full parental-control enforcement on this Android phone.",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color(0xFF64748B)
                        )
                        OutlinedButton(onClick = onRequestRuntimePermissions, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
                            Text("1. Allow GPS, Camera, Mic & Alerts")
                        }
                        OutlinedButton(onClick = onOpenUsageSettings, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
                            Text("2. Enable Usage Access (Screen Time)")
                        }
                        OutlinedButton(onClick = onOpenAccessibilitySettings, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
                            Text("3. Enable Accessibility (App Blocker)")
                        }
                        OutlinedButton(onClick = onOpenNotificationSettings, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
                            Text("4. Enable Notification Access")
                        }
                        OutlinedButton(onClick = onOpenBatterySettings, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
                            Text("5. Allow Unrestricted Battery")
                        }
                        OutlinedButton(onClick = onEnableDeviceAdmin, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) {
                            Text("6. Enable Device Admin (Anti-Uninstall)")
                        }
                    }
                }
            }
        }
    }
}
