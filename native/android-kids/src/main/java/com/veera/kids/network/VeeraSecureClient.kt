package com.veera.kids.network

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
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

data class SyncedDevicePolicy(
    val deviceId: String,
    val isLocked: Boolean,
    val blockedPackages: Set<String>,
    val alwaysAllowedPackages: Set<String>,
    val blockedDomains: Set<String>,
    val schedulesJson: String,
    val screenMirrorActive: Boolean,
    val cameraActive: Boolean,
    val cameraFacing: String,
    val audioActive: Boolean,
    val parentName: String? = null
)

/**
 * High-security Veera API & WebSocket client (Kotlin).
 * - Enforces modern TLS 1.2/1.3 only (no cleartext fallback).
 * - Requests short-lived signed session tokens from /api/auth/session.
 * - Keeps session tokens strictly in memory (never written to SharedPreferences or disk).
 */
class VeeraSecureClient(
    @Volatile private var baseUrl: String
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

    fun updateBaseUrl(newUrl: String) {
        val cleaned = newUrl.trim().trimEnd('/')
        if (cleaned.startsWith("https://") && cleaned != baseUrl) {
            baseUrl = cleaned
            disconnect()
        }
    }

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

    suspend fun pushLocation(
        deviceId: String,
        lat: Double,
        lng: Double,
        address: String,
        speedKmh: Double = 0.0
    ): Result<JsonObject> =
        postAction(buildJsonObject {
            put("type", "location:update")
            put("deviceId", deviceId)
            put("lat", lat)
            put("lng", lng)
            put("address", address)
            put("speedKmh", speedKmh)
        })

    suspend fun pushTelemetry(
        deviceId: String,
        battery: Int,
        charging: Boolean,
        network: String,
        model: String,
        osVersion: String,
        totalUsedMinutesToday: Int,
        appUsage: JsonArray
    ): Result<JsonObject> =
        postAction(buildJsonObject {
            put("type", "device:telemetry")
            put("deviceId", deviceId)
            put("battery", battery)
            put("charging", charging)
            put("network", network)
            put("model", model)
            put("osVersion", osVersion)
            put("totalUsedMinutesToday", totalUsedMinutesToday)
            put("appUsage", appUsage)
        })

    suspend fun pushNotification(
        deviceId: String,
        appName: String,
        packageName: String,
        sender: String,
        preview: String
    ): Result<JsonObject> =
        postAction(buildJsonObject {
            put("type", "notification:ingest")
            put("deviceId", deviceId)
            put("appName", appName)
            put("packageName", packageName)
            put("sender", sender)
            put("preview", preview)
        })

    suspend fun pushCallSmsLog(
        deviceId: String,
        kind: String,
        direction: String,
        contact: String,
        summary: String
    ): Result<JsonObject> =
        postAction(buildJsonObject {
            put("type", "call_sms:ingest")
            put("deviceId", deviceId)
            put("kind", kind)
            put("direction", direction)
            put("contact", contact)
            put("summary", summary)
        })

    suspend fun pushBrowsingEntry(
        deviceId: String,
        domain: String,
        title: String,
        blocked: Boolean = false
    ): Result<JsonObject> =
        postAction(buildJsonObject {
            put("type", "browsing:ingest")
            put("deviceId", deviceId)
            put("domain", domain)
            put("title", title)
            put("blocked", blocked)
        })

    suspend fun bindDevice(
        code: String,
        childName: String,
        model: String,
        guardianConsent: Boolean,
        age: Int = 9
    ): Result<JsonObject> =
        postAction(buildJsonObject {
            put("type", "pairing:bind")
            put("code", code)
            put("childName", childName)
            put("deviceModel", model)
            put("guardianConsent", guardianConsent)
            put("age", age.coerceIn(4, 17))
        })

    suspend fun updatePermission(
        deviceId: String,
        permissionKey: String,
        enabled: Boolean
    ): Result<JsonObject> =
        postAction(buildJsonObject {
            put("type", "permissions:update")
            put("deviceId", deviceId)
            put("permission", permissionKey)
            put("enabled", enabled)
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

    fun parsePolicyForDevice(wsText: String, targetDeviceId: String): SyncedDevicePolicy? {
        return runCatching {
            val root = json.parseToJsonElement(wsText).jsonObject
            if (root["type"]?.jsonPrimitive?.contentOrNull != "state:sync") return null
            val payload = root["payload"]?.jsonObject ?: return null
            val parentName = payload["parentName"]?.jsonPrimitive?.contentOrNull
                ?.takeIf { it.isNotBlank() }
            val devices = payload["devices"]?.jsonArray ?: return null
            val matched = devices.firstOrNull {
                it.jsonObject["id"]?.jsonPrimitive?.contentOrNull == targetDeviceId
            }?.jsonObject ?: devices.firstOrNull()?.jsonObject ?: return null

            val deviceId = matched["id"]?.jsonPrimitive?.contentOrNull ?: targetDeviceId
            val isLocked = matched["isLocked"]?.jsonPrimitive?.booleanOrNull ?: false
            val blocked = mutableSetOf<String>()
            val alwaysAllowed = mutableSetOf<String>()
            val blockedDomains = mutableSetOf<String>()

            matched["apps"]?.jsonArray?.forEach { appEl ->
                val appObj = appEl.jsonObject
                val pkg = appObj["packageName"]?.jsonPrimitive?.contentOrNull.orEmpty()
                if (pkg.isBlank()) return@forEach
                if (appObj["blocked"]?.jsonPrimitive?.booleanOrNull == true) {
                    blocked.add(pkg)
                }
                if (appObj["alwaysAllowed"]?.jsonPrimitive?.booleanOrNull == true) {
                    alwaysAllowed.add(pkg)
                }
            }

            matched["blockedDomains"]?.jsonArray?.forEach { domEl ->
                val d = domEl.jsonPrimitive.contentOrNull?.trim().orEmpty()
                if (d.isNotEmpty()) blockedDomains.add(d)
            }

            val schedulesJson = matched["schedules"]?.jsonArray?.toString() ?: "[]"
            val monitoring = matched["monitoring"]?.jsonObject
            val screenMirrorActive = monitoring?.get("screenMirrorActive")?.jsonPrimitive?.booleanOrNull ?: false
            val cameraActive = monitoring?.get("cameraActive")?.jsonPrimitive?.booleanOrNull ?: false
            val cameraFacing = monitoring?.get("cameraFacing")?.jsonPrimitive?.contentOrNull ?: "rear"
            val audioActive = monitoring?.get("audioActive")?.jsonPrimitive?.booleanOrNull ?: false

            SyncedDevicePolicy(
                deviceId = deviceId,
                isLocked = isLocked,
                blockedPackages = blocked,
                alwaysAllowedPackages = alwaysAllowed,
                blockedDomains = blockedDomains,
                schedulesJson = schedulesJson,
                screenMirrorActive = screenMirrorActive,
                cameraActive = cameraActive,
                cameraFacing = cameraFacing,
                audioActive = audioActive,
                parentName = parentName
            )
        }.getOrNull()
    }

    fun isRingPulseForDevice(wsText: String, targetDeviceId: String): Boolean {
        return runCatching {
            val root = json.parseToJsonElement(wsText).jsonObject
            if (root["type"]?.jsonPrimitive?.contentOrNull != "ring:pulse") return false
            val payloadId = root["payload"]?.jsonObject?.get("deviceId")?.jsonPrimitive?.contentOrNull
            payloadId == null || payloadId == targetDeviceId
        }.getOrDefault(false)
    }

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
        onMessage: (String) -> Unit,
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
                onMessage(text)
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

    fun sendCameraFrame(deviceId: String, jpegBase64DataUrl: String) {
        if (!jpegBase64DataUrl.startsWith("data:image/jpeg;base64,")) return
        if (jpegBase64DataUrl.length > 400_000) return
        val msg = buildJsonObject {
            put("type", "camera:frame")
            put("deviceId", deviceId)
            put("dataUrl", jpegBase64DataUrl)
        }
        activeSocket?.send(msg.toString())
    }

    fun sendAudioChunk(deviceId: String, pcmBase64: String, sampleRate: Int = 16000) {
        if (pcmBase64.isEmpty() || pcmBase64.length > 120_000) return
        val msg = buildJsonObject {
            put("type", "audio:chunk")
            put("deviceId", deviceId)
            put("sampleRate", sampleRate)
            put("pcmBase64", pcmBase64)
        }
        activeSocket?.send(msg.toString())
    }

    fun sendWebRtcSignal(deviceId: String, signalType: String, data: JsonObject) {
        if (signalType !in setOf("offer", "answer", "ice")) return
        val msg = buildJsonObject {
            put("type", "webrtc:signal")
            put("deviceId", deviceId)
            put("signalType", signalType)
            put("data", data)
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
