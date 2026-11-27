package com.bader.challenges.ui.screens

import android.content.Intent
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.PushPin
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bader.challenges.R
import com.bader.challenges.data.model.Player
import com.bader.challenges.ui.components.AvatarImage
import com.bader.challenges.ui.components.ConfirmAlertDialog
import com.bader.challenges.ui.components.DarkButton
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.GoldButton
import com.bader.challenges.ui.components.SectionHeader
import com.bader.challenges.ui.components.VipBannerSurface
import com.bader.challenges.ui.components.VipNameRow
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.viewmodel.MainViewModel
import com.bader.challenges.util.ArabicTextUtils
import com.bader.challenges.util.VipHelper
import kotlinx.coroutines.launch

private enum class PlayerFilter(val labelRes: Int) {
    ALL(R.string.filter_all),
    READY(R.string.filter_ready),
    DONE(R.string.filter_done),
    EXCLUDED(R.string.filter_excluded),
    PINNED(R.string.filter_pinned)
}

@Composable
fun ParticipantsScreen(vm: MainViewModel) {
    val game by vm.game.collectAsState()
    val config by vm.config.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf(PlayerFilter.ALL) }
    var pageLimit by remember { mutableIntStateOf(120) }
    var showAddDialog by remember { mutableStateOf(false) }
    var showClearConfirm by remember { mutableStateOf(false) }

    val selectedSet = remember(game.selectedThisRound) { game.selectedThisRound.toSet() }
    val filteredPlayers = remember(game.players, search, filter, selectedSet) {
        val normSearch = ArabicTextUtils.normalizeArabic(search)
        game.players.filter { p ->
            val matchFilter = when (filter) {
                PlayerFilter.ALL -> true
                PlayerFilter.READY -> p.active && !p.excluded && !selectedSet.contains(p.id)
                PlayerFilter.DONE -> selectedSet.contains(p.id)
                PlayerFilter.EXCLUDED -> p.excluded
                PlayerFilter.PINNED -> p.pinned
            }
            if (!matchFilter) return@filter false
            if (normSearch.isBlank()) return@filter true
            ArabicTextUtils.normalizeArabic(p.name).contains(normSearch) ||
                ArabicTextUtils.normalizeArabic(p.uniqueId.orEmpty()).contains(normSearch) ||
                p.number.toString() == normSearch
        }.sortedWith(compareByDescending<Player> { it.pinned }.thenBy { it.number })
    }

    val visibleList = remember(filteredPlayers, pageLimit) { filteredPlayers.take(pageLimit) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        SectionHeader(
            title = stringResource(R.string.participants_title),
            subtitle = "الإجمالي: ${game.players.size} • الجاهزون: ${game.players.count { it.active && !it.excluded && !selectedSet.contains(it.id) }}",
            trailing = {
                GoldButton(
                    text = stringResource(R.string.add_manual),
                    onClick = { showAddDialog = true },
                    icon = { Icon(Icons.Rounded.PersonAdd, contentDescription = null, modifier = Modifier.size(18.dp)) },
                    height = 42.dp
                )
            }
        )

        OutlinedTextField(
            value = search,
            onValueChange = { search = it; pageLimit = 120 },
            placeholder = { Text(stringResource(R.string.search_players_hint)) },
            leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = BaderColors.PrimaryGold) },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = BaderColors.PrimaryGold,
                unfocusedBorderColor = BaderColors.BorderSubtle
            ),
            modifier = Modifier.fillMaxWidth()
        )

        // Filter row
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(PlayerFilter.entries) { f ->
                val active = filter == f
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(12.dp))
                        .background(if (active) BaderColors.PrimaryGold.copy(alpha = 0.24f) else BaderColors.SurfaceElevated)
                        .border(1.dp, if (active) BaderColors.PrimaryGold else BaderColors.BorderSubtle, RoundedCornerShape(12.dp))
                        .clickable { filter = f; pageLimit = 120 }
                        .padding(horizontal = 12.dp, vertical = 7.dp)
                ) {
                    Text(
                        text = stringResource(f.labelRes),
                        color = if (active) BaderColors.LightGold else BaderColors.TextSecondary,
                        fontWeight = if (active) FontWeight.Bold else FontWeight.Normal,
                        fontSize = 13.sp
                    )
                }
            }
        }

        // Quick action row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            DarkButton(
                text = stringResource(R.string.activate_all),
                onClick = { vm.activateAllPlayers() },
                icon = { Icon(Icons.Rounded.CheckCircle, contentDescription = null, modifier = Modifier.size(16.dp)) },
                modifier = Modifier.weight(1f),
                height = 40.dp
            )
            DarkButton(
                text = stringResource(R.string.clear_players),
                onClick = { showClearConfirm = true },
                icon = { Icon(Icons.Rounded.DeleteSweep, contentDescription = null, tint = BaderColors.Danger, modifier = Modifier.size(16.dp)) },
                borderColor = BaderColors.Danger.copy(alpha = 0.45f),
                modifier = Modifier.weight(1f),
                height = 40.dp
            )
        }

        // Export CSV / JSON
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            DarkButton(
                text = "تصدير ${stringResource(R.string.export_csv)}",
                onClick = {
                    scope.launch {
                        vm.downloadExport("/api/participants/export?format=csv")
                            .onSuccess { data ->
                                val send = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/csv"
                                    putExtra(Intent.EXTRA_TEXT, data)
                                    putExtra(Intent.EXTRA_SUBJECT, "participants.csv")
                                }
                                context.startActivity(Intent.createChooser(send, "مشاركة CSV"))
                            }
                            .onFailure { vm.pushToast("تعذر التصدير", isError = true) }
                    }
                },
                icon = { Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp)) },
                modifier = Modifier.weight(1f),
                height = 38.dp
            )
            DarkButton(
                text = "تصدير ${stringResource(R.string.export_json)}",
                onClick = {
                    scope.launch {
                        vm.downloadExport("/api/participants/export?format=json")
                            .onSuccess { data ->
                                val send = Intent(Intent.ACTION_SEND).apply {
                                    type = "application/json"
                                    putExtra(Intent.EXTRA_TEXT, data)
                                    putExtra(Intent.EXTRA_SUBJECT, "participants.json")
                                }
                                context.startActivity(Intent.createChooser(send, "مشاركة JSON"))
                            }
                            .onFailure { vm.pushToast("تعذر التصدير", isError = true) }
                    }
                },
                icon = { Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp)) },
                modifier = Modifier.weight(1f),
                height = 38.dp
            )
        }

        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            contentPadding = PaddingValues(bottom = 16.dp)
        ) {
            items(visibleList, key = { it.id }) { player ->
                val vip = remember(config.vips, player) { VipHelper.vipOf(config.vips, player.uniqueId, player.name) }
                val isDone = selectedSet.contains(player.id)

                VipBannerSurface(
                    vip = vip,
                    baseUrl = baseUrl,
                    cornerRadius = 16.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "#${player.number}",
                            color = BaderColors.PrimaryGold,
                            fontWeight = FontWeight.Black,
                            fontSize = 13.sp
                        )
                        AvatarImage(
                            id = player.id,
                            name = player.name,
                            avatarPath = player.avatar,
                            baseUrl = baseUrl,
                            size = 42.dp
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            VipNameRow(name = player.name, vip = vip, fontSize = 15.sp)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                if (!player.uniqueId.isNullOrBlank()) {
                                    Text("@${player.uniqueId}", color = BaderColors.TextMuted, fontSize = 12.sp)
                                }
                                if (player.excluded) {
                                    StatusTag("مستبعد", BaderColors.Danger)
                                } else if (isDone) {
                                    StatusTag("لعب دوره", BaderColors.AccentVioletLight)
                                } else {
                                    StatusTag("جاهز", BaderColors.Success)
                                }
                            }
                        }

                        IconButton(onClick = { vm.togglePinPlayer(player.id) }, modifier = Modifier.size(34.dp)) {
                            Icon(
                                Icons.Rounded.PushPin,
                                contentDescription = null,
                                tint = if (player.pinned) BaderColors.PrimaryGold else BaderColors.TextMuted,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                        IconButton(onClick = { vm.toggleExcludePlayer(player.id) }, modifier = Modifier.size(34.dp)) {
                            Icon(
                                Icons.Rounded.Block,
                                contentDescription = null,
                                tint = if (player.excluded) BaderColors.Danger else BaderColors.TextMuted,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                        IconButton(onClick = { vm.removePlayer(player.id) }, modifier = Modifier.size(34.dp)) {
                            Icon(
                                Icons.Rounded.Delete,
                                contentDescription = null,
                                tint = BaderColors.Danger.copy(alpha = 0.85f),
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }
            }

            if (filteredPlayers.size > visibleList.size) {
                item {
                    DarkButton(
                        text = "${stringResource(R.string.show_more)} (${filteredPlayers.size - visibleList.size})",
                        onClick = { pageLimit += 120 },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }

            if (visibleList.isEmpty()) {
                item {
                    GlassCard(modifier = Modifier.fillMaxWidth()) {
                        Text(
                            text = "لا يوجد مشاركون في هذه القائمة.",
                            color = BaderColors.TextMuted,
                            modifier = Modifier.padding(16.dp)
                        )
                    }
                }
            }
        }
    }

    if (showAddDialog) {
        var namesInput by remember { mutableStateOf("") }
        var tiktokHandle by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showAddDialog = false },
            containerColor = BaderColors.SurfaceElevated,
            title = { Text(stringResource(R.string.add_manual), color = BaderColors.LightGold, fontWeight = FontWeight.Black) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = namesInput,
                        onValueChange = { namesInput = it },
                        label = { Text("الأسماء (سطر لكل اسم أو مفصولة بفاصلة)") },
                        minLines = 3,
                        maxLines = 6,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = tiktokHandle,
                        onValueChange = { tiktokHandle = it },
                        label = { Text("حساب تيك توك (اختياري لاسم واحد)") },
                        placeholder = { Text("@username") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.addPlayers(namesInput, tiktokHandle.trim().ifBlank { null }) { _, _ ->
                            showAddDialog = false
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = BaderColors.PrimaryGold, contentColor = BaderColors.TextOnGold)
                ) { Text(stringResource(R.string.add), fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { showAddDialog = false }) {
                    Text(stringResource(R.string.cancel), color = BaderColors.TextSecondary)
                }
            }
        )
    }

    if (showClearConfirm) {
        ConfirmAlertDialog(
            title = stringResource(R.string.clear_players),
            message = "سيتم مسح جميع المشاركين غير المثبّتين من العجلة. هل تريد المتابعة؟",
            isDanger = true,
            onConfirm = {
                vm.clearPlayers(keepPinned = true)
                showClearConfirm = false
            },
            onDismiss = { showClearConfirm = false }
        )
    }
}

@Composable
private fun StatusTag(text: String, color: Color) {
    Surface(
        shape = RoundedCornerShape(6.dp),
        color = color.copy(alpha = 0.16f),
        border = BorderStroke(1.dp, color.copy(alpha = 0.45f))
    ) {
        Text(
            text = text,
            color = color,
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
        )
    }
}
