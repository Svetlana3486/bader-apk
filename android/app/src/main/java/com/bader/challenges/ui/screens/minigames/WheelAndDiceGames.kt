package com.bader.challenges.ui.screens.minigames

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
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Casino
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Undo
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bader.challenges.data.local.AssetBanks
import com.bader.challenges.data.model.Player
import com.bader.challenges.data.model.SpinEntry
import com.bader.challenges.data.model.SpinPlan
import com.bader.challenges.ui.components.ArabicToggleRow
import com.bader.challenges.ui.components.AvatarImage
import com.bader.challenges.ui.components.DarkButton
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.GoldButton
import com.bader.challenges.ui.components.TimerRingCanvas
import com.bader.challenges.ui.components.VioletButton
import com.bader.challenges.ui.components.WheelCanvas
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.theme.LalezarFont
import com.bader.challenges.ui.viewmodel.MainViewModel
import com.bader.challenges.util.ArabicTextUtils
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.util.UUID
import kotlin.math.abs
import kotlin.random.Random

/* ═════════ 1. Chat Roulette ═════════ */

@Serializable
data class RoulettePlayerItem(
    val id: String,
    val name: String,
    val avatar: String? = null,
    val uniqueId: String? = null
)

@Serializable
data class RouletteGameState(
    val keyword: String = "5",
    val collecting: Boolean = true,
    val players: List<RoulettePlayerItem> = emptyList(),
    val spin: SpinPlan? = null,
    val rotation: Double = 0.0,
    val winner: RoulettePlayerItem? = null,
    val removeWinner: Boolean = false,
    val round: Int = 0,
    val _owner: String? = null
)

