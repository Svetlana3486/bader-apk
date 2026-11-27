package com.bader.challenges.ui.screens

import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Upload
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bader.challenges.R
import com.bader.challenges.data.model.VipMember
import com.bader.challenges.ui.components.ArabicToggleRow
import com.bader.challenges.ui.components.ConfirmAlertDialog
import com.bader.challenges.ui.components.CrimsonButton
import com.bader.challenges.ui.components.DarkButton
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.GoldButton
import com.bader.challenges.ui.components.SectionHeader
import com.bader.challenges.ui.components.VipBannerSurface
import com.bader.challenges.ui.components.VipNameRow
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.viewmodel.MainViewModel
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

private val SFX_ITEMS = listOf(
    "register" to "تسجيل مشارك جديد",
    "spin" to "بداية تدوير العجلة",
    "stop" to "توقف العجلة",
    "select" to "إعلان الفائز",
    "question" to "عرض السؤال",
    "win" to "تمت الإجابة",
    "challenge" to "عقوبة / تحدي"
)

@Composable
fun SettingsVipScreen(vm: MainViewModel) {
    val config by vm.config.collectAsState()
    val device by vm.deviceSettings.collectAsState()
    val baseUrl by vm.baseUrl.collectAsState()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var serverUrlInput by remember(baseUrl) { mutableStateOf(baseUrl) }
    var editingVip by remember { mutableStateOf<VipMember?>(null) }
    var showNewVip by remember { mutableStateOf(false) }
    var bannerTargetId by remember { mutableStateOf<String?>(null) }
    var showHardResetConfirm by remember { mutableStateOf(false) }

    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        val id = bannerTargetId
        if (uri != null && id != null) {
            vm.uploadVipBanner(id, uri, context.contentResolver)
        }
        bannerTargetId = null
    }

    val backupImportPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            vm.importBackupUri(uri, context.contentResolver)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        SectionHeader(
            title = stringResource(R.string.settings_title),
            subtitle = "إدارة الخادم، أعضاء VIP، العجلة، والأصوات"
        )

        // Server URL
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.server_url_label), style = MaterialTheme.typography.titleMedium, color = BaderColors.LightGold)
            Spacer(Modifier.height(8.dp))
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                OutlinedTextField(
                    value = serverUrlInput,
                    onValueChange = { serverUrlInput = it },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            Spacer(Modifier.height(8.dp))
            GoldButton(
                text = "حفظ وتطبيق الرابط",
                onClick = { vm.updateServerUrl(serverUrlInput) },
                height = 44.dp,
                modifier = Modifier.fillMaxWidth()
            )
        }

        // VIP Manager
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("${stringResource(R.string.vip_manage_title)} (${config.vips.size})", style = MaterialTheme.typography.titleMedium, color = BaderColors.LightGold)
                GoldButton(
                    text = "عضو جديد",
                    onClick = { showNewVip = true },
                    icon = { Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp)) },
                    height = 38.dp
                )
            }
            Spacer(Modifier.height(10.dp))
            config.vips.forEach { vip ->
                val title = vip.names.firstOrNull() ?: vip.uniqueIds.firstOrNull()?.let { "@$it" } ?: vip.id
                VipBannerSurface(
                    vip = vip,
                    baseUrl = baseUrl,
                    cornerRadius = 14.dp,
                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            VipNameRow(name = title, vip = vip, fontSize = 15.sp)
                            Text(
                                text = vip.uniqueIds.joinToString(" • ") { "@$it" }.ifBlank { vip.names.joinToString(" • ") },
                                color = BaderColors.TextMuted,
                                fontSize = 11.sp
                            )
                        }
                        IconButton(onClick = {
                            bannerTargetId = vip.id
                            imagePicker.launch("image/*")
                        }, modifier = Modifier.size(34.dp)) {
                            Icon(Icons.Rounded.Image, contentDescription = null, tint = BaderColors.LightGold, modifier = Modifier.size(18.dp))
                        }
                        IconButton(onClick = { editingVip = vip }, modifier = Modifier.size(34.dp)) {
                            Icon(Icons.Rounded.Edit, contentDescription = null, tint = BaderColors.TextPrimary, modifier = Modifier.size(18.dp))
                        }
                        IconButton(onClick = { vm.removeVip(vip.id) }, modifier = Modifier.size(34.dp)) {
                            Icon(Icons.Rounded.Delete, contentDescription = null, tint = BaderColors.Danger, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
        }

        // Wheel & Branding
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.wheel_settings_title), style = MaterialTheme.typography.titleMedium, color = BaderColors.LightGold)
            Spacer(Modifier.height(8.dp))
            ArabicToggleRow(
                title = "استبعاد الفائز تلقائيًا بعد السحب",
                checked = config.wheel.removeAfterPick,
                onCheckedChange = { vm.updateWheelSettings(it, config.wheel.showAvatars) }
            )
            Spacer(Modifier.height(6.dp))
            ArabicToggleRow(
                title = "عرض صور المشاركين على العجلة",
                checked = config.wheel.showAvatars,
                onCheckedChange = { vm.updateWheelSettings(config.wheel.removeAfterPick, it) }
            )
            Spacer(Modifier.height(6.dp))
            ArabicToggleRow(
                title = "إظهار لوحة المتصدرين في شاشة البث",
                checked = config.branding.showLeaderboard,
                onCheckedChange = { vm.updateBranding(showLeaderboard = it) }
            )
            Spacer(Modifier.height(10.dp))
            Text("حجم العجلة في البث: ${(config.branding.wheelScale * 100).roundToInt()}%", color = BaderColors.TextSecondary, fontSize = 13.sp)
            Slider(
                value = config.branding.wheelScale.toFloat(),
                onValueChange = { vm.updateBranding(wheelScale = it.toDouble()) },
                valueRange = 0.6f..1.5f,
                colors = SliderDefaults.colors(thumbColor = BaderColors.PrimaryGold, activeTrackColor = BaderColors.PrimaryGold)
            )
        }

        // Device Audio & SFX
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.sound_settings_title), style = MaterialTheme.typography.titleMedium, color = BaderColors.LightGold)
            Spacer(Modifier.height(8.dp))
            ArabicToggleRow(
                title = "كتم جميع الأصوات على هذا الجهاز",
                checked = device.muted,
                onCheckedChange = { vm.updateDeviceAudio(muted = it) }
            )
            Spacer(Modifier.height(8.dp))
            Text("مستوى الصوت: ${(device.volume * 100).roundToInt()}%", color = BaderColors.TextSecondary, fontSize = 13.sp)
            Slider(
                value = device.volume,
                onValueChange = { vm.updateDeviceAudio(volume = it) },
                valueRange = 0f..1f,
                colors = SliderDefaults.colors(thumbColor = BaderColors.PrimaryGold, activeTrackColor = BaderColors.PrimaryGold)
            )
            SFX_ITEMS.forEach { (key, label) ->
                val enabled = device.sfx[key] ?: true
                Row(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(modifier = Modifier.weight(1f)) {
                        ArabicToggleRow(
                            title = label,
                            checked = enabled,
                            onCheckedChange = { vm.updateDeviceAudio(sfxKey = key, sfxEnabled = it) }
                        )
                    }
                    IconButton(onClick = { vm.previewSfx(key) }) {
                        Icon(Icons.Rounded.VolumeUp, contentDescription = null, tint = BaderColors.PrimaryGold)
                    }
                }
            }
        }

        // Backup & Hard Reset & Logout
        GlassCard(modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.backup_section_title), style = MaterialTheme.typography.titleMedium, color = BaderColors.LightGold)
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                DarkButton(
                    text = stringResource(R.string.export_backup),
                    onClick = {
                        scope.launch {
                            vm.downloadExport("/api/data/export")
                                .onSuccess { data ->
                                    val send = Intent(Intent.ACTION_SEND).apply {
                                        type = "application/json"
                                        putExtra(Intent.EXTRA_TEXT, data)
                                    }
                                    context.startActivity(Intent.createChooser(send, "مشاركة النسخة الاحتياطية"))
                                }
                                .onFailure { vm.pushToast("تعذر التصدير", isError = true) }
                        }
                    },
                    icon = { Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp)) },
                    modifier = Modifier.weight(1f)
                )
                DarkButton(
                    text = stringResource(R.string.import_backup),
                    onClick = { backupImportPicker.launch(arrayOf("application/json", "*/*")) },
                    icon = { Icon(Icons.Rounded.Upload, contentDescription = null, modifier = Modifier.size(16.dp)) },
                    modifier = Modifier.weight(1f)
                )
            }
            Spacer(Modifier.height(10.dp))
            CrimsonButton(
                text = "تصفير شامل للبيانات",
                onClick = { showHardResetConfirm = true },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            DarkButton(
                text = stringResource(R.string.logout),
                onClick = { vm.logout() },
                icon = { Icon(Icons.AutoMirrored.Rounded.Logout, contentDescription = null, tint = BaderColors.Danger) },
                borderColor = BaderColors.Danger.copy(alpha = 0.5f),
                modifier = Modifier.fillMaxWidth()
            )
        }

        Spacer(Modifier.height(12.dp))
    }

    if (showNewVip || editingVip != null) {
        VipEditorDialog(
            initial = editingVip,
            baseUrl = baseUrl,
            onDismiss = { showNewVip = false; editingVip = null },
            onPickBanner = { id ->
                bannerTargetId = id
                imagePicker.launch("image/*")
            },
            onDeleteBanner = { id -> vm.deleteVipBanner(id) },
            onSave = { vip ->
                vm.saveVip(vip) {
                    showNewVip = false
                    editingVip = null
                }
            }
        )
    }

    if (showHardResetConfirm) {
        ConfirmAlertDialog(
            title = "تصفير شامل",
            message = "سيتم حذف جميع المشاركين والأسئلة الخاصة والسجل. هل أنت متأكد؟",
            isDanger = true,
            onConfirm = {
                vm.hardReset()
                showHardResetConfirm = false
            },
            onDismiss = { showHardResetConfirm = false }
        )
    }
}

