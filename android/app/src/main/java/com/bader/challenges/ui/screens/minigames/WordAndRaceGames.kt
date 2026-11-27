package com.bader.challenges.ui.screens.minigames

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bader.challenges.data.model.LiveComment
import com.bader.challenges.ui.components.DarkButton
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.GoldButton
import com.bader.challenges.ui.components.TimerRingCanvas
import com.bader.challenges.ui.components.VioletButton
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.theme.LalezarFont
import com.bader.challenges.ui.viewmodel.MainViewModel
import com.bader.challenges.util.ArabicTextUtils
import kotlinx.coroutines.delay
import kotlinx.serialization.Serializable
import kotlin.random.Random

/* ═════════ 1. Name Game (اسم حيوان نبات جماد) ═════════ */

@Serializable
data class NameGameState(
    val category: String = "حيوان",
    val emoji: String = "🦁",
    val letter: String = "أ",
    val phase: String = "idle", // idle | running | won | timeout
    val endsAt: Long? = null,
    val duration: Int = 30,
    val winnerWord: String? = null,
    val winner: QuizWinnerBadge? = null,
    val scores: List<ChatScoreItem> = emptyList(),
    val round: Int = 0,
    val _owner: String? = null
)

@Composable
fun NameGameScreen(vm: MainViewModel, onBack: () -> Unit, readOnly: Boolean = false) {
    val bundle = remember { vm.repo.assetBanks.nameGame }
    val minigames by vm.minigames.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val remoteSnap = minigames.games["namegame"]
    val ownerId = vm.repo.prefsStore.clientOwnerId
    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember { mutableStateOf(decodeMiniGameState(remoteSnap?.data) { NameGameState() }) }

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (NameGameState) -> NameGameState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame("namegame", rev, encodeWithOwner(state, ownerId, markOwner))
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
        val firstToken = comment.comment.trim().split(Regex("\\s+")).firstOrNull().orEmpty()
        if (!ArabicTextUtils.startsWithLetter(firstToken, state.letter)) return@ObserveNewChatComments
        pushUpdate {
            it.copy(
                phase = "won",
                winnerWord = firstToken,
                winner = QuizWinnerBadge(comment.uniqueId, comment.nickname, comment.avatar),
                scores = addChatScore(it.scores, comment)
            )
        }
        vm.repo.soundAndHaptics.win()
    }

    MiniGameScaffold(
        gameId = "namegame",
        vm = vm,
        onBack = onBack,
        onResetGame = { pushUpdate(markOwner = true) { NameGameState() } },
        readOnly = readOnly
    ) {
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            if (state.phase == "running" && state.endsAt != null) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                    TimerRingCanvas(remainingMs = remaining, totalMs = state.duration * 1000L, size = 72.dp)
                }
                Spacer(Modifier.height(8.dp))
            }
            Text("${state.emoji} ${state.category} بحرف:", color = BaderColors.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(), fontSize = 18.sp)
            Text(state.letter, fontFamily = LalezarFont, fontSize = 56.sp, color = BaderColors.LightGold, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            if (state.phase == "won" && state.winner != null) {
                Text("🏆 ${state.winner!!.nickname}: ${state.winnerWord}", color = BaderColors.Success, fontWeight = FontWeight.Black, fontSize = 18.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            }
        }
        if (!readOnly) {
            if (bundle.categories.isNotEmpty()) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(bundle.categories, key = { it.name }) { cat ->
                        val active = state.category == cat.name
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (active) BaderColors.PrimaryGold.copy(alpha = 0.25f) else BaderColors.SurfaceElevated)
                                .border(1.dp, if (active) BaderColors.PrimaryGold else BaderColors.BorderSubtle, RoundedCornerShape(10.dp))
                                .clickable { pushUpdate { it.copy(category = cat.name, emoji = cat.emoji) } }
                                .padding(horizontal = 10.dp, vertical = 6.dp)
                        ) { Text("${cat.emoji} ${cat.name}", color = BaderColors.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                    }
                }
            }
            if (bundle.letters.isNotEmpty()) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(bundle.letters) { ch ->
                        val active = state.letter == ch
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (active) BaderColors.AccentViolet.copy(alpha = 0.35f) else BaderColors.SurfaceElevated)
                                .border(1.dp, if (active) BaderColors.AccentViolet else BaderColors.BorderSubtle, RoundedCornerShape(10.dp))
                                .clickable { pushUpdate { it.copy(letter = ch) } }
                                .padding(horizontal = 12.dp, vertical = 6.dp)
                        ) { Text(ch, color = Color.White, fontWeight = FontWeight.Black) }
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                GoldButton(
                    text = "ابدأ الجولة",
                    onClick = {
                        pushUpdate(markOwner = true) {
                            it.copy(phase = "running", endsAt = vm.serverNow() + it.duration * 1000L, winner = null, winnerWord = null, round = it.round + 1)
                        }
                        vm.repo.soundAndHaptics.reveal()
                    },
                    modifier = Modifier.weight(1f)
                )
                VioletButton(
                    text = "اختيار عشوائي",
                    onClick = {
                        val c = bundle.categories.randomOrNull()
                        val l = bundle.letters.randomOrNull() ?: "أ"
                        pushUpdate(markOwner = true) {
                            it.copy(
                                category = c?.name ?: it.category,
                                emoji = c?.emoji ?: it.emoji,
                                letter = l,
                                phase = "running",
                                endsAt = vm.serverNow() + it.duration * 1000L,
                                winner = null,
                                winnerWord = null,
                                round = it.round + 1
                            )
                        }
                        vm.repo.soundAndHaptics.reveal()
                    },
                    modifier = Modifier.weight(1f)
                )
            }
        }
        ChatScoreboardCard(scores = state.scores, baseUrl = baseUrl)
    }
}

