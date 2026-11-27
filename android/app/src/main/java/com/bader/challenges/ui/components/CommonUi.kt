package com.bader.challenges.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.WorkspacePremium
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.SubcomposeAsyncImage
import com.bader.challenges.R
import com.bader.challenges.data.model.AppToast
import com.bader.challenges.data.model.ConnectionStatus
import com.bader.challenges.data.model.VipMember
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.theme.LalezarFont
import com.bader.challenges.util.CategoryMeta
import com.bader.challenges.util.VipHelper
import kotlin.math.abs
import kotlin.random.Random

@Composable
fun GlassCard(
    modifier: Modifier = Modifier,
    borderColor: Color = BaderColors.BorderGold,
    containerColor: Color = BaderColors.SurfaceGlass,
    cornerRadius: Dp = 22.dp,
    contentPadding: PaddingValues = PaddingValues(16.dp),
    content: @Composable ColumnScope.() -> Unit
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(cornerRadius),
        color = containerColor,
        border = BorderStroke(1.dp, borderColor),
        tonalElevation = 0.dp
    ) {
        Column(modifier = Modifier.padding(contentPadding), content = content)
    }
}

@Composable
fun GoldButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false,
    icon: (@Composable () -> Unit)? = null,
    height: Dp = 52.dp
) {
    Button(
        onClick = onClick,
        enabled = enabled && !loading,
        modifier = modifier.height(height),
        shape = RoundedCornerShape(16.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = BaderColors.PrimaryGold,
            contentColor = BaderColors.TextOnGold,
            disabledContainerColor = BaderColors.DeepGold.copy(alpha = 0.45f),
            disabledContentColor = BaderColors.TextOnGold.copy(alpha = 0.65f)
        ),
        contentPadding = PaddingValues(horizontal = 18.dp, vertical = 10.dp)
    ) {
        if (loading) {
            CircularProgressIndicator(
                modifier = Modifier.size(20.dp),
                color = BaderColors.TextOnGold,
                strokeWidth = 2.5.dp
            )
            Spacer(Modifier.width(8.dp))
        } else if (icon != null) {
            icon()
            Spacer(Modifier.width(8.dp))
        }
        Text(
            text = text,
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Black),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun VioletButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: (@Composable () -> Unit)? = null,
    height: Dp = 48.dp
) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.height(height),
        shape = RoundedCornerShape(16.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = BaderColors.AccentViolet,
            contentColor = Color.White,
            disabledContainerColor = BaderColors.AccentViolet.copy(alpha = 0.35f),
            disabledContentColor = Color.White.copy(alpha = 0.55f)
        )
    ) {
        if (icon != null) {
            icon()
            Spacer(Modifier.width(6.dp))
        }
        Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun CrimsonButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: (@Composable () -> Unit)? = null,
    height: Dp = 48.dp
) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.height(height),
        shape = RoundedCornerShape(16.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = BaderColors.Danger,
            contentColor = Color.White,
            disabledContainerColor = BaderColors.Danger.copy(alpha = 0.35f),
            disabledContentColor = Color.White.copy(alpha = 0.55f)
        )
    ) {
        if (icon != null) {
            icon()
            Spacer(Modifier.width(6.dp))
        }
        Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun DarkButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: (@Composable () -> Unit)? = null,
    borderColor: Color = BaderColors.BorderSubtle,
    height: Dp = 46.dp
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.height(height),
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, borderColor),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = Color(0x14FFFFFF),
            contentColor = BaderColors.TextPrimary,
            disabledContentColor = BaderColors.TextMuted
        )
    ) {
        if (icon != null) {
            icon()
            Spacer(Modifier.width(6.dp))
        }
        Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

private val AVATAR_PALETTE = listOf(
    Color(0xFFD4AF37),
    Color(0xFF7C3AED),
    Color(0xFFEC4899),
    Color(0xFF06B6D4),
    Color(0xFFF97316),
    Color(0xFF10B981)
)

@Composable
fun AvatarImage(
    id: String,
    name: String,
    avatarPath: String?,
    baseUrl: String,
    size: Dp = 44.dp,
    borderColor: Color = BaderColors.BorderGold
) {
    val resolvedUrl = remember(baseUrl, avatarPath) { VipHelper.resolveImageUrl(baseUrl, avatarPath) }
    val bgColor = remember(id) { AVATAR_PALETTE[abs(id.hashCode()) % AVATAR_PALETTE.size] }
    val initial = remember(name) { name.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "؟" }

    Box(
        modifier = Modifier
            .size(size)
            .clip(CircleShape)
            .background(bgColor.copy(alpha = 0.25f))
            .border(1.5.dp, borderColor, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        if (resolvedUrl != null) {
            SubcomposeAsyncImage(
                model = resolvedUrl,
                contentDescription = name,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
                loading = {
                    Text(initial, fontWeight = FontWeight.Black, color = BaderColors.LightGold, fontSize = (size.value * 0.42f).sp)
                },
                error = {
                    Text(initial, fontWeight = FontWeight.Black, color = BaderColors.LightGold, fontSize = (size.value * 0.42f).sp)
                }
            )
        } else {
            Text(
                text = initial,
                fontWeight = FontWeight.Black,
                color = BaderColors.LightGold,
                fontSize = (size.value * 0.42f).sp
            )
        }
    }
}

@Composable
fun VipNameRow(
    name: String,
    vip: VipMember?,
    modifier: Modifier = Modifier,
    fontSize: TextUnit = 16.sp,
    useDisplayFont: Boolean = false
) {
    val colors = remember(vip?.theme) { VipHelper.vipColors(vip?.theme) }
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        if (vip != null) {
            Icon(
                imageVector = Icons.Rounded.WorkspacePremium,
                contentDescription = vip.badge,
                tint = colors.crownColor,
                modifier = Modifier.size(18.dp)
            )
        }
        Text(
            text = name,
            color = if (vip != null) colors.nameColor else BaderColors.TextPrimary,
            fontFamily = if (useDisplayFont) LalezarFont else MaterialTheme.typography.titleMedium.fontFamily,
            fontWeight = if (useDisplayFont) FontWeight.Normal else FontWeight.Bold,
            fontSize = fontSize,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false)
        )
        if (vip != null && vip.badge.isNotBlank()) {
            Surface(
                shape = RoundedCornerShape(8.dp),
                color = colors.badgeBg,
                border = BorderStroke(1.dp, colors.badgeBorder)
            ) {
                Text(
                    text = vip.badge,
                    color = colors.badgeText,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Black,
                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                )
            }
        }
    }
}

