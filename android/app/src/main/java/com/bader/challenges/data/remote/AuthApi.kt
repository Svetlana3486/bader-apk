package com.bader.challenges.data.remote

import com.bader.challenges.data.local.PrefsStore
import com.bader.challenges.data.model.AuthResponse
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.net.SocketTimeoutException
import java.net.URLEncoder

sealed class LoginResult {
    data object Success : LoginResult()
    data class Error(val message: String, val isRateLimit: Boolean = false) : LoginResult()
}

/**
 * REST client communicating with server/index.mts without an Origin header
 * (non-browser native client rule: server/auth.mts sameOrigin() accepts missing Origin).
 */
class AuthApi(
    private val client: OkHttpClient,
    private val prefsStore: PrefsStore,
    private val cookieJar: PersistentCookieJar
) {
    private val json = Json { ignoreUnknownKeys = true }
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private fun base(): String = prefsStore.getBaseUrl()

    suspend fun login(password: String): LoginResult = withContext(Dispatchers.IO) {
        val bodyJson = JSONObject().put("password", password).toString()
        val req = Request.Builder()
            .url("${base()}/api/auth/login")
            .post(bodyJson.toRequestBody(jsonMediaType))
            .build() // Intentionally NO Origin header
        try {
            client.newCall(req).execute().use { res ->
                val raw = res.body?.string().orEmpty()
                val parsed = runCatching { json.decodeFromString<AuthResponse>(raw) }.getOrNull()
                when (res.code) {
                    200 -> if (parsed?.ok == true) LoginResult.Success else LoginResult.Error(parsed?.error ?: "فشل تسجيل الدخول")
                    401 -> LoginResult.Error(parsed?.error ?: "كلمة المرور غير صحيحة")
                    429 -> LoginResult.Error(parsed?.error ?: "محاولات كثيرة — حاول بعد قليل", isRateLimit = true)
                    else -> LoginResult.Error(parsed?.error ?: "خطأ من الخادم (${res.code})")
                }
            }
        } catch (_: SocketTimeoutException) {
            LoginResult.Error("الخادم يستغرق وقتًا للاستيقاظ، حاول مرة أخرى بعد ثوانٍ")
        } catch (e: IOException) {
            LoginResult.Error("تعذر الاتصال بالخادم: ${e.localizedMessage ?: "تأكد من الرابط والإنترنت"}")
        }
    }

    suspend fun checkAuth(): Result<Boolean> = withContext(Dispatchers.IO) {
        val req = Request.Builder()
            .url("${base()}/api/auth/me")
            .get()
            .build()
        try {
            client.newCall(req).execute().use { res ->
                val raw = res.body?.string().orEmpty()
                val parsed = runCatching { json.decodeFromString<AuthResponse>(raw) }.getOrNull()
                if (res.isSuccessful && parsed != null) {
                    Result.success(parsed.authenticated)
                } else {
                    Result.failure(IOException("HTTP ${res.code}"))
                }
            }
        } catch (e: Throwable) {
            Result.failure(e)
        }
    }

    suspend fun logout(): Boolean = withContext(Dispatchers.IO) {
        val req = Request.Builder()
            .url("${base()}/api/auth/logout")
            .post(ByteArray(0).toRequestBody(null))
            .build()
        try {
            client.newCall(req).execute().close()
            cookieJar.clear()
            true
        } catch (_: Throwable) {
            cookieJar.clear()
            false
        }
    }

    /**
     * Uploads raw image bytes directly with Content-Type: image/png|jpeg|webp|gif
     * as required by server/index.mts:400-446 (NOT multipart/form-data).
     */
    suspend fun uploadVipBanner(vipId: String, bytes: ByteArray, mimeType: String): Result<Unit> =
        withContext(Dispatchers.IO) {
            if (bytes.size > 4 * 1024 * 1024) {
                return@withContext Result.failure(IllegalArgumentException("الصورة كبيرة — الحد 4 ميقا"))
            }
            val encodedId = URLEncoder.encode(vipId, "UTF-8")
            val mediaType = mimeType.toMediaType()
            val req = Request.Builder()
                .url("${base()}/api/vip/banner/$encodedId")
                .post(bytes.toRequestBody(mediaType))
                .build()
            try {
                client.newCall(req).execute().use { res ->
                    val raw = res.body?.string().orEmpty()
                    val parsed = runCatching { json.decodeFromString<AuthResponse>(raw) }.getOrNull()
                    if (res.isSuccessful && parsed?.ok == true) {
                        Result.success(Unit)
                    } else {
                        Result.failure(IOException(parsed?.error ?: "تعذر رفع الصورة"))
                    }
                }
            } catch (e: Throwable) {
                Result.failure(e)
            }
        }

    suspend fun deleteVipBanner(vipId: String): Result<Unit> = withContext(Dispatchers.IO) {
        val encodedId = URLEncoder.encode(vipId, "UTF-8")
        val req = Request.Builder()
            .url("${base()}/api/vip/banner/$encodedId")
            .delete()
            .build()
        try {
            client.newCall(req).execute().use { res ->
                if (res.isSuccessful) Result.success(Unit)
                else Result.failure(IOException("تعذر حذف البنر"))
            }
        } catch (e: Throwable) {
            Result.failure(e)
        }
    }

    suspend fun downloadExport(path: String): Result<String> = withContext(Dispatchers.IO) {
        val req = Request.Builder()
            .url("${base()}$path")
            .get()
            .build()
        try {
            client.newCall(req).execute().use { res ->
                val body = res.body?.string().orEmpty()
                if (res.isSuccessful) Result.success(body)
                else Result.failure(IOException("HTTP ${res.code}"))
            }
        } catch (e: Throwable) {
            Result.failure(e)
        }
    }
}