/* ═════════ 2. Guess Word ═════════ */

@Serializable
data class GuessWordState(
    val category: String = "حيوان",
    val hint: String = "",
    val revealedWord: String? = null,
    val phase: String = "idle",
    val endsAt: Long? = null,
    val duration: Int = 45,
    val winner: QuizWinnerBadge? = null,
    val scores: List<ChatScoreItem> = emptyList(),
    val round: Int = 0,
    val _owner: String? = null
)

@Composable
fun GuessWordGameScreen(vm: MainViewModel, onBack: () -> Unit, readOnly: Boolean = false) {
    val words = remember { vm.repo.assetBanks.nameGame.words }
    val minigames by vm.minigames.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val remoteSnap = minigames.games["guessword"]
    val ownerId = vm.repo.prefsStore.clientOwnerId
    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember { mutableStateOf(decodeMiniGameState(remoteSnap?.data) { GuessWordState() }) }
    var secretWord by remember { mutableStateOf<String?>(null) }
    var customWord by remember { mutableStateOf("") }

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (GuessWordState) -> GuessWordState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame("guessword", rev, encodeWithOwner(state, ownerId, markOwner))
    }

    val remaining = rememberServerCountdownMs(state.endsAt, state.phase == "running") { vm.serverNow() }
    val isOwner = state._owner == null || state._owner == ownerId

    fun revealTimeout() {
        val w = secretWord ?: return
        pushUpdate { it.copy(phase = "revealed", revealedWord = w) }
        vm.repo.soundAndHaptics.skip()
    }

    LaunchedEffect(remaining, state.phase) {
        if (!readOnly && state.phase == "running" && state.endsAt != null && remaining == 0L && vm.serverNow() >= state.endsAt!! && isOwner) revealTimeout()
    }

    ObserveNewChatComments(vm, !readOnly && state.phase == "running", isOwner) { comment ->
        val target = secretWord ?: return@ObserveNewChatComments
        if (ArabicTextUtils.defaultAnswerMatch(comment.comment, listOf(target))) {
            pushUpdate {
                it.copy(
                    phase = "won",
                    revealedWord = target,
                    winner = QuizWinnerBadge(comment.uniqueId, comment.nickname, comment.avatar),
                    scores = addChatScore(it.scores, comment)
                )
            }
            vm.repo.soundAndHaptics.win()
        }
    }

    MiniGameScaffold(
        gameId = "guessword",
        vm = vm,
        onBack = onBack,
        onResetGame = { secretWord = null; pushUpdate(markOwner = true) { GuessWordState() } },
        readOnly = readOnly
    ) {
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            if (!readOnly && state.phase == "running" && secretWord != null) {
                Text("الكلمة السرية (لك فقط): $secretWord", color = BaderColors.AccentVioletLight, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(6.dp))
            }
            if (state.phase == "running" && state.endsAt != null) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                    TimerRingCanvas(remainingMs = remaining, totalMs = state.duration * 1000L, size = 72.dp)
                }
                Spacer(Modifier.height(8.dp))
            }
            Text(
                text = if (state.phase == "idle") "كلمة مخفية — الجمهور يخمنها!" else "${state.category}: ${state.hint}",
                fontFamily = LalezarFont,
                fontSize = 28.sp,
                color = BaderColors.LightGold,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
            if (state.revealedWord != null) {
                Text("الكلمة: ${state.revealedWord}", color = BaderColors.Success, fontWeight = FontWeight.Black, fontSize = 22.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
            }
            if (state.winner != null) {
                Text("🏆 ${state.winner!!.nickname}", color = BaderColors.Success, fontWeight = FontWeight.Black, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            }
        }
        if (!readOnly) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(value = customWord, onValueChange = { customWord = it }, label = { Text("كلمة مخصصة (اختياري)") }, singleLine = true, modifier = Modifier.weight(1f))
                GoldButton(
                    text = "كلمة جديدة",
                    onClick = {
                        val custom = customWord.trim()
                        val chosenWord: String
                        val chosenCat: String
                        if (custom.isNotEmpty()) {
                            chosenWord = custom
                            chosenCat = "كلمة مخصصة"
                            customWord = ""
                        } else {
                            val item = words.randomOrNull() ?: return@GoldButton
                            chosenWord = item.word
                            chosenCat = item.category
                        }
                        secretWord = chosenWord
                        val firstCh = chosenWord.firstOrNull() ?: '؟'
                        val len = chosenWord.replace(" ", "").length
                        pushUpdate(markOwner = true) {
                            it.copy(
                                category = chosenCat,
                                hint = "تبدأ بـ «$firstCh» ($len حروف)",
                                revealedWord = null,
                                phase = "running",
                                endsAt = vm.serverNow() + it.duration * 1000L,
                                winner = null,
                                round = it.round + 1
                            )
                        }
                        vm.repo.soundAndHaptics.reveal()
                    },
                    height = 50.dp
                )
            }
            DarkButton(text = "اكشف الكلمة", onClick = { revealTimeout() }, enabled = state.phase == "running", modifier = Modifier.fillMaxWidth())
        }
        ChatScoreboardCard(scores = state.scores, baseUrl = baseUrl)
    }
}

