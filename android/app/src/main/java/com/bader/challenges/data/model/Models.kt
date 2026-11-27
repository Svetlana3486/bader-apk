package com.bader.challenges.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

@Serializable
data class Player(
    val id: String,
    val name: String,
    val active: Boolean = true,
    val excluded: Boolean = false,
    val createdAt: Long = 0L,
    val number: Int = 1,
    val source: String = "manual",
    val uniqueId: String? = null,
    val avatar: String? = null,
    val pinned: Boolean = false
)

@Serializable
data class GameStats(
    val totalSpins: Int = 0,
    val answered: Int = 0,
    val skipped: Int = 0
)

@Serializable
data class GameSlice(
    val players: List<Player> = emptyList(),
    val round: Int = 1,
    val selectedThisRound: List<String> = emptyList(),
    val seenThisRound: List<String> = emptyList(),
    val stats: GameStats = GameStats(),
    val lastWinnerId: String? = null
)

@Serializable
data class Question(
    val id: String,
    val text: String,
    val category: String,
    val level: Int = 1,
    val source: String = "builtin",
    val edited: Boolean? = null,
    val fresh: Boolean? = null
)

@Serializable
data class QuestionOverride(
    val text: String? = null,
    val category: String? = null,
    val level: Int? = null
)

@Serializable
data class CategoryOverride(
    val enabled: Boolean = true,
    val name: String? = null,
    val description: String? = null,
    val emoji: String? = null
)

@Serializable
data class PenaltySettings(
    val enabled: Boolean = true,
    val list: List<String> = emptyList()
)

@Serializable
data class BankSlice(
    val customQuestions: List<Question> = emptyList(),
    val overrides: Map<String, QuestionOverride> = emptyMap(),
    val hiddenQuestions: List<String> = emptyList(),
    val categories: Map<String, CategoryOverride> = emptyMap(),
    val penalties: PenaltySettings = PenaltySettings()
)

@Serializable
data class WheelSettings(
    val removeAfterPick: Boolean = false,
    val showAvatars: Boolean = true
)

@Serializable
data class BrandingSettings(
    val logoScale: Double = 1.0,
    val titleScale: Double = 1.0,
    val wheelScale: Double = 1.0,
    val showLeaderboard: Boolean = true,
    val bannerFit: Boolean = true,
    val bannerZoom: Double = 100.0,
    val bannerX: Double = 50.0,
    val bannerY: Double = 50.0,
    val bannerDim: Double = 45.0,
    val bannerVersion: Int = 0
)

@Serializable
data class VipMember(
    val id: String,
    val uniqueIds: List<String> = emptyList(),
    val names: List<String> = emptyList(),
    val badge: String = "VIP",
    val theme: String? = "gold",
    val bannerVersion: Int = 0,
    val bannerFit: Boolean = true,
    val bannerZoom: Double = 100.0,
    val bannerX: Double = 50.0,
    val bannerY: Double = 50.0,
    val bannerDim: Double = 45.0
)

@Serializable
data class RegistrationSettings(
    val keyword: String = "1",
    val enabled: Boolean = true,
    val maxParticipants: Int = 0,
    val oncePerSession: Boolean = true,
    val allowReRegisterAfterDelete: Boolean = false,
    val autoClose: Boolean = false,
    val durationMinutes: Int = 0,
    val preventDuplicateNames: Boolean = true,
    val matchMode: String = "word"
)

@Serializable
data class RegistrationState(
    val settings: RegistrationSettings = RegistrationSettings(),
    val open: Boolean = false,
    val sessionStartedAt: Long? = null,
    val closesAt: Long? = null,
    val sessionRegistered: Int = 0,
    val rejected: Int = 0
)

@Serializable
data class ConfigSlice(
    val wheel: WheelSettings = WheelSettings(),
    val branding: BrandingSettings = BrandingSettings(),
    val vips: List<VipMember> = emptyList(),
    val registration: RegistrationState = RegistrationState()
)

@Serializable
data class SpinEntry(
    val id: String,
    val name: String,
    val avatar: String? = null
)

@Serializable
data class SpinPlan(
    val id: String,
    val entries: List<SpinEntry> = emptyList(),
    val targetIndex: Int = 0,
    val targetId: String = "",
    val startRotation: Double = 0.0,
    val endRotation: Double = 0.0,
    val duration: Long = 5500L,
    val startedAt: Long = 0L
)

