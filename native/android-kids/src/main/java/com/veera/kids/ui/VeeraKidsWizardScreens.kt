package com.veera.kids.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.veera.kids.data.PermissionSnapshot
import com.veera.kids.data.VeeraPrefs
import kotlinx.coroutines.delay
import java.util.Calendar

@Composable
fun SplashScreen(onFinished: () -> Unit) {
    LaunchedEffect(Unit) {
        delay(1000L)
        onFinished()
    }
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.White)
            .clickable { onFinished() },
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp),
            modifier = Modifier.padding(32.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(96.dp)
                    .clip(RoundedCornerShape(28.dp))
                    .background(
                        Brush.linearGradient(
                            listOf(VeeraKidsPalette.PrimaryBlue, VeeraKidsPalette.DeepBlue)
                        )
                    ),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.Shield,
                    contentDescription = "Veera Kids logo",
                    tint = Color.White,
                    modifier = Modifier.size(54.dp)
                )
            }
            Text(
                text = "Veera Kids",
                fontSize = 28.sp,
                fontWeight = FontWeight.Bold,
                color = VeeraKidsPalette.Slate900
            )
            Text(
                text = "Safeguard your kids, online and in real life",
                style = MaterialTheme.typography.bodyMedium,
                color = VeeraKidsPalette.Slate500,
                textAlign = TextAlign.Center
            )
        }
    }
}

@Composable
fun DualAppDetectedScreen(
    onContinueAsChild: () -> Unit,
    onOpenParentApp: () -> Unit,
    onOpenServerSettings: () -> Unit,
    onOpenAbout: () -> Unit,
    onOpenUninstall: () -> Unit
) {
    var expandedCard by remember { mutableStateOf("child") }

    Scaffold(
        containerColor = VeeraKidsPalette.Background,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "Setup Role",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold
                )
                KidsOverflowMenu(
                    onOpenServerSettings = onOpenServerSettings,
                    onOpenAbout = onOpenAbout,
                    onOpenUninstall = onOpenUninstall
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(56.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(VeeraKidsPalette.SoftBlueBg),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.Smartphone,
                    contentDescription = null,
                    tint = VeeraKidsPalette.PrimaryBlue,
                    modifier = Modifier.size(30.dp)
                )
            }

            Text(
                text = "Both Parent and Child Apps Detected",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = VeeraKidsPalette.Slate900
            )
            Text(
                text = "Both Veera Parental Control and Veera Kids are installed on this phone. Choose how this device will be used.",
                style = MaterialTheme.typography.bodyMedium,
                color = VeeraKidsPalette.Slate500
            )

            // Child's Device card
            RoleSelectorCard(
                title = "Child's Device",
                subtitle = "Keep Veera Kids on this phone to apply safety limits, GPS, and live check-ins.",
                icon = Icons.Rounded.Shield,
                iconBg = VeeraKidsPalette.SoftGreenBg,
                iconTint = VeeraKidsPalette.Green,
                expanded = expandedCard == "child",
                onToggle = { expandedCard = "child" }
            ) {
                Text(
                    text = "Tip: You can uninstall Veera Parental Control from this phone if it is only used by your child.",
                    style = MaterialTheme.typography.bodySmall,
                    color = VeeraKidsPalette.Slate500
                )
                Button(
                    onClick = onContinueAsChild,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Text("Continue as Child's Device", fontWeight = FontWeight.SemiBold)
                }
            }

            // Parent's Device card
            RoleSelectorCard(
                title = "Parent's Device",
                subtitle = "Manage your family devices, rules, screen time, and live map from Veera Parental Control.",
                icon = Icons.Rounded.FamilyRestroom,
                iconBg = VeeraKidsPalette.SoftBlueBg,
                iconTint = VeeraKidsPalette.PrimaryBlue,
                expanded = expandedCard == "parent",
                onToggle = { expandedCard = "parent" }
            ) {
                Text(
                    text = "Install Veera Kids on your child's phone instead, and pair it using the 9-digit binding code shown in the parent app.",
                    style = MaterialTheme.typography.bodySmall,
                    color = VeeraKidsPalette.Slate500
                )
                OutlinedButton(
                    onClick = onOpenParentApp,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                ) {
                    Text("Open Veera Parental Control", fontWeight = FontWeight.SemiBold)
                }
            }

            TextButton(
                onClick = onContinueAsChild,
                modifier = Modifier.align(Alignment.CenterHorizontally)
            ) {
                Text("Take a Tour of Kids Setup")
            }
        }
    }
}

