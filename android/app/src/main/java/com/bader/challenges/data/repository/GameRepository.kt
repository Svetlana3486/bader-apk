package com.bader.challenges.data.repository

import com.bader.challenges.data.local.AssetBanks
import com.bader.challenges.data.local.PrefsStore
import com.bader.challenges.data.model.AppToast
import com.bader.challenges.data.model.BankSlice
import com.bader.challenges.data.model.ConfigSlice
import com.bader.challenges.data.model.ConnectionStatus
import com.bader.challenges.data.model.DeviceSettings
import com.bader.challenges.data.model.GameSlice
import com.bader.challenges.data.model.HistoryEntry
import com.bader.challenges.data.model.LeaderboardState
import com.bader.challenges.data.model.LiveComment
import com.bader.challenges.data.model.LiveEngagement
import com.bader.challenges.data.model.LiveStatus
import com.bader.challenges.data.model.LogLine
import com.bader.challenges.data.model.MiniGamesState
import com.bader.challenges.data.model.MusicCandidate
import com.bader.challenges.data.model.MusicState
import com.bader.challenges.data.model.Player
import com.bader.challenges.data.model.Question
import com.bader.challenges.data.model.SongNotice
import com.bader.challenges.data.model.StageQuestion
import com.bader.challenges.data.model.StageState
import com.bader.challenges.data.model.ToastEventData
import com.bader.challenges.data.model.VipMember
import com.bader.challenges.data.model.WsIncomingEnvelope
import com.bader.challenges.data.model.YouTubeKeyStatus
import com.bader.challenges.data.remote.AuthApi
import com.bader.challenges.data.remote.CommandResult
import com.bader.challenges.data.remote.LoginResult
import com.bader.challenges.data.remote.PersistentCookieJar
import com.bader.challenges.data.remote.RealtimeClient
import com.bader.challenges.util.SoundAndHaptics
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.util.UUID

sealed class AuthState {
    data object Checking : AuthState()
    data object Unauthenticated : AuthState()
    data object Authenticated : AuthState()
}

