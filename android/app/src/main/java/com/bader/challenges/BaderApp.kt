package com.bader.challenges

import android.app.Application
import android.content.Context
import coil.ImageLoader
import coil.ImageLoaderFactory
import com.bader.challenges.data.local.AssetBanks
import com.bader.challenges.data.local.PrefsStore
import com.bader.challenges.data.remote.AuthApi
import com.bader.challenges.data.remote.PersistentCookieJar
import com.bader.challenges.data.remote.RealtimeClient
import com.bader.challenges.data.repository.GameRepository
import com.bader.challenges.util.SoundAndHaptics
import okhttp3.OkHttpClient
import java.util.concurrent.TimeUnit

class AppContainer(val appContext: Context) {
    val prefsStore = PrefsStore(appContext)
    val cookieJar = PersistentCookieJar(prefsStore)

    /**
     * Shared OkHttpClient with 70s read/connect timeouts to tolerate Render free-tier cold starts.
     * Intentionally sets NO Origin header.
     */
    val okHttpClient: OkHttpClient = OkHttpClient.Builder()
        .cookieJar(cookieJar)
        .connectTimeout(70, TimeUnit.SECONDS)
        .readTimeout(70, TimeUnit.SECONDS)
        .writeTimeout(70, TimeUnit.SECONDS)
        .pingInterval(20, TimeUnit.SECONDS)
        .build()

    val authApi = AuthApi(okHttpClient, prefsStore, cookieJar)
    val realtimeClient = RealtimeClient(okHttpClient, prefsStore)
    val assetBanks = AssetBanks(appContext)
    val soundAndHaptics = SoundAndHaptics(appContext)
    val repository = GameRepository(
        prefsStore = prefsStore,
        cookieJar = cookieJar,
        authApi = authApi,
        realtimeClient = realtimeClient,
        assetBanks = assetBanks,
        soundAndHaptics = soundAndHaptics
    )
}

class BaderApp : Application(), ImageLoaderFactory {

    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(applicationContext)
    }

    override fun newImageLoader(): ImageLoader {
        return ImageLoader.Builder(this)
            .okHttpClient(container.okHttpClient)
            .crossfade(true)
            .build()
    }
}
