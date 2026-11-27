package com.bader.challenges.ui.components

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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.Casino
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.bader.challenges.R
import com.bader.challenges.data.model.BankSlice
import com.bader.challenges.data.model.GameSlice
import com.bader.challenges.data.model.Player
import com.bader.challenges.data.model.StageState
import com.bader.challenges.data.model.VipMember
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.theme.LalezarFont
import com.bader.challenges.util.CategoryMeta
import com.bader.challenges.util.VipHelper
import com.bader.challenges.util.WheelMath

@Composable
fun GameStageOverlay(
    stage: StageState,
    game: GameSlice,
    bank: BankSlice,
    vips: List<VipMember>,
    baseUrl: String,
    readOnly: Boolean = false,
    onPickCategoryClick: () -> Unit,
    onRespin: () -> Unit,
    onSelectCategory: (String) -> Unit,
    onBackToWinner: () -> Unit,
    onAnswered: () -> Unit,
    onNewQuestion: () -> Unit,
    onSkipped: () -> Unit,
    onBonusChallenge: () -> Unit,
    onNewPenalty: () -> Unit,
    onExcludeWinner: () -> Unit,
    onCloseToWheel: () -> Unit
) {
    if (stage.phase == "idle" || stage.phase == "spinning") return
    val winner = remember(game.players, stage.winnerId) {
        game.players.firstOrNull { it.id == stage.winnerId }
    } ?: return
    val vip = remember(vips, winner) { VipHelper.vipOf(vips, winner.uniqueId, winner.name) }

    Dialog(
        onDismissRequest = { if (!readOnly) onCloseToWheel() },
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xE6050403))
                .padding(16.dp),
            contentAlignment = Alignment.Center
        ) {
            if (stage.phase == "winner" || (stage.phase == "result" && stage.result == "answered")) {
                ConfettiOverlay(triggerKey = "${stage.phase}-${stage.winnerId}-${stage.updatedAt}")
            }

            Surface(
                shape = RoundedCornerShape(28.dp),
                color = BaderColors.Surface,
                border = BorderStroke(1.5.dp, BaderColors.BorderGold),
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    if (!readOnly) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End
                        ) {
                            IconButton(onClick = onCloseToWheel) {
                                Icon(Icons.Rounded.Close, contentDescription = stringResource(R.string.close), tint = BaderColors.TextSecondary)
                            }
                        }
                    }

                    when (stage.phase) {
                        "winner" -> WinnerPhaseCard(
                            winner = winner,
                            vip = vip,
                            baseUrl = baseUrl,
                            readOnly = readOnly,
                            onPickCategory = onPickCategoryClick,
                            onRespin = onRespin,
                            onClose = onCloseToWheel
                        )

                        "categories" -> CategoriesPhaseCard(
                            winner = winner,
                            vip = vip,
                            bank = bank,
                            readOnly = readOnly,
                            onBack = onBackToWinner,
                            onSelectCategory = onSelectCategory
                        )

                        "question" -> QuestionPhaseCard(
                            stage = stage,
                            winner = winner,
                            vip = vip,
                            baseUrl = baseUrl,
                            readOnly = readOnly,
                            onAnswered = onAnswered,
                            onNewQuestion = onNewQuestion,
                            onSkipped = onSkipped,
                            onBonus = onBonusChallenge,
                            onNextPlayer = onCloseToWheel
                        )

                        "result" -> ResultPhaseCard(
                            stage = stage,
                            game = game,
                            winner = winner,
                            vip = vip,
                            baseUrl = baseUrl,
                            readOnly = readOnly,
                            onNewPenalty = onNewPenalty,
                            onExcludeWinner = onExcludeWinner,
                            onDone = onCloseToWheel
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun WinnerPhaseCard(
    winner: Player,
    vip: VipMember?,
    baseUrl: String,
    readOnly: Boolean,
    onPickCategory: () -> Unit,
    onRespin: () -> Unit,
    onClose: () -> Unit
) {
    Text(
        text = stringResource(R.string.winner_announced),
        style = MaterialTheme.typography.headlineMedium,
        color = BaderColors.LightGold,
        textAlign = TextAlign.Center
    )
    Spacer(Modifier.height(14.dp))

    VipBannerSurface(
        vip = vip,
        baseUrl = baseUrl,
        modifier = Modifier.fillMaxWidth(),
        cornerRadius = 22.dp
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 22.dp, horizontal = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            AvatarImage(
                id = winner.id,
                name = winner.name,
                avatarPath = winner.avatar,
                baseUrl = baseUrl,
                size = 86.dp,
                borderColor = BaderColors.PrimaryGold
            )
            Spacer(Modifier.height(12.dp))
            VipNameRow(
                name = winner.name,
                vip = vip,
                fontSize = 28.sp,
                useDisplayFont = true
            )
            if (!winner.uniqueId.isNullOrBlank()) {
                Text(
                    text = "@${winner.uniqueId}",
                    color = BaderColors.TextSecondary,
                    style = MaterialTheme.typography.bodyMedium
                )
            }
        }
    }

    if (!readOnly) {
        Spacer(Modifier.height(18.dp))
        GoldButton(
            text = stringResource(R.string.pick_category),
            onClick = onPickCategory,
            modifier = Modifier.fillMaxWidth(),
            icon = { Icon(Icons.Rounded.Bolt, contentDescription = null) }
        )
        Spacer(Modifier.height(10.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            DarkButton(
                text = stringResource(R.string.respin),
                onClick = onRespin,
                modifier = Modifier.weight(1f),
                icon = { Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(18.dp)) }
            )
            DarkButton(
                text = stringResource(R.string.btn_back_to_wheel),
                onClick = onClose,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun CategoriesPhaseCard(
    winner: Player,
    vip: VipMember?,
    bank: BankSlice,
    readOnly: Boolean,
    onBack: () -> Unit,
    onSelectCategory: (String) -> Unit
) {
    val cats = remember(bank) { WheelMath.applyCategoryOverrides(bank).filter { it.enabled } }

    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = "${stringResource(R.string.turn_on)}: ${winner.name}",
                color = BaderColors.TextSecondary,
                style = MaterialTheme.typography.bodyMedium
            )
            Text(
                text = stringResource(R.string.pick_category),
                color = BaderColors.LightGold,
                style = MaterialTheme.typography.headlineMedium
            )
        }
        if (!readOnly) {
            DarkButton(
                text = stringResource(R.string.back),
                onClick = onBack,
                icon = { Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = null, modifier = Modifier.size(16.dp)) },
                height = 40.dp
            )
        }
    }

    Spacer(Modifier.height(14.dp))

    // Random category highlighted button
    val randomMeta = WheelMath.RANDOM_CATEGORY
    CategoryOptionTile(
        meta = randomMeta,
        enabled = !readOnly,
        onClick = { onSelectCategory("random") },
        modifier = Modifier.fillMaxWidth()
    )

    Spacer(Modifier.height(10.dp))

    cats.chunked(2).forEach { pair ->
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            pair.forEach { cat ->
                CategoryOptionTile(
                    meta = cat,
                    enabled = !readOnly,
                    onClick = { onSelectCategory(cat.id) },
                    modifier = Modifier.weight(1f)
                )
            }
            if (pair.size == 1) Spacer(Modifier.weight(1f))
        }
    }
}