class GameRepository(
    val prefsStore: PrefsStore,
    val cookieJar: PersistentCookieJar,
    val authApi: AuthApi,
    val realtimeClient: RealtimeClient,
    val assetBanks: AssetBanks,
    val soundAndHaptics: SoundAndHaptics
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val json = Json { ignoreUnknownKeys = true; coerceInputValues = true; encodeDefaults = true }

    private val _authState = MutableStateFlow<AuthState>(AuthState.Checking)
    val authState: StateFlow<AuthState> = _authState.asStateFlow()

    private val _baseUrl = MutableStateFlow(prefsStore.getBaseUrl())
    val baseUrl: StateFlow<String> = _baseUrl.asStateFlow()

    val connectionStatus: StateFlow<ConnectionStatus> = realtimeClient.connectionStatus
    val role: StateFlow<String> = realtimeClient.role

    private val _game = MutableStateFlow(GameSlice())
    val game: StateFlow<GameSlice> = _game.asStateFlow()

    private val _bank = MutableStateFlow(BankSlice())
    val bank: StateFlow<BankSlice> = _bank.asStateFlow()

    private val _config = MutableStateFlow(ConfigSlice())
    val config: StateFlow<ConfigSlice> = _config.asStateFlow()

    private val _stage = MutableStateFlow(StageState())
    val stage: StateFlow<StageState> = _stage.asStateFlow()

    private val _history = MutableStateFlow<List<HistoryEntry>>(emptyList())
    val history: StateFlow<List<HistoryEntry>> = _history.asStateFlow()

    private val _live = MutableStateFlow(LiveStatus())
    val live: StateFlow<LiveStatus> = _live.asStateFlow()

    private val _leaderboard = MutableStateFlow(LeaderboardState())
    val leaderboard: StateFlow<LeaderboardState> = _leaderboard.asStateFlow()

    private val _music = MutableStateFlow(MusicState())
    val music: StateFlow<MusicState> = _music.asStateFlow()

    private val _minigames = MutableStateFlow(MiniGamesState())
    val minigames: StateFlow<MiniGamesState> = _minigames.asStateFlow()

    private val _comments = MutableStateFlow<List<LiveComment>>(emptyList())
    val comments: StateFlow<List<LiveComment>> = _comments.asStateFlow()

    private val _engagements = MutableStateFlow<List<LiveEngagement>>(emptyList())
    val engagements: StateFlow<List<LiveEngagement>> = _engagements.asStateFlow()

    private val _recentJoins = MutableStateFlow<List<Player>>(emptyList())
    val recentJoins: StateFlow<List<Player>> = _recentJoins.asStateFlow()

    private val _logs = MutableStateFlow<List<LogLine>>(emptyList())
    val logs: StateFlow<List<LogLine>> = _logs.asStateFlow()

    private val _songNotice = MutableStateFlow<SongNotice?>(null)
    val songNotice: StateFlow<SongNotice?> = _songNotice.asStateFlow()

    private val _toasts = MutableStateFlow<List<AppToast>>(emptyList())
    val toasts: StateFlow<List<AppToast>> = _toasts.asStateFlow()

    private val _deviceSettings = MutableStateFlow(prefsStore.getDeviceSettings())
    val deviceSettings: StateFlow<DeviceSettings> = _deviceSettings.asStateFlow()

    private var miniGameSyncJob: Job? = null
    private var lastStagePhase: String = "idle"
    private var lastSpinId: String? = null
    private var noticeHideJob: Job? = null

    init {
        soundAndHaptics.settings = _deviceSettings.value
        scope.launch {
            realtimeClient.incomingMessages.collect { envelope ->
                handleEnvelope(envelope)
            }
        }
    }

    fun serverNow(): Long = realtimeClient.serverNow()

    fun pushToast(message: String, isError: Boolean = false) {
        if (message.isBlank()) return
        val id = UUID.randomUUID().toString()
        val toast = AppToast(id = id, message = message, isError = isError)
        _toasts.value = (_toasts.value + toast).takeLast(4)
        scope.launch {
            delay(3600L)
            _toasts.value = _toasts.value.filterNot { it.id == id }
        }
    }

    fun dismissToast(id: String) {
        _toasts.value = _toasts.value.filterNot { it.id == id }
    }

    suspend fun bootstrapSession() {
        _authState.value = AuthState.Checking
        val url = prefsStore.getBaseUrl().toHttpUrlOrNull()
        val hasCookie = cookieJar.hasSessionCookie(url)
        if (!hasCookie) {
            _authState.value = AuthState.Unauthenticated
            return
        }
        val check = authApi.checkAuth()
        if (check.getOrNull() == true) {
            _authState.value = AuthState.Authenticated
            realtimeClient.connect()
        } else if (check.isFailure && cookieJar.hasSessionCookie(url)) {
            // Network timeout / waking up Render free tier: proceed to app and connect WS
            _authState.value = AuthState.Authenticated
            realtimeClient.connect()
        } else {
            cookieJar.clear()
            _authState.value = AuthState.Unauthenticated
        }
    }

    suspend fun login(password: String, serverUrl: String): LoginResult {
        prefsStore.setBaseUrl(serverUrl)
        _baseUrl.value = prefsStore.getBaseUrl()
        val res = authApi.login(password)
        if (res is LoginResult.Success) {
            _authState.value = AuthState.Authenticated
            realtimeClient.connect()
        }
        return res
    }

    fun updateServerUrl(url: String, reconnectIfLoggedIn: Boolean = true) {
        prefsStore.setBaseUrl(url)
        _baseUrl.value = prefsStore.getBaseUrl()
        if (reconnectIfLoggedIn && _authState.value == AuthState.Authenticated) {
            realtimeClient.connect()
        }
    }

    suspend fun logout() {
        realtimeClient.disconnect()
        authApi.logout()
        _authState.value = AuthState.Unauthenticated
    }

    fun updateDeviceSettings(transform: (DeviceSettings) -> DeviceSettings) {
        val next = transform(_deviceSettings.value)
        _deviceSettings.value = next
        soundAndHaptics.settings = next
        prefsStore.saveDeviceSettings(next)
    }

    private fun handleEnvelope(envelope: WsIncomingEnvelope) {
        when (envelope.type) {
            "hello" -> {
                if (envelope.role == "viewer" && _authState.value == AuthState.Authenticated) {
                    scope.launch {
                        val check = authApi.checkAuth()
                        if (check.getOrNull() == false) {
                            cookieJar.clear()
                            realtimeClient.disconnect()
                            _authState.value = AuthState.Unauthenticated
                            pushToast("انتهت صلاحية الجلسة — سجّل الدخول مجددًا", isError = true)
                        }
                    }
                }
            }

            "state" -> {
                val data = envelope.data ?: return
                when (envelope.channel) {
                    "game" -> runCatching { _game.value = json.decodeFromJsonElement(data) }
                    "bank" -> runCatching { _bank.value = json.decodeFromJsonElement(data) }
                    "config" -> runCatching { _config.value = json.decodeFromJsonElement(data) }
                    "stage" -> runCatching {
                        val nextStage: StageState = json.decodeFromJsonElement(data)
                        val prevPhase = lastStagePhase
                        val prevSpin = lastSpinId
                        lastStagePhase = nextStage.phase
                        lastSpinId = nextStage.spin?.id
                        _stage.value = nextStage

                        if (nextStage.phase == "spinning" && nextStage.spin?.id != null && nextStage.spin.id != prevSpin) {
                            soundAndHaptics.spinStart()
                        } else if (prevPhase == "spinning" && nextStage.phase == "winner") {
                            soundAndHaptics.spinEnd()
                        } else if (prevPhase != "question" && nextStage.phase == "question") {
                            soundAndHaptics.reveal()
                        } else if (prevPhase != "result" && nextStage.phase == "result") {
                            if (nextStage.result == "skipped") soundAndHaptics.challenge()
                            else soundAndHaptics.win()
                        }
                    }
                    "history" -> runCatching { _history.value = json.decodeFromJsonElement(data) }
                    "live" -> runCatching { _live.value = json.decodeFromJsonElement(data) }
                    "leaderboard" -> runCatching { _leaderboard.value = json.decodeFromJsonElement(data) }
                    "music" -> runCatching { _music.value = json.decodeFromJsonElement(data) }
                    "minigames" -> runCatching { _minigames.value = json.decodeFromJsonElement(data) }
                }
            }

            "event" -> {
                val data = envelope.data ?: return
                when (envelope.name) {
                    "comment" -> runCatching {
                        val comment = json.decodeFromJsonElement<LiveComment>(data)
                        _comments.value = (listOf(comment) + _comments.value).take(100)
                    }
                    "commentsInit" -> runCatching {
                        val list = json.decodeFromJsonElement<List<LiveComment>>(data)
                        _comments.value = list.take(100)
                    }
                    "engage" -> runCatching {
                        val engage = json.decodeFromJsonElement<LiveEngagement>(data)
                        _engagements.value = (listOf(engage) + _engagements.value).take(100)
                    }
                    "registered" -> runCatching {
                        val player = json.decodeFromJsonElement<Player>(data)
                        _recentJoins.value = (listOf(player) + _recentJoins.value.filterNot { it.id == player.id }).take(10)
                        soundAndHaptics.register()
                    }
                    "log" -> runCatching {
                        val line = json.decodeFromJsonElement<LogLine>(data)
                        _logs.value = (listOf(line) + _logs.value).take(200)
                    }
                    "logsInit" -> runCatching {
                        val list = json.decodeFromJsonElement<List<LogLine>>(data)
                        _logs.value = list.take(200)
                    }
                    "toast" -> runCatching {
                        val ev = json.decodeFromJsonElement<ToastEventData>(data)
                        pushToast(ev.text, isError = ev.tone == "error")
                    }
                    "songQueued" -> runCatching {
                        val obj = data as? JsonObject ?: return@runCatching
                        val trackEl = obj["track"] ?: return@runCatching
                        val track = json.decodeFromJsonElement<com.bader.challenges.data.model.MusicTrack>(trackEl)
                        showSongNotice(
                            SongNotice(
                                id = track.id.ifBlank { UUID.randomUUID().toString() },
                                kind = "queued",
                                uniqueId = track.requestedBy.uniqueId,
                                nickname = track.requestedBy.nickname,
                                avatar = track.requestedBy.avatar,
                                title = track.title
                            )
                        )
                    }
                    "songNotFound" -> runCatching {
                        val obj = data as? JsonObject ?: return@runCatching
                        val reqEl = obj["requester"]
                        val req = if (reqEl != null) json.decodeFromJsonElement<com.bader.challenges.data.model.TrackRequester>(reqEl) else null
                        val query = (obj["query"] as? JsonPrimitive)?.content.orEmpty()
                        showSongNotice(
                            SongNotice(
                                id = UUID.randomUUID().toString(),
                                kind = "not_found",
                                uniqueId = req?.uniqueId.orEmpty(),
                                nickname = req?.nickname.orEmpty(),
                                avatar = req?.avatar,
                                title = query
                            )
                        )
                    }
                    "registrationClosed" -> runCatching {
                        val obj = data as? JsonObject
                        val reason = (obj?.get("reason") as? JsonPrimitive)?.content ?: "انتهى التسجيل"
                        pushToast("تم إغلاق التسجيل: $reason")
                    }
                }
            }
        }
    }

    private fun showSongNotice(notice: SongNotice) {
        _songNotice.value = notice
        noticeHideJob?.cancel()
        noticeHideJob = scope.launch {
            delay(5000L)
            _songNotice.value = null
        }
    }

    suspend fun sendCommand(
        name: String,
        payload: JsonObject = JsonObject(emptyMap()),
        silent: Boolean = false
    ): CommandResult {
        val result = realtimeClient.sendCommand(name, payload)
        if (!result.ok && !silent) {
            soundAndHaptics.error()
            pushToast(result.error ?: "تعذر تنفيذ الأمر", isError = true)
        }
        return result
    }

    // ───── Participants Commands ─────

    suspend fun addPlayers(raw: String, uniqueId: String? = null): CommandResult =
        sendCommand(
            "players.add",
            buildJsonObject {
                put("raw", JsonPrimitive(raw))
                if (!uniqueId.isNullOrBlank()) put("uniqueId", JsonPrimitive(uniqueId))
            }
        )

    suspend fun removePlayer(id: String) =
        sendCommand("players.remove", buildJsonObject { put("id", JsonPrimitive(id)) })

    suspend fun toggleExcludePlayer(id: String) =
        sendCommand("players.toggleExcluded", buildJsonObject { put("id", JsonPrimitive(id)) })

    suspend fun togglePinPlayer(id: String) =
        sendCommand("players.togglePin", buildJsonObject { put("id", JsonPrimitive(id)) })

    suspend fun activateAllPlayers() = sendCommand("players.activateAll")

    suspend fun clearPlayers(keepPinned: Boolean = true) =
        sendCommand("players.clear", buildJsonObject { put("keepPinned", JsonPrimitive(keepPinned)) })

    // ───── Stage / Wheel Commands ─────

    suspend fun spinWheel(speed: Int) =
        sendCommand("stage.spin", buildJsonObject { put("speed", JsonPrimitive(speed.coerceIn(1, 3))) })

    suspend fun respinWheel(speed: Int, winnerId: String? = null) =
        sendCommand(
            "stage.respin",
            buildJsonObject {
                put("speed", JsonPrimitive(speed.coerceIn(1, 3)))
                if (!winnerId.isNullOrBlank()) put("winnerId", JsonPrimitive(winnerId))
            }
        )

    suspend fun newRound() = sendCommand("round.new")

    suspend fun resetGame() = sendCommand("game.reset")

    suspend fun setStagePhase(phase: String, winnerId: String? = null) =
        sendCommand(
            "stage.phase",
            buildJsonObject {
                put("phase", JsonPrimitive(phase))
                if (!winnerId.isNullOrBlank()) put("winnerId", JsonPrimitive(winnerId))
            }
        )

    suspend fun sendStageQuestion(question: Question, pickedCategory: String, isBonus: Boolean = false) =
        sendCommand(
            "stage.question",
            buildJsonObject {
                put(
                    "question",
                    json.encodeToJsonElement(
                        StageQuestion(
                            id = question.id,
                            text = question.text,
                            category = question.category,
                            level = question.level
                        )
                    )
                )
                put("picked", JsonPrimitive(pickedCategory))
                put("isBonus", JsonPrimitive(isBonus))
            }
        )

    suspend fun sendStageResult(result: String) =
        sendCommand("stage.result", buildJsonObject { put("result", JsonPrimitive(result)) })

    suspend fun newStagePenalty() = sendCommand("stage.newPenalty")

    suspend fun excludeStageWinner() = sendCommand("stage.excludeWinner")

    // ───── Question Bank & Categories & Penalties ─────

    suspend fun addBankQuestion(text: String, category: String, level: Int) =
        sendCommand(
            "bank.add",
            buildJsonObject {
                put("text", JsonPrimitive(text))
                put("category", JsonPrimitive(category))
                put("level", JsonPrimitive(level))
            }
        )

    suspend fun updateBankQuestion(id: String, text: String, category: String, level: Int) =
        sendCommand(
            "bank.update",
            buildJsonObject {
                put("id", JsonPrimitive(id))
                put(
                    "patch",
                    buildJsonObject {
                        put("text", JsonPrimitive(text))
                        put("category", JsonPrimitive(category))
                        put("level", JsonPrimitive(level))
                    }
                )
            }
        )

    suspend fun deleteBankQuestion(id: String) =
        sendCommand("bank.delete", buildJsonObject { put("id", JsonPrimitive(id)) })

    suspend fun restoreBankQuestion(id: String) =
        sendCommand("bank.restore", buildJsonObject { put("id", JsonPrimitive(id)) })

    suspend fun resetBank() = sendCommand("bank.reset")

    suspend fun updateCategory(id: String, enabled: Boolean, name: String? = null, description: String? = null, emoji: String? = null) =
        sendCommand(
            "categories.update",
            buildJsonObject {
                put("id", JsonPrimitive(id))
                put(
                    "patch",
                    buildJsonObject {
                        put("enabled", JsonPrimitive(enabled))
                        if (name != null) put("name", JsonPrimitive(name))
                        if (description != null) put("description", JsonPrimitive(description))
                        if (emoji != null) put("emoji", JsonPrimitive(emoji))
                    }
                )
            }
        )

    suspend fun resetCategories() = sendCommand("categories.reset")

    suspend fun updatePenalties(enabled: Boolean? = null, list: List<String>? = null, reset: Boolean = false) =
        sendCommand(
            "penalties.update",
            buildJsonObject {
                if (enabled != null) put("enabled", JsonPrimitive(enabled))
                if (list != null) {
                    put("list", buildJsonArray { list.forEach { add(JsonPrimitive(it)) } })
                }
                if (reset) put("reset", JsonPrimitive(true))
            }
        )

    // ───── Live & Registration ─────

    suspend fun connectLive(url: String, simulate: Boolean) =
        sendCommand(
            "live.connect",
            buildJsonObject {
                put("url", JsonPrimitive(url))
                put("simulate", JsonPrimitive(simulate))
            }
        )

    suspend fun disconnectLive() = sendCommand("live.disconnect")

    suspend fun sendTestComment(nickname: String, uniqueId: String, comment: String) =
        sendCommand(
            "live.testComment",
            buildJsonObject {
                put("nickname", JsonPrimitive(nickname))
                put("uniqueId", JsonPrimitive(uniqueId))
                put("comment", JsonPrimitive(comment))
            }
        )

    suspend fun sendTestEngage(kind: String, nickname: String, uniqueId: String, amount: Int) =
        sendCommand(
            "live.testEngage",
            buildJsonObject {
                put("kind", JsonPrimitive(kind))
                put("nickname", JsonPrimitive(nickname))
                put("uniqueId", JsonPrimitive(uniqueId))
                put("amount", JsonPrimitive(amount))
            }
        )

    suspend fun openRegistration() = sendCommand("registration.open")
    suspend fun closeRegistration() = sendCommand("registration.close")
    suspend fun resetRegistrationSession() = sendCommand("registration.resetSession")

    suspend fun updateRegistration(payload: JsonObject) = sendCommand("registration.update", payload)

    // ───── VIP, Wheel Settings, Branding ─────

    suspend fun saveVip(vip: VipMember): CommandResult =
        sendCommand(
            "vips.save",
            buildJsonObject {
                if (vip.id.isNotBlank()) put("id", JsonPrimitive(vip.id))
                put("uniqueIds", buildJsonArray { vip.uniqueIds.forEach { add(JsonPrimitive(it)) } })
                put("names", buildJsonArray { vip.names.forEach { add(JsonPrimitive(it)) } })
                put("badge", JsonPrimitive(vip.badge))
                put("theme", JsonPrimitive(vip.theme ?: "gold"))
                put("bannerFit", JsonPrimitive(vip.bannerFit))
                put("bannerZoom", JsonPrimitive(vip.bannerZoom))
                put("bannerX", JsonPrimitive(vip.bannerX))
                put("bannerY", JsonPrimitive(vip.bannerY))
                put("bannerDim", JsonPrimitive(vip.bannerDim))
            }
        )

    suspend fun removeVip(id: String) =
        sendCommand("vips.remove", buildJsonObject { put("id", JsonPrimitive(id)) })

    suspend fun updateWheelSettings(removeAfterPick: Boolean, showAvatars: Boolean) =
        sendCommand(
            "wheel.update",
            buildJsonObject {
                put("removeAfterPick", JsonPrimitive(removeAfterPick))
                put("showAvatars", JsonPrimitive(showAvatars))
            }
        )

    suspend fun updateBranding(
        logoScale: Double? = null,
        titleScale: Double? = null,
        wheelScale: Double? = null,
        showLeaderboard: Boolean? = null,
        reset: Boolean = false
    ) = sendCommand(
        "branding.update",
        buildJsonObject {
            if (reset) put("reset", JsonPrimitive(true))
            logoScale?.let { put("logoScale", JsonPrimitive(it)) }
            titleScale?.let { put("titleScale", JsonPrimitive(it)) }
            wheelScale?.let { put("wheelScale", JsonPrimitive(it)) }
            showLeaderboard?.let { put("showLeaderboard", JsonPrimitive(it)) }
        }
    )

    // ───── Leaderboard & Music ─────

    suspend fun resetLeaderboard() = sendCommand("leaderboard.reset")

    suspend fun musicCommand(sub: String, payload: JsonObject = JsonObject(emptyMap())): CommandResult =
        sendCommand("music.$sub", payload)

    suspend fun searchMusic(query: String): Result<List<MusicCandidate>> {
        val res = sendCommand("music.search", buildJsonObject { put("query", JsonPrimitive(query)) })
        if (!res.ok) return Result.failure(IllegalStateException(res.error ?: "فشل البحث"))
        val element = res.result ?: return Result.success(emptyList())
        return runCatching { json.decodeFromJsonElement<List<MusicCandidate>>(element) }
    }

    suspend fun addMusicCandidate(candidate: MusicCandidate, query: String) =
        sendCommand(
            "music.add",
            buildJsonObject {
                put("candidate", json.encodeToJsonElement(candidate))
                put("query", JsonPrimitive(query))
            }
        )

    suspend fun fetchYouTubeKeys(): List<YouTubeKeyStatus> {
        val res = sendCommand("music.keys", silent = true)
        val el = res.result ?: return emptyList()
        return runCatching { json.decodeFromJsonElement<List<YouTubeKeyStatus>>(el) }.getOrElse { emptyList() }
    }

    // ───── Mini-Games ─────

    suspend fun activateMiniGame(id: String?) =
        sendCommand(
            "games.activate",
            buildJsonObject {
                if (id == null) put("id", JsonNull) else put("id", JsonPrimitive(id))
            }
        )

    fun updateMiniGameStateDebounced(id: String, rev: Long, data: JsonElement) {
        miniGameSyncJob?.cancel()
        miniGameSyncJob = scope.launch {
            delay(120L)
            sendCommand(
                "games.update",
                buildJsonObject {
                    put("id", JsonPrimitive(id))
                    put("rev", JsonPrimitive(rev))
                    put("data", data)
                },
                silent = true
            )
        }
    }

    suspend fun resetMiniGame(id: String) =
        sendCommand("games.reset", buildJsonObject { put("id", JsonPrimitive(id)) })

    // ───── Backup / Data ─────

    suspend fun importBackupJson(rawJson: String): CommandResult {
        val doc = runCatching { json.parseToJsonElement(rawJson) as? JsonObject }.getOrNull()
            ?: return CommandResult(ok = false, error = "ملف النسخة الاحتياطية غير صالح")
        return sendCommand("data.import", buildJsonObject { put("doc", doc) })
    }

    suspend fun hardReset() = sendCommand("data.hardReset")

    fun resolvedQuestions(): List<Question> = assetBanks.resolveQuestions(_bank.value)
}
