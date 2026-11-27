package com.bader.challenges.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.bader.challenges.R

object BaderColors {
    val Background = Color(0xFF050403)
    val Surface = Color(0xFF120D05)
    val SurfaceElevated = Color(0xFF1C1408)
    val SurfaceGlass = Color(0xCC120D05)
    val PrimaryGold = Color(0xFFD4AF37)
    val LightGold = Color(0xFFF5DC9A)
    val DeepGold = Color(0xFF8A6420)
    val TextOnGold = Color(0xFF1A1205)
    val AccentViolet = Color(0xFF7C3AED)
    val AccentVioletLight = Color(0xFFC4B5FD)
    val Danger = Color(0xFFEF4444)
    val DangerDark = Color(0xFF7F1D1D)
    val Success = Color(0xFF22C55E)
    val Warning = Color(0xFFF59E0B)
    val TextPrimary = Color(0xFFFDF8EE)
    val TextSecondary = Color(0xB8FDF8EE)
    val TextMuted = Color(0x7AFDF8EE)
    val BorderGold = Color(0x4DD4AF37)
    val BorderSubtle = Color(0x1FFFFFFF)
}

@OptIn(ExperimentalTextApi::class)
val CairoFont = FontFamily(
    Font(
        resId = R.font.cairo_regular,
        weight = FontWeight.Normal,
        variationSettings = FontVariation.Settings(FontVariation.weight(400))
    ),
    Font(
        resId = R.font.cairo_regular,
        weight = FontWeight.Medium,
        variationSettings = FontVariation.Settings(FontVariation.weight(500))
    ),
    Font(
        resId = R.font.cairo_regular,
        weight = FontWeight.SemiBold,
        variationSettings = FontVariation.Settings(FontVariation.weight(600))
    ),
    Font(
        resId = R.font.cairo_regular,
        weight = FontWeight.Bold,
        variationSettings = FontVariation.Settings(FontVariation.weight(700))
    ),
    Font(
        resId = R.font.cairo_regular,
        weight = FontWeight.Black,
        variationSettings = FontVariation.Settings(FontVariation.weight(900))
    )
)

val LalezarFont = FontFamily(
    Font(resId = R.font.lalezar_regular, weight = FontWeight.Normal)
)

private val BaderDarkColorScheme = darkColorScheme(
    primary = BaderColors.PrimaryGold,
    onPrimary = BaderColors.TextOnGold,
    primaryContainer = BaderColors.DeepGold,
    onPrimaryContainer = BaderColors.LightGold,
    secondary = BaderColors.AccentViolet,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFF3B1D7A),
    onSecondaryContainer = BaderColors.AccentVioletLight,
    tertiary = BaderColors.LightGold,
    onTertiary = BaderColors.TextOnGold,
    background = BaderColors.Background,
    onBackground = BaderColors.TextPrimary,
    surface = BaderColors.Surface,
    onSurface = BaderColors.TextPrimary,
    surfaceVariant = BaderColors.SurfaceElevated,
    onSurfaceVariant = BaderColors.TextSecondary,
    error = BaderColors.Danger,
    onError = Color.White,
    outline = BaderColors.BorderGold,
    outlineVariant = BaderColors.BorderSubtle
)

private val BaderTypography = Typography(
    displayLarge = TextStyle(
        fontFamily = LalezarFont,
        fontWeight = FontWeight.Normal,
        fontSize = 38.sp,
        lineHeight = 46.sp
    ),
    displayMedium = TextStyle(
        fontFamily = LalezarFont,
        fontWeight = FontWeight.Normal,
        fontSize = 30.sp,
        lineHeight = 38.sp
    ),
    headlineLarge = TextStyle(
        fontFamily = CairoFont,
        fontWeight = FontWeight.Black,
        fontSize = 24.sp,
        lineHeight = 32.sp
    ),
    headlineMedium = TextStyle(
        fontFamily = CairoFont,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        lineHeight = 28.sp
    ),
    titleLarge = TextStyle(
        fontFamily = CairoFont,
        fontWeight = FontWeight.Bold,
        fontSize = 18.sp,
        lineHeight = 26.sp
    ),
    titleMedium = TextStyle(
        fontFamily = CairoFont,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 24.sp
    ),
    bodyLarge = TextStyle(
        fontFamily = CairoFont,
        fontWeight = FontWeight.Medium,
        fontSize = 15.sp,
        lineHeight = 22.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = CairoFont,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp
    ),
    labelLarge = TextStyle(
        fontFamily = CairoFont,
        fontWeight = FontWeight.Bold,
        fontSize = 14.sp,
        lineHeight = 20.sp
    ),
    labelMedium = TextStyle(
        fontFamily = CairoFont,
        fontWeight = FontWeight.SemiBold,
        fontSize = 12.sp,
        lineHeight = 16.sp
    )
)

@Composable
fun BaderTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = BaderDarkColorScheme,
        typography = BaderTypography,
        content = content
    )
}