@Composable
fun VipBannerSurface(
    vip: VipMember?,
    baseUrl: String,
    modifier: Modifier = Modifier,
    cornerRadius: Dp = 20.dp,
    content: @Composable BoxScope.() -> Unit
) {
    val bannerUrl = remember(baseUrl, vip) { vip?.let { VipHelper.vipBannerUrl(baseUrl, it) } }
    val colors = remember(vip?.theme) { VipHelper.vipColors(vip?.theme) }

    Box(
        modifier = modifier
            .clip(RoundedCornerShape(cornerRadius))
            .background(if (vip != null) colors.cardTint else BaderColors.SurfaceGlass)
            .border(
                width = if (vip != null) 1.5.dp else 1.dp,
                color = if (vip != null) colors.cardBorder else BaderColors.BorderGold,
                shape = RoundedCornerShape(cornerRadius)
            )
    ) {
        if (vip != null && bannerUrl != null) {
            val zoom = (vip.bannerZoom / 100.0).toFloat().coerceIn(0.5f, 4f)
            val offsetX = ((vip.bannerX - 50.0) / 50.0).toFloat()
            val offsetY = ((vip.bannerY - 50.0) / 50.0).toFloat()
            val dim = (vip.bannerDim / 100.0).toFloat().coerceIn(0f, 0.85f)

            SubcomposeAsyncImage(
                model = bannerUrl,
                contentDescription = null,
                contentScale = if (vip.bannerFit) ContentScale.Crop else ContentScale.Fit,
                modifier = Modifier
                    .fillMaxSize()
                    .graphicsLayer {
                        scaleX = zoom
                        scaleY = zoom
                        translationX = offsetX * 80f
                        translationY = offsetY * 60f
                    }
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = dim))
            )
        }
        content()
    }
}

