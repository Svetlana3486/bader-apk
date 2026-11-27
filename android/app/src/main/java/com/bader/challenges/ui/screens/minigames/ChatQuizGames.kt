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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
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
import com.bader.challenges.data.model.LiveComment
import com.bader.challenges.ui.components.AvatarImage
import com.bader.challenges.ui.components.DarkButton
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.GoldButton
import com.bader.challenges.ui.components.TimerRingCanvas
import com.bader.challenges.ui.components.VioletButton
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.theme.LalezarFont
import com.bader.challenges.ui.viewmodel.MainViewModel
import com.bader.challenges.util.ArabicTextUtils
import kotlinx.serialization.Serializable
import kotlin.random.Random

/* ═════════ 1. Quiz & Islamic Quiz ═════════ */

@Serializable
data class QuizWinnerBadge(
    val uniqueId: String,
    val nickname: String,
    val avatar: String? = null
)

@Serializable
data class QuizGameState(
    val category: String = "mixed",
    val q: String? = null,
    val options: List<String> = emptyList(),
    val answer: Int? = null,
    val counts: List<Int> = listOf(0, 0, 0, 0),
    val phase: String = "idle", // idle | voting | revealed
    val endsAt: Long? = null,
    val duration: Int = 20,
    val winners: List<QuizWinnerBadge> = emptyList(),
    val winnerCount: Int = 0,
    val scores: List<ChatScoreItem> = emptyList(),
    val used: List<String> = emptyList(),
    val round: Int = 0,
    val _owner: String? = null
)