@Composable
private fun RoleSelectorCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    iconBg: Color,
    iconTint: Color,
    expanded: Boolean,
    onToggle: () -> Unit,
    expandedContent: @Composable ColumnScope.() -> Unit
) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = Color.White,
        border = BorderStroke(
            width = if (expanded) 1.5.dp else 1.dp,
            color = if (expanded) VeeraKidsPalette.PrimaryBlue else VeeraKidsPalette.Slate200
        ),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onToggle() }
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Box(
                    modifier = Modifier
                        .size(44.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(iconBg),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(icon, contentDescription = null, tint = iconTint)
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    Text(subtitle, style = MaterialTheme.typography.bodySmall, color = VeeraKidsPalette.Slate500)
                }
                Icon(
                    imageVector = if (expanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                    contentDescription = null,
                    tint = VeeraKidsPalette.Slate500
                )
            }
            AnimatedVisibility(visible = expanded) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    expandedContent()
                }
            }
        }
    }
}

@Composable
fun GuardianConsentScreen(
    initialAccepted: Boolean,
    onAccept: () -> Unit,
    onOpenServerSettings: () -> Unit,
    onOpenAbout: () -> Unit,
    onOpenUninstall: () -> Unit
) {
    var accepted by remember(initialAccepted) { mutableStateOf(initialAccepted) }

    Scaffold(
        containerColor = Color.White,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.End
            ) {
                KidsOverflowMenu(
                    onOpenServerSettings = onOpenServerSettings,
                    onOpenAbout = onOpenAbout,
                    onOpenUninstall = onOpenUninstall
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(
                modifier = Modifier
                    .size(112.dp)
                    .clip(CircleShape)
                    .background(VeeraKidsPalette.SoftBlueBg),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.Shield,
                    contentDescription = null,
                    tint = VeeraKidsPalette.PrimaryBlue,
                    modifier = Modifier.size(62.dp)
                )
            }

            Text(
                text = "Guardian Consent",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = VeeraKidsPalette.Slate900
            )
            Text(
                text = "Before pairing this device with Veera Parental Control, confirm that you are the parent or legal guardian of the device user.",
                style = MaterialTheme.typography.bodyMedium,
                color = VeeraKidsPalette.Slate700,
                textAlign = TextAlign.Center
            )

            Surface(
                shape = RoundedCornerShape(18.dp),
                color = VeeraKidsPalette.Background,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        "What Veera Kids shares with your parent app:",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold
                    )
                    BulletPoint("Live GPS location, battery level, and daily app usage")
                    BulletPoint("App blocks, Focus Mode, and downtime schedules")
                    BulletPoint("Synced notifications and optional Call/SMS logs")
                    BulletPoint("Live screen, camera, or audio previews when started")
                    Spacer(Modifier.height(2.dp))
                    Text(
                        "Transparency guarantee: Veera Kids always keeps its launcher icon and active protection notification visible. Hidden/stealth mode is not supported.",
                        style = MaterialTheme.typography.bodySmall,
                        color = VeeraKidsPalette.PrimaryBlue,
                        fontWeight = FontWeight.Medium
                    )
                }
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { accepted = !accepted }
                    .padding(vertical = 4.dp)
            ) {
                Checkbox(checked = accepted, onCheckedChange = { accepted = it })
                Spacer(Modifier.width(6.dp))
                Text(
                    text = "I confirm I am the parent or legal guardian and agree to visible family monitoring.",
                    style = MaterialTheme.typography.bodySmall,
                    color = VeeraKidsPalette.Slate700
                )
            }

            Button(
                onClick = onAccept,
                enabled = accepted,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
            ) {
                Text("Accept & Continue", fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
            }
        }
    }
}

