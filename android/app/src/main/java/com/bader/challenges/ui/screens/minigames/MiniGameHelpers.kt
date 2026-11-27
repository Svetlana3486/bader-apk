package com.bader.challenges.ui.screens.minigames

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Cast
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bader.challenges.R
import com.bader.challenges.data.model.LiveComment
import com.bader.challenges.ui.components.AvatarImage
import com.bader.challenges.ui.components.DarkButton
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.GoldButton
import com.bader.challenges.ui.components.VioletButton
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.viewmodel.MainViewModel
import com.bader.challenges.util.WheelMath
import kotlinx.coroutines.delay
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

@Serializable
data class ChatScoreItem(
    val uniqueId: String,
    val nickname: String,
    val avatar: String? = null,
    val points: Int = 1
)

fun addChatScore(
    list: List<ChatScoreItem>,
    comment: LiveComment,
    points: Int = 1
): List<ChatScoreItem> {
    val existing = list.firstOrNull { it.uniqueId == comment.uniqueId }
    val updated = if (existing != null) {
        list.map {
            if (it.uniqueId == comment.uniqueId) it.copy(points = it.points + points, avatar = comment.avatar ?: it.avatar)
            else it
        }
    } else {
        list + ChatScoreItem(comment.uniqueId, comment.nickname, comment.avatar, points)
    }
    return updated.sortedByDescending { it.points }.take(100)
}

val miniGameJson = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
    coerceInputValues = true
}

inline fun <reified T> decodeMiniGameState(element: JsonElement?, fallback: () -> T): T {
    if (element == null) return fallback()
    return runCatching { miniGameJson.decodeFromJsonElement(kotlinx.serialization.serializer<T>(), element) }
        .getOrElse { fallback() }
}

inline fun <reified T> encodeWithOwner(value: T, ownerId: String, markOwner: Boolean): JsonElement {
    val el = miniGameJson.encodeToJsonElement(kotlinx.serialization.serializer<T>(), value)
    if (!markOwner || el !is JsonObject) return el
    return buildJsonObject {
        el.forEach { (k, v) -> put(k, v) }
        put("_owner", JsonPrimitive(ownerId))
    }
}

fun extractOwner(element: JsonElement?): String? {
    val obj = element as? JsonObject ?: return null
    return (obj["_owner"] as? JsonPrimitive)?.content
}

@Composable
fun rememberServerCountdownMs(
    endsAt: Long?,
    active: Boolean,
    serverNow: () -> Long
): Long {
    var remaining by remember(endsAt, active) {
        mutableLongStateOf(if (active && endsAt != null) (endsAt - serverNow()).coerceAtLeast(0L) else 0L)
    }
    LaunchedEffect(endsAt, active) {
        if (!active || endsAt == null) {
            remaining = 0L
            return@LaunchedEffect
        }
        while (true) {
            val rem = (endsAt - serverNow()).coerceAtLeast(0L)
            remaining = rem
            if (rem <= 0L) break
            delay(150L)
        }
    }
    return remaining
}

@Composable
fun ObserveNewChatComments(
    vm: MainViewModel,
    enabled: Boolean,
    ownerMatches: Boolean = true,
    onComment: (LiveComment) -> Unit
) {
    val comments by vm.comments.collectAsState()
    val seen = remember { mutableSetOf<String>() }
    var since by remember { mutableLongStateOf(0L) }

    LaunchedEffect(enabled) {
        seen.clear()
        seen.addAll(comments.map { it.id })
        since = vm.serverNow()
    }

    LaunchedEffect(comments, enabled, ownerMatches) {
        if (!enabled || !ownerMatches) return@LaunchedEffect
        comments.asReversed().forEach { c ->
            if (seen.add(c.id)) {
                if (c.at >= since - 1500L) {
                    onComment(c)
                }
            }
        }
        if (seen.size > 2000) {
            seen.clear()
            seen.addAll(comments.map { it.id })
        }
    }
}

@Composable
fun MiniGameScaffold(
    gameId: String,
    vm: MainViewModel,
    onBack: () -> Unit,
    onResetGame: () -> Unit,
    readOnly: Boolean = false,
    content: @Composable ColumnScope.() -> Unit
) {
    val minigames by vm.minigames.collectAsState()
    val meta = remember(gameId) { WheelMath.miniGameMeta(gameId) }
    val isActiveOnBroadcast = minigames.active == gameId

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (!readOnly) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = null, tint = BaderColors.LightGold)
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "${meta?.emoji.orEmpty()} ${meta?.name ?: gameId}",
                        style = MaterialTheme.typography.headlineMedium,
                        color = BaderColors.LightGold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(meta?.tagline.orEmpty(), color = BaderColors.TextMuted, fontSize = 12.sp, maxLines = 1)
                }
                IconButton(onClick = onResetGame) {
                    Icon(Icons.Rounded.RestartAlt, contentDescription = stringResource(R.string.new_game), tint = BaderColors.PrimaryGold)
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                if (isActiveOnBroadcast) {
                    VioletButton(
                        text = stringResource(R.string.hide_from_broadcast),
                        onClick = { vm.activateMiniGame(null) },
                        icon = { Icon(Icons.Rounded.Cast, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        modifier = Modifier.weight(1f),
                        height = 42.dp
                    )
                } else {
                    GoldButton(
                        text = stringResource(R.string.show_in_broadcast),
                        onClick = { vm.activateMiniGame(gameId) },
                        icon = { Icon(Icons.Rounded.Cast, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        modifier = Modifier.weight(1f),
                        height = 42.dp
                    )
                }
                DarkButton(
                    text = stringResource(R.string.new_game),
                    onClick = onResetGame,
                    height = 42.dp
                )
            }
        }

        content()
        Spacer(Modifier.height(14.dp))
    }
}

@Composable
fun ChatScoreboardCard(
    scores: List<ChatScoreItem>,
    baseUrl: String,
    title: String = "لوحة النقاط",
    limit: Int = 8
) {
    if (scores.isEmpty()) return
    GlassCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
        Text(title, color = BaderColors.LightGold, style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(8.dp))
        scores.take(limit).forEachIndexed { idx, s ->
            Row(
                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                val medal = when (idx) {
                    0 -> "🥇"
                    1 -> "🥈"
                    2 -> "🥉"
                    else -> "${idx + 1}."
                }
                Text(medal, fontWeight = FontWeight.Black, color = BaderColors.PrimaryGold)
                AvatarImage(id = s.uniqueId, name = s.nickname, avatarPath = s.avatar, baseUrl = baseUrl, size = 32.dp)
                Text(s.nickname, color = BaderColors.TextPrimary, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = BaderColors.PrimaryGold.copy(alpha = 0.2f),
                    border = BorderStroke(1.dp, BaderColors.BorderGold)
                ) {
                    Text(
                        text = "${s.points}",
                        color = BaderColors.LightGold,
                        fontWeight = FontWeight.Black,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                    )
                }
            }
        }
    }
}