@Composable
fun QuizOrIslamicGameScreen(
    gameId: String, // "quiz" | "islamic"
    vm: MainViewModel,
    onBack: () -> Unit,
    readOnly: Boolean = false
) {
    val isIslamic = gameId == "islamic"
    val bankCategories = remember(gameId) {
        if (isIslamic) vm.repo.assetBanks.islamicBank.categories else vm.repo.assetBanks.quizBank.categories
    }
    val minigames by vm.minigames.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val remoteSnap = minigames.games[gameId]
    val ownerId = vm.repo.prefsStore.clientOwnerId

    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember {
        mutableStateOf(
            decodeMiniGameState(remoteSnap?.data) {
                QuizGameState(
                    category = if (isIslamic) bankCategories.firstOrNull()?.id ?: "quran" else "mixed",
                    counts = if (isIslamic) listOf(0, 0, 0) else listOf(0, 0, 0, 0)
                )
            }
        )
    }
    var secretAnswer by remember { mutableStateOf<Int?>(null) }
    val ballots = remember { mutableStateMapOf<String, Pair<Int, LiveComment>>() }

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (QuizGameState) -> QuizGameState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame(gameId, rev, encodeWithOwner(state, ownerId, markOwner))
    }

    val remaining = rememberServerCountdownMs(state.endsAt, state.phase == "voting") { vm.serverNow() }

    fun reveal() {
        val ans = secretAnswer ?: state.answer ?: return
        val winning = ballots.values.filter { it.first == ans }
        pushUpdate { cur ->
            var scores = cur.scores
            winning.forEach { (_, comment) -> scores = addChatScore(scores, comment) }
            cur.copy(
                phase = "revealed",
                answer = ans,
                winnerCount = winning.size,
                winners = winning.take(12).map { QuizWinnerBadge(it.second.uniqueId, it.second.nickname, it.second.avatar) },
                scores = scores
            )
        }
        vm.repo.soundAndHaptics.win()
    }

    fun startRound(catOverride: String? = null) {
        val cat = catOverride ?: state.category
        val list = if (isIslamic) {
            vm.repo.assetBanks.islamicBank.bank[cat] ?: vm.repo.assetBanks.islamicBank.bank.values.flatten()
        } else {
            vm.repo.assetBanks.quizBank.bank[cat] ?: vm.repo.assetBanks.quizBank.mixed
        }
        if (list.isEmpty()) return
        val pool = list.filter { !state.used.contains(it.q) }.ifEmpty { list }
        val item = pool.random()
        ballots.clear()
        secretAnswer = item.answer
        pushUpdate(markOwner = true) { cur ->
            cur.copy(
                category = cat,
                q = item.q,
                options = item.options,
                answer = null,
                counts = List(item.options.size) { 0 },
                phase = "voting",
                endsAt = vm.serverNow() + cur.duration * 1000L,
                winners = emptyList(),
                winnerCount = 0,
                used = (cur.used + item.q).takeLast(100),
                round = cur.round + 1
            )
        }
        vm.repo.soundAndHaptics.reveal()
    }

    val isOwner = state._owner == null || state._owner == ownerId
    LaunchedEffect(remaining, state.phase) {
        if (!readOnly && state.phase == "voting" && state.endsAt != null && remaining == 0L && vm.serverNow() >= state.endsAt!! && isOwner) {
            reveal()
        }
    }

    ObserveNewChatComments(vm, enabled = !readOnly && state.phase == "voting", ownerMatches = isOwner) { comment ->
        if (ballots.containsKey(comment.uniqueId)) return@ObserveNewChatComments
        val num = ArabicTextUtils.firstNumber(comment.comment) ?: return@ObserveNewChatComments
        val idx = num - 1
        if (idx !in state.options.indices) return@ObserveNewChatComments
        ballots[comment.uniqueId] = idx to comment
        pushUpdate { cur ->
            val nextCounts = cur.counts.toMutableList()
            if (idx < nextCounts.size) nextCounts[idx] = nextCounts[idx] + 1
            cur.copy(counts = nextCounts)
        }
    }

    MiniGameScaffold(
        gameId = gameId,
        vm = vm,
        onBack = onBack,
        onResetGame = {
            ballots.clear()
            secretAnswer = null
            pushUpdate(markOwner = true) {
                QuizGameState(category = it.category, counts = if (isIslamic) listOf(0, 0, 0) else listOf(0, 0, 0, 0))
            }
        },
        readOnly = readOnly
    ) {
        if (!readOnly && bankCategories.isNotEmpty()) {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(bankCategories, key = { it.id }) { cat ->
                    val active = state.category == cat.id
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (active) BaderColors.PrimaryGold.copy(alpha = 0.25f) else BaderColors.SurfaceElevated)
                            .border(1.dp, if (active) BaderColors.PrimaryGold else BaderColors.BorderSubtle, RoundedCornerShape(12.dp))
                            .clickable { pushUpdate { it.copy(category = cat.id) } }
                            .padding(horizontal = 12.dp, vertical = 7.dp)
                    ) {
                        Text("${cat.emoji} ${cat.name}", color = if (active) BaderColors.LightGold else BaderColors.TextSecondary, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        GlassCard(modifier = Modifier.fillMaxWidth()) {
            if (state.phase == "idle" || state.q == null) {
                Text("اضغط «سؤال جديد» لبدء المسابقة وجمع إجابات الجمهور بالأرقام.", color = BaderColors.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(14.dp))
            } else {
                if (state.phase == "voting" && state.endsAt != null) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                        TimerRingCanvas(remainingMs = remaining, totalMs = state.duration * 1000L, size = 76.dp)
                    }
                    Spacer(Modifier.height(10.dp))
                }
                Text(state.q!!, color = BaderColors.LightGold, fontSize = 20.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(12.dp))
                val totalVotes = state.counts.sum().coerceAtLeast(1)
                state.options.forEachIndexed { idx, opt ->
                    val count = state.counts.getOrElse(idx) { 0 }
                    val isCorrect = state.phase == "revealed" && state.answer == idx
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = if (isCorrect) BaderColors.Success.copy(alpha = 0.22f) else Color(0x0DFFFFFF),
                        border = BorderStroke(1.dp, if (isCorrect) BaderColors.Success else BaderColors.BorderSubtle),
                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text("${idx + 1}", color = BaderColors.PrimaryGold, fontWeight = FontWeight.Black, fontSize = 16.sp)
                            Text(opt, color = BaderColors.TextPrimary, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                            Text("$count (${(count * 100) / totalVotes}%)", color = BaderColors.TextMuted, fontSize = 12.sp)
                        }
                    }
                }
                if (state.phase == "revealed") {
                    Spacer(Modifier.height(8.dp))
                    Text("الإجابات الصحيحة: ${state.winnerCount}", color = BaderColors.Success, fontWeight = FontWeight.Black, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                }
            }
        }

        if (!readOnly) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                GoldButton(text = if (state.round == 0) "ابدأ" else "سؤال جديد", onClick = { startRound() }, modifier = Modifier.weight(1f))
                VioletButton(text = "اكشف الإجابة", onClick = { reveal() }, enabled = state.phase == "voting", modifier = Modifier.weight(1f))
            }
        }

        ChatScoreboardCard(scores = state.scores, baseUrl = baseUrl)
    }
}

