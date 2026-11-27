package com.bader.challenges.util

import androidx.annotation.DrawableRes
import androidx.compose.ui.graphics.Color
import com.bader.challenges.R
import com.bader.challenges.data.model.BankSlice
import com.bader.challenges.data.model.SpinPlan
import kotlin.math.floor
import kotlin.math.pow

data class WheelSegmentColors(val top: Color, val bottom: Color)

data class CategoryMeta(
    val id: String,
    val name: String,
    val short: String,
    val emoji: String,
    @DrawableRes val iconRes: Int,
    val description: String,
    val from: Color,
    val to: Color,
    val enabled: Boolean = true
)

data class LevelMeta(
    val level: Int,
    val label: String,
    val short: String,
    val color: Color
)

data class MiniGameMeta(
    val id: String,
    val name: String,
    val emoji: String,
    @DrawableRes val iconRes: Int,
    val tagline: String,
    val description: String,
    val mode: String, // "players" | "chat" | "mixed"
    val from: Color,
    val to: Color,
    val isThreeD: Boolean = false
)

object WheelMath {

    /**
     * Exact easing curve from lib/wheel.ts: 1 - (1 - t)^4.6
     */
    fun easeOutSpin(t: Double): Double {
        val clamped = t.coerceIn(0.0, 1.0)
        return 1.0 - (1.0 - clamped).pow(4.6)
    }

    /**
     * Exact rotation interpolation at serverNow from SpinPlan (lib/wheel.ts)
     */
    fun rotationAt(plan: SpinPlan, serverNowMs: Long): Pair<Double, Double> {
        val duration = plan.duration.coerceAtLeast(1L).toDouble()
        val raw = (serverNowMs - plan.startedAt) / duration
        val progress = raw.coerceIn(0.0, 1.0)
        val eased = easeOutSpin(progress)
        val rotation = plan.startRotation + (plan.endRotation - plan.startRotation) * eased
        return rotation to progress
    }

    /**
     * Exact segment index under top pointer (lib/wheel.ts)
     */
    fun indexAtPointer(rotation: Double, count: Int): Int {
        if (count <= 0) return -1
        val seg = 360.0 / count.toDouble()
        val angle = (((360.0 - (rotation % 360.0)) % 360.0) + 360.0) % 360.0
        return floor(angle / seg).toInt().coerceIn(0, count - 1)
    }

    /** Alternating gold & obsidian pairs matching lib/wheel.ts WHEEL_COLORS */
    val WHEEL_COLORS: List<WheelSegmentColors> = listOf(
        WheelSegmentColors(Color(0xFFE6BE4A), Color(0xFF8A6420)),
        WheelSegmentColors(Color(0xFF2A2520), Color(0xFF0B0A08)),
        WheelSegmentColors(Color(0xFFC9952B), Color(0xFF6B4C16)),
        WheelSegmentColors(Color(0xFF36302A), Color(0xFF121010)),
        WheelSegmentColors(Color(0xFFF0CF6A), Color(0xFF9A7424)),
        WheelSegmentColors(Color(0xFF221E1A), Color(0xFF090807)),
        WheelSegmentColors(Color(0xFFB8862B), Color(0xFF5C4312)),
        WheelSegmentColors(Color(0xFF2F2A24), Color(0xFF0F0E0C))
    )

