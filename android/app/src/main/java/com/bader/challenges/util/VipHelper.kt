package com.bader.challenges.util

import androidx.compose.ui.graphics.Color
import com.bader.challenges.data.model.VipMember
import java.net.URLEncoder

data class VipThemeColors(
    val nameColor: Color,
    val badgeBg: Color,
    val badgeBorder: Color,
    val badgeText: Color,
    val cardBorder: Color,
    val cardTint: Color,
    val crownColor: Color
)

object VipHelper {

    private fun cleanKey(value: String): String =
        ArabicTextUtils.normalizeArabic(value)
            .removePrefix("@")
            .replace(Regex("\\s+"), " ")
            .trim()

    fun vipOf(vips: List<VipMember>, vararg keys: String?): VipMember? {
        if (vips.isEmpty()) return null
        val normalized = keys.filterNotNull().map(::cleanKey).filter { it.isNotEmpty() }
        if (normalized.isEmpty()) return null
        return vips.firstOrNull { vip ->
            vip.uniqueIds.any { normalized.contains(cleanKey(it)) } ||
                vip.names.any { normalized.contains(cleanKey(it)) }
        }
    }

    fun vipBannerUrl(baseUrl: String, vip: VipMember): String? {
        if (vip.bannerVersion <= 0) return null
        val encoded = URLEncoder.encode(vip.id, "UTF-8")
        return "${baseUrl.trimEnd('/')}/api/vip/banner/$encoded?v=${vip.bannerVersion}"
    }

    fun resolveImageUrl(baseUrl: String, pathOrUrl: String?): String? {
        if (pathOrUrl.isNullOrBlank()) return null
        return if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
            pathOrUrl
        } else {
            val path = if (pathOrUrl.startsWith("/")) pathOrUrl else "/$pathOrUrl"
            "${baseUrl.trimEnd('/')}$path"
        }
    }

    fun vipColors(theme: String?): VipThemeColors = when (theme) {
        "red" -> VipThemeColors(
            nameColor = Color(0xFFFF8CA0),
            badgeBg = Color(0x33EF4444),
            badgeBorder = Color(0x99F87171),
            badgeText = Color(0xFFFCA5A5),
            cardBorder = Color(0x99EF4444),
            cardTint = Color(0x1FEF4444),
            crownColor = Color(0xFFF87171)
        )
        "pink" -> VipThemeColors(
            nameColor = Color(0xFFF9A8D4),
            badgeBg = Color(0x33EC4899),
            badgeBorder = Color(0x99F472B6),
            badgeText = Color(0xFFFBCFE8),
            cardBorder = Color(0x99EC4899),
            cardTint = Color(0x1FEC4899),
            crownColor = Color(0xFFF472B6)
        )
        "violet" -> VipThemeColors(
            nameColor = Color(0xFFC4B5FD),
            badgeBg = Color(0x338B5CF6),
            badgeBorder = Color(0x99A78BFA),
            badgeText = Color(0xFFDDD6FE),
            cardBorder = Color(0x998B5CF6),
            cardTint = Color(0x1F8B5CF6),
            crownColor = Color(0xFFA78BFA)
        )
        "cyan" -> VipThemeColors(
            nameColor = Color(0xFF67E8F9),
            badgeBg = Color(0x3306B6D4),
            badgeBorder = Color(0x9922D3EE),
            badgeText = Color(0xFFA5F3FC),
            cardBorder = Color(0x9906B6D4),
            cardTint = Color(0x1F06B6D4),
            crownColor = Color(0xFF22D3EE)
        )
        "emerald" -> VipThemeColors(
            nameColor = Color(0xFF6EE7B7),
            badgeBg = Color(0x3310B981),
            badgeBorder = Color(0x9934D399),
            badgeText = Color(0xFFA7F3D0),
            cardBorder = Color(0x9910B981),
            cardTint = Color(0x1F10B981),
            crownColor = Color(0xFF34D399)
        )
        else -> VipThemeColors(
            nameColor = Color(0xFFF5DC9A),
            badgeBg = Color(0x33D4AF37),
            badgeBorder = Color(0x99F5DC9A),
            badgeText = Color(0xFFFFE599),
            cardBorder = Color(0xAAD4AF37),
            cardTint = Color(0x1FD4AF37),
            crownColor = Color(0xFFD4AF37)
        )
    }
}