/* ═════════ 3. Word Chain ═════════ */

@Serializable
data class WordChainEntry(
    val word: String,
    val nickname: String,
    val uniqueId: String,
    val avatar: String? = null
)

@Serializable
data class WordChainState(
    val letter: String? = null,
    val chain: List<WordChainEntry> = emptyList(),
    val used: List<String> = emptyList(),
    val phase: String = "idle",
    val endsAt: Long? = null,
    val duration: Int = 30,
    val scores: List<ChatScoreItem> = emptyList(),
    val round: Int = 0,
    val _owner: String? = null
)

@Composable
fun WordChainGameScreen(vm: MainViewModel, onBack: () -> Unit, readOnly: Boolean = false) {
    val letters = remember { vm.repo.assetBanks.contentGames.letters.ifEmpty { listOf("أ", "ب", "ت", "ج", "د", "ر", "س", "ع", "ف", "ق", "ك", "ل", "م", "ن", "و", "ي") } }
    val minigames by vm.minigames.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val remoteSnap = minigames.games["wordchain"]
    val ownerId = vm.repo.prefsStore.clientOwnerId
    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember { mutableStateOf(decodeMiniGameState(remoteSnap?.data) { WordChainState() }) }

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (WordChainState) -> WordChainState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame("wordchain", rev, encodeWithOwner(state, ownerId, markOwner))
    }

    val remaining = rememberServerCountdownMs(state.endsAt, state.phase == "running") { vm.serverNow() }
    val isOwner = state._owner == null || state._owner == ownerId

    LaunchedEffect(remaining, state.phase) {
        if (!readOnly && state.phase == "running" && state.endsAt != null && remaining == 0L && vm.serverNow() >= state.endsAt!! && isOwner) {
            pushUpdate { it.copy(phase = "ended") }
            vm.repo.soundAndHaptics.spinEnd()
        }
    }

    ObserveNewChatComments(vm, !readOnly && state.phase == "running", isOwner) { comment ->
        val req = state.letter ?: return@ObserveNewChatComments
        val norm = ArabicTextUtils.normalizeArabic(comment.comment).split(" ").firstOrNull().orEmpty()
        if (norm.length < 2 || !ArabicTextUtils.startsWithLetter(norm, req) || state.used.contains(norm)) return@ObserveNewChatComments
        val nextL = ArabicTextUtils.lastLetter(norm).ifEmpty { req }
        val orig = comment.comment.trim().split(Regex("\\s+")).firstOrNull() ?: norm
        pushUpdate { cur ->
            cur.copy(
                letter = nextL,
                chain = (cur.chain + WordChainEntry(orig, comment.nickname, comment.uniqueId, comment.avatar)).takeLast(40),
                used = (cur.used + norm).takeLast(300),
                endsAt = vm.serverNow() + cur.duration * 1000L,
                scores = addChatScore(cur.scores, comment)
            )
        }
        vm.repo.soundAndHaptics.success()
    }

    MiniGameScaffold(
        gameId = "wordchain",
        vm = vm,
        onBack = onBack,
        onResetGame = { pushUpdate(markOwner = true) { WordChainState() } },
        readOnly = readOnly
    ) {
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            if (state.phase == "running" && state.endsAt != null) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                    TimerRingCanvas(remainingMs = remaining, totalMs = state.duration * 1000L, size = 70.dp)
                }
                Spacer(Modifier.height(6.dp))
            }
            Text("الحرف المطلوب:", color = BaderColors.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            Text(state.letter ?: "؟", fontFamily = LalezarFont, fontSize = 54.sp, color = BaderColors.LightGold, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            if (state.chain.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(state.chain.takeLast(12)) { entry ->
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = BaderColors.SurfaceElevated,
                            border = BorderStroke(1.dp, BaderColors.BorderGold)
                        ) {
                            Text("${entry.word} (${entry.nickname})", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp))
                        }
                    }
                }
            }
        }
        if (!readOnly) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                GoldButton(
                    text = "ابدأ سلسلة",
                    onClick = {
                        pushUpdate(markOwner = true) {
                            it.copy(letter = letters.random(), chain = emptyList(), used = emptyList(), phase = "running", endsAt = vm.serverNow() + it.duration * 1000L, round = it.round + 1)
                        }
                        vm.repo.soundAndHaptics.reveal()
                    },
                    modifier = Modifier.weight(1f)
                )
                VioletButton(
                    text = "غيّر الحرف",
                    onClick = { pushUpdate { it.copy(letter = letters.random(), endsAt = vm.serverNow() + it.duration * 1000L) } },
                    enabled = state.phase == "running",
                    modifier = Modifier.weight(1f)
                )
            }
        }
        ChatScoreboardCard(scores = state.scores, baseUrl = baseUrl)
    }
}

