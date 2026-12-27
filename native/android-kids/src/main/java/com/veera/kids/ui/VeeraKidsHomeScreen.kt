package com.veera.kids.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.veera.kids.data.PermissionSnapshot

@Composable
fun VeeraKidsHomeScreen(
    childName: String,
    avatarId: String,
    childAge: Int,
    deviceId: String,
    guardianLabel: String,
    serverUrl: String,
    isPaired: Boolean,
    isConnected: Boolean,
    focusModeEnabled: Boolean,
    mirrorActive: Boolean,
    mediaActive: Boolean,
    blockedAppsCount: Int,
    blockedDomainsCount: Int,
    permissions: PermissionSnapshot,
    statusMessage: String?,
    onToggleFocusMode: (Boolean) -> Unit,
    onTriggerSos: () -> Unit,
    onRequestAiCheck: () -> Unit,
    onSyncTelemetryNow: () -> Unit,
    onStartLocationService: () -> Unit,
    onToggleMirror: () -> Unit,
    onToggleMediaStream: () -> Unit,
    onOpenPermissions: () -> Unit,
    onOpenEditProfile: () -> Unit,
    onOpenServerSettings: () -> Unit,
    onOpenAbout: () -> Unit,
    onOpenUninstall: () -> Unit,
    onRePair: () -> Unit
) {
    var activeTab by remember { mutableStateOf("home") }
    val avatar = VeeraKidsPalette.avatarById(avatarId)

    Scaffold(
        containerColor = VeeraKidsPalette.Background,
        bottomBar = {
            NavigationBar(containerColor = Color.White, tonalElevation = 4.dp) {
                NavigationBarItem(
                    selected = activeTab == "home",
                    onClick = { activeTab = "home" },
                    icon = { Icon(Icons.Rounded.Home, contentDescription = "Home") },
                    label = { Text("Home") }
                )
                NavigationBarItem(
                    selected = activeTab == "family",
                    onClick = { activeTab = "family" },
                    icon = { Icon(Icons.Rounded.Group, contentDescription = "Family") },
                    label = { Text("Family") }
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
        ) {
            // Curved Blue Header matching the Kids active home layout
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(bottomStart = 32.dp, bottomEnd = 32.dp))
                    .background(
                        Brush.verticalGradient(
                            listOf(VeeraKidsPalette.PrimaryBlue, VeeraKidsPalette.DeepBlue)
                        )
                    )
                    .padding(horizontal = 20.dp, vertical = 20.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(48.dp)
                                    .clip(CircleShape)
                                    .background(avatar.bgColor),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(avatar.emoji, fontSize = 24.sp)
                            }
                            Column {
                                Text(
                                    text = "Hi, $childName",
                                    fontSize = 22.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                                Text(
                                    text = when {
                                        isConnected && isPaired -> "Live sync active · $deviceId"
                                        isConnected -> "Connected · Ready"
                                        else -> "Reconnecting over HTTPS/WSS..."
                                    },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = Color.White.copy(alpha = 0.85f)
                                )
                            }
                        }

                        KidsOverflowMenu(
                            onOpenServerSettings = onOpenServerSettings,
                            onOpenAbout = onOpenAbout,
                            onOpenUninstall = onOpenUninstall,
                            showRePair = true,
                            onRePair = onRePair,
                            showEditProfile = true,
                            onEditProfile = onOpenEditProfile,
                            showPermissions = true,
                            onOpenPermissions = onOpenPermissions,
                            tint = Color.White
                        )
                    }
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                if (!statusMessage.isNullOrBlank()) {
                    StatusBanner(message = statusMessage)
                }

                if (activeTab == "home") {
                    // Supervision Mode Card
                    Surface(
                        shape = RoundedCornerShape(22.dp),
                        color = Color.White,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(40.dp)
                                        .clip(CircleShape)
                                        .background(VeeraKidsPalette.SoftGreenBg),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Shield,
                                        contentDescription = null,
                                        tint = VeeraKidsPalette.Green
                                    )
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = if (isPaired) "Supervision Mode enabled" else "Setup not finished",
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = VeeraKidsPalette.Slate900
                                    )
                                    Text(
                                        text = "$guardianLabel can manage screen time and safety settings on this device.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = VeeraKidsPalette.Slate500
                                    )
                                }
                            }
                            if (permissions.grantedCoreCount < permissions.totalCoreCount) {
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = VeeraKidsPalette.SoftOrangeBg,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { onOpenPermissions() }
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            "${permissions.totalCoreCount - permissions.grantedCoreCount} permission(s) need attention",
                                            style = MaterialTheme.typography.labelLarge,
                                            color = VeeraKidsPalette.Orange
                                        )
                                        Icon(
                                            Icons.Rounded.ChevronRight,
                                            contentDescription = null,
                                            tint = VeeraKidsPalette.Orange
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Focus Mode & Parental Settings rows
                    Surface(
                        shape = RoundedCornerShape(22.dp),
                        color = Color.White,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(vertical = 4.dp)) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { onToggleFocusMode(!focusModeEnabled) }
                                    .padding(horizontal = 18.dp, vertical = 14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(38.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(VeeraKidsPalette.SoftPurpleBg),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.DoNotDisturbOn,
                                        contentDescription = null,
                                        tint = VeeraKidsPalette.Purple
                                    )
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        "Focus Mode",
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                    Text(
                                        if (focusModeEnabled) "On · Distracting apps paused" else "Pause distracting apps for study or sleep",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = VeeraKidsPalette.Slate500
                                    )
                                }
                                Switch(
                                    checked = focusModeEnabled,
                                    onCheckedChange = onToggleFocusMode
                                )
                            }

                            HorizontalDivider(
                                color = VeeraKidsPalette.Background,
                                modifier = Modifier.padding(horizontal = 18.dp)
                            )

                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { onOpenPermissions() }
                                    .padding(horizontal = 18.dp, vertical = 16.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(38.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(VeeraKidsPalette.SoftBlueBg),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Settings,
                                        contentDescription = null,
                                        tint = VeeraKidsPalette.PrimaryBlue
                                    )
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        "Parental Settings",
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                    Text(
                                        "${permissions.grantedCoreCount}/${permissions.totalCoreCount} permissions ready · App icon always visible",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = VeeraKidsPalette.Slate500
                                    )
                                }
                                Icon(
                                    Icons.Rounded.ChevronRight,
                                    contentDescription = null,
                                    tint = VeeraKidsPalette.Slate500
                                )
                            }
                        }
                    }

                    // Live Controls & Emergency SOS
                    Surface(
                        shape = RoundedCornerShape(22.dp),
                        color = Color.White,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                "Live Safety Controls",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = VeeraKidsPalette.Slate900
                            )
                            Button(
                                onClick = onTriggerSos,
                                colors = ButtonDefaults.buttonColors(containerColor = VeeraKidsPalette.Red),
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(50.dp)
                            ) {
                                Icon(Icons.Rounded.Sos, contentDescription = null)
                                Spacer(Modifier.width(8.dp))
                                Text("Send Emergency SOS", fontWeight = FontWeight.Bold)
                            }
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
                                    Icon(Icons.Rounded.Sync, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("Sync Now")
                                }
                            }
                            OutlinedButton(
                                onClick = onRequestAiCheck,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Icon(Icons.Rounded.Psychology, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Run AI Safety Check-In")
                            }
                        }
                    }
                } else {
                    // Family Tab
                    Surface(
                        shape = RoundedCornerShape(22.dp),
                        color = Color.White,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Text(
                                "Family Group & Profile",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )
                            InfoRow("Child Name", "$childName ($childAge yrs)")
                            InfoRow("Guardian", guardianLabel)
                            InfoRow("Device ID", deviceId)
                            InfoRow("Blocked Apps", "$blockedAppsCount rules synced")
                            InfoRow("Restricted Sites", "$blockedDomainsCount domains synced")
                            InfoRow("Core Permissions", "${permissions.grantedCoreCount}/${permissions.totalCoreCount} enabled")
                            InfoRow("Device Admin", if (permissions.deviceAdminActive) "Active" else "Off")
                            InfoRow("Server", serverUrl)

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Button(
                                    onClick = onOpenEditProfile,
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text("Edit Profile")
                                }
                                OutlinedButton(
                                    onClick = onRePair,
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text("Re-pair")
                                }
                            }
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(22.dp),
                        color = VeeraKidsPalette.SoftBlueBg,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                "Transparent Family Protection",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = VeeraKidsPalette.DeepBlue
                            )
                            Text(
                                "No subscriptions required. Veera Kids always shows its icon and foreground notifications so safety monitoring stays open and trusted.",
                                style = MaterialTheme.typography.bodySmall,
                                color = VeeraKidsPalette.DeepBlue
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun InfoRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = VeeraKidsPalette.Slate500)
        Text(
            value,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.SemiBold,
            color = VeeraKidsPalette.Slate900
        )
    }
}
