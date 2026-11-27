package com.bader.challenges.ui.viewmodel

import android.content.ContentResolver
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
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
import com.bader.challenges.data.model.StageState
import com.bader.challenges.data.model.VipMember
import com.bader.challenges.data.model.YouTubeKeyStatus
import com.bader.challenges.data.remote.LoginResult
import com.bader.challenges.data.repository.AuthState
import com.bader.challenges.data.repository.GameRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

class MainViewModel(val repo: GameRepository) : ViewModel() {

    val authState: StateFlow<AuthState> = repo.authState
    val baseUrl: StateFlow<String> = repo.baseUrl
    val connectionStatus: StateFlow<ConnectionStatus> = repo.connectionStatus
    val game: StateFlow<GameSlice> = repo.game
    val bank: StateFlow<BankSlice> = repo.bank
    val config: StateFlow<ConfigSlice> = repo.config
    val stage: StateFlow<StageState> = repo.stage
    val history: StateFlow<List<HistoryEntry>> = repo.history
    val live: StateFlow<LiveStatus> = repo.live
    val leaderboard: StateFlow<LeaderboardState> = repo.leaderboard
    val music: StateFlow<MusicState> = repo.music
    val minigames: StateFlow<MiniGamesState> = repo.minigames
    val comments: StateFlow<List<LiveComment>> = repo.comments
    val engagements: StateFlow<List<LiveEngagement>> = repo.engagements
    val recentJoins: StateFlow<List<Player>> = repo.recentJoins
    val logs: StateFlow<List<LogLine>> = repo.logs
    val songNotice: StateFlow<SongNotice?> = repo.songNotice
    val toasts: StateFlow<List<AppToast>> = repo.toasts
    val deviceSettings: StateFlow<DeviceSettings> = repo.deviceSettings

    private val _loginLoading = MutableStateFlow(false)
    val loginLoading: StateFlow<Boolean> = _loginLoading.asStateFlow()

    private val _loginError = MutableStateFlow<String?>(null)
    val loginError: StateFlow<String?> = _loginError.asStateFlow()

    private val _musicResults = MutableStateFlow<List<MusicCandidate>>(emptyList())
    val musicResults: StateFlow<List<MusicCandidate>> = _musicResults.asStateFlow()

    private val _musicSearching = MutableStateFlow(false)
    val musicSearching: StateFlow<Boolean> = _musicSearching.asStateFlow()

    private val _youtubeKeys = MutableStateFlow<List<YouTubeKeyStatus>>(emptyList())
    val youtubeKeys: StateFlow<List<YouTubeKeyStatus>> = _youtubeKeys.asStateFlow()

    init {
        viewModelScope.launch {
            repo.bootstrapSession()
        }
    }

    fun serverNow(): Long = repo.serverNow()

    fun dismissToast(id: String) = repo.dismissToast(id)

    fun pushToast(message: String, isError: Boolean = false) = repo.pushToast(message, isError)

    fun login(password: String, serverUrl: String) {
        if (password.isBlank()) {
            _loginError.value = "اكتب كلمة المرور أولًا"
            return
        }
        viewModelScope.launch {
            _loginLoading.value = true
            _loginError.value = null
            when (val res = repo.login(password, serverUrl)) {
                is LoginResult.Success -> {
                    _loginError.value = null
                }
                is LoginResult.Error -> {
                    _loginError.value = res.message
                    repo.soundAndHaptics.error()
                }
            }
            _loginLoading.value = false
        }
    }

    fun clearLoginError() {
        _loginError.value = null
    }

    fun updateServerUrl(url: String) {
        repo.updateServerUrl(url)
        repo.pushToast("تم حفظ رابط الخادم")
    }

    fun logout() {
        viewModelScope.launch { repo.logout() }
    }

    // ───── Wheel & Stage ─────

    fun spinWheel() {
        viewModelScope.launch {
            repo.spinWheel(deviceSettings.value.speed)
        }
    }