/* ═════════ 2. True or False ═════════ */

@Serializable
data class TrueFalseState(
    val text: String? = null,
    val note: String? = null,
    val answer: Boolean? = null,
    val trueCount: Int = 0,
    val falseCount: Int = 0,
    val phase: String = "idle",
    val endsAt: Long? = null,
    val duration: Int = 20,
    val scores: List<ChatScoreItem> = emptyList(),
    val used: List<String> = emptyList(),
    val round: Int = 0,
    val _owner: String? = null
)

@Composable
fun TrueFalseGameScreen(vm: MainViewModel, onBack: () -> Unit, readOnly: Boolean = false) {
    val minigames by vm.minigames.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val remoteSnap = minigames.games["truefalse"]
    val ownerId = vm.repo.prefsStore.clientOwnerId
    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember { mutableStateOf(decodeMiniGameState(remoteSnap?.data) { TrueFalseState() }) }
    var secretAns by remember { mutableStateOf<Boolean?>(null) }
    val votes = remember { mutableStateMapOf<String, Pair<Boolean, LiveComment>>() }

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (TrueFalseState) -> TrueFalseState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame("truefalse", rev, encodeWithOwner(state, ownerId, markOwner))
    }

    val remaining = rememberServerCountdownMs(state.endsAt, state.phase == "voting") { vm.serverNow() }
    val isOwner = state._owner == null || state._owner == ownerId

    fun reveal() {
        val ans = secretAns ?: state.answer ?: return
        val winners = votes.values.filter { it.first == ans }
        pushUpdate { cur ->
            var scores = cur.scores
            winners.forEach { scores = addChatScore(scores, it.second) }
            cur.copy(phase = "revealed", answer = ans, scores = scores)
        }
        vm.repo.soundAndHaptics.win()
    }

    fun nextRound() {
        val bank = vm.repo.assetBanks.contentGames.trueFalse
        if (bank.isEmpty()) return
        val pool = bank.filter { !state.used.contains(it.text) }.ifEmpty { bank }
        val item = pool.random()
        votes.clear()
        secretAns = item.answer
        pushUpdate(markOwner = true) {
            it.copy(
                text = item.text,
                note = item.note,
                answer = null,
                trueCount = 0,
                falseCount = 0,
                phase = "voting",
                endsAt = vm.serverNow() + it.duration * 1000L,
                used = (it.used + item.text).takeLast(60),
                round = it.round + 1
            )
        }
        vm.repo.soundAndHaptics.reveal()
    }

    LaunchedEffect(remaining, state.phase) {
        if (!readOnly && state.phase == "voting" && state.endsAt != null && remaining == 0L && vm.serverNow() >= state.endsAt!! && isOwner) reveal()
    }

    ObserveNewChatComments(vm, !readOnly && state.phase == "voting", isOwner) { comment ->
        if (votes.containsKey(comment.uniqueId)) return@ObserveNewChatComments
        val w = ArabicTextUtils.firstWord(comment.comment)
        val pick: Boolean? = when {
            w in listOf("صح", "نعم", "1", "صحيح", "true") -> true
            w in listOf("خطا", "غلط", "لا", "2", "false") -> false
            else -> null
        }
        if (pick == null) return@ObserveNewChatComments
        votes[comment.uniqueId] = pick to comment
        pushUpdate { cur ->
            cur.copy(
                trueCount = cur.trueCount + if (pick) 1 else 0,
                falseCount = cur.falseCount + if (!pick) 1 else 0
            )
        }
    }

    MiniGameScaffold(
        gameId = "truefalse",
        vm = vm,
        onBack = onBack,
        onResetGame = {
            votes.clear()
            secretAns = null
            pushUpdate(markOwner = true) { TrueFalseState() }
        },
        readOnly = readOnly
    ) {
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            if (state.text == null) {
                Text("اضغط «ابدأ» لعرض العبارة — يصوّت الجمهور بكتابة صح أو خطأ.", color = BaderColors.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            } else {
                if (state.phase == "voting" && state.endsAt != null) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                        TimerRingCanvas(remainingMs = remaining, totalMs = state.duration * 1000L, size = 74.dp)
                    }
                    Spacer(Modifier.height(8.dp))
                }
                Text(state.text!!, color = BaderColors.LightGold, fontSize = 22.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(12.dp))
                val total = (state.trueCount + state.falseCount).coerceAtLeast(1)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    GlassCard(modifier = Modifier.weight(1f), borderColor = if (state.phase == "revealed" && state.answer == true) BaderColors.Success else BaderColors.BorderSubtle) {
                        Text("✅ صح", fontWeight = FontWeight.Black, color = BaderColors.Success, fontSize = 18.sp)
                        Text("${(state.trueCount * 100) / total}% (${state.trueCount})", color = BaderColors.TextPrimary)
                    }
                    GlassCard(modifier = Modifier.weight(1f), borderColor = if (state.phase == "revealed" && state.answer == false) BaderColors.Success else BaderColors.BorderSubtle) {
                        Text("❌ خطأ", fontWeight = FontWeight.Black, color = BaderColors.Danger, fontSize = 18.sp)
                        Text("${(state.falseCount * 100) / total}% (${state.falseCount})", color = BaderColors.TextPrimary)
                    }
                }
                if (state.phase == "revealed" && !state.note.isNullOrBlank()) {
                    Spacer(Modifier.height(8.dp))
                    Text("معلومة: ${state.note}", color = BaderColors.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                }
            }
        }
        if (!readOnly) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                GoldButton(text = if (state.round == 0) "ابدأ" else "عبارة جديدة", onClick = { nextRound() }, modifier = Modifier.weight(1f))
                VioletButton(text = "اكشف", onClick = { reveal() }, enabled = state.phase == "voting", modifier = Modifier.weight(1f))
            }
        }
        ChatScoreboardCard(scores = state.scores, baseUrl = baseUrl)
    }
}

