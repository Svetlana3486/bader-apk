package com.bader.challenges.data.remote

import com.bader.challenges.data.local.PrefsStore
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import java.util.concurrent.ConcurrentHashMap

@Serializable
private data class StoredCookie(
    val name: String,
    val value: String,
    val expiresAt: Long,
    val domain: String,
    val path: String,
    val secure: Boolean,
    val httpOnly: Boolean,
    val hostOnly: Boolean
)

/**
 * Persistent OkHttp CookieJar storing cookies (including bc_admin) inside EncryptedSharedPreferences.
 * Automatically attached to REST requests, WebSocket handshakes, and Coil image requests.
 */
class PersistentCookieJar(private val prefsStore: PrefsStore) : CookieJar {

    private val json = Json { ignoreUnknownKeys = true }
    private val cache = ConcurrentHashMap<String, MutableList<Cookie>>()

    init {
        loadFromPrefs()
    }

    @Synchronized
    private fun loadFromPrefs() {
        val raw = prefsStore.getCookiesRaw() ?: return
        val list = runCatching { json.decodeFromString<List<StoredCookie>>(raw) }.getOrNull() ?: return
        val now = System.currentTimeMillis()
        list.filter { it.expiresAt > now }.forEach { item ->
            val builder = Cookie.Builder()
                .name(item.name)
                .value(item.value)
                .expiresAt(item.expiresAt)
                .path(item.path)
            if (item.hostOnly) builder.hostOnlyDomain(item.domain) else builder.domain(item.domain)
            if (item.secure) builder.secure()
            if (item.httpOnly) builder.httpOnly()
            val cookie = builder.build()
            val bucket = cache.getOrPut(item.domain) { mutableListOf() }
            bucket.add(cookie)
        }
    }

    @Synchronized
    private fun persist() {
        val now = System.currentTimeMillis()
        val flat = cache.values.flatten().filter { it.expiresAt > now }.map {
            StoredCookie(
                name = it.name,
                value = it.value,
                expiresAt = it.expiresAt,
                domain = it.domain,
                path = it.path,
                secure = it.secure,
                httpOnly = it.httpOnly,
                hostOnly = it.hostOnly
            )
        }
        prefsStore.setCookiesRaw(json.encodeToString(flat))
    }

    @Synchronized
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        if (cookies.isEmpty()) return
        for (cookie in cookies) {
            val bucket = cache.getOrPut(cookie.domain) { mutableListOf() }
            bucket.removeAll { it.name == cookie.name && it.path == cookie.path }
            if (cookie.expiresAt > System.currentTimeMillis() && cookie.value.isNotBlank()) {
                bucket.add(cookie)
            }
        }
        persist()
    }

    @Synchronized
    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val now = System.currentTimeMillis()
        var mutated = false
        val matching = mutableListOf<Cookie>()
        val iterator = cache.values.iterator()
        while (iterator.hasNext()) {
            val bucket = iterator.next()
            val expired = bucket.removeAll { it.expiresAt <= now }
            if (expired) mutated = true
            matching.addAll(bucket.filter { it.matches(url) })
        }
        if (mutated) persist()
        return matching
    }

    @Synchronized
    fun hasSessionCookie(baseUrl: HttpUrl? = null): Boolean {
        val now = System.currentTimeMillis()
        return cache.values.flatten().any {
            it.name == "bc_admin" && it.expiresAt > now && (baseUrl == null || it.matches(baseUrl))
        }
    }

    @Synchronized
    fun clear() {
        cache.clear()
        prefsStore.clearCookies()
    }
}
