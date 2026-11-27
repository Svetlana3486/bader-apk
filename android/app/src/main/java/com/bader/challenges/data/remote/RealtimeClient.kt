package com.bader.challenges.data.remote

import com.bader.challenges.data.local.PrefsStore
import com.bader.challenges.data.model.ConnectionStatus
import com.bader.challenges.data.model.WsIncomingEnvelope
import com.bader.challenges.data.model.WsOutgoingCommand
import com.bader.challenges.data.model.WsOutgoingPing
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.min

data class CommandResult(
    val ok: Boolean,
    val result: JsonElement? = null,
    val error: String? = null
)

/**
 * WebSocket realtime client for ws/wss://{host}/ws.
 * - Uses shared OkHttpClient + PersistentCookieJar, NO Origin header
 * - Computes clockOffset = serverNow - System.currentTimeMillis()
 * - Ping every 15s, reconnect with exponential backoff (1s..15s)
 * - Detects Render free tier cold-start (> 4s connecting) and emits WAKING_SERVER status
 * - Matches cmd -> ack by UUID with 10s timeout
 */
class RealtimeClient(
    private val okHttpClient: OkHttpClient,
    private val prefsStore: PrefsStore,
    private val json: Json = Json { ignoreUnknownKeys = true; coerceInputValues = true }
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val _connectionStatus = MutableStateFlow(ConnectionStatus.DISCONNECTED)
    val connectionStatus: StateFlow<ConnectionStatus> = _connectionStatus.asStateFlow()

    private val _role = MutableStateFlow("viewer")
    val role: StateFlow<String> = _role.asStateFlow()

    private val _incomingMessages = MutableSharedFlow<WsIncomingEnvelope>(extraBufferCapacity = 256)
    val incomingMessages: SharedFlow<WsIncomingEnvelope> = _incomingMessages.asSharedFlow()

    private val clockOffsetMs = AtomicLong(0L)
    private var webSocket: WebSocket? = null
    private var shouldRun = false
    private var attempt = 0
    private var reconnectJob: Job? = null
    private var pingJob: Job? = null
    private var coldStartJob: Job? = null
    private var lastMessageAt = 0L

    private val pendingCommands = ConcurrentHashMap<String, CompletableDeferred<CommandResult>>()

    fun serverNow(): Long = System.currentTimeMillis() + clockOffsetMs.get()

    fun clockOffset(): Long = clockOffsetMs.get()

    @Synchronized
    fun connect() {
        shouldRun = true
        attempt = 0
        reconnectJob?.cancel()
        openSocket(isInitial = true)
    }

    @Synchronized
    fun disconnect() {
        shouldRun = false
        reconnectJob?.cancel()
        pingJob?.cancel()
        coldStartJob?.cancel()
        webSocket?.close(1000, "logout")
        webSocket = null
        failAllPending("تم قطع الاتصال بالخادم")
        _connectionStatus.value = ConnectionStatus.DISCONNECTED
    }

    private fun buildWsUrl(): String {
        val base = prefsStore.getBaseUrl()
        val wsBase = when {
            base.startsWith("https://") -> "wss://" + base.removePrefix("https://")
            base.startsWith("http://") -> "ws://" + base.removePrefix("http://")
            else -> "wss://$base"
        }
        return "${wsBase.trimEnd('/')}/ws"
    }

    private fun openSocket(isInitial: Boolean) {
        if (!shouldRun) return
        webSocket?.cancel()
        pingJob?.cancel()
        coldStartJob?.cancel()

        _connectionStatus.value = if (isInitial) ConnectionStatus.CONNECTING else ConnectionStatus.RECONNECTING
        coldStartJob = scope.launch {
            delay(3500L)
            if (shouldRun && _connectionStatus.value != ConnectionStatus.CONNECTED) {
                _connectionStatus.value = ConnectionStatus.WAKING_SERVER
            }
        }

        val request = Request.Builder()
            .url(buildWsUrl())
            .build() // NO Origin header

        webSocket = okHttpClient.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                if (webSocket !== this@RealtimeClient.webSocket) return
                coldStartJob?.cancel()
                attempt = 0
                lastMessageAt = System.currentTimeMillis()
                _connectionStatus.value = ConnectionStatus.CONNECTED
                startPingLoop(webSocket)
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                lastMessageAt = System.currentTimeMillis()
                val envelope = runCatching {
                    json.decodeFromString<WsIncomingEnvelope>(text)
                }.getOrNull() ?: return

                handleEnvelope(envelope)
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(code, reason)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                if (webSocket !== this@RealtimeClient.webSocket) return
                onSocketLost()
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                if (webSocket !== this@RealtimeClient.webSocket) return
                onSocketLost()
            }
        })
    }

    private fun handleEnvelope(envelope: WsIncomingEnvelope) {
        when (envelope.type) {
            "hello" -> {
                envelope.serverNow?.let { clockOffsetMs.set(it - System.currentTimeMillis()) }
                envelope.role?.let { _role.value = it }
            }
            "pong" -> {
                envelope.serverNow?.let { clockOffsetMs.set(it - System.currentTimeMillis()) }
            }
            "ack" -> {
                val id = envelope.id
                if (id != null) {
                    pendingCommands.remove(id)?.complete(
                        CommandResult(
                            ok = envelope.ok == true,
                            result = envelope.result,
                            error = envelope.error
                        )
                    )
                }
            }
        }
        _incomingMessages.tryEmit(envelope)
    }

    private fun startPingLoop(socket: WebSocket) {
        pingJob?.cancel()
        pingJob = scope.launch {
            val pingPayload = json.encodeToString(WsOutgoingPing())
            while (isActive && shouldRun && socket === webSocket) {
                delay(15_000L)
                if (!shouldRun || socket !== webSocket) break
                val staleMs = System.currentTimeMillis() - lastMessageAt
                if (staleMs > 45_000L) {
                    socket.cancel()
                    break
                }
                socket.send(pingPayload)
            }
        }
    }

    private fun onSocketLost() {
        pingJob?.cancel()
        coldStartJob?.cancel()
        failAllPending("انقطع الاتصال بالخادم")
        if (!shouldRun) {
            _connectionStatus.value = ConnectionStatus.DISCONNECTED
            return
        }
        _connectionStatus.value = ConnectionStatus.RECONNECTING
        reconnectJob?.cancel()
        reconnectJob = scope.launch {
            val backoffSec = min(15, 1 shl min(attempt, 4))
            attempt += 1
            delay(backoffSec * 1000L)
            if (shouldRun) openSocket(isInitial = false)
        }
    }

    private fun failAllPending(reason: String) {
        val iterator = pendingCommands.entries.iterator()
        while (iterator.hasNext()) {
            val entry = iterator.next()
            entry.value.complete(CommandResult(ok = false, error = reason))
            iterator.remove()
        }
    }

    suspend fun sendCommand(
        name: String,
        payload: JsonObject = JsonObject(emptyMap()),
        timeoutMs: Long = 10_000L
    ): CommandResult {
        val socket = webSocket
        if (socket == null || _connectionStatus.value != ConnectionStatus.CONNECTED) {
            return CommandResult(ok = false, error = "غير متصل بالخادم")
        }
        val id = UUID.randomUUID().toString()
        val deferred = CompletableDeferred<CommandResult>()
        pendingCommands[id] = deferred

        val frame = json.encodeToString(WsOutgoingCommand(id = id, name = name, payload = payload))
        val sent = socket.send(frame)
        if (!sent) {
            pendingCommands.remove(id)
            return CommandResult(ok = false, error = "تعذر إرسال الأمر")
        }

        val result = withTimeoutOrNull(timeoutMs) { deferred.await() }
        if (result == null) {
            pendingCommands.remove(id)
            return CommandResult(ok = false, error = "انتهت مهلة الاستجابة من الخادم")
        }
        return result
    }

    /** Expose envelope parser for unit testing */
    fun parseEnvelope(raw: String): WsIncomingEnvelope? =
        runCatching { json.decodeFromString<WsIncomingEnvelope>(raw) }.getOrNull()
}