/* ═════════ 4. Unified Race & Completion Games (Proverb, Poetry, Scramble, Flags, Emoji, Math, Capitals) ═════════ */

@Serializable
data class GenericRaceState(
    val prompt: String? = null,
    val answers: List<String> = emptyList(),
    val hint: String? = null,
    val phase: String = "idle", // idle | running | won | revealed
    val endsAt: Long? = null,
    val duration: Int = 35,
    val winner: QuizWinnerBadge? = null,
    val scores: List<ChatScoreItem> = emptyList(),
    val round: Int = 0,
    val _owner: String? = null
)

@Composable
fun GenericRaceGameScreen(
    gameId: String,
    vm: MainViewModel,
    onBack: () -> Unit,
    readOnly: Boolean = false
) {
    val content = remember { vm.repo.assetBanks.contentGames }
    val minigames by vm.minigames.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val remoteSnap = minigames.games[gameId]
    val ownerId = vm.repo.prefsStore.clientOwnerId
    var rev by remember { mutableLongStateOf(remoteSnap?.rev ?: 0L) }
    var state by remember { mutableStateOf(decodeMiniGameState(remoteSnap?.data) { GenericRaceState() }) }

    LaunchedEffect(remoteSnap?.rev) {
        if (remoteSnap != null && remoteSnap.rev > rev) {
            rev = remoteSnap.rev
            state = decodeMiniGameState(remoteSnap.data) { state }
        }
    }

    fun pushUpdate(markOwner: Boolean = false, transform: (GenericRaceState) -> GenericRaceState) {
        val next = transform(state)
        state = if (markOwner) next.copy(_owner = ownerId) else next
        rev += 1
        vm.syncMiniGame(gameId, rev, encodeWithOwner(state, ownerId, markOwner))
    }

    val remaining = rememberServerCountdownMs(state.endsAt, state.phase == "running") { vm.serverNow() }
    val isOwner = state._owner == null || state._owner == ownerId

    LaunchedEffect(remaining, state.phase) {
        if (!readOnly && state.phase == "running" && state.endsAt != null && remaining == 0L && vm.serverNow() >= state.endsAt!! && isOwner) {
            pushUpdate { it.copy(phase = "revealed") }
            vm.repo.soundAndHaptics.skip()
        }
    }

    ObserveNewChatComments(vm, !readOnly && state.phase == "running", isOwner) { comment ->
        if (state.answers.isEmpty()) return@ObserveNewChatComments
        val matched = when (gameId) {
            "math" -> ArabicTextUtils.firstNumber(comment.comment)?.toString() == state.answers.firstOrNull()
            "proverb", "poetry" -> state.answers.any { ArabicTextUtils.matchesProverbEnd(comment.comment, it) }
            else -> ArabicTextUtils.defaultAnswerMatch(comment.comment, state.answers)
        }
        if (!matched) return@ObserveNewChatComments
        pushUpdate {
            it.copy(
                phase = "won",
                winner = QuizWinnerBadge(comment.uniqueId, comment.nickname, comment.avatar),
                scores = addChatScore(it.scores, comment)
            )
        }
        vm.repo.soundAndHaptics.win()
    }

    fun startRound() {
        val (prompt, answers, hint) = when (gameId) {
            "proverb" -> {
                val p = content.proverbs.filter { it.end.isNotBlank() }.randomOrNull() ?: return
                Triple("${p.start} …", listOf(p.end) + p.alts, null)
            }
            "poetry" -> {
                val p = content.poems.filter { it.end.isNotBlank() }.randomOrNull() ?: return
                val text = if (!p.mid.isNullOrBlank()) "${p.start}\n${p.mid} …" else "${p.start} …"
                Triple(text, listOf(p.end) + p.alts, null)
            }
            "scramble" -> {
                val w = content.scrambleWords.randomOrNull() ?: return
                val mixed = w.toList().shuffled().joinToString(" ")
                Triple(mixed, listOf(w), "تبدأ بـ «${w.first()}»")
            }
            "flags" -> {
                val item = content.flags.randomOrNull() ?: return
                Triple(item.prompt, item.answers, null)
            }
            "emoji" -> {
                val item = content.emojiPuzzles.randomOrNull() ?: return
                Triple(item.prompt, item.answers, null)
            }
            "capitals" -> {
                val item = content.capitals.randomOrNull() ?: return
                Triple("عاصمة: ${item.prompt}", item.answers, null)
            }
            else -> {
                val a = Random.nextInt(4, 30)
                val b = Random.nextInt(2, 15)
                val op = Random.nextInt(3)
                when (op) {
                    0 -> Triple("$a + $b = ?", listOf("${a + b}"), null)
                    1 -> Triple("$a × $b = ?", listOf("${a * b}"), null)
                    else -> {
                        val big = maxOf(a, b) + 5
                        val small = minOf(a, b)
                        Triple("$big − $small = ?", listOf("${big - small}"), null)
                    }
                }
            }
        }
        pushUpdate(markOwner = true) {
            it.copy(prompt = prompt, answers = answers, hint = hint, phase = "running", endsAt = vm.serverNow() + it.duration * 1000L, winner = null, round = it.round + 1)
        }
        vm.repo.soundAndHaptics.reveal()
    }

    MiniGameScaffold(
        gameId = gameId,
        vm = vm,
        onBack = onBack,
        onResetGame = { pushUpdate(markOwner = true) { GenericRaceState() } },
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
                text = state.prompt ?: "اضغط «ابدأ» لعرض التحدي على الشاشة.",
                fontFamily = LalezarFont,
                fontSize = 30.sp,
                color = BaderColors.LightGold,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
            if (!state.hint.isNullOrBlank()) {
                Text(state.hint!!, color = BaderColors.TextMuted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 6.dp))
            }
            if ((state.phase == "won" || state.phase == "revealed") && state.answers.isNotEmpty()) {
                Text("الإجابة: ${state.answers.first()}", color = BaderColors.Success, fontWeight = FontWeight.Black, fontSize = 18.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
            }
            if (state.winner != null) {
                Text("🏆 ${state.winner!!.nickname}", color = BaderColors.LightGold, fontWeight = FontWeight.Black, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            }
        }
        if (!readOnly) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                GoldButton(text = if (state.round == 0) "ابدأ" else "جولة جديدة", onClick = { startRound() }, modifier = Modifier.weight(1f))
                VioletButton(text = "اكشف", onClick = { pushUpdate { it.copy(phase = "revealed") } }, enabled = state.phase == "running", modifier = Modifier.weight(1f))
            }
        }
        ChatScoreboardCard(scores = state.scores, baseUrl = baseUrl)
    }
}