@Composable
fun CategoryIconView(
    category: CategoryMeta,
    size: Dp = 36.dp
) {
    if (category.iconRes != 0) {
        Image(
            painter = painterResource(id = category.iconRes),
            contentDescription = category.name,
            modifier = Modifier.size(size),
            contentScale = ContentScale.Fit
        )
    } else {
        Text(
            text = category.emoji,
            fontSize = (size.value * 0.72f).sp
        )
    }
}

@Composable
fun StatTile(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    highlightColor: Color = BaderColors.LightGold
) {
    GlassCard(
        modifier = modifier,
        cornerRadius = 16.dp,
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp)
    ) {
        Text(
            text = value,
            color = highlightColor,
            fontFamily = LalezarFont,
            fontSize = 24.sp,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth()
        )
        Text(
            text = label,
            color = BaderColors.TextSecondary,
            style = MaterialTheme.typography.labelMedium,
            textAlign = TextAlign.Center,
            maxLines = 1,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
fun ArabicToggleRow(
    title: String,
    subtitle: String? = null,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(Color(0x0DFFFFFF))
            .clickable { onCheckedChange(!checked) }
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 10.dp)) {
            Text(title, style = MaterialTheme.typography.bodyLarge, color = BaderColors.TextPrimary)
            if (!subtitle.isNullOrBlank()) {
                Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = BaderColors.TextMuted)
            }
        }
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = BaderColors.TextOnGold,
                checkedTrackColor = BaderColors.PrimaryGold,
                uncheckedThumbColor = BaderColors.TextSecondary,
                uncheckedTrackColor = Color(0x33FFFFFF)
            )
        )
    }
}

@Composable
fun TimerRingCanvas(
    remainingMs: Long,
    totalMs: Long,
    size: Dp = 88.dp
) {
    val progress = if (totalMs > 0L) (remainingMs.toFloat() / totalMs.toFloat()).coerceIn(0f, 1f) else 0f
    val sec = ((remainingMs + 999L) / 1000L).coerceAtLeast(0L)
    val ringColor = when {
        sec <= 5L -> BaderColors.Danger
        sec <= 10L -> BaderColors.Warning
        else -> BaderColors.PrimaryGold
    }

    Box(modifier = Modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val stroke = 7.dp.toPx()
            drawArc(
                color = Color(0x28FFFFFF),
                startAngle = -90f,
                sweepAngle = 360f,
                useCenter = false,
                style = Stroke(width = stroke, cap = StrokeCap.Round),
                topLeft = Offset(stroke / 2, stroke / 2),
                size = Size(this.size.width - stroke, this.size.height - stroke)
            )
            drawArc(
                color = ringColor,
                startAngle = -90f,
                sweepAngle = 360f * progress,
                useCenter = false,
                style = Stroke(width = stroke, cap = StrokeCap.Round),
                topLeft = Offset(stroke / 2, stroke / 2),
                size = Size(this.size.width - stroke, this.size.height - stroke)
            )
        }
        Text(
            text = sec.toString(),
            color = ringColor,
            fontFamily = LalezarFont,
            fontSize = (size.value * 0.34f).sp
        )
    }
}

private data class ConfettiParticle(
    val xFrac: Float,
    val speed: Float,
    val size: Float,
    val color: Color,
    val phaseOffset: Float,
    val drift: Float
)

@Composable
fun ConfettiOverlay(
    triggerKey: Any?,
    modifier: Modifier = Modifier
) {
    if (triggerKey == null) return
    val particles = remember(triggerKey) {
        val colors = listOf(
            BaderColors.PrimaryGold,
            BaderColors.LightGold,
            Color(0xFFEC4899),
            Color(0xFF38BDF8),
            Color(0xFF22C55E),
            Color(0xFFA855F7)
        )
        List(56) {
            ConfettiParticle(
                xFrac = Random.nextFloat(),
                speed = 0.25f + Random.nextFloat() * 0.55f,
                size = 6f + Random.nextFloat() * 8f,
                color = colors[it % colors.size],
                phaseOffset = Random.nextFloat() * 0.2f,
                drift = (Random.nextFloat() - 0.5f) * 80f
            )
        }
    }
    var elapsed by remember(triggerKey) { mutableFloatStateOf(0f) }

    LaunchedEffect(triggerKey) {
        elapsed = 0f
        val start = System.currentTimeMillis()
        while (elapsed < 2.8f) {
            withFrameMillis {
                elapsed = (System.currentTimeMillis() - start) / 1000f
            }
        }
    }

    if (elapsed >= 2.8f) return

    Canvas(modifier = modifier.fillMaxSize()) {
        val alpha = (1f - (elapsed / 2.8f)).coerceIn(0f, 1f)
        for (p in particles) {
            val t = (elapsed - p.phaseOffset).coerceAtLeast(0f)
            val y = (-40f + t * p.speed * size.height * 1.4f)
            if (y > size.height) continue
            val x = p.xFrac * size.width + p.drift * t
            drawCircle(
                color = p.color.copy(alpha = alpha),
                radius = p.size,
                center = Offset(x, y)
            )
        }
    }
}

