package com.bader.challenges.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Cast
import androidx.compose.material.icons.rounded.LibraryBooks
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Radio
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bader.challenges.R
import com.bader.challenges.data.model.ConnectionStatus
import com.bader.challenges.ui.components.AvatarImage
import com.bader.challenges.ui.components.DarkButton
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.GoldButton
import com.bader.challenges.ui.components.StatTile
import com.bader.challenges.ui.components.VipBannerSurface
import com.bader.challenges.ui.components.VipNameRow
import com.bader.challenges.ui.components.WheelCanvas
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.theme.LalezarFont
import com.bader.challenges.ui.viewmodel.MainViewModel
import com.bader.challenges.util.VipHelper

@Composable
fun HomeWheelScreen(
    vm: MainViewModel,
    onOpenLive: () -> Unit,
    onOpenQuestionBank: () -> Unit,
    onOpenLeaderboardMusic: () -> Unit,
    onOpenBroadcast: () -> Unit
) {
    val game by vm.game.collectAsState()
    val config by vm.config.collectAsState()
    val stage by vm.stage.collectAsState()
    val live by vm.live.collectAsState()
    val device by vm.deviceSettings.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val connStatus by vm.connectionStatus.collectAsState()

    val resolvedQuestions = remember(vm.bank.collectAsState().value) { vm.resolvedQuestions() }
    val activePlayers = remember(game.players) { game.players.filter { it.active && !it.excluded } }
    val selectedSet = remember(game.selectedThisRound) { game.selectedThisRound.toSet() }
    val lastWinner = remember(game.players, game.lastWinnerId) {
        game.players.firstOrNull { it.id == game.lastWinnerId }
    }
    val isSpinning = stage.phase == "spinning"

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Header bar with Live & Server status
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text(
                    text = stringResource(R.string.app_name),
                    fontFamily = LalezarFont,
                    fontSize = 30.sp,
                    color = BaderColors.LightGold
                )
                Text(
                    text = if (live.status == "connected") "البث مباشر الآن • @${live.username.orEmpty()}"
                    else "عجلة الحظ المباشرة",
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (live.status == "connected") BaderColors.Success else BaderColors.TextMuted
                )
            }

            Surface(
                shape = RoundedCornerShape(14.dp),
                color = BaderColors.SurfaceElevated,
                border = BorderStroke(1.dp, if (connStatus == ConnectionStatus.CONNECTED) BaderColors.BorderGold else BaderColors.Danger.copy(alpha = 0.5f)),
                modifier = Modifier.clickable(onClick = onOpenBroadcast)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Rounded.Cast, contentDescription = null, tint = BaderColors.PrimaryGold, modifier = Modifier.size(18.dp))
                    Text(stringResource(R.string.open_broadcast_mode), fontWeight = FontWeight.Bold, color = BaderColors.LightGold, fontSize = 13.sp)
                }
            }
        }

        // Wheel Canvas
        GlassCard(
            modifier = Modifier.fillMaxWidth(),
            cornerRadius = 28.dp,
            contentPadding = PaddingValues(10.dp)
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
                    .fillMaxWidth()
                    .padding(horizontal = 4.dp)
            )
        }

        // Primary SPIN CTA
        GoldButton(
            text = if (isSpinning) stringResource(R.string.spinning_now) else stringResource(R.string.spin_the_wheel),
            onClick = { vm.spinWheel() },
            enabled = !isSpinning && activePlayers.isNotEmpty(),
            loading = isSpinning,
            icon = { Icon(Icons.Rounded.PlayArrow, contentDescription = null) },
            height = 58.dp,
            modifier = Modifier.fillMaxWidth()
        )

        // Speed selector + Respin + New Round
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf(
                1 to stringResource(R.string.speed_slow),
                2 to stringResource(R.string.speed_normal),
                3 to stringResource(R.string.speed_fast)
            ).forEach { (spd, label) ->
                val selected = device.speed == spd
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(14.dp))
                        .background(if (selected) BaderColors.PrimaryGold.copy(alpha = 0.22f) else BaderColors.SurfaceElevated)
                        .border(
                            width = 1.dp,
                            color = if (selected) BaderColors.PrimaryGold else BaderColors.BorderSubtle,
                            shape = RoundedCornerShape(14.dp)
                        )
                        .clickable { vm.setSpinSpeed(spd) }
                        .padding(vertical = 10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = label,
                        color = if (selected) BaderColors.LightGold else BaderColors.TextSecondary,
                        fontWeight = if (selected) FontWeight.Black else FontWeight.SemiBold,
                        fontSize = 14.sp
                    )
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            DarkButton(
                text = stringResource(R.string.respin),
                onClick = { vm.respinWheel() },
                enabled = !isSpinning && activePlayers.isNotEmpty(),
                icon = { Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(18.dp)) },
                modifier = Modifier.weight(1f)
            )
            DarkButton(
                text = stringResource(R.string.new_round),
                onClick = { vm.newRound() },
                enabled = !isSpinning,
                icon = { Icon(Icons.Rounded.RestartAlt, contentDescription = null, modifier = Modifier.size(18.dp)) },
                modifier = Modifier.weight(1f)
            )
        }

        // 4 Stats tiles: الجولة، المشاركون، لعبوا، الأسئلة
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            StatTile(stringResource(R.string.stat_round), game.round.toString(), Modifier.weight(1f))
            StatTile(stringResource(R.string.stat_players), activePlayers.size.toString(), Modifier.weight(1f))
            StatTile(stringResource(R.string.stat_played), game.selectedThisRound.size.toString(), Modifier.weight(1f))
            StatTile(stringResource(R.string.stat_questions), resolvedQuestions.size.toString(), Modifier.weight(1f))
        }

        // Last Pick Card
        if (lastWinner != null) {
            val vip = remember(config.vips, lastWinner) { VipHelper.vipOf(config.vips, lastWinner.uniqueId, lastWinner.name) }
            VipBannerSurface(
                vip = vip,
                baseUrl = baseUrl,
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(enabled = !isSpinning) {
                        vm.setStagePhase("winner", lastWinner.id)
                    }
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    AvatarImage(
                        id = lastWinner.id,
                        name = lastWinner.name,
                        avatarPath = lastWinner.avatar,
                        baseUrl = baseUrl,
                        size = 50.dp
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(stringResource(R.string.last_pick), color = BaderColors.TextMuted, style = MaterialTheme.typography.labelMedium)
                        VipNameRow(name = lastWinner.name, vip = vip, fontSize = 18.sp)
                    }
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = BaderColors.PrimaryGold.copy(alpha = 0.2f),
                        border = BorderStroke(1.dp, BaderColors.BorderGold)
                    ) {
                        Text(
                            text = "فتح المسرح",
                            color = BaderColors.LightGold,
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                        )
                    }
                }
            }
        }

        // Quick Shortcuts Row (LIVE, Question Bank, Leaderboard & Music)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            QuickShortcutCard(
                icon = Icons.Rounded.Radio,
                label = stringResource(R.string.open_live_center),
                accent = if (live.status == "connected") BaderColors.Success else BaderColors.Danger,
                onClick = onOpenLive,
                modifier = Modifier.weight(1f)
            )
            QuickShortcutCard(
                icon = Icons.Rounded.LibraryBooks,
                label = stringResource(R.string.open_questions_bank),
                accent = BaderColors.PrimaryGold,
                onClick = onOpenQuestionBank,
                modifier = Modifier.weight(1f)
            )
            QuickShortcutCard(
                icon = Icons.Rounded.MusicNote,
                label = stringResource(R.string.open_leaderboard_music),
                accent = BaderColors.AccentVioletLight,
                onClick = onOpenLeaderboardMusic,
                modifier = Modifier.weight(1f)
            )
        }

        // VIP Members Strip
        if (config.vips.isNotEmpty()) {
            GlassCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(14.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Rounded.AutoAwesome, contentDescription = null, tint = BaderColors.PrimaryGold, modifier = Modifier.size(18.dp))
                    Text(stringResource(R.string.vip_members_title), color = BaderColors.LightGold, style = MaterialTheme.typography.titleMedium)
                }
                Spacer(Modifier.height(10.dp))
                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(config.vips, key = { it.id }) { vip ->
                        val label = vip.names.firstOrNull() ?: vip.uniqueIds.firstOrNull()?.let { "@$it" } ?: "VIP"
                        VipBannerSurface(
                            vip = vip,
                            baseUrl = baseUrl,
                            cornerRadius = 14.dp,
                            modifier = Modifier.padding(vertical = 2.dp)
                        ) {
                            Box(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                                VipNameRow(name = label, vip = vip, fontSize = 14.sp)
                            }
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(12.dp))
    }
}

@Composable
private fun QuickShortcutCard(
    icon: ImageVector,
    label: String,
    accent: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    GlassCard(
        modifier = modifier.clickable(onClick = onClick),
        cornerRadius = 16.dp,
        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 12.dp)
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Icon(icon, contentDescription = label, tint = accent, modifier = Modifier.size(22.dp))
            Text(
                text = label,
                color = BaderColors.TextPrimary,
                style = MaterialTheme.typography.labelMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