@Composable
private fun CategoryOptionTile(
    meta: CategoryMeta,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(18.dp))
            .background(
                Brush.linearGradient(
                    colors = listOf(meta.from.copy(alpha = 0.24f), meta.to.copy(alpha = 0.14f))
                )
            )
            .border(1.dp, meta.from.copy(alpha = 0.55f), RoundedCornerShape(18.dp))
            .clickable(enabled = enabled, onClick = onClick)
            .padding(12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            CategoryIconView(category = meta, size = 34.dp)
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = meta.name,
                    color = BaderColors.TextPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                    maxLines = 1
                )
                Text(
                    text = meta.description,
                    color = BaderColors.TextSecondary,
                    fontSize = 11.sp,
                    maxLines = 2
                )
            }
        }
    }
}

@Composable
private fun QuestionPhaseCard(
    stage: StageState,
    winner: Player,
    vip: VipMember?,
    baseUrl: String,
    readOnly: Boolean,
    onAnswered: () -> Unit,
    onNewQuestion: () -> Unit,
    onSkipped: () -> Unit,
    onBonus: () -> Unit,
    onNextPlayer: () -> Unit
) {
    val question = stage.question ?: return
    val catMeta = remember(question.category) { WheelMath.getCategory(question.category) }
    val levelMeta = WheelMath.LEVELS[question.level] ?: WheelMath.LEVELS[2]!!

    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        AvatarImage(id = winner.id, name = winner.name, avatarPath = winner.avatar, baseUrl = baseUrl, size = 48.dp)
        Column(modifier = Modifier.weight(1f)) {
            VipNameRow(name = winner.name, vip = vip, fontSize = 18.sp)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text("${catMeta.emoji} ${catMeta.name}", color = BaderColors.TextSecondary, fontSize = 13.sp)
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = levelMeta.color.copy(alpha = 0.2f),
                    border = BorderStroke(1.dp, levelMeta.color.copy(alpha = 0.6f))
                ) {
                    Text(
                        text = levelMeta.label,
                        color = levelMeta.color,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                    )
                }
            }
        }
    }

    if (stage.isBonus) {
        Spacer(Modifier.height(10.dp))
        Surface(
            shape = RoundedCornerShape(10.dp),
            color = BaderColors.AccentViolet.copy(alpha = 0.25f),
            border = BorderStroke(1.dp, BaderColors.AccentViolet)
        ) {
            Text(
                text = "⚡ تحدي إضافي",
                color = BaderColors.AccentVioletLight,
                fontWeight = FontWeight.Black,
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp)
            )
        }
    }

    Spacer(Modifier.height(16.dp))

    GlassCard(
        modifier = Modifier.fillMaxWidth(),
        borderColor = catMeta.from.copy(alpha = 0.65f),
        contentPadding = PaddingValues(20.dp)
    ) {
        Text(
            text = question.text,
            color = BaderColors.TextPrimary,
            fontSize = 22.sp,
            fontWeight = FontWeight.Bold,
            lineHeight = 32.sp,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth()
        )
    }

    if (!readOnly) {
        Spacer(Modifier.height(18.dp))
        GoldButton(
            text = stringResource(R.string.btn_answered),
            onClick = onAnswered,
            modifier = Modifier.fillMaxWidth(),
            icon = { Icon(Icons.Rounded.CheckCircle, contentDescription = null) }
        )
        Spacer(Modifier.height(10.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            VioletButton(
                text = stringResource(R.string.btn_new_question),
                onClick = onNewQuestion,
                modifier = Modifier.weight(1f),
                icon = { Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(18.dp)) }
            )
            CrimsonButton(
                text = stringResource(R.string.btn_refuse),
                onClick = onSkipped,
                modifier = Modifier.weight(1f),
                icon = { Icon(Icons.Rounded.Close, contentDescription = null, modifier = Modifier.size(18.dp)) }
            )
        }
        Spacer(Modifier.height(10.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            DarkButton(
                text = stringResource(R.string.btn_bonus),
                onClick = onBonus,
                modifier = Modifier.weight(1f),
                borderColor = BaderColors.AccentViolet.copy(alpha = 0.6f)
            )
            DarkButton(
                text = stringResource(R.string.btn_next_player),
                onClick = onNextPlayer,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun ResultPhaseCard(
    stage: StageState,
    game: GameSlice,
    winner: Player,
    vip: VipMember?,
    baseUrl: String,
    readOnly: Boolean,
    onNewPenalty: () -> Unit,
    onExcludeWinner: () -> Unit,
    onDone: () -> Unit
) {
    val skipped = stage.result == "skipped"
    Icon(
        imageVector = Icons.Rounded.EmojiEvents,
        contentDescription = null,
        tint = if (skipped) BaderColors.Danger else BaderColors.PrimaryGold,
        modifier = Modifier.size(54.dp)
    )
    Spacer(Modifier.height(8.dp))
    Text(
        text = if (skipped) stringResource(R.string.result_skipped) else stringResource(R.string.result_answered),
        fontFamily = LalezarFont,
        fontSize = 30.sp,
        color = if (skipped) BaderColors.Danger else BaderColors.LightGold,
        textAlign = TextAlign.Center
    )
    Spacer(Modifier.height(8.dp))
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        AvatarImage(id = winner.id, name = winner.name, avatarPath = winner.avatar, baseUrl = baseUrl, size = 38.dp)
        VipNameRow(name = winner.name, vip = vip, fontSize = 18.sp)
    }

    if (skipped && !stage.penalty.isNullOrBlank()) {
        Spacer(Modifier.height(16.dp))
        GlassCard(
            modifier = Modifier.fillMaxWidth(),
            borderColor = BaderColors.Danger.copy(alpha = 0.7f),
            containerColor = BaderColors.DangerDark.copy(alpha = 0.35f)
        ) {
            Text(
                text = stringResource(R.string.penalty_label),
                color = Color(0xFFFCA5A5),
                fontWeight = FontWeight.Black,
                fontSize = 14.sp
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = stage.penalty,
                color = Color.White,
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold,
                lineHeight = 28.sp
            )
        }
    }

    // Round progress indicator
    val activeCount = game.players.count { it.active && !it.excluded }.coerceAtLeast(1)
    val playedCount = game.selectedThisRound.size.coerceAtMost(activeCount)
    val progress = playedCount.toFloat() / activeCount.toFloat()

    Spacer(Modifier.height(16.dp))
    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(stringResource(R.string.round_progress), color = BaderColors.TextSecondary, fontSize = 13.sp)
            Text("$playedCount / $activeCount", color = BaderColors.LightGold, fontWeight = FontWeight.Bold, fontSize = 13.sp)
        }
        Spacer(Modifier.height(6.dp))
        LinearProgressIndicator(
            progress = { progress },
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp)
                .clip(RoundedCornerShape(4.dp)),
            color = BaderColors.PrimaryGold,
            trackColor = Color(0x28FFFFFF)
        )
    }

    if (!readOnly) {
        Spacer(Modifier.height(18.dp))
        GoldButton(
            text = stringResource(R.string.btn_back_to_wheel),
            onClick = onDone,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(10.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (skipped) {
                VioletButton(
                    text = stringResource(R.string.btn_new_penalty),
                    onClick = onNewPenalty,
                    modifier = Modifier.weight(1f),
                    icon = { Icon(Icons.Rounded.Casino, contentDescription = null, modifier = Modifier.size(18.dp)) }
                )
            }
            CrimsonButton(
                text = stringResource(R.string.btn_exclude_from_wheel),
                onClick = onExcludeWinner,
                modifier = Modifier.weight(1f),
                icon = { Icon(Icons.Rounded.Block, contentDescription = null, modifier = Modifier.size(18.dp)) }
            )
        }
    }
}
