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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.TabRowDefaults
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.SubcomposeAsyncImage
import com.bader.challenges.R
import com.bader.challenges.ui.components.ArabicToggleRow
import com.bader.challenges.ui.components.AvatarImage
import com.bader.challenges.ui.components.ConfirmAlertDialog
import com.bader.challenges.ui.components.DarkButton
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.GoldButton
import com.bader.challenges.ui.components.SectionHeader
import com.bader.challenges.ui.components.VipNameRow
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.viewmodel.MainViewModel
import com.bader.challenges.util.ArabicTextUtils
import com.bader.challenges.util.VipHelper
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

@Composable
fun LeaderboardMusicScreen(vm: MainViewModel) {
    val leaderboard by vm.leaderboard.collectAsState()
    val music by vm.music.collectAsState()
    val config by vm.config.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val musicResults by vm.musicResults.collectAsState()
    val musicSearching by vm.musicSearching.collectAsState()
    val youtubeKeys by vm.youtubeKeys.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }
    var sortBy by remember { mutableStateOf("score") }
    var showResetLbConfirm by remember { mutableStateOf(false) }

    LaunchedEffect(selectedTab) {
        if (selectedTab == 1) vm.loadYouTubeKeys()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        SectionHeader(
            title = stringResource(R.string.open_leaderboard_music),
            subtitle = "المتفاعلون: ${leaderboard.entries.size} • قائمة الأغاني: ${music.queue.size}"
        )

        TabRow(
            selectedTabIndex = selectedTab,
            containerColor = BaderColors.SurfaceElevated,
            contentColor = BaderColors.LightGold,
            indicator = { tabPositions ->
                if (selectedTab < tabPositions.size) {
                    TabRowDefaults.SecondaryIndicator(
                        modifier = Modifier.tabIndicatorOffset(tabPositions[selectedTab]),
                        color = BaderColors.PrimaryGold
                    )
                }
            },
            modifier = Modifier.clip(RoundedCornerShape(14.dp))
        ) {
            Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }, text = { Text(stringResource(R.string.leaderboard_title)) })
            Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }, text = { Text(stringResource(R.string.music_title)) })
        }

        if (selectedTab == 0) {
            val sorted = remember(leaderboard.entries, sortBy) {
                when (sortBy) {
                    "diamonds" -> leaderboard.entries.sortedByDescending { it.diamonds }
                    "likes" -> leaderboard.entries.sortedByDescending { it.likes }
                    "comments" -> leaderboard.entries.sortedByDescending { it.comments }
                    else -> leaderboard.entries.sortedByDescending { it.score }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                listOf("score" to "النقاط", "diamonds" to "الهدايا", "likes" to "اللايكات", "comments" to "التعليقات").forEach { (key, lbl) ->
                    val active = sortBy == key
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (active) BaderColors.PrimaryGold.copy(alpha = 0.24f) else BaderColors.SurfaceElevated)
                            .border(1.dp, if (active) BaderColors.PrimaryGold else BaderColors.BorderSubtle, RoundedCornerShape(10.dp))
                            .clickable { sortBy = key }
                            .padding(vertical = 7.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(lbl, color = if (active) BaderColors.LightGold else BaderColors.TextSecondary, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }

            DarkButton(
                text = stringResource(R.string.reset_leaderboard),
                onClick = { showResetLbConfirm = true },
                borderColor = BaderColors.Danger.copy(alpha = 0.5f),
                modifier = Modifier.fillMaxWidth(),
                height = 40.dp
            )

            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                contentPadding = PaddingValues(bottom = 16.dp)
            ) {
                itemsIndexed(sorted, key = { _, e -> e.uniqueId }) { idx, entry ->
                    val vip = remember(config.vips, entry) { VipHelper.vipOf(config.vips, entry.uniqueId, entry.nickname) }
                    val rankEmoji = when (idx) {
                        0 -> "🥇"
                        1 -> "🥈"
                        2 -> "🥉"
                        else -> "${idx + 1}"
                    }
                    GlassCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(rankEmoji, fontSize = 18.sp, fontWeight = FontWeight.Black, color = BaderColors.PrimaryGold)
                            AvatarImage(id = entry.uniqueId, name = entry.nickname, avatarPath = entry.avatar, baseUrl = baseUrl, size = 40.dp)
                            Column(modifier = Modifier.weight(1f)) {
                                VipNameRow(name = entry.nickname, vip = vip, fontSize = 15.sp)
                                Text(
                                    text = "💬 ${entry.comments}  •  ❤️ ${ArabicTextUtils.compactNumber(entry.likes)}  •  💎 ${entry.diamonds}",
                                    color = BaderColors.TextMuted,
                                    fontSize = 11.sp
                                )
                            }
                            Text(
                                text = entry.score.toString(),
                                color = BaderColors.LightGold,
                                fontWeight = FontWeight.Black,
                                fontSize = 18.sp
                            )
                        }
                    }
                }
                if (sorted.isEmpty()) {
                    item {
                        GlassCard(modifier = Modifier.fillMaxWidth()) {
                            Text("لا توجد بيانات متصدرين بعد — ابدأ البث ليتم احتساب التفاعل.", color = BaderColors.TextMuted)
                        }
                    }
                }
            }
        } else {
            // Music Tab
            var searchQuery by remember { mutableStateOf("") }
            var allowedInput by remember { mutableStateOf("") }
            var newYtKey by remember { mutableStateOf("") }
            var nowMs by remember { mutableLongStateOf(vm.serverNow()) }

            LaunchedEffect(music.current?.id, music.paused) {
                while (music.current != null && !music.paused) {
                    nowMs = vm.serverNow()
                    delay(500L)
                }
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // Current Track Player Card
                GlassCard(modifier = Modifier.fillMaxWidth()) {
                    val cur = music.current
                    if (cur == null) {
                        Text("لا توجد أغنية قيد التشغيل حاليًا", color = BaderColors.TextMuted, fontWeight = FontWeight.Bold)
                    } else {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            if (!cur.thumbnail.isNullOrBlank()) {
                                SubcomposeAsyncImage(
                                    model = cur.thumbnail,
                                    contentDescription = cur.title,
                                    modifier = Modifier.size(56.dp).clip(RoundedCornerShape(12.dp))
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(cur.title, color = BaderColors.LightGold, fontWeight = FontWeight.Black, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(cur.artist, color = BaderColors.TextSecondary, fontSize = 13.sp, maxLines = 1)
                                Text("بطلب: ${cur.requestedBy.nickname} • ${cur.source.uppercase()}", color = BaderColors.TextMuted, fontSize = 11.sp)
                            }
                        }
                        val elapsed = when {
                            music.paused && music.pausedAt != null && music.startedAt != null -> (music.pausedAt!! - music.startedAt!!).coerceAtLeast(0L)
                            music.startedAt != null -> (nowMs - music.startedAt!!).coerceAtLeast(0L)
                            else -> 0L
                        }.coerceAtMost(cur.durationMs.coerceAtLeast(1L))
                        val progress = if (cur.durationMs > 0L) elapsed.toFloat() / cur.durationMs.toFloat() else 0f

                        Spacer(Modifier.height(10.dp))
                        LinearProgressIndicator(
                            progress = { progress },
                            modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)),
                            color = BaderColors.PrimaryGold,
                            trackColor = Color(0x28FFFFFF)
                        )
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(ArabicTextUtils.formatDuration(elapsed), color = BaderColors.TextMuted, fontSize = 11.sp)
                            Text(ArabicTextUtils.formatDuration(cur.durationMs), color = BaderColors.TextMuted, fontSize = 11.sp)
                        }
                    }

                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        GoldButton(
                            text = if (music.paused) "استئناف" else "إيقاف مؤقت",
                            onClick = { vm.musicCmd(if (music.paused) "resume" else "pause") },
                            icon = { Icon(if (music.paused) Icons.Rounded.PlayArrow else Icons.Rounded.Pause, contentDescription = null, modifier = Modifier.size(18.dp)) },
                            modifier = Modifier.weight(1f),
                            height = 42.dp
                        )
                        DarkButton(
                            text = "تخطي",
                            onClick = { vm.musicCmd("skip") },
                            icon = { Icon(Icons.Rounded.SkipNext, contentDescription = null, modifier = Modifier.size(18.dp)) },
                            height = 42.dp
                        )
                        DarkButton(
                            text = "إعادة",
                            onClick = { vm.musicCmd("restart") },
                            icon = { Icon(Icons.Rounded.Replay, contentDescription = null, modifier = Modifier.size(18.dp)) },
                            height = 42.dp
                        )
                        IconButton(onClick = { vm.musicCmd("stop") }) {
                            Icon(Icons.Rounded.Stop, contentDescription = null, tint = BaderColors.Danger)
                        }
                    }
                }

                // Search Song
                GlassCard(modifier = Modifier.fillMaxWidth()) {
                    Text("إضافة أغنية يدويًا", style = MaterialTheme.typography.titleMedium, color = BaderColors.LightGold)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = searchQuery,
                            onValueChange = { searchQuery = it },
                            label = { Text("ابحث باسم الأغنية أو الفنان") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        GoldButton(
                            text = "بحث",
                            onClick = { vm.searchMusic(searchQuery) },
                            loading = musicSearching,
                            icon = { Icon(Icons.Rounded.Search, contentDescription = null, modifier = Modifier.size(18.dp)) },
                            height = 52.dp
                        )
                    }
                    if (musicResults.isNotEmpty()) {
                        Spacer(Modifier.height(10.dp))
                        musicResults.forEach { cand ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 4.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0x0DFFFFFF))
                                    .clickable { vm.addMusicCandidate(cand, searchQuery) }
                                    .padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(cand.title, color = BaderColors.TextPrimary, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("${cand.artist} • ${ArabicTextUtils.formatDuration(cand.durationMs)}", color = BaderColors.TextMuted, fontSize = 12.sp)
                                }
                                Icon(Icons.Rounded.Add, contentDescription = null, tint = BaderColors.PrimaryGold)
                            }
                        }
                    }
                }

                // Queue Card
                GlassCard(modifier = Modifier.fillMaxWidth()) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("قائمة الانتظار (${music.queue.size})", style = MaterialTheme.typography.titleMedium, color = BaderColors.LightGold)
                        if (music.queue.isNotEmpty()) {
                            IconButton(onClick = { vm.musicCmd("clear") }) {
                                Icon(Icons.Rounded.DeleteSweep, contentDescription = null, tint = BaderColors.Danger)
                            }
                        }
                    }
                    music.queue.forEach { tr ->
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(tr.title, color = BaderColors.TextPrimary, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text("طلب: ${tr.requestedBy.nickname}", color = BaderColors.TextMuted, fontSize = 11.sp)
                            }
                            IconButton(onClick = { vm.musicCmd("move", buildJsonObject { put("id", JsonPrimitive(tr.id)); put("dir", JsonPrimitive("top")) }) }) {
                                Icon(Icons.Rounded.ArrowUpward, contentDescription = null, tint = BaderColors.PrimaryGold, modifier = Modifier.size(18.dp))
                            }
                            IconButton(onClick = { vm.musicCmd("remove", buildJsonObject { put("id", JsonPrimitive(tr.id)) }) }) {
                                Icon(Icons.Rounded.Delete, contentDescription = null, tint = BaderColors.Danger, modifier = Modifier.size(18.dp))
                            }
                        }
                    }
                }

                // Permissions & YouTube Keys
                GlassCard(modifier = Modifier.fillMaxWidth()) {
                    Text("صلاحيات طلب الأغاني والمفاتيح", style = MaterialTheme.typography.titleMedium, color = BaderColors.LightGold)
                    Spacer(Modifier.height(8.dp))
                    ArabicToggleRow(
                        title = "تفعيل بوت الأغاني (${music.settings.command})",
                        checked = music.settings.enabled,
                        onCheckedChange = { vm.musicCmd("update", buildJsonObject { put("enabled", JsonPrimitive(it)) }) }
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                        listOf("allowed" to "المسموحين", "participants" to "المشاركون", "everyone" to "الجميع").forEach { (m, l) ->
                            val active = music.settings.mode == m
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (active) BaderColors.PrimaryGold.copy(alpha = 0.22f) else Color(0x0DFFFFFF))
                                    .border(1.dp, if (active) BaderColors.PrimaryGold else BaderColors.BorderSubtle, RoundedCornerShape(10.dp))
                                    .clickable { vm.musicCmd("update", buildJsonObject { put("mode", JsonPrimitive(m)) }) }
                                    .padding(vertical = 8.dp),
                                contentAlignment = Alignment.Center
                            ) { Text(l, color = if (active) BaderColors.LightGold else BaderColors.TextSecondary, fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = allowedInput,
                            onValueChange = { allowedInput = it },
                            label = { Text("أضف @حساب للقائمة المسموحة") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        GoldButton(
                            text = "إضافة",
                            onClick = {
                                if (allowedInput.isNotBlank()) {
                                    vm.musicCmd("allowedAdd", buildJsonObject { put("uniqueId", JsonPrimitive(allowedInput)) })
                                    allowedInput = ""
                                }
                            },
                            height = 50.dp
                        )
                    }
                    if (music.settings.allowed.isNotEmpty()) {
                        Spacer(Modifier.height(6.dp))
                        music.settings.allowed.forEach { uid ->
                            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                Text("@$uid", color = BaderColors.TextPrimary, modifier = Modifier.weight(1f))
                                IconButton(onClick = { vm.musicCmd("allowedRemove", buildJsonObject { put("uniqueId", JsonPrimitive(uid)) }) }, modifier = Modifier.size(30.dp)) {
                                    Icon(Icons.Rounded.Delete, contentDescription = null, tint = BaderColors.Danger, modifier = Modifier.size(16.dp))
                                }
                            }
                        }
                    }

                    Spacer(Modifier.height(12.dp))
                    Text("مفاتيح YouTube Data API (${music.keysActive}/${music.keysTotal} نشط)", color = BaderColors.TextSecondary, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(6.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(value = newYtKey, onValueChange = { newYtKey = it }, label = { Text("الصق مفتاح AIza...") }, singleLine = true, modifier = Modifier.weight(1f))
                        GoldButton(text = "إضافة", onClick = { if (newYtKey.isNotBlank()) { vm.addYouTubeKey(newYtKey); newYtKey = "" } }, height = 50.dp)
                    }
                    youtubeKeys.forEach { key ->
                        Row(modifier = Modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("${key.masked} (${key.status})", color = BaderColors.TextPrimary, fontSize = 12.sp, modifier = Modifier.weight(1f))
                            if (key.source == "panel") {
                                IconButton(onClick = { vm.removeYouTubeKey(key.id) }, modifier = Modifier.size(28.dp)) {
                                    Icon(Icons.Rounded.Delete, contentDescription = null, tint = BaderColors.Danger, modifier = Modifier.size(16.dp))
                                }
                            }
                        }
                    }
                    if (youtubeKeys.isNotEmpty()) {
                        Spacer(Modifier.height(6.dp))
                        DarkButton(text = "إعادة فحص المفاتيح", onClick = { vm.resetYouTubeKeys() }, modifier = Modifier.fillMaxWidth(), height = 38.dp)
                    }
                }
            }
        }
    }

    if (showResetLbConfirm) {
        ConfirmAlertDialog(
            title = stringResource(R.string.reset_leaderboard),
            message = "سيتم تصفير جميع نقاط وإحصائيات المتصدرين في الجلسة الحالية.",
            isDanger = true,
            onConfirm = {
                vm.resetLeaderboard()
                showResetLbConfirm = false
            },
            onDismiss = { showResetLbConfirm = false }
        )
    }
}
