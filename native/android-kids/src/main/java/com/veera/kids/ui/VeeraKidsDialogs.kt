package com.veera.kids.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

@Composable
fun KidsOverflowMenu(
    onOpenServerSettings: () -> Unit,
    onOpenAbout: () -> Unit,
    onOpenUninstall: () -> Unit,
    showRePair: Boolean = false,
    onRePair: () -> Unit = {},
    showEditProfile: Boolean = false,
    onEditProfile: () -> Unit = {},
    showPermissions: Boolean = false,
    onOpenPermissions: () -> Unit = {},
    tint: androidx.compose.ui.graphics.Color = VeeraKidsPalette.Slate700
) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        IconButton(onClick = { expanded = true }) {
            Icon(
                imageVector = Icons.Rounded.MoreVert,
                contentDescription = "More options",
                tint = tint
            )
        }
        DropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false }
        ) {
            if (showPermissions) {
                DropdownMenuItem(
                    text = { Text("Check Required Permissions") },
                    onClick = {
                        expanded = false
                        onOpenPermissions()
                    }
                )
            }
            if (showEditProfile) {
                DropdownMenuItem(
                    text = { Text("Edit Child Profile") },
                    onClick = {
                        expanded = false
                        onEditProfile()
                    }
                )
            }
            DropdownMenuItem(
                text = { Text("Server Settings (HTTPS)") },
                onClick = {
                    expanded = false
                    onOpenServerSettings()
                }
            )
            if (showRePair) {
                DropdownMenuItem(
                    text = { Text("Re-pair Device") },
                    onClick = {
                        expanded = false
                        onRePair()
                    }
                )
            }
            DropdownMenuItem(
                text = { Text("About Veera Kids") },
                onClick = {
                    expanded = false
                    onOpenAbout()
                }
            )
            DropdownMenuItem(
                text = { Text("Uninstall Veera Kids", color = VeeraKidsPalette.Red) },
                onClick = {
                    expanded = false
                    onOpenUninstall()
                }
            )
        }
    }
}

@Composable
fun ServerUrlDialog(
    currentUrl: String,
    onDismiss: () -> Unit,
    onSave: (String) -> Unit
) {
    var input by remember(currentUrl) { mutableStateOf(currentUrl) }
    val valid = input.trim().startsWith("https://")
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Cloud Server URL (HTTPS)", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Connect Veera Kids to your personal Veera Parental Control server over encrypted HTTPS/WSS.",
                    style = MaterialTheme.typography.bodySmall,
                    color = VeeraKidsPalette.Slate500
                )
                OutlinedTextField(
                    value = input,
                    onValueChange = { input = it },
                    label = { Text("https://your-veera-server") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                if (!valid && input.isNotBlank()) {
                    Text(
                        "Server URL must start with https://",
                        style = MaterialTheme.typography.labelSmall,
                        color = VeeraKidsPalette.Red
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    onSave(input.trim().trimEnd('/'))
                    onDismiss()
                },
                enabled = valid
            ) {
                Text("Save & Reconnect")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
fun BindingHelpDialog(onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Where to get the binding code", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("1. Open Veera Parental Control on your parent phone or Windows PC.")
                Text("2. Go to the My tab or tap the + button to add a child device.")
                Text("3. Copy the 9-digit binding code shown on screen and enter it here.")
                Text(
                    "Codes expire after 15 minutes for security. Tap Regenerate in the parent app if a code is expired.",
                    style = MaterialTheme.typography.bodySmall,
                    color = VeeraKidsPalette.Slate500
                )
            }
        },
        confirmButton = {
            Button(onClick = onDismiss) { Text("Got it") }
        }
    )
}

@Composable
fun PermissionsHelpDialog(onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Tips for granting permissions", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("• If Android blocks Accessibility or Notification Access as a 'Restricted setting', open App Info → top-right ⋮ → Allow restricted settings.")
                Text("• For Usage Limits and Focus Mode, enable both Accessibility and Display Over Other Apps.")
                Text("• Keep battery optimization set to Unrestricted so location & SOS remain responsive.")
                Text(
                    "Veera Kids always keeps its launcher icon and active protection notification visible.",
                    style = MaterialTheme.typography.bodySmall,
                    color = VeeraKidsPalette.PrimaryBlue
                )
            }
        },
        confirmButton = {
            Button(onClick = onDismiss) { Text("Close") }
        }
    )
}

@Composable
fun AboutVeeraKidsDialog(
    versionName: String,
    deviceId: String,
    serverUrl: String,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("About Veera Kids", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Version: $versionName")
                Text("Device ID: $deviceId")
                Text(
                    "Server: $serverUrl",
                    style = MaterialTheme.typography.bodySmall,
                    color = VeeraKidsPalette.Slate500
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    "Personal family safety app with transparent, visible monitoring and no subscriptions. Veera Kids never hides its icon or system notifications.",
                    style = MaterialTheme.typography.bodySmall,
                    color = VeeraKidsPalette.Slate700
                )
            }
        },
        confirmButton = {
            Button(onClick = onDismiss) { Text("Done") }
        }
    )
}

@Composable
fun StatusBanner(message: String, isError: Boolean = false) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = if (isError) VeeraKidsPalette.SoftRedBg else VeeraKidsPalette.SoftBlueBg,
        modifier = Modifier.fillMaxWidth()
    ) {
        Text(
            text = message,
            style = MaterialTheme.typography.bodySmall,
            color = if (isError) VeeraKidsPalette.Red else VeeraKidsPalette.DeepBlue,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)
        )
    }
}