@Composable
private fun VipEditorDialog(
    initial: VipMember?,
    baseUrl: String,
    onDismiss: () -> Unit,
    onPickBanner: (String) -> Unit,
    onDeleteBanner: (String) -> Unit,
    onSave: (VipMember) -> Unit
) {
    var uniqueIdsText by remember(initial) { mutableStateOf(initial?.uniqueIds?.joinToString(", ").orEmpty()) }
    var namesText by remember(initial) { mutableStateOf(initial?.names?.joinToString(", ").orEmpty()) }
    var badge by remember(initial) { mutableStateOf(initial?.badge ?: "VIP") }
    var theme by remember(initial) { mutableStateOf(initial?.theme ?: "gold") }
    var bannerFit by remember(initial) { mutableStateOf(initial?.bannerFit ?: true) }
    var bannerZoom by remember(initial) { mutableDoubleStateOf(initial?.bannerZoom ?: 100.0) }
    var bannerDim by remember(initial) { mutableDoubleStateOf(initial?.bannerDim ?: 45.0) }

    val draft = VipMember(
        id = initial?.id.orEmpty(),
        uniqueIds = uniqueIdsText.split(",", "،").map { it.trim().removePrefix("@") }.filter { it.isNotEmpty() },
        names = namesText.split(",", "،").map { it.trim() }.filter { it.isNotEmpty() },
        badge = badge.trim().ifBlank { "VIP" },
        theme = theme,
        bannerVersion = initial?.bannerVersion ?: 0,
        bannerFit = bannerFit,
        bannerZoom = bannerZoom,
        bannerX = initial?.bannerX ?: 50.0,
        bannerY = initial?.bannerY ?: 50.0,
        bannerDim = bannerDim
    )

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = BaderColors.SurfaceElevated,
        title = {
            Text(
                text = if (initial == null) "إضافة عضو VIP" else "تعديل عضو VIP",
                color = BaderColors.LightGold,
                fontWeight = FontWeight.Black
            )
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                VipBannerSurface(vip = draft, baseUrl = baseUrl, modifier = Modifier.fillMaxWidth().height(64.dp)) {
                    Box(modifier = Modifier.fillMaxSize().padding(12.dp), contentAlignment = Alignment.CenterStart) {
                        VipNameRow(name = draft.names.firstOrNull() ?: "معاينة الاسم", vip = draft, fontSize = 18.sp)
                    }
                }
                OutlinedTextField(value = uniqueIdsText, onValueChange = { uniqueIdsText = it }, label = { Text("حسابات تيك توك (مفصولة بفاصلة)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = namesText, onValueChange = { namesText = it }, label = { Text("الأسماء (مفصولة بفاصلة)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = badge, onValueChange = { badge = it }, label = { Text("الشارة (مثل VIP أو DEV)") }, singleLine = true, modifier = Modifier.fillMaxWidth())

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    listOf("gold" to "ذهبي", "red" to "أحمر", "pink" to "وردي", "violet" to "بنفسجي").forEach { (t, lbl) ->
                        val active = theme == t
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (active) BaderColors.PrimaryGold.copy(alpha = 0.25f) else Color(0x0DFFFFFF))
                                .border(1.dp, if (active) BaderColors.PrimaryGold else BaderColors.BorderSubtle, RoundedCornerShape(10.dp))
                                .clickable { theme = t }
                                .padding(vertical = 7.dp),
                            contentAlignment = Alignment.Center
                        ) { Text(lbl, color = BaderColors.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                    }
                }

                if (initial != null && initial.id.isNotBlank()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        DarkButton(text = "رفع بنر", onClick = { onPickBanner(initial.id) }, modifier = Modifier.weight(1f), height = 38.dp)
                        if (initial.bannerVersion > 0) {
                            DarkButton(text = "حذف البنر", onClick = { onDeleteBanner(initial.id) }, borderColor = BaderColors.Danger.copy(alpha = 0.5f), modifier = Modifier.weight(1f), height = 38.dp)
                        }
                    }
                }
                Text("تكبير البنر: ${bannerZoom.roundToInt()}%", color = BaderColors.TextSecondary, fontSize = 12.sp)
                Slider(value = bannerZoom.toFloat(), onValueChange = { bannerZoom = it.toDouble() }, valueRange = 60f..250f)
                Text("تعتيم البنر: ${bannerDim.roundToInt()}%", color = BaderColors.TextSecondary, fontSize = 12.sp)
                Slider(value = bannerDim.toFloat(), onValueChange = { bannerDim = it.toDouble() }, valueRange = 0f..85f)
                ArabicToggleRow("ملء الإطار (Crop)", null, bannerFit, { bannerFit = it })
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(draft) },
                colors = ButtonDefaults.buttonColors(containerColor = BaderColors.PrimaryGold, contentColor = BaderColors.TextOnGold)
            ) { Text(stringResource(R.string.save), fontWeight = FontWeight.Bold) }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel), color = BaderColors.TextSecondary) }
        }
    )
}
