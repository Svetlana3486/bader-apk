package com.bader.challenges

import com.bader.challenges.data.local.AssetBanks
import com.bader.challenges.data.model.VipMember
import com.bader.challenges.util.ArabicTextUtils
import com.bader.challenges.util.VipHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GameHelpersTest {

    @Test
    fun `normalizeArabic strips diacritics unifies alef and converts numerals`() {
        val normalized = ArabicTextUtils.normalizeArabic("  أَحْمَدُ وَإِبْرَاهِيمُ ١٢٣  ")
        assertEquals("احمد وابراهيم 123", normalized)
    }

    @Test
    fun `firstNumber parses both western and arabic indic digits`() {
        assertEquals(42, ArabicTextUtils.firstNumber("الرقم هو ٤٢ يا بدر"))
        assertEquals(7, ArabicTextUtils.firstNumber("7"))
        assertNull(ArabicTextUtils.firstNumber("بدون أرقام"))
    }

    @Test
    fun `startsWithLetter handles definite article al`() {
        assertTrue(ArabicTextUtils.startsWithLetter("الأسد", "ا"))
        assertTrue(ArabicTextUtils.startsWithLetter("الكتاب", "ك"))
        assertFalse(ArabicTextUtils.startsWithLetter("تفاحة", "م"))
    }

    @Test
    fun `lastLetter handles hamza and teh marbuta`() {
        assertEquals("م", ArabicTextUtils.lastLetter("قلم"))
        assertEquals("ا", ArabicTextUtils.lastLetter("سماء"))
        assertEquals("ه", ArabicTextUtils.lastLetter("مدرسة"))
    }

    @Test
    fun `dicePoints matches server and web game rules`() {
        assertEquals(-10, AssetBanks.dicePoints(0).points)
        assertEquals(20, AssetBanks.dicePoints(99).points)
        assertEquals(12, AssetBanks.dicePoints(50).points)
        assertEquals(-3, AssetBanks.dicePoints(13).points)
        assertEquals(10, AssetBanks.dicePoints(22).points)
        assertEquals(10, AssetBanks.dicePoints(77).points)
        assertEquals(7, AssetBanks.dicePoints(17).points)
        assertEquals(-5, AssetBanks.dicePoints(30).points)
        // Normal roll: (2 + 4 + 2) / 3 = 2
        assertEquals(2, AssetBanks.dicePoints(24).points)
    }

    @Test
    fun `vipOf matches by normalized uniqueId or name and resolveImageUrl joins base`() {
        val vips = listOf(
            VipMember(
                id = "v1",
                uniqueIds = listOf("@Bader_VIP"),
                names = listOf("أبو فهد"),
                badge = "الذهبي",
                theme = "gold",
                bannerVersion = 3
            )
        )
        assertNotNull(VipHelper.vipOf(vips, "bader_vip", "أي اسم"))
        assertNotNull(VipHelper.vipOf(vips, null, "ابو فهد"))
        assertNull(VipHelper.vipOf(vips, "someone", "شخص آخر"))

        assertEquals(
            "https://example.com/api/avatar/123",
            VipHelper.resolveImageUrl("https://example.com/", "/api/avatar/123")
        )
        assertEquals(
            "https://example.com/api/vip/banner/v1?v=3",
            VipHelper.vipBannerUrl("https://example.com/", vips.first())
        )
    }
}