@Composable
fun ConnectionBanner(
    status: ConnectionStatus,
    modifier: Modifier = Modifier
) {
    val visible = status != ConnectionStatus.CONNECTED && status != ConnectionStatus.DISCONNECTED
    AnimatedVisibility(
        visible = visible,
        enter = slideInVertically { -it } + fadeIn(),
        exit = slideOutVertically { -it } + fadeOut(),
        modifier = modifier
    ) {
        val text = when (status) {
            ConnectionStatus.WAKING_SERVER -> stringResource(R.string.server_waking)
            ConnectionStatus.RECONNECTING -> stringResource(R.string.server_reconnecting)
            ConnectionStatus.CONNECTING -> stringResource(R.string.server_connecting)
            else -> ""
        }
        val bg = if (status == ConnectionStatus.WAKING_SERVER) Color(0xFF451A03) else Color(0xFF1E1B4B)
        val icon = if (status == ConnectionStatus.WAKING_SERVER) Icons.Rounded.Sync else Icons.Rounded.CloudOff

        Surface(
            color = bg,
            border = BorderStroke(1.dp, BaderColors.BorderGold),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 6.dp)
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(icon, contentDescription = null, tint = BaderColors.LightGold, modifier = Modifier.size(18.dp))
                Text(text, color = BaderColors.LightGold, style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

@Composable
fun ToasterOverlay(
    toasts: List<AppToast>,
    onDismiss: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        toasts.forEach { toast ->
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = if (toast.isError) Color(0xF07F1D1D) else Color(0xF01C1408),
                border = BorderStroke(1.dp, if (toast.isError) BaderColors.Danger else BaderColors.PrimaryGold),
                shadowElevation = 8.dp
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = toast.message,
                        color = Color.White,
                        style = MaterialTheme.typography.bodyLarge,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = { onDismiss(toast.id) }, modifier = Modifier.size(28.dp)) {
                        Icon(Icons.Rounded.Close, contentDescription = null, tint = Color.White.copy(alpha = 0.7f), modifier = Modifier.size(16.dp))
                    }
                }
            }
        }
    }
}

@Composable
fun ConfirmAlertDialog(
    title: String,
    message: String,
    confirmText: String = stringResource(R.string.confirm),
    isDanger: Boolean = false,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = BaderColors.SurfaceElevated,
        titleContentColor = BaderColors.LightGold,
        textContentColor = BaderColors.TextPrimary,
        title = { Text(title, fontWeight = FontWeight.Black) },
        text = { Text(message, style = MaterialTheme.typography.bodyLarge) },
        confirmButton = {
            Button(
                onClick = onConfirm,
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (isDanger) BaderColors.Danger else BaderColors.PrimaryGold,
                    contentColor = if (isDanger) Color.White else BaderColors.TextOnGold
                )
            ) {
                Text(confirmText, fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(stringResource(R.string.cancel), color = BaderColors.TextSecondary)
            }
        }
    )
}

@Composable
fun SectionHeader(
    title: String,
    subtitle: String? = null,
    trailing: (@Composable () -> Unit)? = null
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.headlineMedium,
                color = BaderColors.LightGold
            )
            if (!subtitle.isNullOrBlank()) {
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodyMedium,
                    color = BaderColors.TextMuted
                )
            }
        }
        if (trailing != null) trailing()
    }
}

@Composable
fun BaderAmbientBackdrop(content: @Composable BoxScope.() -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    colors = listOf(Color(0xFF1F1607), BaderColors.Background),
                    radius = 1200f
                )
            ),
        content = content
    )
}
