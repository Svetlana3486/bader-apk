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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Cast
import androidx.compose.material.icons.rounded.ViewInAr
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bader.challenges.R
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.GoldButton
import com.bader.challenges.ui.components.SectionHeader
import com.bader.challenges.ui.components.VioletButton
import com.bader.challenges.ui.screens.minigames.DiceRaceGameScreen
import com.bader.challenges.ui.screens.minigames.FastestTyperGameScreen
import com.bader.challenges.ui.screens.minigames.GenericRaceGameScreen
import com.bader.challenges.ui.screens.minigames.GuessNumberGameScreen
import com.bader.challenges.ui.screens.minigames.GuessWordGameScreen
import com.bader.challenges.ui.screens.minigames.LotteryGameScreen
import com.bader.challenges.ui.screens.minigames.NameGameScreen
import com.bader.challenges.ui.screens.minigames.QuizOrIslamicGameScreen
import com.bader.challenges.ui.screens.minigames.RouletteGameScreen
import com.bader.challenges.ui.screens.minigames.SimpleChallengeFallbackScreen
import com.bader.challenges.ui.screens.minigames.TrueFalseGameScreen
import com.bader.challenges.ui.screens.minigames.VersusGameScreen
import com.bader.challenges.ui.screens.minigames.WordChainGameScreen
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.viewmodel.MainViewModel
import com.bader.challenges.util.MiniGameMeta
import com.bader.challenges.util.WheelMath

@Composable
fun MiniGamesHubScreen(vm: MainViewModel) {
    val minigames by vm.minigames.collectAsState()
    var selectedGameId by remember { mutableStateOf<String?>(null) }

    val openGame = selectedGameId
    if (openGame != null) {
        RenderMiniGame(gameId = openGame, vm = vm, onBack = { selectedGameId = null }, readOnly = false)
        return
    }

    val interactiveGames = remember { WheelMath.MINI_GAMES.filter { !it.isThreeD } }
    val threeDGames = remember { WheelMath.MINI_GAMES.filter { it.isThreeD } }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        SectionHeader(
            title = stringResource(R.string.games_title),
            subtitle = if (minigames.active != null) "المعروض في البث الآن: ${WheelMath.miniGameMeta(minigames.active)?.name ?: minigames.active}" else "العجلة الرئيسية نشطة الآن"
        )

        if (minigames.active != null) {
            VioletButton(
                text = "إيقاف اللعبة وإرجاع العجلة للشاشة",
                onClick = { vm.activateMiniGame(null) },
                icon = { Icon(Icons.Rounded.Cast, contentDescription = null, modifier = Modifier.size(18.dp)) },
                modifier = Modifier.fillMaxWidth()
            )
        }

        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            contentPadding = PaddingValues(bottom = 18.dp)
        ) {
            item {
                Text(
                    text = stringResource(R.string.games_interactive_section),
                    style = MaterialTheme.typography.titleMedium,
                    color = BaderColors.LightGold,
                    modifier = Modifier.padding(top = 4.dp)
                )
            }

            interactiveGames.chunked(2).forEach { pair ->
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        pair.forEach { meta ->
                            MiniGameGridCard(
                                meta = meta,
                                isActiveOnBroadcast = minigames.active == meta.id,
                                onClick = { selectedGameId = meta.id },
                                modifier = Modifier.weight(1f)
                            )
                        }
                        if (pair.size == 1) Spacer(Modifier.weight(1f))
                    }
                }
            }

            item {
                Spacer(Modifier.height(6.dp))
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Rounded.ViewInAr, contentDescription = null, tint = BaderColors.AccentVioletLight, modifier = Modifier.size(20.dp))
                    Text(
                        text = stringResource(R.string.games_3d_section),
                        style = MaterialTheme.typography.titleMedium,
                        color = BaderColors.AccentVioletLight
                    )
                }
            }

            threeDGames.chunked(2).forEach { pair ->
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        pair.forEach { meta ->
                            ThreeDMiniGameCard(
                                meta = meta,
                                isActiveOnBroadcast = minigames.active == meta.id,
                                onToggleBroadcast = {
                                    vm.activateMiniGame(if (minigames.active == meta.id) null else meta.id)
                                },
                                modifier = Modifier.weight(1f)
                            )
                        }
                        if (pair.size == 1) Spacer(Modifier.weight(1f))
                    }
                }
            }
        }
    }
}

