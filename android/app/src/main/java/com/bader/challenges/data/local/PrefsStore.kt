package com.bader.challenges.data.local

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.bader.challenges.data.model.DeviceSettings
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID

/**
 * تخزين محلي مشفّر للكوكيز وإعدادات الخادم والجهاز عبر EncryptedSharedPreferences.
 */
class PrefsStore(context: Context) {

    companion object {
        const val DEFAULT_BASE_URL = "https://YOUR-BADER-SITE.onrender.com"
        private const val PREF_FILE = "bader_secure_prefs"
        private const val KEY_BASE_URL = "base_url"
        private const val KEY_COOKIES_JSON = "cookies_json"
        private const val KEY_DEVICE_SETTINGS = "device_settings"
        private const val KEY_LIVE_URL = "live_url"
        private const val KEY_GUESS_SECRET = "guess_secret"
        private const val KEY_CLIENT_OWNER_ID = "client_owner_id"
        private const val KEY_CUSTOM_GAME_CATEGORIES = "custom_game_cats"
    }

    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    private val prefs: SharedPreferences = try {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            PREF_FILE,
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    } catch (_: Throwable) {
        // Fallback only if hardware keystore is unavailable on rare emulators
        context.getSharedPreferences(PREF_FILE + "_fallback", Context.MODE_PRIVATE)
    }

    val clientOwnerId: String by lazy {
        val existing = prefs.getString(KEY_CLIENT_OWNER_ID, null)
        if (!existing.isNullOrBlank()) {
            existing
        } else {
            val fresh = "android-" + UUID.randomUUID().toString().take(12)
            prefs.edit().putString(KEY_CLIENT_OWNER_ID, fresh).apply()
            fresh
        }
    }

    fun getBaseUrl(): String {
        val raw = prefs.getString(KEY_BASE_URL, DEFAULT_BASE_URL).orEmpty().trim()
        return normalizeBaseUrl(raw.ifBlank { DEFAULT_BASE_URL })
    }

    fun setBaseUrl(url: String) {
        prefs.edit().putString(KEY_BASE_URL, normalizeBaseUrl(url)).apply()
    }

    fun normalizeBaseUrl(raw: String): String {
        var cleaned = raw.trim().trimEnd('/')
        if (cleaned.isBlank()) return DEFAULT_BASE_URL
        if (!cleaned.startsWith("http://") && !cleaned.startsWith("https://")) {
            cleaned = "https://$cleaned"
        }
        return cleaned
    }

    fun getCookiesRaw(): String? = prefs.getString(KEY_COOKIES_JSON, null)

    fun setCookiesRaw(value: String?) {
        prefs.edit().apply {
            if (value == null) remove(KEY_COOKIES_JSON) else putString(KEY_COOKIES_JSON, value)
        }.apply()
    }

    fun clearCookies() {
        prefs.edit().remove(KEY_COOKIES_JSON).apply()
    }

    fun getDeviceSettings(): DeviceSettings {
        val raw = prefs.getString(KEY_DEVICE_SETTINGS, null) ?: return DeviceSettings()
        return runCatching { json.decodeFromString<DeviceSettings>(raw) }.getOrElse { DeviceSettings() }
    }

    fun saveDeviceSettings(settings: DeviceSettings) {
        prefs.edit().putString(KEY_DEVICE_SETTINGS, json.encodeToString(settings)).apply()
    }

    fun getLiveUrl(): String =
        prefs.getString(KEY_LIVE_URL, "https://www.tiktok.com/@ba.d90/live")
            ?: "https://www.tiktok.com/@ba.d90/live"

    fun setLiveUrl(url: String) {
        prefs.edit().putString(KEY_LIVE_URL, url.trim()).apply()
    }

    fun getGuessSecret(): Int? {
        val v = prefs.getInt(KEY_GUESS_SECRET, -1)
        return if (v > 0) v else null
    }

    fun setGuessSecret(secret: Int?) {
        prefs.edit().apply {
            if (secret == null) remove(KEY_GUESS_SECRET) else putInt(KEY_GUESS_SECRET, secret)
        }.apply()
    }
}
