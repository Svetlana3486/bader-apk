package com.bader.challenges.util

import java.text.Normalizer
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object ArabicTextUtils {

    private val DIACRITICS_REGEX = Regex("[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]")
    private val BIDI_REGEX = Regex("[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]")
    private val NON_WORD_REGEX = Regex("[^\\p{L}\\p{N}\\s]")
    private val MULTI_SPACE_REGEX = Regex("\\s+")
    private val NUMBER_REGEX = Regex("-?\\d+")
    private val AL_PREFIX_REGEX = Regex("(^|\\s)ال")

    /**
     * Exact equivalent of normalizeArabic() in lib/minigames/core.ts
     */
    fun normalizeArabic(value: String): String {
        val nfkc = Normalizer.normalize(value, Normalizer.Form.NFKC)
        val sb = StringBuilder(nfkc.length)
        for (ch in nfkc) {
            when (ch) {
                'أ', 'إ', 'آ', 'ٱ' -> sb.append('ا')
                'ى' -> sb.append('ي')
                'ة' -> sb.append('ه')
                'ؤ' -> sb.append('و')
                'ئ' -> sb.append('ي')
                in '٠'..'٩' -> sb.append(('0'.code + (ch.code - 0x0660)).toChar())
                in '۰'..'۹' -> sb.append(('0'.code + (ch.code - 0x06F0)).toChar())
                else -> sb.append(ch)
            }
        }
        return sb.toString()
            .replace(BIDI_REGEX, "")
            .replace(DIACRITICS_REGEX, "")
            .lowercase(Locale.ROOT)
            .replace(NON_WORD_REGEX, " ")
            .replace(MULTI_SPACE_REGEX, " ")
            .trim()
    }

    fun firstNumber(value: String): Int? {
        val match = NUMBER_REGEX.find(normalizeArabic(value)) ?: return null
        return match.value.toIntOrNull()
    }

    fun firstWord(value: String): String {
        return normalizeArabic(value).split(" ").firstOrNull().orEmpty()
    }

    fun stripAl(value: String): String = value.replace(AL_PREFIX_REGEX, "$1")

    fun normalizeLetter(letter: String): String = normalizeArabic(letter.replace("ـ", ""))

    fun startsWithLetter(word: String, letter: String): Boolean {
        val normWord = normalizeArabic(word).split(" ").firstOrNull().orEmpty()
        val req = normalizeLetter(letter)
        if (normWord.length < 2 || req.isEmpty()) return false
        val stripped = if (normWord.startsWith("ال") && normWord.length > 3) normWord.drop(2) else normWord
        return normWord.startsWith(req) || stripped.startsWith(req)
    }

    fun lastLetter(word: String): String {
        val clean = normalizeArabic(word).replace(" ", "")
        if (clean.isEmpty()) return ""
        var last = clean.last()
        if (last == 'ء' && clean.length > 1) {
            last = clean[clean.length - 2]
        }
        if (last == 'ة') last = 'ه'
        if (last == 'ى') last = 'ي'
        return last.toString()
    }

    fun defaultAnswerMatch(comment: String, answers: List<String>): Boolean {
        val text = " ${stripAl(normalizeArabic(comment))} "
        return answers.any { answer ->
            val target = stripAl(normalizeArabic(answer)).trim()
            target.isNotEmpty() && text.contains(" $target ")
        }
    }

    fun matchesProverbEnd(comment: String, end: String): Boolean {
        val text = " ${stripAl(normalizeArabic(comment))} "
        val target = stripAl(normalizeArabic(end)).trim()
        if (target.isEmpty()) return false
        if (text.contains(" $target ")) return true
        val targetTokens = target.split(" ").filter { it.length > 1 }
        if (targetTokens.isEmpty()) return false
        val words = text.split(" ").toSet()
        val hits = targetTokens.count { words.contains(it) }
        return hits.toDouble() / targetTokens.size.toDouble() >= 0.75
    }

    fun formatDuration(ms: Long): String {
        val totalSeconds = (ms.coerceAtLeast(0L) / 1000L).toInt()
        val m = totalSeconds / 60
        val s = totalSeconds % 60
        return "%d:%02d".format(Locale.US, m, s)
    }

    fun compactNumber(n: Int): String = when {
        n >= 1_000_000 -> String.format(Locale.US, "%.1fM", n / 1_000_000.0)
        n >= 1_000 -> String.format(Locale.US, "%.1fK", n / 1_000.0)
        else -> n.toString()
    }

    fun formatTime(timestamp: Long): String {
        if (timestamp <= 0L) return ""
        return SimpleDateFormat("HH:mm", Locale.US).format(Date(timestamp))
    }

    fun extractTikTokUsername(input: String): String {
        val trimmed = input.trim()
        if (trimmed.isBlank()) return ""
        val atMatch = Regex("tiktok\\.com/@([A-Za-z0-9._]+)", RegexOption.IGNORE_CASE).find(trimmed)
        if (atMatch != null) return "@${atMatch.groupValues[1]}"
        val cleaned = trimmed.removePrefix("@").split(Regex("[/?\\s]")).firstOrNull().orEmpty()
        return if (cleaned.isNotBlank()) "@$cleaned" else ""
    }
}