/* ═════════ 3. Guess Number (secret stored locally in PrefsStore) ═════════ */

@Serializable
data class GuessNumberState(
    val min: Int = 1,
    val max: Int = 100,
    val phase: String = "idle", // idle | playing | won
    val lastHint: String? = null,
    val lastGuess: Int? = null,
    val attempts: Int = 0,
    val winner: QuizWinnerBadge? = null,
    val secret: Int? = null,
    val scores: List<ChatScoreItem> = emptyList(),
    val round: Int = 0,
    val _owner: String? = null
)

@Composable
fun GuessNumberGameScreen(vm: MainViewModel, onBack: () -> Unit, readOnly: Boolean = false) {
    val minigames by vm.minigames.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val remoteSnap = minigames.games["guess"]
    val ownerId = vm.repo.prefsStore.clientOwnerId
    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember { mutableStateOf(decodeMiniGameState(remoteSnap?.data) { GuessNumberState() }) }
    var customSecretInput by remember { mutableStateOf("") }

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (GuessNumberState) -> GuessNumberState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame("guess", rev, encodeWithOwner(state, ownerId, markOwner))
    }

    fun startNew(manualSecret: Int? = null) {
        val sec = manualSecret?.coerceIn(state.min, state.max) ?: Random.nextInt(state.min, state.max + 1)
        vm.repo.prefsStore.setGuessSecret(sec)
        pushUpdate(markOwner = true) {
            it.copy(
                phase = "playing",
                lastHint = "ابدأوا التخمين بين ${it.min} و ${it.max}!",
                lastGuess = null,
                attempts = 0,
                winner = null,
                secret = null,
                round = it.round + 1
            )
        }
        vm.repo.soundAndHaptics.reveal()
    }

    val isOwner = state._owner == null || state._owner == ownerId
    ObserveNewChatComments(vm, !readOnly && state.phase == "playing", isOwner) { comment ->
        val secret = vm.repo.prefsStore.getGuessSecret() ?: return@ObserveNewChatComments
        val guess = ArabicTextUtils.firstNumber(comment.comment) ?: return@ObserveNewChatComments
        if (guess < state.min || guess > state.max) return@ObserveNewChatComments
        if (guess == secret) {
            pushUpdate {
                it.copy(
                    phase = "won",
                    lastGuess = guess,
                    lastHint = "🎯 إجابة صحيحة!",
                    secret = secret,
                    attempts = it.attempts + 1,
                    winner = QuizWinnerBadge(comment.uniqueId, comment.nickname, comment.avatar),
                    scores = addChatScore(it.scores, comment)
                )
            }
            vm.repo.soundAndHaptics.win()
        } else {
            val hint = if (guess < secret) "أكبر من $guess ⬆️" else "أصغر من $guess ⬇️"
            pushUpdate {
                it.copy(lastGuess = guess, lastHint = hint, attempts = it.attempts + 1)
            }
        }
    }

    MiniGameScaffold(
        gameId = "guess",
        vm = vm,
        onBack = onBack,
        onResetGame = {
            vm.repo.prefsStore.setGuessSecret(null)
            pushUpdate(markOwner = true) { GuessNumberState() }
        },
        readOnly = readOnly
    ) {
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            val localSecret = vm.repo.prefsStore.getGuessSecret()
            if (!readOnly && state.phase == "playing" && localSecret != null) {
                Text("الرقم السري (لك فقط): $localSecret", color = BaderColors.AccentVioletLight, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Spacer(Modifier.height(6.dp))
            }
            Text(
                text = state.lastHint ?: "رقم سري بين ${state.min} و ${state.max}",
                fontFamily = LalezarFont,
                fontSize = 28.sp,
                color = BaderColors.LightGold,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
            if (state.phase == "won" && state.winner != null) {
                Spacer(Modifier.height(10.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    AvatarImage(id = state.winner!!.uniqueId, name = state.winner!!.nickname, avatarPath = state.winner!!.avatar, baseUrl = baseUrl, size = 44.dp)
                    Text("  🏆 ${state.winner!!.nickname} عرف الرقم (${state.secret})", color = BaderColors.Success, fontWeight = FontWeight.Black, fontSize = 18.sp)
                }
            }
            Text("المحاولات: ${state.attempts}", color = BaderColors.TextMuted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 6.dp))
        }

        if (!readOnly) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = customSecretInput,
                    onValueChange = { customSecretInput = it.filter(Char::isDigit) },
                    label = { Text("رقم مخصص (اختياري)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                GoldButton(
                    text = "ابدأ رقم جديد",
                    onClick = {
                        startNew(customSecretInput.toIntOrNull())
                        customSecretInput = ""
                    },
                    height = 52.dp
                )
            }
        }
        ChatScoreboardCard(scores = state.scores, baseUrl = baseUrl)
    }
}

