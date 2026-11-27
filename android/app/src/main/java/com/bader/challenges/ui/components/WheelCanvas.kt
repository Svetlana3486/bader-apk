package com.bader.challenges.ui.components

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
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
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.graphics.drawable.toBitmap
import coil.imageLoader
import coil.request.ImageRequest
import com.bader.challenges.R
import com.bader.challenges.data.model.Player
import com.bader.challenges.data.model.SpinEntry
import com.bader.challenges.data.model.SpinPlan
import com.bader.challenges.data.model.VipMember
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.util.VipHelper
import com.bader.challenges.util.WheelMath
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

data class WheelEntryItem(
    val id: String,
    val name: String,
    val avatar: String?,
    val selected: Boolean,
    val vipTheme: String?
)

@Composable
fun WheelCanvas(
    players: List<Player>,
    selectedIds: Set<String>,
    vips: List<VipMember>,
    spinPlan: SpinPlan?,
    staticRotation: Double,
    showAvatars: Boolean,
    baseUrl: String,
    serverNow: () -> Long,
    onSegmentTick: () -> Unit,
    modifier: Modifier = Modifier,
    wheelScale: Float = 1f
) {
    val context = LocalContext.current
    val avatarBitmaps = remember { mutableStateMapOf<String, ImageBitmap>() }

    val entries: List<WheelEntryItem> = remember(players, spinPlan, selectedIds, vips) {
        val active = players.filter { it.active && !it.excluded }
        if (spinPlan != null && spinPlan.entries.isNotEmpty()) {
            spinPlan.entries.map { entry ->
                val p = players.firstOrNull { it.id == entry.id }
                val vip = VipHelper.vipOf(vips, p?.uniqueId, entry.name)
                WheelEntryItem(
                    id = entry.id,
                    name = entry.name,
                    avatar = entry.avatar ?: p?.avatar,
                    selected = selectedIds.contains(entry.id),
                    vipTheme = vip?.theme
                )
            }
        } else {
            active.map { p ->
                val vip = VipHelper.vipOf(vips, p.uniqueId, p.name)
                WheelEntryItem(
                    id = p.id,
                    name = p.name,
                    avatar = p.avatar,
                    selected = selectedIds.contains(p.id),
                    vipTheme = vip?.theme
                )
            }
        }
    }

    // Load avatars via Coil's shared ImageLoader (includes cookies) for segments when <= 30
    LaunchedEffect(entries, showAvatars, baseUrl) {
        if (!showAvatars || entries.size > 30) return@LaunchedEffect
        val loader = context.imageLoader
        entries.forEach { entry ->
            val url = VipHelper.resolveImageUrl(baseUrl, entry.avatar) ?: return@forEach
            if (avatarBitmaps.containsKey(entry.id)) return@forEach
            withContext(Dispatchers.IO) {
                val req = ImageRequest.Builder(context)
                    .data(url)
                    .size(96)
                    .allowHardware(false)
                    .build()
                val drawable = loader.execute(req).drawable
                val bmp = drawable?.toBitmap(width = 72, height = 72, config = Bitmap.Config.ARGB_8888)
                if (bmp != null) {
                    avatarBitmaps[entry.id] = bmp.asImageBitmap()
                }
            }
        }
    }

    var currentRotation by remember { mutableDoubleStateOf(staticRotation) }
    var lastTickIndex by remember { mutableIntStateOf(-1) }

    LaunchedEffect(spinPlan?.id, staticRotation, entries.size) {
        if (spinPlan == null) {
            currentRotation = staticRotation
            lastTickIndex = -1
            return@LaunchedEffect
        }
        var active = true
        while (active) {
            withFrameMillis {
                val (rot, progress) = WheelMath.rotationAt(spinPlan, serverNow())
                currentRotation = rot
                val idx = WheelMath.indexAtPointer(rot, entries.size)
                if (idx != -1 && idx != lastTickIndex && progress > 0.0 && progress < 1.0) {
                    lastTickIndex = idx
                    onSegmentTick()
                }
                if (progress >= 1.0) {
                    active = false
                }
            }
        }
    }

    val textPaint = remember {
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.WHITE
            textAlign = Paint.Align.RIGHT
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            setShadowLayer(4f, 0f, 2f, android.graphics.Color.argb(180, 0, 0, 0))
        }
    }

    Box(
        modifier = modifier
            .aspectRatio(1f)
            .padding(6.dp),
        contentAlignment = Alignment.Center
    ) {
        if (entries.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize(0.88f)
                    .clip(CircleShape)
                    .background(BaderColors.SurfaceElevated)
                    .border(3.dp, BaderColors.BorderGold, CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = stringResource(R.string.wheel_empty),
                    color = BaderColors.TextSecondary,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(24.dp)
                )
            }
        } else {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val count = entries.size
                val segDeg = 360f / count.toFloat()
                val radius = min(size.width, size.height) / 2f - 14.dp.toPx()
                val cx = size.width / 2f
                val cy = size.height / 2f
                val center = Offset(cx, cy)

                // Outer glow halo
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(Color(0x44D4AF37), Color.Transparent),
                        center = center,
                        radius = radius + 16.dp.toPx()
                    ),
                    radius = radius + 16.dp.toPx(),
                    center = center
                )

                // Rotate wheel segments (pointer is at top = -90 deg)
                rotate(degrees = currentRotation.toFloat(), pivot = center) {
                    for (i in 0 until count) {
                        val entry = entries[i]
                        val startAngle = -90f + i * segDeg
                        val pair = WheelMath.WHEEL_COLORS[i % WheelMath.WHEEL_COLORS.size]
                        val segBrush = when (entry.vipTheme) {
                            "red" -> Brush.radialGradient(listOf(Color(0xFF991B1B), Color(0xFF450A0A)), center = center, radius = radius)
                            "pink" -> Brush.radialGradient(listOf(Color(0xFFBE185D), Color(0xFF500724)), center = center, radius = radius)
                            "violet" -> Brush.radialGradient(listOf(Color(0xFF6D28D9), Color(0xFF2E1065)), center = center, radius = radius)
                            else -> Brush.radialGradient(listOf(pair.top, pair.bottom), center = center, radius = radius)
                        }

                        drawArc(
                            brush = segBrush,
                            startAngle = startAngle,
                            sweepAngle = segDeg,
                            useCenter = true,
                            topLeft = Offset(cx - radius, cy - radius),
                            size = Size(radius * 2f, radius * 2f)
                        )

                        // Dim already selected players
                        if (entry.selected) {
                            drawArc(
                                color = Color.Black.copy(alpha = 0.56f),
                                startAngle = startAngle,
                                sweepAngle = segDeg,
                                useCenter = true,
                                topLeft = Offset(cx - radius, cy - radius),
                                size = Size(radius * 2f, radius * 2f)
                            )
                        }

                        // Segment separator
                        val rad = (startAngle * PI / 180.0)
                        drawLine(
                            color = Color(0x77F5DC9A),
                            start = center,
                            end = Offset(
                                cx + (radius * cos(rad)).toFloat(),
                                cy + (radius * sin(rad)).toFloat()
                            ),
                            strokeWidth = if (count > 40) 0.8f else 1.8f
                        )

                        // Label & avatar
                        val midAngle = startAngle + segDeg / 2f
                        if (count <= 80) {
                            rotate(degrees = midAngle, pivot = center) {
                                val showThumb = showAvatars && count <= 30 && avatarBitmaps.containsKey(entry.id)
                                val textEnd = if (showThumb) radius - 34.dp.toPx() else radius - 14.dp.toPx()
                                val fontPx = when {
                                    count <= 8 -> 15.sp.toPx()
                                    count <= 18 -> 12.5.sp.toPx()
                                    count <= 32 -> 10.sp.toPx()
                                    else -> 8.sp.toPx()
                                }
                                textPaint.textSize = fontPx
                                textPaint.alpha = if (entry.selected) 115 else 255
                                val label = if (entry.name.length > 14) entry.name.take(13) + "…" else entry.name
                                drawContext.canvas.nativeCanvas.drawText(
                                    label,
                                    cx + textEnd,
                                    cy + fontPx * 0.35f,
                                    textPaint
                                )

                                if (showThumb) {
                                    val bmp = avatarBitmaps[entry.id]
                                    if (bmp != null) {
                                        val imgSize = (18.dp.toPx()).toInt()
                                        val ix = (cx + radius - 28.dp.toPx()).toInt()
                                        val iy = (cy - imgSize / 2)
                                        drawImage(
                                            image = bmp,
                                            dstOffset = IntOffset(ix, iy),
                                            dstSize = IntSize(imgSize, imgSize)
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Gold bezel + studs
                    drawCircle(
                        color = BaderColors.PrimaryGold,
                        radius = radius,
                        center = center,
                        style = Stroke(width = 6.dp.toPx())
                    )
                    val studCount = 24
                    for (s in 0 until studCount) {
                        val a = (s * (360.0 / studCount)) * PI / 180.0
                        val sx = cx + (radius * cos(a)).toFloat()
                        val sy = cy + (radius * sin(a)).toFloat()
                        drawCircle(
                            color = if (s % 2 == 0) BaderColors.LightGold else BaderColors.DeepGold,
                            radius = 3.dp.toPx(),
                            center = Offset(sx, sy)
                        )
                    }
                }

                // Top gold pointer triangle
                val pointerH = 22.dp.toPx()
                val pointerW = 14.dp.toPx()
                val pointerTop = cy - radius - 10.dp.toPx()
                val pointerPath = Path().apply {
                    moveTo(cx, pointerTop + pointerH)
                    lineTo(cx - pointerW, pointerTop)
                    lineTo(cx + pointerW, pointerTop)
                    close()
                }
                drawPath(
                    path = pointerPath,
                    brush = Brush.verticalGradient(listOf(BaderColors.LightGold, BaderColors.PrimaryGold))
                )
                drawPath(
                    path = pointerPath,
                    color = BaderColors.TextOnGold,
                    style = Stroke(width = 1.5.dp.toPx())
                )
            }

            // Center gold medallion with logo
            Box(
                modifier = Modifier
                    .size((58 * wheelScale.coerceIn(0.75f, 1.3f)).dp)
                    .clip(CircleShape)
                    .background(BaderColors.Surface)
                    .border(3.dp, BaderColors.PrimaryGold, CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Image(
                    painter = painterResource(id = R.drawable.logo),
                    contentDescription = stringResource(R.string.app_name),
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(4.dp)
                        .clip(CircleShape)
                )
            }
        }
    }
}