    fun respinWheel() {
        viewModelScope.launch {
            repo.respinWheel(deviceSettings.value.speed, stage.value.winnerId)
        }
    }

    fun newRound() {
        viewModelScope.launch {
            repo.newRound()
            repo.soundAndHaptics.click()
        }
    }

    fun setSpinSpeed(speed: Int) {
        repo.updateDeviceSettings { it.copy(speed = speed.coerceIn(1, 3)) }
        repo.soundAndHaptics.click()
    }

    fun setStagePhase(phase: String, winnerId: String? = null) {
        viewModelScope.launch { repo.setStagePhase(phase, winnerId) }
    }

    fun selectStageCategory(categoryId: String, isBonus: Boolean = false) {
        viewModelScope.launch {
            val all = repo.resolvedQuestions()
            val seen = game.value.seenThisRound.toSet()
            val q = repo.assetBanks.pickQuestion(all, categoryId, seen)
            if (q == null) {
                repo.pushToast("لا توجد أسئلة في هذا التصنيف", isError = true)
                return@launch
            }
            repo.sendStageQuestion(q, categoryId, isBonus = isBonus)
        }
    }

    fun newStageQuestion() {
        val currentPicked = stage.value.pickedCategory ?: stage.value.question?.category ?: "random"
        selectStageCategory(currentPicked, isBonus = stage.value.isBonus)
    }

    fun bonusStageQuestion() {
        val currentPicked = stage.value.pickedCategory ?: stage.value.question?.category ?: "random"
        selectStageCategory(currentPicked, isBonus = true)
    }

    fun sendStageResult(result: String) {
        viewModelScope.launch { repo.sendStageResult(result) }
    }

    fun newStagePenalty() {
        viewModelScope.launch { repo.newStagePenalty() }
    }

    fun excludeStageWinner() {
        viewModelScope.launch { repo.excludeStageWinner() }
    }

    fun onWheelSegmentTick() {
        repo.soundAndHaptics.tick()
    }

    // ───── Players ─────

    fun addPlayers(raw: String, uniqueId: String? = null, onDone: (Int, Int) -> Unit = { _, _ -> }) {
        viewModelScope.launch {
            val res = repo.addPlayers(raw, uniqueId)
            if (res.ok) {
                repo.soundAndHaptics.success()
                onDone(1, 0)
            }
        }
    }

    fun removePlayer(id: String) {
        viewModelScope.launch { repo.removePlayer(id) }
    }

    fun toggleExcludePlayer(id: String) {
        viewModelScope.launch { repo.toggleExcludePlayer(id) }
    }

    fun togglePinPlayer(id: String) {
        viewModelScope.launch { repo.togglePinPlayer(id) }
    }

    fun activateAllPlayers() {
        viewModelScope.launch {
            repo.activateAllPlayers()
            repo.pushToast("تمت إعادة تفعيل جميع المشاركين")
        }
    }

    fun clearPlayers(keepPinned: Boolean) {
        viewModelScope.launch { repo.clearPlayers(keepPinned) }
    }

    suspend fun downloadExport(path: String): Result<String> = repo.authApi.downloadExport(path)

    // ───── LIVE & Registration ─────

    fun connectLive(url: String, simulate: Boolean) {
        repo.prefsStore.setLiveUrl(url)
        viewModelScope.launch { repo.connectLive(url, simulate) }
    }

    fun disconnectLive() {
        viewModelScope.launch { repo.disconnectLive() }
    }

    fun sendTestComment(nickname: String, uniqueId: String, comment: String) {
        viewModelScope.launch { repo.sendTestComment(nickname, uniqueId, comment) }
    }

    fun sendTestEngage(kind: String, nickname: String, uniqueId: String, amount: Int) {
        viewModelScope.launch { repo.sendTestEngage(kind, nickname, uniqueId, amount) }
    }

    fun openRegistration() {
        viewModelScope.launch { repo.openRegistration() }
    }

