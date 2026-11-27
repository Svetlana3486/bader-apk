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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Restore
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.TabRowDefaults
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bader.challenges.R
import com.bader.challenges.data.model.Question
import com.bader.challenges.ui.components.ArabicToggleRow
import com.bader.challenges.ui.components.CategoryIconView
import com.bader.challenges.ui.components.ConfirmAlertDialog
import com.bader.challenges.ui.components.DarkButton
import com.bader.challenges.ui.components.GlassCard
import com.bader.challenges.ui.components.GoldButton
import com.bader.challenges.ui.components.SectionHeader
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.viewmodel.MainViewModel
import com.bader.challenges.util.ArabicTextUtils
import com.bader.challenges.util.CategoryMeta
import com.bader.challenges.util.WheelMath

@Composable
fun QuestionBankScreen(vm: MainViewModel) {
    val bank by vm.bank.collectAsState()
    val allQuestions = remember(bank) { vm.resolvedQuestions() }
    val categories = remember(bank) { WheelMath.applyCategoryOverrides(bank) }

    var selectedTab by remember { mutableIntStateOf(0) }
    var search by remember { mutableStateOf("") }
    var catFilter by remember { mutableStateOf("all") }
    var editingQuestion by remember { mutableStateOf<Question?>(null) }
    var showAddQuestion by remember { mutableStateOf(false) }
    var showResetBankConfirm by remember { mutableStateOf(false) }
    var editingCategory by remember { mutableStateOf<CategoryMeta?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        SectionHeader(
            title = stringResource(R.string.open_questions_bank),
            subtitle = "الأسئلة النشطة: ${allQuestions.size} • العقوبات: ${bank.penalties.list.size}",
            trailing = {
                if (selectedTab == 0) {
                    GoldButton(
                        text = stringResource(R.string.new_question),
                        onClick = { showAddQuestion = true },
                        icon = { Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp)) },
                        height = 40.dp
                    )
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
            Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }, text = { Text(stringResource(R.string.tab_questions)) })
            Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }, text = { Text(stringResource(R.string.tab_penalties)) })
            Tab(selected = selectedTab == 2, onClick = { selectedTab = 2 }, text = { Text(stringResource(R.string.tab_categories)) })
        }

        when (selectedTab) {
            0 -> {
                val filtered = remember(allQuestions, search, catFilter) {
                    val norm = ArabicTextUtils.normalizeArabic(search)
                    allQuestions.filter { q ->
                        (catFilter == "all" || q.category == catFilter) &&
                            (norm.isBlank() || ArabicTextUtils.normalizeArabic(q.text).contains(norm))
                    }
                }

                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = { Text("ابحث في الأسئلة…") },
                    leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = BaderColors.PrimaryGold) },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )

                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    item {
                        FilterChipPill("الكل (${allQuestions.size})", catFilter == "all") { catFilter = "all" }
                    }
                    items(categories, key = { it.id }) { cat ->
                        FilterChipPill("${cat.emoji} ${cat.short}", catFilter == cat.id) { catFilter = cat.id }
                    }
                }

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("المطابق: ${filtered.size}", color = BaderColors.TextMuted, fontSize = 12.sp)
                    if (bank.hiddenQuestions.isNotEmpty() || bank.overrides.isNotEmpty()) {
                        Text(
                            text = stringResource(R.string.restore_original_bank),
                            color = BaderColors.PrimaryGold,
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp,
                            modifier = Modifier.clickable { showResetBankConfirm = true }
                        )
                    }
                }

                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    contentPadding = PaddingValues(bottom = 16.dp)
                ) {
                    items(filtered.take(200), key = { it.id }) { q ->
                        val cat = WheelMath.getCategory(q.category)
                        val lvl = WheelMath.LEVELS[q.level] ?: WheelMath.LEVELS[2]!!
                        GlassCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Text("${cat.emoji} ${cat.short}", color = BaderColors.LightGold, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                    Surface(
                                        shape = RoundedCornerShape(6.dp),
                                        color = lvl.color.copy(alpha = 0.16f)
                                    ) {
                                        Text(lvl.short, color = lvl.color, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                                    }
                                    if (q.fresh == true) {
                                        Surface(shape = RoundedCornerShape(6.dp), color = BaderColors.Success.copy(alpha = 0.2f)) {
                                            Text("🆕 جديد", color = BaderColors.Success, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp))
                                        }
                                    }
                                    if (q.source == "custom") {
                                        Surface(shape = RoundedCornerShape(6.dp), color = BaderColors.AccentViolet.copy(alpha = 0.25f)) {
                                            Text("مخصص", color = BaderColors.AccentVioletLight, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp))
                                        }
                                    }
                                }
                                Row {
                                    if (q.edited == true) {
                                        IconButton(onClick = { vm.restoreQuestion(q.id) }, modifier = Modifier.size(32.dp)) {
                                            Icon(Icons.Rounded.Restore, contentDescription = null, tint = BaderColors.PrimaryGold, modifier = Modifier.size(16.dp))
                                        }
                                    }
                                    IconButton(onClick = { editingQuestion = q }, modifier = Modifier.size(32.dp)) {
                                        Icon(Icons.Rounded.Edit, contentDescription = null, tint = BaderColors.TextSecondary, modifier = Modifier.size(16.dp))
                                    }
                                    IconButton(onClick = { vm.deleteQuestion(q.id) }, modifier = Modifier.size(32.dp)) {
                                        Icon(Icons.Rounded.Delete, contentDescription = null, tint = BaderColors.Danger, modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                            Spacer(Modifier.height(6.dp))
                            Text(q.text, color = BaderColors.TextPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }

            1 -> {
                var newPenalty by remember { mutableStateOf("") }
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    ArabicToggleRow(
                        title = "تفعيل العقوبات التلقائية عند الرفض",
                        checked = bank.penalties.enabled,
                        onCheckedChange = { vm.updatePenalties(enabled = it) }
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = newPenalty,
                            onValueChange = { newPenalty = it },
                            label = { Text("أضف عقوبة جديدة…") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        GoldButton(
                            text = stringResource(R.string.add),
                            onClick = {
                                val text = newPenalty.trim()
                                if (text.isNotEmpty()) {
                                    vm.updatePenalties(list = listOf(text) + bank.penalties.list)
                                    newPenalty = ""
                                }
                            },
                            height = 52.dp
                        )
                    }
                    DarkButton(
                        text = stringResource(R.string.restore_default_penalties),
                        onClick = { vm.updatePenalties(reset = true) },
                        modifier = Modifier.fillMaxWidth()
                    )
                    LazyColumn(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        contentPadding = PaddingValues(bottom = 16.dp)
                    ) {
                        items(bank.penalties.list) { penalty ->
                            GlassCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(penalty, color = BaderColors.TextPrimary, modifier = Modifier.weight(1f), fontSize = 14.sp)
                                    IconButton(
                                        onClick = { vm.updatePenalties(list = bank.penalties.list.filterNot { it == penalty }) },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(Icons.Rounded.Delete, contentDescription = null, tint = BaderColors.Danger, modifier = Modifier.size(18.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }

            2 -> {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    DarkButton(
                        text = "استعادة التصنيفات الافتراضية",
                        onClick = { vm.resetCategories() },
                        modifier = Modifier.fillMaxWidth()
                    )
                    LazyColumn(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        contentPadding = PaddingValues(bottom = 16.dp)
                    ) {
                        items(categories, key = { it.id }) { cat ->
                            GlassCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(12.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    CategoryIconView(category = cat, size = 34.dp)
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(cat.name, color = BaderColors.TextPrimary, fontWeight = FontWeight.Bold)
                                        Text(cat.description, color = BaderColors.TextMuted, fontSize = 12.sp)
                                    }
                                    IconButton(onClick = { editingCategory = cat }, modifier = Modifier.size(34.dp)) {
                                        Icon(Icons.Rounded.Edit, contentDescription = null, tint = BaderColors.PrimaryGold, modifier = Modifier.size(18.dp))
                                    }
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = if (cat.enabled) BaderColors.Success.copy(alpha = 0.2f) else BaderColors.Danger.copy(alpha = 0.2f),
                                        modifier = Modifier.clickable {
                                            vm.updateCategory(cat.id, enabled = !cat.enabled)
                                        }
                                    ) {
                                        Text(
                                            text = if (cat.enabled) "مفعّل" else "معطّل",
                                            color = if (cat.enabled) BaderColors.Success else BaderColors.Danger,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 11.sp,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAddQuestion || editingQuestion != null) {
        val target = editingQuestion
        var text by remember(target) { mutableStateOf(target?.text.orEmpty()) }
        var category by remember(target) { mutableStateOf(target?.category ?: "truth") }
        var level by remember(target) { mutableIntStateOf(target?.level ?: 2) }

        AlertDialog(
            onDismissRequest = { showAddQuestion = false; editingQuestion = null },
            containerColor = BaderColors.SurfaceElevated,
            title = {
                Text(
                    text = if (target == null) stringResource(R.string.new_question) else "تعديل السؤال",
                    color = BaderColors.LightGold,
                    fontWeight = FontWeight.Black
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = text,
                        onValueChange = { text = it },
                        label = { Text("نص السؤال أو التحدي") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(categories, key = { it.id }) { cat ->
                            FilterChipPill("${cat.emoji} ${cat.short}", category == cat.id) { category = cat.id }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        listOf(1 to "خفيف", 2 to "متوسط", 3 to "جريء").forEach { (lv, lbl) ->
                            FilterChipPill(lbl, level == lv, Modifier.weight(1f)) { level = lv }
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (target == null) vm.addQuestion(text, category, level)
                        else vm.updateQuestion(target.id, text, category, level)
                        showAddQuestion = false
                        editingQuestion = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = BaderColors.PrimaryGold, contentColor = BaderColors.TextOnGold)
                ) { Text(stringResource(R.string.save), fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { showAddQuestion = false; editingQuestion = null }) {
                    Text(stringResource(R.string.cancel), color = BaderColors.TextSecondary)
                }
            }
        )
    }

    if (editingCategory != null) {
        val target = editingCategory!!
        var name by remember(target) { mutableStateOf(target.name) }
        var desc by remember(target) { mutableStateOf(target.description) }
        var emoji by remember(target) { mutableStateOf(target.emoji) }
        AlertDialog(
            onDismissRequest = { editingCategory = null },
            containerColor = BaderColors.SurfaceElevated,
            title = { Text("تعديل التصنيف", color = BaderColors.LightGold, fontWeight = FontWeight.Black) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("الاسم") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("الوصف") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = emoji, onValueChange = { emoji = it }, label = { Text("الإيموجي") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.updateCategory(target.id, enabled = target.enabled, name = name, description = desc, emoji = emoji)
                        editingCategory = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = BaderColors.PrimaryGold, contentColor = BaderColors.TextOnGold)
                ) { Text(stringResource(R.string.save), fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { editingCategory = null }) { Text(stringResource(R.string.cancel), color = BaderColors.TextSecondary) }
            }
        )
    }

    if (showResetBankConfirm) {
        ConfirmAlertDialog(
            title = stringResource(R.string.restore_original_bank),
            message = "سيتم إلغاء التعديلات على الأسئلة الأصلية وإظهار المحذوف منها. هل تريد المتابعة؟",
            onConfirm = {
                vm.resetBank()
                showResetBankConfirm = false
            },
            onDismiss = { showResetBankConfirm = false }
        )
    }
}

@Composable
private fun FilterChipPill(
    label: String,
    active: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (active) BaderColors.PrimaryGold.copy(alpha = 0.24f) else BaderColors.SurfaceElevated)
            .border(1.dp, if (active) BaderColors.PrimaryGold else BaderColors.BorderSubtle, RoundedCornerShape(10.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 6.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            color = if (active) BaderColors.LightGold else BaderColors.TextSecondary,
            fontWeight = if (active) FontWeight.Bold else FontWeight.Normal,
            fontSize = 12.sp
        )
    }
}
