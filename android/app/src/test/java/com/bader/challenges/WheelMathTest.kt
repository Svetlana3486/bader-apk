package com.bader.challenges

import com.bader.challenges.data.model.SpinPlan
import com.bader.challenges.util.WheelMath
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class WheelMathTest {

    @Test
    fun `easeOutSpin bounds and monotonic deceleration`() {
        assertEquals(0.0, WheelMath.easeOutSpin(0.0), 1e-6)
        assertEquals(1.0, WheelMath.easeOutSpin(1.0), 1e-6)
        assertEquals(0.0, WheelMath.easeOutSpin(-0.5), 1e-6)
        assertEquals(1.0, WheelMath.easeOutSpin(1.5), 1e-6)

        val early = WheelMath.easeOutSpin(0.25)
        val mid = WheelMath.easeOutSpin(0.5)
        val late = WheelMath.easeOutSpin(0.75)

        assertTrue(early > 0.25) // ease-out rises rapidly early
        assertTrue(mid > early && mid < late && late < 1.0)
    }

    @Test
    fun `rotationAt clamps before start and at end`() {
        val plan = SpinPlan(
            id = "spin-1",
            startRotation = 120.0,
            endRotation = 1920.0,
            duration = 5000L,
            startedAt = 10_000L
        )

        val (rotBefore, progBefore) = WheelMath.rotationAt(plan, 9_500L)
        assertEquals(120.0, rotBefore, 1e-6)
        assertEquals(0.0, progBefore, 1e-6)

        val (rotMid, progMid) = WheelMath.rotationAt(plan, 12_500L)
        assertEquals(0.5, progMid, 1e-6)
        assertTrue(rotMid > 120.0 && rotMid < 1920.0)

        val (rotAfter, progAfter) = WheelMath.rotationAt(plan, 20_000L)
        assertEquals(1920.0, rotAfter, 1e-6)
        assertEquals(1.0, progAfter, 1e-6)
    }

    @Test
    fun `indexAtPointer maps wheel rotation back to top segment`() {
        assertEquals(-1, WheelMath.indexAtPointer(0.0, 0))
        // 4 equal segments of 90 degrees each
        // At rotation=0 -> angle=0 -> index 0
        assertEquals(0, WheelMath.indexAtPointer(0.0, 4))
        // Rotating clockwise by 90 deg brings segment 3 under the top pointer
        assertEquals(3, WheelMath.indexAtPointer(90.0, 4))
        // Full rotation + 180 deg brings segment 2 under pointer
        assertEquals(2, WheelMath.indexAtPointer(540.0, 4))
        // Negative rotation -90 deg brings segment 1 under pointer
        assertEquals(1, WheelMath.indexAtPointer(-90.0, 4))
    }
}
