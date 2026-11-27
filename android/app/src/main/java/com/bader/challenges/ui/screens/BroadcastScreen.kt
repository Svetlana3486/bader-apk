package com.bader.challenges.ui.screens

import android.app.Activity
import android.content.pm.ActivityInfo
import android.view.WindowManager
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.People
import androidx.compose.material.icons.rounded.Radio
import androidx.compose.material.icons.rounded.ViewInAr
import androidx.compose.material.icons.rounded.VolumeOff
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.bader.challenges.R
import com.bader.challenges.data.model.Player
import com.bader.challenges.ui.components.AvatarImage
import com.bader.challenges.ui.components.BaderAmbientBackdrop
import com.bader.challenges.ui.components.GameStageOverlay
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.VipNameRow
import com.bader.challenges.ui.components.WheelCanvas
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.theme.LalezarFont
import com.bader.challenges.ui.viewmodel.MainViewModel
import com.bader.challenges.util.ArabicTextUtils
import com.bader.challenges.util.VipHelper
import com.bader.challenges.util.WheelMath
import kotlinx.coroutines.delay

@Composable
fun BroadcastScreen(
    vm: MainViewModel,
    onExit: () -> Unit
) {
    val context = LocalContext.current
    val view = LocalView.current
    val activity = context as? Activity

    val game by vm.game.collectAsState()
    val bank by vm.bank.collectAsState()
    val config by vm.config.collectAsState()
    val stage by vm.stage.collectAsState()
    val live by vm.live.collectAsState()
    val leaderboard by vm.leaderboard.collectAsState()
    val music by vm.music.collectAsState()
    val minigames by vm.minigames.collectAsState()
    val recentJoins by vm.recentJoins.collectAsState()
    val songNotice by vm.songNotice.collectAsState()
    val device by vm.deviceSettings.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()

    // Landscape + immersive fullscreen + keep screen on while broadcasting
    DisposableEffect(activity, view) {
        val window = activity?.window
        val prevOrientation = activity?.requestedOrientation ?: ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val controller = if (window != null) WindowCompat.getInsetsController(window, view) else null
        controller?.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller?.hide(WindowInsetsCompat.Type.systemBars())

        onDispose {
            controller?.show(WindowInsetsCompat.Type.systemBars())
            window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            activity?.requestedOrientation = prevOrientation
        }
    }

    var nowMs by remember { mutableLongStateOf(vm.serverNow()) }
    LaunchedEffect(Unit) {
        while (true) {
            nowMs = vm.serverNow()
            delay(1000L)
        }
    }

    // Transient song notification pill (5 seconds)
    var songVisible by remember { mutableStateOf(false) }
    LaunchedEffect(songNotice?.id) {
        if (songNotice != null) {
            songVisible = true
            delay(5000L)
            songVisible = false
        }
    }

    // Transient new join banner pill (3.2 seconds)
    var joinBannerPlayer by remember { mutableStateOf<Player?>(null) }
    val latestJoin = recentJoins.firstOrNull()
    LaunchedEffect(latestJoin?.id) {
        if (latestJoin != null) {
            joinBannerPlayer = latestJoin
            delay(3200L)
            joinBannerPlayer = null
        }
    }

    val activePlayers = remember(game.players) { game.players.filter { it.active && !it.excluded } }
    val selectedSet = remember(game.selectedThisRound) { game.selectedThisRound.toSet() }
    val displayPlayers = remember(game.players) {
        game.players.filter { !it.excluded }.takeLast(30).reversed()
    }
    val keywords = remember(config.registration.settings.keyword) {
        config.registration.settings.keyword
            .split(",", "،", "|", "/")
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .ifEmpty { listOf("1") }
    }

    val activeMiniGameId = minigames.active
    val activeMiniGameMeta = remember(activeMiniGameId) { WheelMath.miniGameMeta(activeMiniGameId) }

    BaderAmbientBackdrop {
        Box(modifier = Modifier.fillMaxSize()) {
            // Subtle broadcast radial ambiance
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // Top broadcast header
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.logo),
                            contentDescription = stringResource(R.string.app_name),
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size((38 * config.branding.logoScale.toFloat().coerceIn(0.8f, 1.3f)).dp)
                                .clip(CircleShape)
                                .border(1.5.dp, BaderColors.PrimaryGold, CircleShape)
                        )
                        Column {
                            Text(
                                text = stringResource(R.string.app_name),
                                fontFamily = LalezarFont,
                                fontSize = (22 * config.branding.titleScale.toFloat().coerceIn(0.85f, 1.2f)).sp,
                                color = BaderColors.LightGold,
                                lineHeight = 24.sp
                            )
                            Text(
                                text = "BADER CHALLENGES",
                                color = BaderColors.PrimaryGold.copy(alpha = 0.78f),
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                letterSpacing = 2.sp
                            )
                        }

                        // LIVE badge
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = if (live.status == "connected") Color(0x3310B981) else Color(0x28FFFFFF),
                            border = BorderStroke(
                                1.dp,
                                if (live.status == "connected") BaderColors.Success else BaderColors.BorderSubtle
                            )
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(
                                    Icons.Rounded.Radio,
                                    contentDescription = null,
                                    tint = if (live.status == "connected") BaderColors.Success else BaderColors.TextMuted,
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(
                                    text = when {
                                        live.simulated -> "محاكاة البث"
                                        live.status == "connected" -> "مباشر • @${live.username.orEmpty()}"
                                        else -> "غير متصل بالبث"
                                    },
                                    color = if (live.status == "connected") BaderColors.Success else BaderColors.TextSecondary,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }

                    // Right cluster: registration CTA + count + discreet controls
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (config.registration.open) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Color(0x33D4AF37),
                                border = BorderStroke(1.dp, BaderColors.PrimaryGold)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = "اكتب «${keywords.joinToString(" / ")}» للمشاركة",
                                        color = BaderColors.LightGold,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 12.sp
                                    )
                                    val closesAt = config.registration.closesAt
                                    if (closesAt != null && closesAt > nowMs) {
                                        Text(
                                            text = "(${ArabicTextUtils.formatDuration(closesAt - nowMs)})",
                                            color = BaderColors.Warning,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 11.sp
                                        )
                                    }
                                }
                            }
                        } else {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Color(0x22FFFFFF),
                                border = BorderStroke(1.dp, BaderColors.BorderSubtle)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(Icons.Rounded.Lock, contentDescription = null, tint = BaderColors.TextMuted, modifier = Modifier.size(13.dp))
                                    Text("التسجيل مغلق", color = BaderColors.TextSecondary, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }

                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = BaderColors.SurfaceElevated,
                            border = BorderStroke(1.dp, BaderColors.BorderGold)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(Icons.Rounded.People, contentDescription = null, tint = BaderColors.PrimaryGold, modifier = Modifier.size(15.dp))
                                Text(
                                    text = "${game.players.size}",
                                    color = BaderColors.LightGold,
                                    fontWeight = FontWeight.Black,
                                    fontSize = 14.sp
                                )
                            }
                        }

                        IconButton(
                            onClick = { vm.updateDeviceAudio(muted = !device.muted) },
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .background(Color(0x44000000))
                        ) {
                            Icon(
                                imageVector = if (device.muted) Icons.Rounded.VolumeOff else Icons.Rounded.VolumeUp,
                                contentDescription = null,
                                tint = if (device.muted) BaderColors.Danger else BaderColors.LightGold,
                                modifier = Modifier.size(18.dp)
                            )
                        }

                        IconButton(
                            onClick = onExit,
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .background(Color(0x55000000))
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                contentDescription = stringResource(R.string.back),
                                tint = BaderColors.TextPrimary,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }

                // Main broadcast body: either active mini-game OR Wheel + Side HUD
                if (activeMiniGameId != null && activeMiniGameMeta != null) {
                    if (activeMiniGameMeta.isThreeD) {
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxWidth(),
                            contentAlignment = Alignment.Center
                        ) {
                            GlassCard(
                                modifier = Modifier.fillMaxWidth(0.75f),
                                borderColor = BaderColors.AccentViolet
                            ) {
                                Column(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Icon(
                                        Icons.Rounded.ViewInAr,
                                        contentDescription = null,
                                        tint = BaderColors.AccentVioletLight,
                                        modifier = Modifier.size(48.dp)
                                    )
                                    Text(
                                        text = "${activeMiniGameMeta.emoji} ${activeMiniGameMeta.name}",
                                        fontFamily = LalezarFont,
                                        fontSize = 32.sp,
                                        color = BaderColors.LightGold
                                    )
                                    Text(
                                        text = activeMiniGameMeta.description,
                                        style = MaterialTheme.typography.bodyLarge,
                                        color = BaderColors.TextPrimary,
                                        textAlign = TextAlign.Center
                                    )
                                    Text(
                                        text = "مشهد ثلاثي الأبعاد نشط الآن على شاشة البث الرئيسية",
                                        style = MaterialTheme.typography.labelLarge,
                                        color = BaderColors.AccentVioletLight
                                    )
                                }
                            }
                        }
                    } else {
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxWidth()
                        ) {
                            RenderMiniGame(
                                gameId = activeMiniGameId,
                                vm = vm,
                                onBack = {},
                                readOnly = true
                            )
                        }
                    }
                } else {
                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        // Left/Start side: Wheel
                        Box(
                            modifier = Modifier
                                .weight(1.1f)
                                .fillMaxHeight(),
                            contentAlignment = Alignment.Center
                        ) {
                            WheelCanvas(
                                players = game.players,
                                selectedIds = selectedSet,
                                vips = config.vips,
                                spinPlan = if (stage.phase == "spinning") stage.spin else null,
                                staticRotation = stage.rotation,
                                showAvatars = config.wheel.showAvatars,
                                baseUrl = baseUrl,
                                serverNow = { vm.serverNow() },
                                onSegmentTick = { vm.onWheelSegmentTick() },
                                wheelScale = config.branding.wheelScale.toFloat(),
                                modifier = Modifier
                                    .fillMaxHeight(0.95f)
                                    .aspectRatio(1f)
                            )
                        }

                        // Right/End side: Music + Top 5 Leaderboard + Active Participants grid
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight(),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            if (music.current != null) {
                                val track = music.current!!
                                GlassCard(
                                    modifier = Modifier.fillMaxWidth(),
                                    cornerRadius = 16.dp,
                                    borderColor = BaderColors.PrimaryGold.copy(alpha = 0.6f),
                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Icon(Icons.Rounded.MusicNote, contentDescription = null, tint = BaderColors.PrimaryGold, modifier = Modifier.size(18.dp))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = track.title,
                                                color = BaderColors.TextPrimary,
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 13.sp,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                text = "طلب: ${track.requestedBy.nickname} • قائمة: ${music.queue.size}",
                                                color = BaderColors.TextMuted,
                                                fontSize = 10.sp,
                                                maxLines = 1
                                            )
                                        }
                                    }
                                }
                            }

                            if (config.branding.showLeaderboard && leaderboard.entries.isNotEmpty()) {
                                GlassCard(
                                    modifier = Modifier.fillMaxWidth(),
                                    cornerRadius = 16.dp,
                                    contentPadding = PaddingValues(10.dp)
                                ) {
                                    Text(
                                        text = "🏆 المتصدرون",
                                        color = BaderColors.LightGold,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 13.sp
                                    )
                                    Spacer(Modifier.height(4.dp))
                                    val top5 = leaderboard.entries.sortedByDescending { it.score }.take(5)
                                    top5.forEachIndexed { idx, entry ->
                                        val vip = VipHelper.vipOf(config.vips, entry.uniqueId, entry.nickname)
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(vertical = 2.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Text(
                                                text = "${idx + 1}.",
                                                color = if (idx == 0) BaderColors.PrimaryGold else BaderColors.TextSecondary,
                                                fontWeight = FontWeight.Black,
                                                fontSize = 12.sp,
                                                modifier = Modifier.width(18.dp)
                                            )
                                            AvatarImage(
                                                id = entry.uniqueId,
                                                name = entry.nickname,
                                                avatarPath = entry.avatar,
                                                baseUrl = baseUrl,
                                                size = 20.dp
                                            )
                                            Box(modifier = Modifier.weight(1f)) {
                                                VipNameRow(name = entry.nickname, vip = vip, fontSize = 12.sp)
                                            }
                                            Text(
                                                text = ArabicTextUtils.compactNumber(entry.score),
                                                color = BaderColors.LightGold,
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 12.sp
                                            )
                                        }
                                    }
                                }
                            }

                            GlassCard(
                                modifier = Modifier
                                    .weight(1f)
                                    .fillMaxWidth(),
                                cornerRadius = 16.dp,
                                contentPadding = PaddingValues(10.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "المشاركون (${activePlayers.size})",
                                        color = BaderColors.LightGold,
                                        fontWeight = FontWeight.Black,
                                        fontSize = 13.sp
                                    )
                                    Text(
                                        text = "الجولة ${game.round}",
                                        color = BaderColors.TextMuted,
                                        fontSize = 11.sp
                                    )
                                }
                                Spacer(Modifier.height(6.dp))
                                if (displayPlayers.isEmpty()) {
                                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                        Text(
                                            text = "كن أول المشاركين — اكتب «${keywords.first()}»",
                                            color = BaderColors.TextSecondary,
                                            fontWeight = FontWeight.Bold,
                                            textAlign = TextAlign.Center
                                        )
                                    }
                                } else {
                                    LazyVerticalGrid(
                                        columns = GridCells.Adaptive(minSize = 72.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        modifier = Modifier.fillMaxSize()
                                    ) {
                                        items(displayPlayers, key = { it.id }) { player ->
                                            val picked = selectedSet.contains(player.id)
                                            val vip = VipHelper.vipOf(config.vips, player.uniqueId, player.name)
                                            Column(
                                                modifier = Modifier
                                                    .clip(RoundedCornerShape(12.dp))
                                                    .background(Color(0x12FFFFFF))
                                                    .padding(6.dp)
                                                    .alpha(if (picked) 0.42f else 1f),
                                                horizontalAlignment = Alignment.CenterHorizontally
                                            ) {
                                                AvatarImage(
                                                    id = player.id,
                                                    name = player.name,
                                                    avatarPath = player.avatar,
                                                    baseUrl = baseUrl,
                                                    size = 34.dp
                                                )
                                                Spacer(Modifier.height(3.dp))
                                                Text(
                                                    text = player.name,
                                                    color = if (vip != null) VipHelper.vipColors(vip.theme).nameColor else BaderColors.TextPrimary,
                                                    fontSize = 10.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                    textAlign = TextAlign.Center
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Song request floating banner
            AnimatedVisibility(
                visible = songVisible && songNotice != null && (stage.phase == "idle" || stage.phase == "spinning"),
                enter = slideInVertically { -it } + fadeIn(),
                exit = slideOutVertically { -it } + fadeOut(),
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 56.dp)
            ) {
                songNotice?.let { sn ->
                    Surface(
                        shape = RoundedCornerShape(99.dp),
                        color = Color(0xEE120D05),
                        border = BorderStroke(1.5.dp, BaderColors.PrimaryGold),
                        shadowElevation = 10.dp
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            AvatarImage(id = sn.uniqueId, name = sn.nickname, avatarPath = sn.avatar, baseUrl = baseUrl, size = 30.dp)
                            Text(
                                text = if (sn.kind == "queued") "🎵 ${sn.nickname} طلب: ${sn.title}" else "🎵 ما لقينا «${sn.title}»",
                                color = BaderColors.LightGold,
                                fontWeight = FontWeight.Black,
                                fontSize = 14.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }

            // Recent join floating banner
            AnimatedVisibility(
                visible = joinBannerPlayer != null && (stage.phase == "idle" || stage.phase == "spinning"),
                enter = slideInVertically { it } + fadeIn(),
                exit = slideOutVertically { it } + fadeOut(),
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 14.dp)
            ) {
                joinBannerPlayer?.let { jp ->
                    val vip = VipHelper.vipOf(config.vips, jp.uniqueId, jp.name)
                    Surface(
                        shape = RoundedCornerShape(99.dp),
                        color = Color(0xEE064E3B),
                        border = BorderStroke(1.5.dp, BaderColors.Success),
                        shadowElevation = 10.dp
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            AvatarImage(id = jp.id, name = jp.name, avatarPath = jp.avatar, baseUrl = baseUrl, size = 30.dp)
                            Text("انضم", color = Color.White, fontWeight = FontWeight.Black, fontSize = 14.sp)
                            VipNameRow(name = jp.name, vip = vip, fontSize = 14.sp)
                            Text("🎉", fontSize = 14.sp)
                        }
                    }
                }
            }

            // Read-only Stage Overlay synced with game host
            if (stage.phase != "idle" && stage.phase != "spinning") {
                GameStageOverlay(
                    stage = stage,
                    game = game,
                    bank = bank,
                    vips = config.vips,
                    baseUrl = baseUrl,
                    readOnly = true,
                    onPickCategoryClick = {},
                    onRespin = {},
                    onSelectCategory = {},
                    onBackToWinner = {},
                    onAnswered = {},
                    onNewQuestion = {},
                    onSkipped = {},
                    onBonusChallenge = {},
                    onNewPenalty = {},
                    onExcludeWinner = {},
                    onCloseToWheel = {}
                )
            }
        }
    }
}
