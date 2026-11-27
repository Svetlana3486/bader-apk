package com.bader.challenges.util

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import com.bader.challenges.data.model.DeviceSettings
import java.util.concurrent.Executors
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/**
 * Low-latency synthesized SFX + Android haptics mimicking lib/sound.ts WebAudio cues.
 * Runs off the main thread on a single background executor to keep UI frame times smooth.
 */
class SoundAndHaptics(context: Context) {

    private val executor = Executors.newSingleThreadExecutor()

    private val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val mgr = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
        mgr?.defaultVibrator
    } else {
        @Suppress("DEPRECATION")
        context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }

    @Volatile
    var settings: DeviceSettings = DeviceSettings()

    private fun isEnabled(key: String?): Boolean {
        if (settings.muted) return false
        if (key != null && settings.sfx[key] == false) return false
        return settings.volume > 0.01f
    }

    fun vibrateLight() {
        val vib = vibrator ?: return
        if (!vib.hasVibrator()) return
        runCatching {
            vib.vibrate(VibrationEffect.createOneShot(14L, 90))
        }
    }

    fun vibrateWin() {
        val vib = vibrator ?: return
        if (!vib.hasVibrator()) return
        runCatching {
            vib.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 60, 40, 120), intArrayOf(0, 180, 0, 255), -1))
        }
    }

    fun tick() {
        if (!isEnabled("spin")) return
        vibrateLight()
        playNotes(listOf(ToneNote(980.0, 24, 0.25f)))
    }

    fun spinStart() {
        if (!isEnabled("spin")) return
        playNotes(
            listOf(
                ToneNote(330.0, 55, 0.3f, 0),
                ToneNote(440.0, 65, 0.35f, 45),
                ToneNote(587.0, 90, 0.4f, 95)
            )
        )
    }

    fun spinEnd() {
        if (!isEnabled("stop")) return
        vibrateWin()
        playNotes(
            listOf(
                ToneNote(523.25, 90, 0.45f, 0),
                ToneNote(659.25, 90, 0.45f, 80),
                ToneNote(783.99, 130, 0.5f, 160),
                ToneNote(1046.5, 220, 0.55f, 250)
            )
        )
    }

    fun fanfare() {
        if (!isEnabled("select")) return
        vibrateWin()
        playNotes(
            listOf(
                ToneNote(523.25, 80, 0.45f, 0),
                ToneNote(659.25, 80, 0.45f, 75),
                ToneNote(783.99, 100, 0.5f, 150),
                ToneNote(1046.5, 260, 0.6f, 240)
            )
        )
    }

    fun reveal() {
        if (!isEnabled("question")) return
        playNotes(
            listOf(
                ToneNote(440.0, 75, 0.38f, 0),
                ToneNote(587.33, 120, 0.45f, 70)
            )
        )
    }

    fun win() {
        if (!isEnabled("win")) return
        vibrateWin()
        playNotes(
            listOf(
                ToneNote(587.33, 85, 0.45f, 0),
                ToneNote(739.99, 85, 0.45f, 75),
                ToneNote(880.0, 110, 0.5f, 150),
                ToneNote(1174.66, 260, 0.58f, 240)
            )
        )
    }

    fun success() {
        if (!isEnabled(null)) return
        playNotes(
            listOf(
                ToneNote(523.25, 70, 0.4f, 0),
                ToneNote(783.99, 140, 0.45f, 65)
            )
        )
    }

    fun challenge() {
        if (!isEnabled("challenge")) return
        vibrateLight()
        playNotes(
            listOf(
                ToneNote(311.13, 120, 0.45f, 0),
                ToneNote(246.94, 220, 0.5f, 120)
            )
        )
    }

    fun register() {
        if (!isEnabled("register")) return
        playNotes(
            listOf(
                ToneNote(659.25, 55, 0.32f, 0),
                ToneNote(880.0, 95, 0.35f, 50)
            )
        )
    }

    fun click() {
        if (!isEnabled(null)) return
        playNotes(listOf(ToneNote(720.0, 26, 0.22f)))
    }

    fun skip() {
        if (!isEnabled(null)) return
        playNotes(listOf(ToneNote(293.66, 130, 0.35f)))
    }

    fun error() {
        if (!isEnabled(null)) return
        playNotes(
            listOf(
                ToneNote(220.0, 90, 0.4f, 0),
                ToneNote(185.0, 150, 0.4f, 95)
            )
        )
    }

    fun previewEffect(key: String) {
        when (key) {
            "register" -> register()
            "spin" -> spinStart()
            "stop" -> spinEnd()
            "select" -> fanfare()
            "question" -> reveal()
            "win" -> win()
            "challenge" -> challenge()
            else -> click()
        }
    }

    private data class ToneNote(
        val freqHz: Double,
        val durationMs: Int,
        val gain: Float,
        val delayMs: Int = 0
    )

    private fun playNotes(notes: List<ToneNote>) {
        val vol = settings.volume.coerceIn(0f, 1f)
        if (vol <= 0.01f || settings.muted) return
        executor.execute {
            runCatching {
                val sampleRate = 22050
                val totalMs = notes.maxOf { it.delayMs + it.durationMs } + 20
                val totalSamples = (sampleRate * totalMs) / 1000
                val buffer = ShortArray(totalSamples)

                for (note in notes) {
                    val startSample = (sampleRate * note.delayMs) / 1000
                    val count = (sampleRate * note.durationMs) / 1000
                    for (i in 0 until count) {
                        val idx = startSample + i
                        if (idx >= totalSamples) break
                        val env = exp(-3.8 * (i.toDouble() / count.toDouble()))
                        val wave = sin(2.0 * PI * note.freqHz * (i.toDouble() / sampleRate))
                        val sampleVal = (wave * env * note.gain * vol * 14000.0).toInt()
                        val mixed = (buffer[idx].toInt() + sampleVal).coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
                        buffer[idx] = mixed.toShort()
                    }
                }

                val track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_GAME)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(sampleRate)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build()
                    )
                    .setBufferSizeInBytes(buffer.size * 2)
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .build()

                track.write(buffer, 0, buffer.size)
                track.play()
                Thread.sleep(totalMs.toLong() + 40L)
                track.stop()
                track.release()
            }
        }
    }
}