@Serializable
data class StageQuestion(
    val id: String,
    val text: String,
    val category: String,
    val level: Int = 1
)

@Serializable
data class StageState(
    val phase: String = "idle",
    val spin: SpinPlan? = null,
    val winnerId: String? = null,
    val pickedCategory: String? = null,
    val question: StageQuestion? = null,
    val isBonus: Boolean = false,
    val result: String? = null,
    val penalty: String? = null,
    val rotation: Double = 0.0,
    val updatedAt: Long = 0L
)

@Serializable
data class HistoryEntry(
    val id: String,
    val playerId: String = "",
    val playerName: String,
    val question: String,
    val category: String,
    val level: Int = 1,
    val round: Int = 1,
    val result: String,
    val penalty: String? = null,
    val at: Long = 0L
)

@Serializable
data class LiveStatus(
    val status: String = "idle",
    val provider: String = "",
    val username: String? = null,
    val roomId: String? = null,
    val error: String? = null,
    val connectedAt: Long? = null,
    val commentCount: Int = 0,
    val registeredCount: Int = 0,
    val viewerCount: Int? = null,
    val reconnectAttempt: Int = 0,
    val nextRetryAt: Long? = null,
    val simulated: Boolean = false
)

@Serializable
data class LiveComment(
    val id: String,
    val uniqueId: String,
    val nickname: String,
    val avatar: String? = null,
    val comment: String,
    val matched: Boolean = false,
    val outcome: String? = null,
    val at: Long = 0L
)

@Serializable
data class LiveEngagement(
    val id: String,
    val kind: String,
    val uniqueId: String,
    val nickname: String,
    val avatar: String? = null,
    val amount: Int = 1,
    val at: Long = 0L
)

@Serializable
data class LogLine(
    val id: String,
    val level: String = "info",
    val scope: String = "system",
    val message: String = "",
    val at: Long = 0L
)

@Serializable
data class LeaderboardEntry(
    val uniqueId: String,
    val nickname: String,
    val avatar: String? = null,
    val comments: Int = 0,
    val likes: Int = 0,
    val diamonds: Int = 0,
    val gifts: Int = 0,
    val shares: Int = 0,
    val follows: Int = 0,
    val score: Int = 0,
    val lastSeen: Long = 0L
)

@Serializable
data class LeaderboardState(
    val startedAt: Long = 0L,
    val totalViewers: Int = 0,
    val entries: List<LeaderboardEntry> = emptyList()
)

@Serializable
data class TrackRequester(
    val uniqueId: String = "admin",
    val nickname: String = "المشرف",
    val avatar: String? = null
)

@Serializable
data class MusicTrack(
    val id: String = "",
    val source: String = "youtube",
    val ref: String = "",
    val title: String = "",
    val artist: String = "",
    val thumbnail: String? = null,
    val durationMs: Long = 0L,
    val query: String = "",
    val requestedBy: TrackRequester = TrackRequester(),
    val requestedAt: Long = 0L
)

@Serializable
data class MusicCandidate(
    val source: String = "youtube",
    val ref: String = "",
    val title: String = "",
    val artist: String = "",
    val thumbnail: String? = null,
    val durationMs: Long = 0L
)

@Serializable
data class MusicSettings(
    val enabled: Boolean = true,
    val command: String = "شغل",
    val mode: String = "allowed",
    val allowed: List<String> = emptyList(),
    val maxQueue: Int = 30,
    val perUserLimit: Int = 2,
    val maxMinutes: Int = 10,
    val volume: Int = 75
)

@Serializable
data class YouTubeKeyStatus(
    val id: Int,
    val masked: String,
    val source: String = "panel",
    val status: String = "active",
    val resetAt: Long? = null
)

@Serializable
data class MusicState(
    val settings: MusicSettings = MusicSettings(),
    val provider: String = "itunes",
    val keysActive: Int = 0,
    val keysTotal: Int = 0,
    val current: MusicTrack? = null,
    val startedAt: Long? = null,
    val paused: Boolean = false,
    val pausedAt: Long? = null,
    val queue: List<MusicTrack> = emptyList()
)