@Composable
fun RouletteGameScreen(vm: MainViewModel, onBack: () -> Unit, readOnly: Boolean = false) {
    val minigames by vm.minigames.collectAsState()
    val mainGame by vm.game.collectAsState()
    val config by vm.config.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val remoteSnap = minigames.games["roulette"]
    val ownerId = vm.repo.prefsStore.clientOwnerId
    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember { mutableStateOf(decodeMiniGameState(remoteSnap?.data) { RouletteGameState() }) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (RouletteGameState) -> RouletteGameState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame("roulette", rev, encodeWithOwner(state, ownerId, markOwner))
    }

    val isOwner = state._owner == null || state._owner == ownerId
    ObserveNewChatComments(vm, !readOnly && state.collecting, isOwner) { comment ->
        val kw = ArabicTextUtils.normalizeArabic(state.keyword)
        val txt = ArabicTextUtils.normalizeArabic(comment.comment)
        if (kw.isBlank() || !(txt == kw || txt.split(" ").contains(kw))) return@ObserveNewChatComments
        val key = comment.uniqueId.lowercase()
        if (state.players.any { it.uniqueId?.lowercase() == key }) return@ObserveNewChatComments
        pushUpdate {
            it.copy(
                players = it.players + RoulettePlayerItem(
                    id = "r-${comment.uniqueId}",
                    name = comment.nickname,
                    avatar = comment.avatar,
                    uniqueId = comment.uniqueId
                )
            )
        }
        vm.repo.soundAndHaptics.register()
    }

    fun spin() {
        val list = state.players
        if (list.isEmpty()) return
        val targetIdx = Random.nextInt(list.size)
        val target = list[targetIdx]
        val seg = 360.0 / list.size.toDouble()
        val centerAngle = targetIdx * seg + seg / 2.0
        val jitter = (Random.nextDouble() - 0.5) * seg * 0.55
        val finalMod = (((360.0 - centerAngle - jitter) % 360.0) + 360.0) % 360.0
        val startRot = ((state.rotation % 360.0) + 360.0) % 360.0
        val delta = (((finalMod - startRot) % 360.0) + 360.0) % 360.0
        val duration = 5600L
        val plan = SpinPlan(
            id = UUID.randomUUID().toString(),
            entries = list.map { SpinEntry(it.id, it.name, it.avatar) },
            targetIndex = targetIdx,
            targetId = target.id,
            startRotation = startRot,
            endRotation = startRot + 7 * 360.0 + delta,
            duration = duration,
            startedAt = vm.serverNow() + 120L
        )
        pushUpdate(markOwner = true) {
            it.copy(spin = plan, winner = null, round = it.round + 1)
        }
        vm.repo.soundAndHaptics.spinStart()
        scope.launch {
            delay(duration + 180L)
            pushUpdate { cur ->
                val remList = if (cur.removeWinner) cur.players.filterNot { p -> p.id == target.id } else cur.players
                cur.copy(
                    spin = null,
                    rotation = ((plan.endRotation % 360.0) + 360.0) % 360.0,
                    winner = target,
                    players = remList
                )
            }
            vm.repo.soundAndHaptics.spinEnd()
        }
    }

    val wheelPlayers = remember(state.players) {
        state.players.mapIndexed { idx, p ->
            Player(id = p.id, name = p.name, avatar = p.avatar, uniqueId = p.uniqueId, number = idx + 1)
        }
    }

    MiniGameScaffold(
        gameId = "roulette",
        vm = vm,
        onBack = onBack,
        onResetGame = { pushUpdate(markOwner = true) { RouletteGameState(keyword = it.keyword) } },
        readOnly = readOnly
    ) {
        GlassCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(10.dp)) {
            WheelCanvas(
                players = wheelPlayers,
                selectedIds = emptySet(),
                vips = config.vips,
                spinPlan = state.spin,
                staticRotation = state.rotation,
                showAvatars = true,
                baseUrl = baseUrl,
                serverNow = { vm.serverNow() },
                onSegmentTick = { vm.repo.soundAndHaptics.tick() },
                modifier = Modifier.fillMaxWidth()
            )
        }

        if (state.winner != null) {
            GlassCard(modifier = Modifier.fillMaxWidth(), borderColor = BaderColors.PrimaryGold) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center, modifier = Modifier.fillMaxWidth()) {
                    AvatarImage(id = state.winner!!.id, name = state.winner!!.name, avatarPath = state.winner!!.avatar, baseUrl = baseUrl, size = 46.dp)
                    Text("  🎉 الفائز: ${state.winner!!.name}", fontFamily = LalezarFont, fontSize = 26.sp, color = BaderColors.LightGold)
                }
            }
        }

        if (!readOnly) {
            var kwInput by remember(state.keyword) { mutableStateOf(state.keyword) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = kwInput,
                    onValueChange = { kwInput = it; pushUpdate { cur -> cur.copy(keyword = it) } },
                    label = { Text("كلمة الدخول من التعليقات") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                GoldButton(
                    text = "دوّر (${state.players.size})",
                    onClick = { spin() },
                    enabled = state.spin == null && state.players.isNotEmpty(),
                    icon = { Icon(Icons.Rounded.PlayArrow, contentDescription = null) },
                    height = 52.dp
                )
            }
            ArabicToggleRow("جمع اللاعبين من التعليقات مفتوح", null, state.collecting, { c -> pushUpdate { it.copy(collecting = c) } })
            ArabicToggleRow("إزالة الفائز بعد التدوير", null, state.removeWinner, { r -> pushUpdate { it.copy(removeWinner = r) } })
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                DarkButton(
                    text = "استيراد من العجلة الرئيسية",
                    onClick = {
                        val imported = mainGame.players.filter { it.active && !it.excluded }.map {
                            RoulettePlayerItem(it.id, it.name, it.avatar, it.uniqueId)
                        }
                        pushUpdate(markOwner = true) { it.copy(players = imported) }
                    },
                    modifier = Modifier.weight(1f)
                )
                DarkButton(
                    text = "إفراغ",
                    onClick = { pushUpdate { it.copy(players = emptyList(), winner = null) } },
                    borderColor = BaderColors.Danger.copy(alpha = 0.5f)
                )
            }
        }
    }
}

/* ═════════ 2. Dice Race (0..99) ═════════ */

@Serializable
data class DicePlayerItem(
    val id: String,
    val name: String,
    val avatar: String? = null,
    val score: Int = 0
)

@Serializable
data class DiceRollItem(
    val id: Long,
    val playerId: String,
    val name: String,
    val roll: Int,
    val points: Int,
    val label: String
)