@Composable
private fun BulletPoint(text: String) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.Top
    ) {
        Icon(
            imageVector = Icons.Rounded.CheckCircle,
            contentDescription = null,
            tint = VeeraKidsPalette.Green,
            modifier = Modifier
                .padding(top = 2.dp)
                .size(16.dp)
        )
        Text(text, style = MaterialTheme.typography.bodySmall, color = VeeraKidsPalette.Slate700)
    }
}

@Composable
fun FamilyBindingScreen(
    serverUrl: String,
    isConnected: Boolean,
    isBusy: Boolean,
    errorMessage: String?,
    onBack: () -> Unit,
    onSubmitCode: (String) -> Unit,
    onOpenHelp: () -> Unit,
    onOpenServerSettings: () -> Unit,
    onOpenAbout: () -> Unit,
    onOpenUninstall: () -> Unit,
    onSkipToHomeIfPaired: (() -> Unit)? = null
) {
    var code by remember { mutableStateOf("") }
    val focusRequester = remember { FocusRequester() }

    LaunchedEffect(Unit) {
        runCatching { focusRequester.requestFocus() }
    }

    Scaffold(
        containerColor = Color.White,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.Rounded.ArrowBack, contentDescription = "Back")
                }
                KidsOverflowMenu(
                    onOpenServerSettings = onOpenServerSettings,
                    onOpenAbout = onOpenAbout,
                    onOpenUninstall = onOpenUninstall
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                text = "Join Your Family Group",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = VeeraKidsPalette.Slate900,
                textAlign = TextAlign.Center
            )
            Text(
                text = "Enter the 9-digit binding code shown in Veera Parental Control.",
                style = MaterialTheme.typography.bodyMedium,
                color = VeeraKidsPalette.Slate500,
                textAlign = TextAlign.Center
            )

            // Segmented 3-3-3 code slots powered by a single hidden BasicTextField
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { runCatching { focusRequester.requestFocus() } }
                    .padding(vertical = 8.dp),
                contentAlignment = Alignment.Center
            ) {
                BasicTextField(
                    value = code,
                    onValueChange = { next ->
                        code = next.filter(Char::isDigit).take(9)
                    },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier
                        .size(1.dp)
                        .alpha(0.01f)
                        .focusRequester(focusRequester)
                )

                Row(
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    repeat(3) { group ->
                        Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                            repeat(3) { offset ->
                                val idx = group * 3 + offset
                                val ch = code.getOrNull(idx)?.toString().orEmpty()
                                val isActive = idx == code.length
                                val hasError = !errorMessage.isNullOrBlank()
                                Box(
                                    modifier = Modifier
                                        .size(width = 30.dp, height = 44.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(VeeraKidsPalette.Background)
                                        .border(
                                            width = if (isActive) 2.dp else 1.dp,
                                            color = when {
                                                hasError -> VeeraKidsPalette.Red
                                                isActive -> VeeraKidsPalette.PrimaryBlue
                                                ch.isNotEmpty() -> VeeraKidsPalette.Slate700
                                                else -> VeeraKidsPalette.Slate200
                                            },
                                            shape = RoundedCornerShape(10.dp)
                                        ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = ch,
                                        fontSize = 20.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = VeeraKidsPalette.Slate900
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (!errorMessage.isNullOrBlank()) {
                StatusBanner(message = errorMessage, isError = true)
            }

            TextButton(onClick = onOpenHelp) {
                Icon(
                    imageVector = Icons.Rounded.HelpOutline,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(6.dp))
                Text("Where can I get the binding code?")
            }

            Button(
                onClick = { onSubmitCode(code) },
                enabled = code.length == 9 && !isBusy,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
            ) {
                if (isBusy) {
                    CircularProgressIndicator(
                        color = Color.White,
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(Modifier.width(10.dp))
                    Text("Binding Device...")
                } else {
                    Text("OK", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
            }

            if (onSkipToHomeIfPaired != null) {
                TextButton(onClick = onSkipToHomeIfPaired) {
                    Text("Cancel and keep current pairing")
                }
            }

            Spacer(Modifier.height(6.dp))
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = VeeraKidsPalette.Background,
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onOpenServerSettings() }
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Lock,
                        contentDescription = null,
                        tint = if (isConnected) VeeraKidsPalette.Green else VeeraKidsPalette.Amber,
                        modifier = Modifier.size(18.dp)
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (isConnected) "Connected over HTTPS/WSS" else "Tap to check server URL",
                            style = MaterialTheme.typography.labelLarge,
                            color = VeeraKidsPalette.Slate900
                        )
                        Text(
                            text = serverUrl,
                            style = MaterialTheme.typography.bodySmall,
                            color = VeeraKidsPalette.Slate500,
                            maxLines = 1
                        )
                    }
                    Icon(
                        imageVector = Icons.Rounded.ChevronRight,
                        contentDescription = null,
                        tint = VeeraKidsPalette.Slate500
                    )
                }
            }
        }
    }
}

@Composable
fun ChildProfileScreen(
    initialName: String,
    initialAvatarId: String,
    initialBirthYear: Int,
    initialBirthMonth: Int,
    showBack: Boolean,
    onBack: () -> Unit,
    onSave: (name: String, avatarId: String, birthYear: Int, birthMonth: Int) -> Unit
) {
    var name by remember(initialName) { mutableStateOf(initialName) }
    var selectedAvatar by remember(initialAvatarId) { mutableStateOf(initialAvatarId) }
    var birthYear by remember(initialBirthYear) { mutableStateOf(initialBirthYear) }
    var birthMonth by remember(initialBirthMonth) { mutableStateOf(initialBirthMonth) }
    var yearExpanded by remember { mutableStateOf(false) }
    var monthExpanded by remember { mutableStateOf(false) }

    val currentYear = Calendar.getInstance().get(Calendar.YEAR)
    val years = (currentYear - 4 downTo currentYear - 17).toList()
    val age = VeeraPrefs.computeAge(birthYear, birthMonth)

    Scaffold(
        containerColor = Color.White,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (showBack) {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Rounded.ArrowBack, contentDescription = "Back")
                    }
                } else {
                    Spacer(Modifier.width(12.dp))
                }
                Text(
                    "Edit Child's Profile",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            val activeAvatar = VeeraKidsPalette.avatarById(selectedAvatar)
            Box(
                modifier = Modifier
                    .size(92.dp)
                    .clip(CircleShape)
                    .background(activeAvatar.bgColor)
                    .border(3.dp, VeeraKidsPalette.PrimaryBlue, CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Text(activeAvatar.emoji, fontSize = 44.sp)
            }

            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    "Choose Avatar",
                    style = MaterialTheme.typography.labelLarge,
                    color = VeeraKidsPalette.Slate700
                )
                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(VeeraKidsPalette.Avatars) { option ->
                        val isSelected = option.id == selectedAvatar
                        Box(
                            modifier = Modifier
                                .size(54.dp)
                                .clip(CircleShape)
                                .background(option.bgColor)
                                .border(
                                    width = if (isSelected) 2.5.dp else 1.dp,
                                    color = if (isSelected) VeeraKidsPalette.PrimaryBlue else VeeraKidsPalette.Slate200,
                                    shape = CircleShape
                                )
                                .clickable { selectedAvatar = option.id },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(option.emoji, fontSize = 26.sp)
                        }
                    }
                }
            }

            OutlinedTextField(
                value = name,
                onValueChange = { name = it.take(40) },
                label = { Text("Child's Name") },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    "Date of birth ($age years old)",
                    style = MaterialTheme.typography.labelLarge,
                    color = VeeraKidsPalette.Slate700
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(modifier = Modifier.weight(1f)) {
                        OutlinedButton(
                            onClick = { yearExpanded = true },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(50.dp)
                        ) {
                            Text(birthYear.toString())
                            Spacer(Modifier.width(4.dp))
                            Icon(Icons.Rounded.ExpandMore, contentDescription = null)
                        }
                        DropdownMenu(
                            expanded = yearExpanded,
                            onDismissRequest = { yearExpanded = false }
                        ) {
                            years.forEach { y ->
                                DropdownMenuItem(
                                    text = { Text(y.toString()) },
                                    onClick = {
                                        birthYear = y
                                        yearExpanded = false
                                    }
                                )
                            }
                        }
                    }
                    Box(modifier = Modifier.weight(1f)) {
                        OutlinedButton(
                            onClick = { monthExpanded = true },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(50.dp)
                        ) {
                            Text(VeeraKidsPalette.MonthNames.getOrElse(birthMonth - 1) { "Jan" })
                            Spacer(Modifier.width(4.dp))
                            Icon(Icons.Rounded.ExpandMore, contentDescription = null)
                        }
                        DropdownMenu(
                            expanded = monthExpanded,
                            onDismissRequest = { monthExpanded = false }
                        ) {
                            VeeraKidsPalette.MonthNames.forEachIndexed { idx, m ->
                                DropdownMenuItem(
                                    text = { Text(m) },
                                    onClick = {
                                        birthMonth = idx + 1
                                        monthExpanded = false
                                    }
                                )
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(6.dp))
            Button(
                onClick = { onSave(name.trim().ifBlank { VeeraPrefs.defaultDeviceLabel() }, selectedAvatar, birthYear, birthMonth) },
                enabled = name.isNotBlank(),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
            ) {
                Text("Done", fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
        }
    }
}

@Composable
fun PermissionsChecklistScreen(
    permissions: PermissionSnapshot,
    callSmsEnabled: Boolean,
    showBack: Boolean,
    onBack: () -> Unit,
    onOpenHelp: () -> Unit,
    onRequestAccessibility: () -> Unit,
    onRequestOverlay: () -> Unit,
    onRequestCoreRuntime: () -> Unit,
    onToggleCallSms: () -> Unit,
    onRequestUsageAccess: () -> Unit,
    onRequestNotificationListener: () -> Unit,
    onStartScreenMirror: () -> Unit,
    mirrorActive: Boolean,
    onDone: () -> Unit,
    onSkip: () -> Unit
) {
    Scaffold(
        containerColor = VeeraKidsPalette.Background,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color.White)
                    .padding(horizontal = 8.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (showBack) {
                        IconButton(onClick = onBack) {
                            Icon(Icons.Rounded.ArrowBack, contentDescription = "Back")
                        }
                    } else {
                        Spacer(Modifier.width(12.dp))
                    }
                    Column {
                        Text(
                            "Required Permissions",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            "${permissions.grantedCoreCount}/${permissions.totalCoreCount} core permissions enabled",
                            style = MaterialTheme.typography.labelSmall,
                            color = VeeraKidsPalette.Slate500
                        )
                    }
                }
                TextButton(onClick = onOpenHelp) {
                    Icon(Icons.Rounded.HelpOutline, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Help")
                }
            }
        },
        bottomBar = {
            Surface(color = Color.White, tonalElevation = 4.dp) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Button(
                        onClick = onDone,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                    ) {
                        Text("Done", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    }
                    TextButton(
                        onClick = onSkip,
                        modifier = Modifier.align(Alignment.CenterHorizontally)
                    ) {
                        Text("Skip for now", color = VeeraKidsPalette.Slate500)
                    }
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = VeeraKidsPalette.SoftBlueBg,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    "Enable the features you want to manage. Veera Kids always shows a visible app icon and notification while active.",
                    style = MaterialTheme.typography.bodySmall,
                    color = VeeraKidsPalette.DeepBlue,
                    modifier = Modifier.padding(12.dp)
                )
            }

            PermissionGroupCard(
                title = "Usage Limits & Focus Mode",
                icon = Icons.Rounded.Shield,
                iconBg = VeeraKidsPalette.SoftRedBg,
                iconTint = VeeraKidsPalette.Red
            ) {
                PermissionToggleRow(
                    title = "Accessibility Permission",
                    subtitle = "Enforce app blocks, Focus Mode, and downtime schedules",
                    granted = permissions.accessibilityEnabled,
                    onClick = onRequestAccessibility
                )
                PermissionToggleRow(
                    title = "Display Over Other Apps",
                    subtitle = "Allow timely limit overlays when time runs out",
                    granted = permissions.overlayGranted,
                    onClick = onRequestOverlay
                )
            }

            PermissionGroupCard(
                title = "Screen Mirroring",
                icon = Icons.Rounded.Visibility,
                iconBg = VeeraKidsPalette.SoftBlueBg,
                iconTint = VeeraKidsPalette.PrimaryBlue
            ) {
                PermissionToggleRow(
                    title = "Accessibility Permission",
                    subtitle = "Required for safe remote device limits",
                    granted = permissions.accessibilityEnabled,
                    onClick = onRequestAccessibility
                )
                PermissionToggleRow(
                    title = if (mirrorActive) "Live Screen Sharing Active" else "Enable Screen Capture",
                    subtitle = "Share screen preview with visible Android consent",
                    granted = mirrorActive,
                    onClick = onStartScreenMirror
                )
            }

            PermissionGroupCard(
                title = "Remote Camera",
                icon = Icons.Rounded.CameraAlt,
                iconBg = VeeraKidsPalette.SoftBlueBg,
                iconTint = VeeraKidsPalette.PrimaryBlue
            ) {
                PermissionToggleRow(
                    title = "Camera Permission",
                    subtitle = "Allow parent-initiated camera check-ins",
                    granted = permissions.cameraGranted,
                    onClick = onRequestCoreRuntime
                )
            }

            PermissionGroupCard(
                title = "One-Way Audio",
                icon = Icons.Rounded.Mic,
                iconBg = VeeraKidsPalette.SoftGreenBg,
                iconTint = VeeraKidsPalette.Green
            ) {
                PermissionToggleRow(
                    title = "Record Audio Permission",
                    subtitle = "Allow surroundings check-in audio stream",
                    granted = permissions.audioGranted,
                    onClick = onRequestCoreRuntime
                )
            }

            PermissionGroupCard(
                title = "Calls & SMS (Optional)",
                icon = Icons.Rounded.Call,
                iconBg = VeeraKidsPalette.SoftPurpleBg,
                iconTint = VeeraKidsPalette.Purple
            ) {
                PermissionToggleRow(
                    title = "Call Logs & SMS Sync",
                    subtitle = if (permissions.callSmsGranted && callSmsEnabled) {
                        "Syncing call & SMS safety logs"
                    } else {
                        "Grant to review call & SMS history in parent app"
                    },
                    granted = permissions.callSmsGranted && callSmsEnabled,
                    onClick = onToggleCallSms
                )
            }

            PermissionGroupCard(
                title = "Device Activity",
                icon = Icons.Rounded.Assessment,
                iconBg = VeeraKidsPalette.SoftBlueBg,
                iconTint = VeeraKidsPalette.PrimaryBlue
            ) {
                PermissionToggleRow(
                    title = "Usage Access Permission",
                    subtitle = "Track daily screen time and top used apps",
                    granted = permissions.usageAccessGranted,
                    onClick = onRequestUsageAccess
                )
            }

            PermissionGroupCard(
                title = "Sync Notifications",
                icon = Icons.Rounded.Notifications,
                iconBg = VeeraKidsPalette.SoftOrangeBg,
                iconTint = VeeraKidsPalette.Orange
            ) {
                PermissionToggleRow(
                    title = "Access to Notifications",
                    subtitle = "Mirror incoming alerts and detect safety risks",
                    granted = permissions.notificationListenerEnabled,
                    onClick = onRequestNotificationListener
                )
            }

            PermissionGroupCard(
                title = "Location Tracker & Alerts",
                icon = Icons.Rounded.LocationOn,
                iconBg = VeeraKidsPalette.SoftGreenBg,
                iconTint = VeeraKidsPalette.Green
            ) {
                PermissionToggleRow(
                    title = "Location Permission",
                    subtitle = "Live GPS, route history, and geofence alerts",
                    granted = permissions.locationGranted,
                    onClick = onRequestCoreRuntime
                )
                PermissionToggleRow(
                    title = "Protection Notifications",
                    subtitle = "Keep active safety status & SOS alerts visible",
                    granted = permissions.postNotificationsGranted,
                    onClick = onRequestCoreRuntime
                )
            }
        }
    }
}