/* ═════════ 4. Versus (1 vs 2) ═════════ */

@Serializable
data class VersusState(
    val left: String = "شاي ☕",
    val right: String = "قهوة ☕",
    val leftVotes: Int = 0,
    val rightVotes: Int = 0,
    val phase: String = "idle", // idle | voting | closed
    val endsAt: Long? = null,
    val duration: Int = 25,
    val round: Int = 0,
    val _owner: String? = null
)

@Composable
fun VersusGameScreen(vm: MainViewModel, onBack: () -> Unit, readOnly: Boolean = false) {
    val minigames by vm.minigames.collectAsState()
    val remoteSnap = minigames.games["versus"]
    val ownerId = vm.repo.prefsStore.clientOwnerId
    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember { mutableStateOf(decodeMiniGameState(remoteSnap?.data) { VersusState() }) }
    val voters = remember { mutableSetOf<String>() }

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (VersusState) -> VersusState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame("versus", rev, encodeWithOwner(state, ownerId, markOwner))
    }

    val remaining = rememberServerCountdownMs(state.endsAt, state.phase == "voting") { vm.serverNow() }
    val isOwner = state._owner == null || state._owner == ownerId

    LaunchedEffect(remaining, state.phase) {
        if (!readOnly && state.phase == "voting" && state.endsAt != null && remaining == 0L && vm.serverNow() >= state.endsAt!! && isOwner) {
            pushUpdate { it.copy(phase = "closed") }
            vm.repo.soundAndHaptics.win()
        }
    }

    ObserveNewChatComments(vm, !readOnly && state.phase == "voting", isOwner) { comment ->
        if (voters.contains(comment.uniqueId)) return@ObserveNewChatComments
        val num = ArabicTextUtils.firstNumber(comment.comment) ?: return@ObserveNewChatComments
        if (num != 1 && num != 2) return@ObserveNewChatComments
        voters.add(comment.uniqueId)
        pushUpdate {
            it.copy(
                leftVotes = it.leftVotes + if (num == 1) 1 else 0,
                rightVotes = it.rightVotes + if (num == 2) 1 else 0
            )
        }
    }

    var leftInput by remember(state.left) { mutableStateOf(state.left) }
    var rightInput by remember(state.right) { mutableStateOf(state.right) }

    MiniGameScaffold(
        gameId = "versus",
        vm = vm,
        onBack = onBack,
        onResetGame = {
            voters.clear()
            pushUpdate(markOwner = true) { VersusState() }
        },
        readOnly = readOnly
    ) {
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            if (state.phase == "voting" && state.endsAt != null) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                    TimerRingCanvas(remainingMs = remaining, totalMs = state.duration * 1000L, size = 70.dp)
                }
                Spacer(Modifier.height(10.dp))
            }
            val total = (state.leftVotes + state.rightVotes).coerceAtLeast(1)
            val leftPct = if (state.leftVotes + state.rightVotes > 0) (state.leftVotes * 100) / total else 50
            val rightPct = 100 - leftPct

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                GlassCard(modifier = Modifier.weight(1f), borderColor = Color(0xFFEC4899)) {
                    Text("1️⃣ ${state.left}", color = Color(0xFFF472B6), fontWeight = FontWeight.Black, fontSize = 18.sp)
                    Text("$leftPct% (${state.leftVotes})", color = Color.White, fontFamily = LalezarFont, fontSize = 24.sp)
                }
                GlassCard(modifier = Modifier.weight(1f), borderColor = BaderColors.AccentViolet) {
                    Text("2️⃣ ${state.right}", color = BaderColors.AccentVioletLight, fontWeight = FontWeight.Black, fontSize = 18.sp)
                    Text("$rightPct% (${state.rightVotes})", color = Color.White, fontFamily = LalezarFont, fontSize = 24.sp)
                }
            }
            Spacer(Modifier.height(10.dp))
            LinearProgressIndicator(
                progress = { leftPct / 100f },
                modifier = Modifier.fillMaxWidth().height(10.dp).clip(RoundedCornerShape(5.dp)),
                color = Color(0xFFEC4899),
                trackColor = BaderColors.AccentViolet
            )
        }

        if (!readOnly) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = leftInput, onValueChange = { leftInput = it }, label = { Text("الخيار 1") }, singleLine = true, modifier = Modifier.weight(1f))
                OutlinedTextField(value = rightInput, onValueChange = { rightInput = it }, label = { Text("الخيار 2") }, singleLine = true, modifier = Modifier.weight(1f))
            }
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(vm.repo.assetBanks.contentGames.versusPresets) { pair ->
                    if (pair.size >= 2) {
                        DarkButton(
                            text = "${pair[0]} ضد ${pair[1]}",
                            onClick = {
                                leftInput = pair[0]
                                rightInput = pair[1]
                            },
                            height = 36.dp
                        )
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                GoldButton(
                    text = "ابدأ التصويت",
                    onClick = {
                        voters.clear()
                        pushUpdate(markOwner = true) {
                            it.copy(
                                left = leftInput,
                                right = rightInput,
                                leftVotes = 0,
                                rightVotes = 0,
                                phase = "voting",
                                endsAt = vm.serverNow() + it.duration * 1000L,
                                round = it.round + 1
                            )
                        }
                        vm.repo.soundAndHaptics.reveal()
                    },
                    modifier = Modifier.weight(1f)
                )
                VioletButton(
                    text = "إغلاق التصويت",
                    onClick = { pushUpdate { it.copy(phase = "closed") } },
                    enabled = state.phase == "voting",
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}

/* ═════════ 5. Fastest Typer ═════════ */

@Serializable
data class FastestTyperState(
    val word: String? = null,
    val phase: String = "idle",
    val startedAt: Long? = null,
    val endsAt: Long? = null,
    val duration: Int = 25,
    val winner: QuizWinnerBadge? = null,
    val scores: List<ChatScoreItem> = emptyList(),
    val round: Int = 0,
    val _owner: String? = null
)

@Composable
fun FastestTyperGameScreen(vm: MainViewModel, onBack: () -> Unit, readOnly: Boolean = false) {
    val minigames by vm.minigames.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val remoteSnap = minigames.games["typer"]
    val ownerId = vm.repo.prefsStore.clientOwnerId
    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember { mutableStateOf(decodeMiniGameState(remoteSnap?.data) { FastestTyperState() }) }

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (FastestTyperState) -> FastestTyperState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame("typer", rev, encodeWithOwner(state, ownerId, markOwner))
    }

    val remaining = rememberServerCountdownMs(state.endsAt, state.phase == "running") { vm.serverNow() }
    val isOwner = state._owner == null || state._owner == ownerId

    LaunchedEffect(remaining, state.phase) {
        if (!readOnly && state.phase == "running" && state.endsAt != null && remaining == 0L && vm.serverNow() >= state.endsAt!! && isOwner) {
            pushUpdate { it.copy(phase = "timeout") }
            vm.repo.soundAndHaptics.skip()
        }
    }

    ObserveNewChatComments(vm, !readOnly && state.phase == "running", isOwner) { comment ->
        val word = state.word ?: return@ObserveNewChatComments
        if (ArabicTextUtils.normalizeArabic(comment.comment) == ArabicTextUtils.normalizeArabic(word)) {
            pushUpdate {
                it.copy(
                    phase = "won",
                    winner = QuizWinnerBadge(comment.uniqueId, comment.nickname, comment.avatar),
                    scores = addChatScore(it.scores, comment)
                )
            }
            vm.repo.soundAndHaptics.win()
        }
    }

    MiniGameScaffold(
        gameId = "typer",
        vm = vm,
        onBack = onBack,
        onResetGame = { pushUpdate(markOwner = true) { FastestTyperState() } },
        readOnly = readOnly
    ) {
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            if (state.phase == "running" && state.endsAt != null) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                    TimerRingCanvas(remainingMs = remaining, totalMs = state.duration * 1000L, size = 70.dp)
                }
                Spacer(Modifier.height(8.dp))
            }
            Text(
                text = state.word ?: "أول من يكتب الكلمة بالضبط يفوز!",
                fontFamily = LalezarFont,
                fontSize = 36.sp,
                color = BaderColors.LightGold,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
            if (state.phase == "won" && state.winner != null) {
                Spacer(Modifier.height(10.dp))
                Text("⚡ الفائز: ${state.winner!!.nickname}", color = BaderColors.Success, fontWeight = FontWeight.Black, fontSize = 18.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            }
        }
        if (!readOnly) {
            GoldButton(
                text = "كلمة جديدة",
                onClick = {
                    val words = vm.repo.assetBanks.contentGames.typerWords
                    if (words.isNotEmpty()) {
                        val w = words.random()
                        val now = vm.serverNow()
                        pushUpdate(markOwner = true) {
                            it.copy(word = w, phase = "running", startedAt = now, endsAt = now + it.duration * 1000L, winner = null, round = it.round + 1)
                        }
                        vm.repo.soundAndHaptics.reveal()
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
        }
        ChatScoreboardCard(scores = state.scores, baseUrl = baseUrl)
    }
}
