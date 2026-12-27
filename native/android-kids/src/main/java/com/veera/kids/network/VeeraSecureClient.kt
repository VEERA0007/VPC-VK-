package com.veera.kids.network

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import okhttp3.ConnectionSpec
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference

/**
 * High-security Veera API & WebSocket client (Kotlin).
 * - Enforces modern TLS 1.2/1.3 only (no cleartext fallback).
 * - Requests short-lived signed session tokens from /api/auth/session.
 * - Keeps session tokens strictly in memory (never written to SharedPreferences or disk).
 */
class VeeraSecureClient(
    private val baseUrl: String
) {
    private val json = Json { ignoreUnknownKeys = true }
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val sessionToken = AtomicReference<String?>(null)
    private val sessionExpiresAt = AtomicLong(0L)
    @Volatile
    private var activeSocket: WebSocket? = null

    private val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectionSpecs(listOf(ConnectionSpec.MODERN_TLS, ConnectionSpec.RESTRICTED_TLS))
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()

    private suspend fun ensureSessionToken(forceRefresh: Boolean = false): String =
        withContext(Dispatchers.IO) {
            val existing = sessionToken.get()
            if (!forceRefresh && existing != null && System.currentTimeMillis() < sessionExpiresAt.get() - 30_000L) {
                return@withContext existing
            }
            val req = Request.Builder()
                .url("${baseUrl.trimEnd('/')}/api/auth/session")
                .addHeader("X-Requested-With", "VeeraClient")
                .post("{}".toRequestBody(jsonMediaType))
                .build()

            httpClient.newCall(req).execute().use { res ->
                if (!res.isSuccessful) {
                    error("Unable to establish Veera session: HTTP ${res.code}")
                }
                val body = res.body?.string().orEmpty()
                val obj = json.parseToJsonElement(body).jsonObject
                val token = obj["token"]?.jsonPrimitive?.contentOrNull
                    ?: error("Session response did not include a token.")
                val exp = obj["expiresAt"]?.jsonPrimitive?.longOrNull
                    ?: (System.currentTimeMillis() + 3_600_000L)
                sessionToken.set(token)
                sessionExpiresAt.set(exp)
                token
            }
        }

    suspend fun postAction(payload: JsonObject): Result<JsonObject> =
        authorizedPost("/api/action", payload)

    suspend fun triggerSos(deviceId: String): Result<JsonObject> =
        postAction(buildJsonObject {
            put("type", "kids:sos")
            put("deviceId", deviceId)
        })

    suspend fun pushLocation(deviceId: String, lat: Double, lng: Double, address: String): Result<JsonObject> =
        postAction(buildJsonObject {
            put("type", "location:update")
            put("deviceId", deviceId)
            put("lat", lat)
            put("lng", lng)
            put("address", address)
        })

    suspend fun bindDevice(code: String, childName: String, model: String, guardianConsent: Boolean): Result<JsonObject> =
        postAction(buildJsonObject {
            put("type", "pairing:bind")
            put("code", code)
            put("childName", childName)
            put("deviceModel", model)
            put("guardianConsent", guardianConsent)
        })

    suspend fun requestAiSafetyBriefing(deviceId: String, question: String? = null): Result<JsonObject> =
        authorizedPost("/api/ai/safety-report", buildJsonObject {
            put("deviceId", deviceId)
            if (!question.isNullOrBlank()) put("question", question)
        })

    suspend fun scanMessageRisk(deviceId: String, text: String): Result<JsonObject> =
        authorizedPost("/api/ai/analyze-message", buildJsonObject {
            put("deviceId", deviceId)
            put("text", text)
        })

    private suspend fun authorizedPost(path: String, payload: JsonObject): Result<JsonObject> =
        withContext(Dispatchers.IO) {
            runCatching {
                val token = ensureSessionToken()
                val req = Request.Builder()
                    .url("${baseUrl.trimEnd('/')}$path")
                    .addHeader("Authorization", "Bearer $token")
                    .post(payload.toString().toRequestBody(jsonMediaType))
                    .build()

                httpClient.newCall(req).execute().use { res ->
                    if (res.code == 401) {
                        val refreshed = ensureSessionToken(forceRefresh = true)
                        val retryReq = req.newBuilder()
                            .header("Authorization", "Bearer $refreshed")
                            .build()
                        httpClient.newCall(retryReq).execute().use { retryRes ->
                            parseJsonResponse(retryRes)
                        }
                    } else {
                        parseJsonResponse(res)
                    }
                }
            }
        }

    private fun parseJsonResponse(res: Response): JsonObject {
        val text = res.body?.string().orEmpty()
        if (!res.isSuccessful) {
            error("Veera request failed (${res.code}): $text")
        }
        return json.parseToJsonElement(text).jsonObject
    }

    suspend fun connectWebSocket(
        onStateJson: (String) -> Unit,
        onStatusChanged: (Boolean) -> Unit
    ) {
        val token = ensureSessionToken()
        val wsBase = baseUrl.trimEnd('/')
            .replaceFirst("https://", "wss://")
            .replaceFirst("http://", "ws://")
        val req = Request.Builder()
            .url("$wsBase/ws?token=$token")
            .build()

        activeSocket?.cancel()
        activeSocket = httpClient.newWebSocket(req, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                onStatusChanged(true)
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                onStateJson(text)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                onStatusChanged(false)
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                onStatusChanged(false)
            }
        })
    }

    fun sendScreenFrame(deviceId: String, jpegBase64DataUrl: String) {
        if (!jpegBase64DataUrl.startsWith("data:image/jpeg;base64,")) return
        if (jpegBase64DataUrl.length > 400_000) return
        val msg = buildJsonObject {
            put("type", "screen:frame")
            put("deviceId", deviceId)
            put("dataUrl", jpegBase64DataUrl)
        }
        activeSocket?.send(msg.toString())
    }

    fun disconnect() {
        activeSocket?.close(1000, "Client closing")
        activeSocket = null
        sessionToken.set(null)
        sessionExpiresAt.set(0L)
    }
}