    fun closeRegistration() {
        viewModelScope.launch { repo.closeRegistration() }
    }

    fun resetRegistrationSession() {
        viewModelScope.launch {
            repo.resetRegistrationSession()
            repo.pushToast("تم تصفير جلسة التسجيل")
        }
    }

    fun updateRegistration(payload: JsonObject) {
        viewModelScope.launch {
            val res = repo.updateRegistration(payload)
            if (res.ok) repo.pushToast("تم حفظ إعدادات التسجيل")
        }
    }

    // ───── Questions Bank & Penalties ─────

    fun resolvedQuestions(): List<Question> = repo.resolvedQuestions()

    fun addQuestion(text: String, category: String, level: Int) {
        viewModelScope.launch {
            val res = repo.addBankQuestion(text, category, level)
            if (res.ok) repo.pushToast("تمت إضافة السؤال")
        }
    }

    fun updateQuestion(id: String, text: String, category: String, level: Int) {
        viewModelScope.launch {
            val res = repo.updateBankQuestion(id, text, category, level)
            if (res.ok) repo.pushToast("تم تعديل السؤال")
        }
    }

    fun deleteQuestion(id: String) {
        viewModelScope.launch { repo.deleteBankQuestion(id) }
    }

    fun restoreQuestion(id: String) {
        viewModelScope.launch { repo.restoreBankQuestion(id) }
    }

    fun resetBank() {
        viewModelScope.launch {
            repo.resetBank()
            repo.pushToast("تمت استعادة المكتبة الأصلية")
        }
    }

    fun updateCategory(id: String, enabled: Boolean, name: String? = null, description: String? = null, emoji: String? = null) {
        viewModelScope.launch { repo.updateCategory(id, enabled, name, description, emoji) }
    }

    fun resetCategories() {
        viewModelScope.launch { repo.resetCategories() }
    }

    fun updatePenalties(enabled: Boolean? = null, list: List<String>? = null, reset: Boolean = false) {
        viewModelScope.launch { repo.updatePenalties(enabled, list, reset) }
    }

    // ───── Leaderboard & Music ─────

    fun resetLeaderboard() {
        viewModelScope.launch {
            repo.resetLeaderboard()
            repo.pushToast("تم تصفير لوحة المتصدرين")
        }
    }

    fun searchMusic(query: String) {
        viewModelScope.launch {
            _musicSearching.value = true
            val res = repo.searchMusic(query)
            res.onSuccess { _musicResults.value = it }
            _musicSearching.value = false
        }
    }

    fun addMusicCandidate(candidate: MusicCandidate, query: String) {
        viewModelScope.launch {
            val res = repo.addMusicCandidate(candidate, query)
            if (res.ok) repo.pushToast("تمت إضافة الأغنية لقائمة التشغيل")
        }
    }

    fun musicCmd(sub: String, payload: JsonObject = JsonObject(emptyMap())) {
        viewModelScope.launch { repo.musicCommand(sub, payload) }
    }

    fun loadYouTubeKeys() {
        viewModelScope.launch {
            _youtubeKeys.value = repo.fetchYouTubeKeys()
        }
    }

    fun addYouTubeKey(key: String) {
        viewModelScope.launch {
            val res = repo.musicCommand("keyAdd", buildJsonObject { put("key", JsonPrimitive(key)) })
            if (res.ok) {
                repo.pushToast("تم فحص المفاتيح")
                _youtubeKeys.value = repo.fetchYouTubeKeys()
            }
        }
    }

    fun removeYouTubeKey(id: Int) {
        viewModelScope.launch {
            repo.musicCommand("keyRemove", buildJsonObject { put("id", JsonPrimitive(id)) })
            _youtubeKeys.value = repo.fetchYouTubeKeys()
        }
    }

    fun resetYouTubeKeys() {
        viewModelScope.launch {
            repo.musicCommand("keysReset")
            _youtubeKeys.value = repo.fetchYouTubeKeys()
        }
    }