    val CATEGORIES: List<CategoryMeta> = listOf(
        CategoryMeta("love", "الحب والرومانسية", "حب", "❤️", R.drawable.cat_love, "أسئلة تلمس القلب وتكشف المشاعر", Color(0xFFFF2D75), Color(0xFFFF7A9C)),
        CategoryMeta("friends", "الأصدقاء", "أصدقاء", "👥", R.drawable.cat_friends, "أسرار وسوالف عن الشلة والأصحاب", Color(0xFF22D3EE), Color(0xFF3B82F6)),
        CategoryMeta("truth", "الصراحة والجرأة", "صراحة", "🔥", R.drawable.cat_truth, "صراحة بلا فلاتر… على مسؤوليتك", Color(0xFFFF5A1F), Color(0xFFFFB020)),
        CategoryMeta("funny", "الضحك والمواقف", "ضحك", "😂", R.drawable.cat_funny, "مواقف تكسر الجو وتفكّ الضحك", Color(0xFFFACC15), Color(0xFFFB923C)),
        CategoryMeta("embarrassment", "الإحراج", "إحراج", "💀", R.drawable.cat_embarrassment, "مواقف ترفع حرارة الوجه", Color(0xFFF472B6), Color(0xFFA855F7)),
        CategoryMeta("mind", "الذكاء والتفكير", "ذكاء", "🧠", R.drawable.cat_mind, "ألغاز وأسئلة تخلي المخ يشتغل", Color(0xFF38BDF8), Color(0xFF8B5CF6)),
        CategoryMeta("challenges", "التحديات", "تحديات", "⚡", R.drawable.cat_challenges, "تحديات فعلية… نفّذها أو خذ عقوبة", Color(0xFFFDE047), Color(0xFFEF4444)),
        CategoryMeta("exes", "العلاقات السابقة", "سابقة", "💔", R.drawable.cat_exes, "ذكريات وقصص من الماضي العاطفي", Color(0xFFE11D48), Color(0xFF7C3AED)),
        CategoryMeta("wyr", "لو خيروك", "لو خيروك", "🎭", R.drawable.cat_wyr, "خيارين أحلاهما مُرّ… اختر واحد", Color(0xFF2DD4BF), Color(0xFFA3E635)),
        CategoryMeta("relations", "علاقات ومشاعر", "علاقات", "💬", R.drawable.cat_relations, "نقاشات عن الحب والارتباط", Color(0xFFC084FC), Color(0xFFF472B6))
    )

    val RANDOM_CATEGORY = CategoryMeta(
        id = "random",
        name = "أسئلة عشوائية",
        short = "عشوائي",
        emoji = "🎲",
        iconRes = R.drawable.cat_random,
        description = "خلّها على الحظ من جميع الأقسام",
        from = Color(0xFFA855F7),
        to = Color(0xFFF6C453)
    )

    fun getCategory(id: String): CategoryMeta =
        if (id == "random") RANDOM_CATEGORY else CATEGORIES.firstOrNull { it.id == id } ?: RANDOM_CATEGORY

    fun applyCategoryOverrides(bank: BankSlice): List<CategoryMeta> {
        return CATEGORIES.map { base ->
            val ov = bank.categories[base.id]
            val customEmoji = ov?.emoji?.trim().orEmpty()
            val useCustomEmoji = customEmoji.isNotEmpty() && customEmoji != base.emoji
            base.copy(
                name = ov?.name?.trim()?.takeIf { it.isNotEmpty() } ?: base.name,
                description = ov?.description?.trim()?.takeIf { it.isNotEmpty() } ?: base.description,
                emoji = if (customEmoji.isNotEmpty()) customEmoji else base.emoji,
                iconRes = if (useCustomEmoji) 0 else base.iconRes,
                enabled = ov?.enabled != false
            )
        }
    }

    val LEVELS: Map<Int, LevelMeta> = mapOf(
        1 to LevelMeta(1, "جرأة خفيفة", "خفيف", Color(0xFF30D158)),
        2 to LevelMeta(2, "جرأة متوسطة", "متوسط", Color(0xFFFFD60A)),
        3 to LevelMeta(3, "جرأة عالية", "جريء", Color(0xFFFF3B30))
    )