@Composable
private fun MiniGameGridCard(
    meta: MiniGameMeta,
    isActiveOnBroadcast: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(18.dp))
            .background(Brush.linearGradient(listOf(meta.from.copy(alpha = 0.22f), meta.to.copy(alpha = 0.14f))))
            .border(
                width = if (isActiveOnBroadcast) 2.dp else 1.dp,
                color = if (isActiveOnBroadcast) BaderColors.PrimaryGold else meta.from.copy(alpha = 0.55f),
                shape = RoundedCornerShape(18.dp)
            )
            .clickable(onClick = onClick)
            .padding(12.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(meta.emoji, fontSize = 26.sp)
                if (isActiveOnBroadcast) {
                    Surface(shape = RoundedCornerShape(6.dp), color = BaderColors.PrimaryGold) {
                        Text("مباشر", color = BaderColors.TextOnGold, fontSize = 10.sp, fontWeight = FontWeight.Black, modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp))
                    }
                }
            }
            Text(meta.name, color = BaderColors.TextPrimary, fontWeight = FontWeight.Black, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(meta.tagline, color = BaderColors.TextSecondary, fontSize = 11.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun ThreeDMiniGameCard(
    meta: MiniGameMeta,
    isActiveOnBroadcast: Boolean,
    onToggleBroadcast: () -> Unit,
    modifier: Modifier = Modifier
) {
    GlassCard(
        modifier = modifier,
        borderColor = if (isActiveOnBroadcast) BaderColors.PrimaryGold else BaderColors.AccentViolet.copy(alpha = 0.45f),
        contentPadding = PaddingValues(12.dp)
    ) {
        Text("${meta.emoji} ${meta.name}", color = BaderColors.TextPrimary, fontWeight = FontWeight.Black, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(stringResource(R.string.games_3d_note), color = BaderColors.AccentVioletLight, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(6.dp))
        GoldButton(
            text = if (isActiveOnBroadcast) "إخفاء" else stringResource(R.string.show_in_broadcast),
            onClick = onToggleBroadcast,
            height = 36.dp,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
fun RenderMiniGame(
    gameId: String,
    vm: MainViewModel,
    onBack: () -> Unit,
    readOnly: Boolean
) {
    when (gameId) {
        "roulette" -> RouletteGameScreen(vm, onBack, readOnly)
        "quiz", "islamic" -> QuizOrIslamicGameScreen(gameId, vm, onBack, readOnly)
        "truefalse" -> TrueFalseGameScreen(vm, onBack, readOnly)
        "guess" -> GuessNumberGameScreen(vm, onBack, readOnly)
        "versus" -> VersusGameScreen(vm, onBack, readOnly)
        "typer" -> FastestTyperGameScreen(vm, onBack, readOnly)
        "namegame" -> NameGameScreen(vm, onBack, readOnly)
        "guessword" -> GuessWordGameScreen(vm, onBack, readOnly)
        "dice" -> DiceRaceGameScreen(vm, onBack, readOnly)
        "lottery" -> LotteryGameScreen(vm, onBack, readOnly)
        "wordchain" -> WordChainGameScreen(vm, onBack, readOnly)
        "proverb", "poetry", "scramble", "flags", "emoji", "math", "capitals" ->
            GenericRaceGameScreen(gameId, vm, onBack, readOnly)
        else -> SimpleChallengeFallbackScreen(gameId, vm, onBack, readOnly)
    }
}