    // ───── VIP & Settings ─────

    fun saveVip(vip: VipMember, onSaved: () -> Unit = {}) {
        viewModelScope.launch {
            val res = repo.saveVip(vip)
            if (res.ok) {
                repo.pushToast("تم حفظ بيانات عضو VIP")
                onSaved()
            }
        }
    }

    fun removeVip(id: String) {
        viewModelScope.launch { repo.removeVip(id) }
    }

    fun uploadVipBanner(vipId: String, uri: Uri, contentResolver: ContentResolver) {
        viewModelScope.launch {
            val mime = contentResolver.getType(uri) ?: "image/png"
            val normalizedMime = when {
                mime.contains("jpeg") || mime.contains("jpg") -> "image/jpeg"
                mime.contains("webp") -> "image/webp"
                mime.contains("gif") -> "image/gif"
                else -> "image/png"
            }
            val bytes = withContext(Dispatchers.IO) {
                contentResolver.openInputStream(uri)?.use { it.readBytes() }
            }
            if (bytes == null) {
                repo.pushToast("تعذر قراءة الصورة", isError = true)
                return@launch
            }
            val res = repo.authApi.uploadVipBanner(vipId, bytes, normalizedMime)
            if (res.isSuccess) {
                repo.pushToast("تم تحديث صورة البنر")
            } else {
                repo.pushToast(res.exceptionOrNull()?.message ?: "تعذر رفع الصورة", isError = true)
            }
        }
    }

    fun deleteVipBanner(vipId: String) {
        viewModelScope.launch {
            val res = repo.authApi.deleteVipBanner(vipId)
            if (res.isSuccess) repo.pushToast("تم حذف البنر")
            else repo.pushToast("تعذر حذف البنر", isError = true)
        }
    }

    fun updateWheelSettings(removeAfterPick: Boolean, showAvatars: Boolean) {
        viewModelScope.launch { repo.updateWheelSettings(removeAfterPick, showAvatars) }
    }

    fun updateBranding(
        logoScale: Double? = null,
        titleScale: Double? = null,
        wheelScale: Double? = null,
        showLeaderboard: Boolean? = null,
        reset: Boolean = false
    ) {
        viewModelScope.launch { repo.updateBranding(logoScale, titleScale, wheelScale, showLeaderboard, reset) }
    }

    fun updateDeviceAudio(muted: Boolean? = null, volume: Float? = null, sfxKey: String? = null, sfxEnabled: Boolean? = null) {
        repo.updateDeviceSettings { current ->
            val nextSfx = if (sfxKey != null && sfxEnabled != null) {
                current.sfx + (sfxKey to sfxEnabled)
            } else current.sfx
            current.copy(
                muted = muted ?: current.muted,
                volume = volume ?: current.volume,
                sfx = nextSfx
            )
        }
    }

    fun previewSfx(key: String) {
        repo.soundAndHaptics.previewEffect(key)
    }

    fun importBackupUri(uri: Uri, contentResolver: ContentResolver) {
        viewModelScope.launch {
            val raw = withContext(Dispatchers.IO) {
                contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
            }
            if (raw.isNullOrBlank()) {
                repo.pushToast("الملف فارغ", isError = true)
                return@launch
            }
            val res = repo.importBackupJson(raw)
            if (res.ok) repo.pushToast("تم استيراد النسخة الاحتياطية بنجاح")
        }
    }

    fun hardReset() {
        viewModelScope.launch {
            repo.hardReset()
            repo.pushToast("تم تصفير جميع البيانات")
        }
    }

    // ───── Mini-Games ─────

    fun activateMiniGame(id: String?) {
        viewModelScope.launch { repo.activateMiniGame(id) }
    }

    fun syncMiniGame(id: String, rev: Long, data: JsonElement) {
        repo.updateMiniGameStateDebounced(id, rev, data)
    }

    fun resetMiniGame(id: String) {
        viewModelScope.launch { repo.resetMiniGame(id) }
    }
}
