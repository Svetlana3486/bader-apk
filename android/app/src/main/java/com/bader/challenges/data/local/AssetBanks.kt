package com.bader.challenges.data.local

import android.content.Context
import com.bader.challenges.data.model.BankSlice
import com.bader.challenges.data.model.ContentGamesBundle
import com.bader.challenges.data.model.IslamicBankBundle
import com.bader.challenges.data.model.NameGameBundle
import com.bader.challenges.data.model.Question
import com.bader.challenges.data.model.QuizBankBundle
import kotlinx.serialization.json.Json

data class DiceResult(
    val points: Int,
    val label: String
)

/**
 * Loads all bundled question banks, penalties, quiz banks, Islamic questions,
 * Name Game words, and mini-game word banks from res/assets.
 */
class AssetBanks(context: Context) {

    private val json = Json {
        ignoreUnknownKeys = true
        coerceInputValues = true
    }

    val builtinQuestions: List<Question> by lazy {
        runCatching {
            val raw = context.assets.open("questions_builtin.json").bufferedReader().use { it.readText() }
            json.decodeFromString<List<Question>>(raw)
        }.getOrElse { emptyList() }
    }

    val defaultPenalties: List<String> by lazy {
        runCatching {
            val raw = context.assets.open("penalties_default.json").bufferedReader().use { it.readText() }
            json.decodeFromString<List<String>>(raw)
        }.getOrElse { emptyList() }
    }

    val quizBank: QuizBankBundle by lazy {
        runCatching {
            val raw = context.assets.open("quiz_bank.json").bufferedReader().use { it.readText() }
            json.decodeFromString<QuizBankBundle>(raw)
        }.getOrElse { QuizBankBundle(emptyList(), emptyMap(), emptyList()) }
    }

    val islamicBank: IslamicBankBundle by lazy {
        runCatching {
            val raw = context.assets.open("islamic_bank.json").bufferedReader().use { it.readText() }
            json.decodeFromString<IslamicBankBundle>(raw)
        }.getOrElse { IslamicBankBundle(emptyList(), emptyMap()) }
    }

    val nameGame: NameGameBundle by lazy {
        runCatching {
            val raw = context.assets.open("name_game.json").bufferedReader().use { it.readText() }
            json.decodeFromString<NameGameBundle>(raw)
        }.getOrElse {
            NameGameBundle(emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), emptyList())
        }
    }

    val contentGames: ContentGamesBundle by lazy {
        runCatching {
            val raw = context.assets.open("content_games.json").bufferedReader().use { it.readText() }
            json.decodeFromString<ContentGamesBundle>(raw)
        }.getOrElse { ContentGamesBundle() }
    }

    /**
     * Exact equivalent of resolveQuestions(bank) in lib/questions.ts:
     * merges custom questions + built-in questions, applies overrides, and hides deleted built-ins.
     */
    fun resolveQuestions(bank: BankSlice): List<Question> {
        val hidden = bank.hiddenQuestions.toSet()
        val combined = buildList {
            addAll(bank.customQuestions)
            addAll(builtinQuestions)
        }
        return combined.mapNotNull { q ->
            if (q.source == "builtin" && hidden.contains(q.id)) return@mapNotNull null
            val ov = bank.overrides[q.id]
            if (ov != null) {
                q.copy(
                    text = ov.text ?: q.text,
                    category = ov.category ?: q.category,
                    level = ov.level ?: q.level,
                    edited = true
                )
            } else {
                q
            }
        }
    }

    /**
     * Exact equivalent of pickQuestion() in lib/questions.ts.
     */
    fun pickQuestion(
        questions: List<Question>,
        category: String,
        seenIds: Set<String>
    ): Question? {
        val pool = if (category == "random") questions else questions.filter { it.category == category }
        if (pool.isEmpty()) return null
        val unseen = pool.filter { !seenIds.contains(it.id) }
        val candidates = if (unseen.isNotEmpty()) unseen else pool
        return candidates.random()
    }

    companion object {
        /**
         * Exact dice scoring rules from components/minigames/DiceRace.tsx.
         */
        fun dicePoints(roll: Int): DiceResult {
            val n = roll.coerceIn(0, 99)
            val tens = n / 10
            val units = n % 10
            return when {
                n == 0 -> DiceResult(-10, "صفر… خسارة كبيرة 💥")
                n == 99 -> DiceResult(20, "الرقم الذهبي 👑")
                n == 50 -> DiceResult(12, "نص الطريق 🎯")
                n == 13 -> DiceResult(-3, "13 المشؤوم 😬")
                tens == units -> DiceResult(10, "رقم مكرر 🔥")
                units == 0 -> DiceResult(-5, "رقم مدوّر… خصم ❄️")
                units == 7 -> DiceResult(7, "الحظ السابع 🍀")
                else -> DiceResult(((tens + units) + 2) / 3, "نقاط عادية ✨")
            }
        }
    }
}