@Composable
private fun PermissionGroupCard(
    title: String,
    icon: ImageVector,
    iconBg: Color,
    iconTint: Color,
    content: @Composable ColumnScope.() -> Unit
) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = Color.White,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(34.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(iconBg),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(20.dp))
                }
                Text(
                    title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = VeeraKidsPalette.Slate900
                )
            }
            content()
        }
    }
}

@Composable
private fun PermissionToggleRow(
    title: String,
    subtitle: String,
    granted: Boolean,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(VeeraKidsPalette.Background)
            .clickable { onClick() }
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                title,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.SemiBold,
                color = VeeraKidsPalette.Slate900
            )
            Text(
                subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = VeeraKidsPalette.Slate500
            )
        }
        Switch(
            checked = granted,
            onCheckedChange = { onClick() },
            colors = SwitchDefaults.colors(
                checkedThumbColor = Color.White,
                checkedTrackColor = VeeraKidsPalette.Green
            )
        )
    }
}

@Composable
fun BackgroundSetupScreen(
    permissions: PermissionSnapshot,
    onBack: () -> Unit,
    onRequestDeviceAdmin: () -> Unit,
    onRequestBatteryOptimization: () -> Unit,
    onOpenPowerSaving: () -> Unit,
    onDone: () -> Unit
) {
    Scaffold(
        containerColor = Color.White,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.Rounded.ArrowBack, contentDescription = "Back")
                }
                Text(
                    "Final Step",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                "You've completed basic settings",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = VeeraKidsPalette.Slate900
            )
            Text(
                "Just one more step to keep location tracking, Focus Mode, and SOS reliable in the background.",
                style = MaterialTheme.typography.bodyMedium,
                color = VeeraKidsPalette.Slate500
            )

            PermissionGroupCard(
                title = "Background Reliability (${permissions.persistenceGrantedCount}/3 ready)",
                icon = Icons.Rounded.Bolt,
                iconBg = VeeraKidsPalette.SoftGreenBg,
                iconTint = VeeraKidsPalette.Green
            ) {
                PermissionToggleRow(
                    title = "Device Admin Permission",
                    subtitle = "Helps prevent accidental uninstall and allows remote lock",
                    granted = permissions.deviceAdminActive,
                    onClick = onRequestDeviceAdmin
                )
                PermissionToggleRow(
                    title = "Ignore Battery Optimization",
                    subtitle = "Prevents Android from pausing Veera Kids in sleep mode",
                    granted = permissions.ignoringBatteryOptimizations,
                    onClick = onRequestBatteryOptimization
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(VeeraKidsPalette.Background)
                        .clickable { onOpenPowerSaving() }
                        .padding(horizontal = 12.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            "Disable Power-Saving Mode",
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            if (permissions.powerSaveModeActive) {
                                "Currently ON — tap Settings to turn off"
                            } else {
                                "Currently OFF — good for live GPS"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = if (permissions.powerSaveModeActive) VeeraKidsPalette.Amber else VeeraKidsPalette.Green
                        )
                    }
                    OutlinedButton(onClick = onOpenPowerSaving, shape = RoundedCornerShape(10.dp)) {
                        Text("Settings")
                    }
                }
            }

            Surface(
                shape = RoundedCornerShape(14.dp),
                color = VeeraKidsPalette.SoftBlueBg,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Info,
                        contentDescription = null,
                        tint = VeeraKidsPalette.PrimaryBlue
                    )
                    Text(
                        "Veera Kids keeps its home screen icon and ongoing safety notification visible at all times.",
                        style = MaterialTheme.typography.bodySmall,
                        color = VeeraKidsPalette.DeepBlue
                    )
                }
            }

            Spacer(Modifier.height(8.dp))
            Button(
                onClick = onDone,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
            ) {
                Text("Done & Open Veera Kids", fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
        }
    }
}
