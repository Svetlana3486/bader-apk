package com.bader.challenges

import com.bader.challenges.data.model.GameSlice
import com.bader.challenges.data.model.StageState
import com.bader.challenges.data.model.WsIncomingEnvelope
import com.bader.challenges.data.model.WsOutgoingCommand
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RealtimeProtocolTest {

    private val json = Json {
        ignoreUnknownKeys = true
        coerceInputValues = true
    }

    @Test
    fun `parse hello envelope computes expected clock offset`() {
        val raw = """{"type":"hello","role":"admin","serverNow":1700000005000,"extraField":123}"""
        val env = json.decodeFromString<WsIncomingEnvelope>(raw)
        assertEquals("hello", env.type)
        assertEquals("admin", env.role)
        assertEquals(1700000005000L, env.serverNow)

        val localNow = 1700000000000L
        val offset = env.serverNow!! - localNow
        assertEquals(5000L, offset)
    }

    @Test
    fun `parse state slice decodes game and stage envelopes`() {
        val rawGame = """
            {
              "type": "state",
              "channel": "game",
              "data": {
                "players": [
                  {"id":"p1","name":"أحمد","active":true,"excluded":false,"number":1,"source":"manual"}
                ],
                "round": 3,
                "selectedThisRound": ["p1"],
                "seenThisRound": ["q1"],
                "stats": {"totalSpins": 7, "answered": 5, "skipped": 2},
                "lastWinnerId": "p1"
              }
            }
        """.trimIndent()
        val envGame = json.decodeFromString<WsIncomingEnvelope>(rawGame)
        assertEquals("state", envGame.type)
        assertEquals("game", envGame.channel)
        assertNotNull(envGame.data)

        val game = json.decodeFromString(GameSlice.serializer(), envGame.data.toString())
        assertEquals(3, game.round)
        assertEquals(1, game.players.size)
        assertEquals("أحمد", game.players.first().name)
        assertEquals(7, game.stats.totalSpins)

        val rawStage = """
            {
              "type": "state",
              "channel": "stage",
              "data": {
                "phase": "question",
                "winnerId": "p1",
                "pickedCategory": "truth",
                "question": {"id": "q1", "text": "سؤال تجريبي", "category": "truth", "level": 2},
                "isBonus": true,
                "rotation": 725.5
              }
            }
        """.trimIndent()
        val envStage = json.decodeFromString<WsIncomingEnvelope>(rawStage)
        val stage = json.decodeFromString(StageState.serializer(), envStage.data.toString())
        assertEquals("question", stage.phase)
        assertEquals("p1", stage.winnerId)
        assertTrue(stage.isBonus)
        assertEquals("سؤال تجريبي", stage.question?.text)
    }

    @Test
    fun `parse ack failure and encode outgoing command`() {
        val ackRaw = """{"type":"ack","id":"cmd-42","ok":false,"error":"لا يوجد مشاركون"}"""
        val ack = json.decodeFromString<WsIncomingEnvelope>(ackRaw)
        assertEquals("ack", ack.type)
        assertEquals("cmd-42", ack.id)
        assertFalse(ack.ok == true)
        assertEquals("لا يوجد مشاركون", ack.error)

        val cmd = WsOutgoingCommand(
            id = "uuid-1",
            name = "stage.spin",
            payload = buildJsonObject { put("speed", JsonPrimitive(2)) }
        )
        val encoded = json.encodeToString(cmd)
        assertTrue(encoded.contains("\"type\":\"cmd\""))
        assertTrue(encoded.contains("\"name\":\"stage.spin\""))
        assertTrue(encoded.contains("\"speed\":2"))
    }
}
