package com.veera.kids.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

enum class WizardStep {
    SPLASH,
    DUAL_APP,
    CONSENT,
    PAIR,
    PROFILE,
    PERMISSIONS,
    BACKGROUND,
    HOME
}

data class KidsAvatarOption(
    val id: String,
    val label: String,
    val emoji: String,
    val bgColor: Color
)

object VeeraKidsPalette {
    val PrimaryBlue = Color(0xFF1E7CF2)
    val DeepBlue = Color(0xFF0B5ED7)
    val SoftBlueBg = Color(0xFFEAF3FF)
    val Green = Color(0xFF16A34A)
    val SoftGreenBg = Color(0xFFDCFCE7)
    val Red = Color(0xFFDC2626)
    val SoftRedBg = Color(0xFFFEE2E2)
    val Orange = Color(0xFFEA580C)
    val SoftOrangeBg = Color(0xFFFFEDD5)
    val Amber = Color(0xFFD97706)
    val Purple = Color(0xFF7C3AED)
    val SoftPurpleBg = Color(0xFFF3E8FF)
    val Slate900 = Color(0xFF0F172A)
    val Slate700 = Color(0xFF334155)
    val Slate500 = Color(0xFF64748B)
    val Slate200 = Color(0xFFE2E8F0)
    val Background = Color(0xFFF4F6FA)
    val Surface = Color(0xFFFFFFFF)

    val Avatars = listOf(
        KidsAvatarOption("pineapple", "Pineapple", "🍍", Color(0xFFFEF3C7)),
        KidsAvatarOption("avocado", "Avocado", "🥑", Color(0xFFDCFCE7)),
        KidsAvatarOption("berry", "Berry", "🍓", Color(0xFFFEE2E2)),
        KidsAvatarOption("mango", "Mango", "🥭", Color(0xFFFFEDD5)),
        KidsAvatarOption("blueberry", "Blueberry", "🫐", Color(0xFFDBEAFE)),
        KidsAvatarOption("peach", "Peach", "🍑", Color(0xFFFFE4E6)),
        KidsAvatarOption("sprout", "Sprout", "🌱", Color(0xFFD1FAE5))
    )

    fun avatarById(id: String): KidsAvatarOption =
        Avatars.firstOrNull { it.id == id } ?: Avatars.first()

    val MonthNames = listOf(
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    )
}

@Composable
fun VeeraKidsTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = VeeraKidsPalette.PrimaryBlue,
            secondary = VeeraKidsPalette.Green,
            error = VeeraKidsPalette.Red,
            surface = VeeraKidsPalette.Surface,
            background = VeeraKidsPalette.Background,
            onPrimary = Color.White,
            onSurface = VeeraKidsPalette.Slate900,
            onBackground = VeeraKidsPalette.Slate900
        ),
        content = content
    )
}