@Serializable
data class DiceRaceState(
    val players: List<DicePlayerItem> = emptyList(),
    val turn: Int = 0,
    val target: Int = 50,
    val winnerId: String? = null,
    val last: DiceRollItem? = null,
    val history: List<DiceRollItem> = emptyList(),
    val _owner: String? = null
)

@Composable
fun DiceRaceGameScreen(vm: MainViewModel, onBack: () -> Unit, readOnly: Boolean = false) {
    val minigames by vm.minigames.collectAsState()
    val mainGame by vm.game.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val remoteSnap = minigames.games["dice"]
    val ownerId = vm.repo.prefsStore.clientOwnerId
    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember { mutableStateOf(decodeMiniGameState(remoteSnap?.data) { DiceRaceState() }) }

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (DiceRaceState) -> DiceRaceState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame("dice", rev, encodeWithOwner(state, ownerId, markOwner))
    }

    val current = state.players.getOrNull(state.turn % state.players.size.coerceAtLeast(1))
    var manualRollInput by remember { mutableStateOf("") }
    var addPlayerName by remember { mutableStateOf("") }

    fun applyRoll(roll: Int) {
        val cur = current ?: return
        if (state.winnerId != null) return
        val res = AssetBanks.dicePoints(roll)
        pushUpdate { s ->
            val updated = s.players.map { if (it.id == cur.id) it.copy(score = it.score + res.points) else it }
            val hitWinner = updated.firstOrNull { it.id == cur.id && it.score >= s.target }?.id
            val entry = DiceRollItem(System.currentTimeMillis(), cur.id, cur.name, roll, res.points, res.label)
            s.copy(
                players = updated,
                last = entry,
                history = (listOf(entry) + s.history).take(40),
                winnerId = hitWinner,
                turn = if (hitWinner == null && updated.isNotEmpty()) (s.turn + 1) % updated.size else s.turn
            )
        }
        when {
            res.points >= 10 -> vm.repo.soundAndHaptics.win()
            res.points < 0 -> vm.repo.soundAndHaptics.challenge()
            else -> vm.repo.soundAndHaptics.success()
        }
    }

    MiniGameScaffold(
        gameId = "dice",
        vm = vm,
        onBack = onBack,
        onResetGame = {
            pushUpdate(markOwner = true) { s ->
                s.copy(players = s.players.map { it.copy(score = 0) }, winnerId = null, last = null, history = emptyList(), turn = 0)
            }
        },
        readOnly = readOnly
    ) {
        if (state.last != null) {
            GlassCard(modifier = Modifier.fillMaxWidth(), borderColor = BaderColors.PrimaryGold) {
                Text(
                    text = "آخر رمية: ${state.last!!.name} ← ${state.last!!.roll} (${if (state.last!!.points >= 0) "+" else ""}${state.last!!.points}) — ${state.last!!.label}",
                    color = BaderColors.LightGold,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        if (state.players.isEmpty()) {
            GlassCard(modifier = Modifier.fillMaxWidth()) {
                Text("أضف لاعبين أو استوردهم من العجلة الرئيسية لبدء سباق النردات.", color = BaderColors.TextMuted)
            }
        } else {
            GlassCard(modifier = Modifier.fillMaxWidth()) {
                Text("الهدف: ${state.target} نقطة", color = BaderColors.TextSecondary, fontSize = 12.sp)
                Spacer(Modifier.height(8.dp))
                state.players.sortedByDescending { it.score }.forEach { p ->
                    val isTurn = current?.id == p.id && state.winnerId == null
                    val pct = (p.score.toFloat() / state.target.coerceAtLeast(1).toFloat()).coerceIn(0f, 1f)
                    Column(modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            AvatarImage(id = p.id, name = p.name, avatarPath = p.avatar, baseUrl = baseUrl, size = 32.dp)
                            Text(
                                text = p.name + if (isTurn) " 🎯" else if (state.winnerId == p.id) " 🏆" else "",
                                color = if (isTurn) BaderColors.LightGold else BaderColors.TextPrimary,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.weight(1f)
                            )
                            Text("${p.score} / ${state.target}", color = BaderColors.PrimaryGold, fontWeight = FontWeight.Black)
                        }
                        Spacer(Modifier.height(4.dp))
                        LinearProgressIndicator(
                            progress = { pct },
                            modifier = Modifier.fillMaxWidth().height(7.dp).clip(RoundedCornerShape(4.dp)),
                            color = if (state.winnerId == p.id) BaderColors.Success else BaderColors.PrimaryGold,
                            trackColor = Color(0x28FFFFFF)
                        )
                    }
                }
            }
        }

        if (!readOnly) {
            if (current != null && state.winnerId == null) {
                GlassCard(modifier = Modifier.fillMaxWidth()) {
                    Text("الدور الآن: ${current.name}", style = MaterialTheme.typography.titleMedium, color = BaderColors.LightGold)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = manualRollInput,
                            onValueChange = { v -> manualRollInput = v.filter(Char::isDigit).take(2) },
                            label = { Text("رقم الحظ (0 - 99)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        GoldButton(
                            text = "تطبيق",
                            onClick = {
                                val r = manualRollInput.toIntOrNull()
                                if (r != null && r in 0..99) {
                                    applyRoll(r)
                                    manualRollInput = ""
                                }
                            },
                            height = 52.dp
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        VioletButton(
                            text = "رمي عشوائي",
                            onClick = { applyRoll(Random.nextInt(0, 100)) },
                            icon = { Icon(Icons.Rounded.Casino, contentDescription = null, modifier = Modifier.size(18.dp)) },
                            modifier = Modifier.weight(1f)
                        )
                        DarkButton(
                            text = "تراجع",
                            onClick = {
                                val last = state.history.firstOrNull() ?: return@DarkButton
                                pushUpdate { s ->
                                    s.copy(
                                        players = s.players.map { if (it.id == last.playerId) it.copy(score = it.score - last.points) else it },
                                        history = s.history.drop(1),
                                        last = s.history.drop(1).firstOrNull(),
                                        winnerId = null
                                    )
                                }
                            },
                            enabled = state.history.isNotEmpty(),
                            icon = { Icon(Icons.Rounded.Undo, contentDescription = null, modifier = Modifier.size(18.dp)) }
                        )
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(value = addPlayerName, onValueChange = { addPlayerName = it }, label = { Text("إضافة لاعب") }, singleLine = true, modifier = Modifier.weight(1f))
                GoldButton(
                    text = "إضافة",
                    onClick = {
                        val n = addPlayerName.trim()
                        if (n.isNotEmpty()) {
                            pushUpdate { it.copy(players = it.players + DicePlayerItem("dp-${UUID.randomUUID().toString().take(8)}", n)) }
                            addPlayerName = ""
                        }
                    },
                    height = 50.dp
                )
            }
            DarkButton(
                text = "استيراد من العجلة الرئيسية",
                onClick = {
                    val imported = mainGame.players.filter { it.active && !it.excluded }.take(12).map {
                        DicePlayerItem(it.id, it.name, it.avatar, 0)
                    }
                    pushUpdate(markOwner = true) { it.copy(players = imported, turn = 0, winnerId = null) }
                },
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

/* ═════════ 3. Lottery (1..100) ═════════ */

@Serializable
data class LotteryPick(
    val uniqueId: String,
    val nickname: String,
    val avatar: String? = null,
    val number: Int
)

@Serializable
data class LotteryState(
    val phase: String = "idle", // idle | collecting | drawn
    val entries: Int = 0,
    val recent: List<LotteryPick> = emptyList(),
    val drawn: Int? = null,
    val winners: List<LotteryPick> = emptyList(),
    val endsAt: Long? = null,
    val duration: Int = 45,
    val round: Int = 0,
    val scores: List<ChatScoreItem> = emptyList(),
    val _owner: String? = null
)

@Composable
fun LotteryGameScreen(vm: MainViewModel, onBack: () -> Unit, readOnly: Boolean = false) {
    val minigames by vm.minigames.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val remoteSnap = minigames.games["lottery"]
    val ownerId = vm.repo.prefsStore.clientOwnerId
    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember { mutableStateOf(decodeMiniGameState(remoteSnap?.data) { LotteryState() }) }
    val picks = remember { mutableStateMapOf<String, LotteryPick>() }

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (LotteryState) -> LotteryState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame("lottery", rev, encodeWithOwner(state, ownerId, markOwner))
    }

    val remaining = rememberServerCountdownMs(state.endsAt, state.phase == "collecting") { vm.serverNow() }
    val isOwner = state._owner == null || state._owner == ownerId

    fun drawNow() {
        val drawn = Random.nextInt(1, 101)
        val all = picks.values.toList()
        val bestDiff = all.minOfOrNull { abs(it.number - drawn) }
        val winners = if (bestDiff == null) emptyList() else all.filter { abs(it.number - drawn) == bestDiff }
        pushUpdate { cur ->
            var scores = cur.scores
            winners.forEach { w ->
                scores = addChatScore(scores, com.bader.challenges.data.model.LiveComment("", w.uniqueId, w.nickname, w.avatar, ""), 3)
            }
            cur.copy(phase = "drawn", drawn = drawn, winners = winners.take(8), endsAt = null, scores = scores)
        }
        vm.repo.soundAndHaptics.fanfare()
    }

    LaunchedEffect(remaining, state.phase) {
        if (!readOnly && state.phase == "collecting" && state.endsAt != null && remaining == 0L && vm.serverNow() >= state.endsAt!! && isOwner) drawNow()
    }

    ObserveNewChatComments(vm, !readOnly && state.phase == "collecting", isOwner) { comment ->
        if (picks.containsKey(comment.uniqueId)) return@ObserveNewChatComments
        val num = ArabicTextUtils.firstNumber(comment.comment) ?: return@ObserveNewChatComments
        if (num !in 1..100) return@ObserveNewChatComments
        val pick = LotteryPick(comment.uniqueId, comment.nickname, comment.avatar, num)
        picks[comment.uniqueId] = pick
        pushUpdate {
            it.copy(entries = it.entries + 1, recent = (listOf(pick) + it.recent).take(12))
        }
    }

    MiniGameScaffold(
        gameId = "lottery",
        vm = vm,
        onBack = onBack,
        onResetGame = { picks.clear(); pushUpdate(markOwner = true) { LotteryState() } },
        readOnly = readOnly
    ) {
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            when (state.phase) {
                "collecting" -> {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                        if (state.endsAt != null) TimerRingCanvas(remainingMs = remaining, totalMs = state.duration * 1000L, size = 76.dp)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text("اكتب رقمك من 1 إلى 100 في التعليقات (${state.entries} مشارك)", color = BaderColors.LightGold, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                }
                "drawn" -> {
                    Text("🎉 الرقم المسحوب: ${state.drawn}", fontFamily = LalezarFont, fontSize = 36.sp, color = BaderColors.LightGold, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                    state.winners.forEach { w ->
                        Text("🏆 ${w.nickname} (اختار ${w.number})", color = BaderColors.Success, fontWeight = FontWeight.Black, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 4.dp))
                    }
                }
                else -> {
                    Text("اضغط «افتح المشاركة» لتسجيل أرقام الجمهور.", color = BaderColors.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                }
            }
        }
        if (!readOnly) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                GoldButton(
                    text = "افتح المشاركة",
                    onClick = {
                        picks.clear()
                        pushUpdate(markOwner = true) {
                            it.copy(phase = "collecting", entries = 0, recent = emptyList(), drawn = null, winners = emptyList(), endsAt = vm.serverNow() + it.duration * 1000L, round = it.round + 1)
                        }
                        vm.repo.soundAndHaptics.reveal()
                    },
                    enabled = state.phase != "collecting",
                    modifier = Modifier.weight(1f)
                )
                VioletButton(text = "اسحب الآن", onClick = { drawNow() }, enabled = state.phase == "collecting", modifier = Modifier.weight(1f))
            }
        }
        ChatScoreboardCard(scores = state.scores, baseUrl = baseUrl)
    }
}