/* ═════════ 5. Fallback Interactive Host Control for RPS / Letters / NeverHave / HigherLower / Stopwatch ═════════ */

@Composable
fun SimpleChallengeFallbackScreen(
    gameId: String,
    vm: MainViewModel,
    onBack: () -> Unit,
    readOnly: Boolean = false
) {
    val content = remember { vm.repo.assetBanks.contentGames }
    val letters = remember { content.letters.ifEmpty { listOf("أ", "ب", "ت", "ج", "د", "ر", "س", "ع", "ف", "ق", "ك", "ل", "م", "ن", "و", "ي") } }
    var displayText by remember(gameId) { mutableStateOf("اضغط ابدأ للعب") }
    var subText by remember(gameId) { mutableStateOf("") }

    MiniGameScaffold(
        gameId = gameId,
        vm = vm,
        onBack = onBack,
        onResetGame = { displayText = "اضغط ابدأ للعب"; subText = "" },
        readOnly = readOnly
    ) {
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Text(
                text = displayText,
                fontFamily = LalezarFont,
                fontSize = 30.sp,
                color = BaderColors.LightGold,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
            if (subText.isNotBlank()) {
                Spacer(Modifier.height(8.dp))
                Text(subText, color = BaderColors.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            }
        }
        if (!readOnly) {
            GoldButton(
                text = "جولة جديدة",
                onClick = {
                    when (gameId) {
                        "letters" -> {
                            displayText = "الحرف: ${letters.random()}"
                            subText = content.letterCategories.joinToString(" • ")
                        }
                        "neverhave" -> {
                            displayText = content.neverHaveI.randomOrNull() ?: "ما عمري سافرت لحالي"
                            subText = "اكتبوا 1 سويتها أو 2 ما سويتها"
                        }
                        "higherlower" -> {
                            val num = Random.nextInt(5, 96)
                            displayText = "الرقم الحالي: $num"
                            subText = "توقّعوا الرقم القادم: أعلى أم أقل؟"
                        }
                        "rps" -> {
                            val move = listOf("🪨 حجرة", "📄 ورقة", "✂️ مقص").random()
                            displayText = "اختيارك السري جاهز!"
                            subText = "اختيار النظام لك: $move"
                        }
                        else -> {
                            displayText = "⏱️ أوقف عند 10.00"
                            subText = "ابدأ العد على شاشة البث وتحدّ اللاعبين!"
                        }
                    }
                    vm.repo.soundAndHaptics.reveal()
                },
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}