    val MINI_GAMES: List<MiniGameMeta> = listOf(
        // 3D Broadcast Games (read-only/trigger from phone)
        MiniGameMeta("race3d", "سباق الفرسان", "🏁", R.drawable.cat_challenges, "كل تعليق خطوة — والهدايا تيربو", "اكتب 5 وادخل السباق بجملك. التعليقات تقدمك، اللايكات تسرعك، والهدايا تيربو.", "chat", Color(0xFFF59E0B), Color(0xFF7C2D12), isThreeD = true),
        MiniGameMeta("island", "جزيرة النجاة", "🏝️", R.drawable.cat_challenges, "آخر واحد يضل حي يفوز", "اكتب 5 وانزل الجزيرة. كل جولة اختار منطقة (1 - 4) قبل الموجة أو البركان.", "chat", Color(0xFF0EA5E9), Color(0xFF0C4A6E), isThreeD = true),
        MiniGameMeta("tiles", "سقوط البلاطات", "🧱", R.drawable.cat_challenges, "اختر اللون الصح وانجُ", "بلاطات ملونة — اكتب اللون عشان تنط عليه، والبلاطات الغلط تطيح!", "chat", Color(0xFFEC4899), Color(0xFF581C87), isThreeD = true),
        MiniGameMeta("arena", "ساحة الأبطال", "⚔️", R.drawable.cat_challenges, "الأحمر ضد الأزرق", "اختر فريقك واكتب عشان بطلك يضرب! الهدايا ضربات خاصة.", "chat", Color(0xFFEF4444), Color(0xFF1E3A8A), isThreeD = true),
        MiniGameMeta("monster", "وحش البث", "🐉", R.drawable.cat_challenges, "كل المشاهدين ضد الوحش", "وحش ضخم يهاجم المدينة! كل تعليق رصاصة والهدايا صواريخ.", "chat", Color(0xFF22C55E), Color(0xFF14532D), isThreeD = true),
        MiniGameMeta("castle", "القلعة والحصار", "🏰", R.drawable.cat_challenges, "بناء أو هجوم؟", "فريق يكتب «بناء» وفريق يكتب «هجوم» — القلعة تنبني وتنهدم مباشرة.", "chat", Color(0xFFA8A29E), Color(0xFF44403C), isThreeD = true),
        MiniGameMeta("cannon", "مدفع الحظ", "🎯", R.drawable.cat_challenges, "وجّه المدفع برقم", "اكتب رقم من 1 إلى 8 وتنطلق كرة فوقها صورتك على الأهداف.", "chat", Color(0xFFF97316), Color(0xFF7C2D12), isThreeD = true),
        MiniGameMeta("bowling", "بولينج البث", "🎳", R.drawable.cat_challenges, "الجمهور يوجّه الكرة", "الجمهور يكتب «يمين» «يسار» «نص» «قوة» لتوجيه الكرة.", "chat", Color(0xFF8B5CF6), Color(0xFF312E81), isThreeD = true),
        MiniGameMeta("tower", "برج التحديات", "🗼", R.drawable.cat_challenges, "جاوب صح واطلع طابق", "كل طابق فيه تحدي — أول من يوصل القمة يفوز.", "chat", Color(0xFFD4AF37), Color(0xFF3B2F57), isThreeD = true),
        MiniGameMeta("mystery", "مين القاتل؟", "🕵️", R.drawable.cat_challenges, "حلّ لغز الجريمة", "6 مشتبهين وأدلة تطلع وحدة وحدة. صوّت برقم المجرم.", "chat", Color(0xFF78350F), Color(0xFF1C1917), isThreeD = true),
        MiniGameMeta("pet", "حيوان البث الأليف", "🐣", R.drawable.cat_challenges, "ربّوه مع بعض", "حيوان لطيف يكبر مع البث: «أكل» «لعب» «نوم».", "chat", Color(0xFFF9A8D4), Color(0xFFBE185D), isThreeD = true),
        MiniGameMeta("spaceship", "سفينة الفضاء", "🚀", R.drawable.cat_challenges, "أنتم الطاقم", "نيازك وأعطال وفضائيين! اكتبوا «دروع» أو «إصلاح» أو «ليزر».", "chat", Color(0xFF38BDF8), Color(0xFF1E1B4B), isThreeD = true),
        MiniGameMeta("horror", "بيت الرعب", "👻", R.drawable.cat_challenges, "يمين ولا يسار؟", "ممر مظلم وأبواب… الأغلبية تختار الطريق قبل ما تخلص القلوب.", "chat", Color(0xFF4B5563), Color(0xFF030712), isThreeD = true),
        MiniGameMeta("party", "نجم الحفلة", "🎤", R.drawable.cat_challenges, "قيّموا النجم من 10", "يُختار نجم عشوائي يسوي تحدي والجمهور يقيّمه.", "chat", Color(0xFFC026D3), Color(0xFF4A044E), isThreeD = true),

        // Interactive Native Games
        MiniGameMeta("roulette", "الروليت", "🎡", R.drawable.cat_random, "اكتب 5 وادخل العجلة", "عجلة حظ للمشاهدين: يكتبون الكلمة ويدخلون تلقائيًا بصورهم.", "chat", Color(0xFFD4AF37), Color(0xFF7C2D12)),
        MiniGameMeta("quiz", "مسابقة الأسئلة", "🧠", R.drawable.cat_mind, "سؤال و4 خيارات", "سؤال ثقافي بأربعة خيارات، والمشاهدون يكتبون رقم الإجابة 1 - 4.", "chat", Color(0xFFA78BFA), Color(0xFF6D28D9)),
        MiniGameMeta("islamic", "تحدي الأسئلة الدينية", "🕌", R.drawable.cat_mind, "200 سؤال: قرآن، سيرة، أنبياء، عبادات", "أسئلة دينية بثلاث خيارات والمشاهدين يجاوبون برقم الإجابة.", "chat", Color(0xFF0F766E), Color(0xFFD4AF37)),
        MiniGameMeta("guessword", "خمّن الكلمة", "🕵️", R.drawable.cat_mind, "أول حرف والنوع… مين يعرف الكلمة؟", "المذيع يختار كلمة مخفية ويطلع للجمهور نوعها وأول حرف.", "chat", Color(0xFF7C3AED), Color(0xFFF472B6)),
        MiniGameMeta("namegame", "اسم حيوان نبات جماد", "🦁", R.drawable.cat_relations, "حرف ونوع ووقت… والأسرع يفوز", "المذيع يختار الحرف والنوع والوقت والمشاهدون يكتبون الكلمة.", "chat", Color(0xFFD4AF37), Color(0xFF7C3AED)),
        MiniGameMeta("typer", "أسرع كاتب", "⚡", R.drawable.cat_challenges, "أول من يكتب الكلمة يفوز", "تظهر كلمة على الشاشة، وأول مشاهد يكتبها صح يفوز.", "chat", Color(0xFFFDE047), Color(0xFFEF4444)),
        MiniGameMeta("truefalse", "صح أو خطأ", "✅", R.drawable.cat_truth, "تصويت الجمهور بالتعليقات", "عبارة على الشاشة والجمهور يصوت «صح» أو «خطأ».", "chat", Color(0xFF22C55E), Color(0xFFEF4444)),
        MiniGameMeta("guess", "خمّن الرقم", "🔢", R.drawable.cat_mind, "الجمهور يخمّن في التعليقات", "رقم سري بين 1 و 100 — التلميح أكبر أو أصغر تلقائيًا.", "chat", Color(0xFF38BDF8), Color(0xFF6366F1)),
        MiniGameMeta("dice", "سباق النردات", "🎲", R.drawable.cat_random, "رقم الحظ من 0 إلى 99", "كل لاعب يرمي رقم حظ، ويتحول لنقاط تقدّمه نحو خط النهاية.", "players", Color(0xFFD4AF37), Color(0xFF8A6420)),
        MiniGameMeta("lottery", "سحب الحظ", "🎟️", R.drawable.cat_random, "اختر رقمك وانتظر السحب", "كل مشاهد يكتب رقم من 1 إلى 100، والأقرب للسحب يفوز.", "chat", Color(0xFFD4AF37), Color(0xFF713F12)),
        MiniGameMeta("versus", "المواجهة", "⚔️", R.drawable.cat_wyr, "1 أو 2 — مين يفوز؟", "خياران أمام الجمهور يصوتون بـ 1 أو 2 وتتحرك النسبة مباشرة.", "chat", Color(0xFFF472B6), Color(0xFF8B5CF6)),
        MiniGameMeta("wordchain", "سلسلة الكلمات", "🔗", R.drawable.cat_relations, "آخر حرف = أول حرف", "كل كلمة تبدأ بآخر حرف من الكلمة السابقة في التعليقات.", "chat", Color(0xFF2DD4BF), Color(0xFF115E59)),
        MiniGameMeta("proverb", "كمّل المثل", "📜", R.drawable.cat_friends, "أول من يكمل المثل يفوز", "يظهر نصف مثل شعبي وأول مشاهد يكمله صح يفوز.", "chat", Color(0xFFE9C46A), Color(0xFFB45309)),
        MiniGameMeta("poetry", "كمّل البيت", "🪶", R.drawable.cat_love, "أول من يكمل بيت الشعر يفوز", "يظهر بيت شعر ناقص وأول مشاهد يكمله صح يفوز.", "chat", Color(0xFFC084FC), Color(0xFF6B21A8)),
        MiniGameMeta("rps", "حجرة ورقة مقص", "✂️", R.drawable.cat_challenges, "الجمهور ضد المذيع", "المذيع يختار سرًا والمشاهدون يتحدونه في التعليقات.", "chat", Color(0xFF94A3B8), Color(0xFF334155)),
        MiniGameMeta("letters", "حروف وكلمات", "🔤", R.drawable.cat_relations, "إنسان، حيوان، نبات، جماد، بلاد", "حرف عشوائي ومؤقت مع توزيع النقاط للاعبين.", "players", Color(0xFF2DD4BF), Color(0xFF0F766E)),
        MiniGameMeta("scramble", "فك الكلمة", "🧩", R.drawable.cat_mind, "رتّب الحروف المبعثرة", "حروف مبعثرة وأول مشاهد يكتب الكلمة صح يفوز.", "chat", Color(0xFF22D3EE), Color(0xFF0E7490)),
        MiniGameMeta("flags", "خمّن الدولة", "🏳️", R.drawable.cat_friends, "من العلم للدولة", "يظهر علم دولة وأول من يكتب اسمها يفوز.", "chat", Color(0xFFEF4444), Color(0xFF1D4ED8)),
        MiniGameMeta("emoji", "حزّر من الإيموجي", "😀", R.drawable.cat_funny, "أفلام وأشياء وأمثال", "رموز إيموجي وأول من يحزّرها في التعليقات يفوز.", "chat", Color(0xFFFACC15), Color(0xFFF97316)),
        MiniGameMeta("math", "أسرع حسبة", "🧮", R.drawable.cat_mind, "سؤال رياضيات سريع", "عملية حسابية سريعة وأول إجابة صحيحة تفوز.", "chat", Color(0xFF4ADE80), Color(0xFF15803D)),
        MiniGameMeta("capitals", "العواصم", "🌍", R.drawable.cat_friends, "اسم الدولة ← عاصمتها", "يظهر اسم دولة وأول من يكتب عاصمتها يفوز.", "chat", Color(0xFF38BDF8), Color(0xFF1E3A8A)),
        MiniGameMeta("neverhave", "ما عمري…", "🙋", R.drawable.cat_truth, "سويتها أو ما سويتها؟", "عبارة وتصويت 1 سويتها أو 2 ما سويتها.", "chat", Color(0xFFF472B6), Color(0xFFBE185D)),
        MiniGameMeta("higherlower", "أعلى أو أقل", "🃏", R.drawable.cat_random, "توقّع الرقم الجاي", "الجمهور يتوقع الرقم القادم أعلى أو أقل.", "chat", Color(0xFFA78BFA), Color(0xFF4C1D95)),
        MiniGameMeta("stopwatch", "أوقف عند 10", "⏱️", R.drawable.cat_challenges, "أقرب واحد لـ 10 ثواني", "العداد يختفي بعد 3 ثواني والأقرب لـ 10 يفوز.", "players", Color(0xFFFBBF24), Color(0xFFB45309))
    )

    fun miniGameMeta(id: String?): MiniGameMeta? = MINI_GAMES.firstOrNull { it.id == id }
}
