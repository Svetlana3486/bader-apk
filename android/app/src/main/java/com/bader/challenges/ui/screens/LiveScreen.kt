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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.Radio
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material.icons.rounded.Send
import androidx.compose.material3.Icon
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bader.challenges.R
import com.bader.challenges.ui.components.ArabicToggleRow
import com.bader.challenges.ui.components.AvatarImage
import com.bader.challenges.ui.components.CrimsonButton
import com.bader.challenges.ui.components.DarkButton
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.GoldButton
import com.bader.challenges.ui.components.SectionHeader
import com.bader.challenges.ui.components.VioletButton
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.viewmodel.MainViewModel
import com.bader.challenges.util.ArabicTextUtils
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

@Composable
fun LiveScreen(vm: MainViewModel) {
    val live by vm.live.collectAsState()
    val config by vm.config.collectAsState()
    val comments by vm.comments.collectAsState()
    val logs by vm.logs.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }
    var liveUrl by remember { mutableStateOf(vm.repo.prefsStore.getLiveUrl()) }
    var simulate by remember { mutableStateOf(live.simulated) }
    var retrySeconds by remember { mutableIntStateOf(0) }

    LaunchedEffect(live.nextRetryAt) {
        while (live.nextRetryAt != null) {
            val rem = ((live.nextRetryAt!! - vm.serverNow()) / 1000L).toInt().coerceAtLeast(0)
            retrySeconds = rem
            delay(500L)
        }
        retrySeconds = 0
    }

    val statusText = when (live.status) {
        "connected" -> "متصل بالبث"
        "connecting" -> "جاري الاتصال بالبث…"
        "reconnecting" -> "إعادة محاولة (${retrySeconds}ث)…"
        "error" -> "فشل الاتصال"
        else -> "غير متصل"
    }
    val statusColor = when (live.status) {
        "connected" -> BaderColors.Success
        "connecting", "reconnecting" -> BaderColors.Warning
        "error" -> BaderColors.Danger
        else -> BaderColors.TextMuted
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        SectionHeader(
            title = stringResource(R.string.live_title),
            subtitle = "التعليقات: ${live.commentCount} • المسجلون: ${live.registeredCount}",
            trailing = {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = statusColor.copy(alpha = 0.16f),
                    border = BorderStroke(1.dp, statusColor.copy(alpha = 0.6f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Box(modifier = Modifier.size(8.dp).clip(CircleShape).background(statusColor))
                        Text(statusText, color = statusColor, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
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
            Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }, text = { Text("الاتصال والتسجيل") })
            Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }, text = { Text("التعليقات (${comments.size})") })
            Tab(selected = selectedTab == 2, onClick = { selectedTab = 2 }, text = { Text("السجل (${logs.size})") })
        }

        when (selectedTab) {
            0 -> {
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    // Connect LIVE Card
                    GlassCard(modifier = Modifier.fillMaxWidth()) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(Icons.Rounded.Radio, contentDescription = null, tint = BaderColors.PrimaryGold)
                            Text("بث تيك توك", style = MaterialTheme.typography.titleLarge, color = BaderColors.LightGold)
                        }
                        Spacer(Modifier.height(10.dp))
                        OutlinedTextField(
                            value = liveUrl,
                            onValueChange = { liveUrl = it },
                            label = { Text("رابط البث أو @اسم_المستخدم") },
                            placeholder = { Text("@username أو رابط TikTok LIVE") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(10.dp))
                        ArabicToggleRow(
                            title = stringResource(R.string.simulate_mode),
                            checked = simulate,
                            onCheckedChange = { simulate = it }
                        )
                        if (!live.error.isNullOrBlank()) {
                            Spacer(Modifier.height(8.dp))
                            Text(live.error!!, color = BaderColors.Danger, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        }
                        Spacer(Modifier.height(12.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                            GoldButton(
                                text = stringResource(R.string.connect_live),
                                onClick = { vm.connectLive(liveUrl, simulate) },
                                enabled = live.status != "connected" && live.status != "connecting",
                                modifier = Modifier.weight(1f)
                            )
                            CrimsonButton(
                                text = stringResource(R.string.disconnect_live),
                                onClick = { vm.disconnectLive() },
                                enabled = live.status == "connected" || live.status == "connecting" || live.status == "reconnecting",
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }

                    // Registration Settings Card
                    val reg = config.registration
                    var keyword by remember(reg.settings.keyword) { mutableStateOf(reg.settings.keyword) }
                    var maxPart by remember(reg.settings.maxParticipants) { mutableStateOf(reg.settings.maxParticipants.toString()) }
                    var durationMin by remember(reg.settings.durationMinutes) { mutableStateOf(reg.settings.durationMinutes.toString()) }
                    var oncePerSession by remember(reg.settings.oncePerSession) { mutableStateOf(reg.settings.oncePerSession) }
                    var allowReReg by remember(reg.settings.allowReRegisterAfterDelete) { mutableStateOf(reg.settings.allowReRegisterAfterDelete) }
                    var autoClose by remember(reg.settings.autoClose) { mutableStateOf(reg.settings.autoClose) }
                    var preventDupNames by remember(reg.settings.preventDuplicateNames) { mutableStateOf(reg.settings.preventDuplicateNames) }
                    var matchMode by remember(reg.settings.matchMode) { mutableStateOf(reg.settings.matchMode) }

                    GlassCard(modifier = Modifier.fillMaxWidth()) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(stringResource(R.string.reg_settings_title), style = MaterialTheme.typography.titleLarge, color = BaderColors.LightGold)
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (reg.open) BaderColors.Success.copy(alpha = 0.18f) else BaderColors.Danger.copy(alpha = 0.18f)
                            ) {
                                Text(
                                    text = if (reg.open) "مفتوح (${reg.sessionRegistered} مسجل)" else "مغلق",
                                    color = if (reg.open) BaderColors.Success else BaderColors.Danger,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.sp,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                )
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            GoldButton(
                                text = stringResource(R.string.reg_open),
                                onClick = { vm.openRegistration() },
                                enabled = !reg.open,
                                icon = { Icon(Icons.Rounded.LockOpen, contentDescription = null, modifier = Modifier.size(16.dp)) },
                                modifier = Modifier.weight(1f),
                                height = 42.dp
                            )
                            CrimsonButton(
                                text = stringResource(R.string.reg_close),
                                onClick = { vm.closeRegistration() },
                                enabled = reg.open,
                                icon = { Icon(Icons.Rounded.Lock, contentDescription = null, modifier = Modifier.size(16.dp)) },
                                modifier = Modifier.weight(1f),
                                height = 42.dp
                            )
                            DarkButton(
                                text = stringResource(R.string.reg_new_session),
                                onClick = { vm.resetRegistrationSession() },
                                icon = { Icon(Icons.Rounded.RestartAlt, contentDescription = null, modifier = Modifier.size(16.dp)) },
                                height = 42.dp
                            )
                        }

                        Spacer(Modifier.height(12.dp))
                        OutlinedTextField(
                            value = keyword,
                            onValueChange = { keyword = it },
                            label = { Text("كلمة التسجيل في التعليقات") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            OutlinedTextField(
                                value = maxPart,
                                onValueChange = { maxPart = it.filter(Char::isDigit) },
                                label = { Text("الحد الأقصى (0 = بلا حد)") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = durationMin,
                                onValueChange = { durationMin = it.filter(Char::isDigit) },
                                label = { Text("المدة بالدقائق (0 = مفتوح)") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            listOf("word" to "ضمن التعليق", "exact" to "مطابقة تامة").forEach { (mode, label) ->
                                val active = matchMode == mode
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(if (active) BaderColors.PrimaryGold.copy(alpha = 0.2f) else Color(0x0DFFFFFF))
                                        .border(1.dp, if (active) BaderColors.PrimaryGold else BaderColors.BorderSubtle, RoundedCornerShape(12.dp))
                                        .clickable { matchMode = mode }
                                        .padding(vertical = 10.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(label, color = if (active) BaderColors.LightGold else BaderColors.TextSecondary, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        ArabicToggleRow("مرة واحدة لكل جلسة", null, oncePerSession, { oncePerSession = it })
                        Spacer(Modifier.height(6.dp))
                        ArabicToggleRow("السماح بإعادة التسجيل بعد الحذف", null, allowReReg, { allowReReg = it })
                        Spacer(Modifier.height(6.dp))
                        ArabicToggleRow("إغلاق تلقائي عند انتهاء الوقت أو العدد", null, autoClose, { autoClose = it })
                        Spacer(Modifier.height(6.dp))
                        ArabicToggleRow("منع الأسماء المكررة", null, preventDupNames, { preventDupNames = it })
                        Spacer(Modifier.height(12.dp))
                        VioletButton(
                            text = "حفظ إعدادات التسجيل",
                            onClick = {
                                vm.updateRegistration(
                                    buildJsonObject {
                                        put("keyword", JsonPrimitive(keyword.trim()))
                                        put("maxParticipants", JsonPrimitive(maxPart.toIntOrNull() ?: 0))
                                        put("durationMinutes", JsonPrimitive(durationMin.toIntOrNull() ?: 0))
                                        put("oncePerSession", JsonPrimitive(oncePerSession))
                                        put("allowReRegisterAfterDelete", JsonPrimitive(allowReReg))
                                        put("autoClose", JsonPrimitive(autoClose))
                                        put("preventDuplicateNames", JsonPrimitive(preventDupNames))
                                        put("matchMode", JsonPrimitive(matchMode))
                                    }
                                )
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    // Test Comment injector
                    var testName by remember { mutableStateOf("أحمد") }
                    var testUser by remember { mutableStateOf("ahmed_test") }
                    var testMsg by remember { mutableStateOf("1") }
                    GlassCard(modifier = Modifier.fillMaxWidth()) {
                        Text(stringResource(R.string.live_test_comment), style = MaterialTheme.typography.titleMedium, color = BaderColors.LightGold)
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(value = testName, onValueChange = { testName = it }, label = { Text("الاسم") }, singleLine = true, modifier = Modifier.weight(1f))
                            OutlinedTextField(value = testUser, onValueChange = { testUser = it }, label = { Text("@المستخدم") }, singleLine = true, modifier = Modifier.weight(1f))
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            OutlinedTextField(value = testMsg, onValueChange = { testMsg = it }, label = { Text("التعليق") }, singleLine = true, modifier = Modifier.weight(1f))
                            GoldButton(
                                text = "إرسال",
                                onClick = { vm.sendTestComment(testName, testUser, testMsg) },
                                icon = { Icon(Icons.Rounded.Send, contentDescription = null, modifier = Modifier.size(16.dp)) },
                                height = 52.dp
                            )
                        }
                    }
                }
            }

            1 -> {
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    contentPadding = PaddingValues(bottom = 16.dp)
                ) {
                    items(comments, key = { it.id }) { c ->
                        GlassCard(
                            modifier = Modifier.fillMaxWidth(),
                            borderColor = if (c.matched) BaderColors.Success.copy(alpha = 0.5f) else BaderColors.BorderSubtle,
                            contentPadding = PaddingValues(12.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                AvatarImage(id = c.uniqueId, name = c.nickname, avatarPath = c.avatar, baseUrl = baseUrl, size = 38.dp)
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                                        Text("${c.nickname} (@${c.uniqueId})", fontWeight = FontWeight.Bold, color = BaderColors.LightGold, fontSize = 13.sp)
                                        Text(ArabicTextUtils.formatTime(c.at), color = BaderColors.TextMuted, fontSize = 11.sp)
                                    }
                                    Text(c.comment, color = BaderColors.TextPrimary, fontSize = 14.sp)
                                    if (!c.outcome.isNullOrBlank()) {
                                        Text(c.outcome, color = if (c.matched) BaderColors.Success else BaderColors.TextMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                    if (comments.isEmpty()) {
                        item {
                            GlassCard(modifier = Modifier.fillMaxWidth()) {
                                Text("لا توجد تعليقات حتى الآن — ستظهر هنا مباشرة فور اتصال البث.", color = BaderColors.TextMuted)
                            }
                        }
                    }
                }
            }

            2 -> {
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    contentPadding = PaddingValues(bottom = 16.dp)
                ) {
                    items(logs, key = { it.id }) { line ->
                        val color = when (line.level) {
                            "error" -> BaderColors.Danger
                            "warn" -> BaderColors.Warning
                            else -> BaderColors.TextSecondary
                        }
                        GlassCard(
                            modifier = Modifier.fillMaxWidth(),
                            borderColor = BaderColors.BorderSubtle,
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                        ) {
                            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                                Text("[${line.scope}]", color = BaderColors.PrimaryGold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                Text(ArabicTextUtils.formatTime(line.at), color = BaderColors.TextMuted, fontSize = 11.sp)
                            }
                            Text(line.message, color = color, fontSize = 13.sp)
                        }
                    }
                }
            }
        }
    }
}