@Serializable
data class MiniGameSnapshot(
    val rev: Long = 0L,
    val data: JsonElement? = null,
    val updatedAt: Long = 0L
)

@Serializable
data class MiniGamesState(
    val active: String? = null,
    val games: Map<String, MiniGameSnapshot> = emptyMap()
)

@Serializable
data class DeviceSettings(
    val muted: Boolean = false,
    val volume: Float = 0.7f,
    val speed: Int = 2,
    val sfx: Map<String, Boolean> = mapOf(
        "register" to true,
        "spin" to true,
        "stop" to true,
        "select" to true,
        "question" to true,
        "win" to true,
        "challenge" to true
    )
)

@Serializable
data class AuthResponse(
    val ok: Boolean = false,
    val authenticated: Boolean = false,
    val error: String? = null
)

@Serializable
data class WsOutgoingPing(
    val type: String = "ping"
)

@Serializable
data class WsOutgoingCommand(
    val type: String = "cmd",
    val id: String,
    val name: String,
    val payload: JsonObject = JsonObject(emptyMap())
)

@Serializable
data class WsIncomingEnvelope(
    val type: String,
    val role: String? = null,
    val serverNow: Long? = null,
    val channel: String? = null,
    val data: JsonElement? = null,
    val id: String? = null,
    val ok: Boolean? = null,
    val result: JsonElement? = null,
    val error: String? = null,
    val name: String? = null
)

@Serializable
data class SongNotice(
    val id: String,
    val kind: String,
    val uniqueId: String = "",
    val nickname: String = "",
    val avatar: String? = null,
    val title: String = ""
)

@Serializable
data class ToastEventData(
    val text: String,
    val tone: String = "info"
)

data class AppToast(
    val id: String,
    val message: String,
    val isError: Boolean = false
)

enum class ConnectionStatus {
    DISCONNECTED,
    CONNECTING,
    WAKING_SERVER,
    RECONNECTING,
    CONNECTED
}

data class AddPlayersResult(
    val added: Int = 0,
    val duplicates: Int = 0
)

// Asset Bank DTOs
@Serializable
data class QuizItem(
    val q: String,
    val options: List<String>,
    val answer: Int,
    val cat: String = "mixed"
)

@Serializable
data class QuizCategoryMeta(
    val id: String,
    val name: String,
    val emoji: String
)

@Serializable
data class QuizBankBundle(
    val categories: List<QuizCategoryMeta>,
    val bank: Map<String, List<QuizItem>>,
    val mixed: List<QuizItem>
)

@Serializable
data class IslamicBankBundle(
    val categories: List<QuizCategoryMeta>,
    val bank: Map<String, List<QuizItem>>
)

@Serializable
data class NameCategoryItem(
    val name: String,
    val emoji: String
)

@Serializable
data class NamePresetItem(
    val category: String,
    val emoji: String,
    val letter: String
)

@Serializable
data class NameWordItem(
    val word: String,
    val category: String
)

@Serializable
data class NameGameBundle(
    val categories: List<NameCategoryItem>,
    val letters: List<String>,
    val easyLetters: List<String>,
    val presets: List<NamePresetItem>,
    val words: List<NameWordItem>,
    val wordCategories: List<String>
)

@Serializable
data class TrueFalseItem(
    val text: String,
    val answer: Boolean,
    val note: String? = null
)

@Serializable
data class ProverbItem(
    val start: String,
    val end: String,
    val mid: String? = null,
    val alts: List<String> = emptyList()
)

@Serializable
data class AnswerItem(
    val prompt: String,
    val answers: List<String>
)

@Serializable
data class ContentGamesBundle(
    val typerWords: List<String> = emptyList(),
    val trueFalse: List<TrueFalseItem> = emptyList(),
    val versusPresets: List<List<String>> = emptyList(),
    val letters: List<String> = emptyList(),
    val letterCategories: List<String> = emptyList(),
    val proverbs: List<ProverbItem> = emptyList(),
    val poems: List<ProverbItem> = emptyList(),
    val flags: List<AnswerItem> = emptyList(),
    val capitals: List<AnswerItem> = emptyList(),
    val emojiPuzzles: List<AnswerItem> = emptyList(),
    val scrambleWords: List<String> = emptyList(),
    val neverHaveI: List<String> = emptyList()
)
