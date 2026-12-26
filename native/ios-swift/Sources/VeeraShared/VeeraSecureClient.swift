import Foundation

public struct VeeraSessionResponse: Decodable, Sendable {
    public let ok: Bool
    public let token: String
    public let expiresAt: Double
}

/// High-security Veera API & WebSocket actor (Swift 6 strict concurrency).
/// - Uses HTTPS/WSS only via URLSession.
/// - Holds signed session tokens strictly in memory (never written to UserDefaults).
public actor VeeraSecureClient {
    private let baseURL: URL
    private let session: URLSession
    private var token: String?
    private var expiresAtMs: Double = 0
    private var webSocketTask: URLSessionWebSocketTask?

    public init(baseURL: URL) {
        self.baseURL = baseURL
        let config = URLSessionConfiguration.ephemeral
        config.tlsMinimumSupportedProtocolVersion = .TLSv12
        config.timeoutIntervalForRequest = 20
        self.session = URLSession(configuration: config)
    }

    private func ensureToken(forceRefresh: Bool = false) async throws -> String {
        let nowMs = Date().timeIntervalSince1970 * 1000
        if !forceRefresh, let token, nowMs < expiresAtMs - 30_000 {
            return token
        }

        var request = URLRequest(url: baseURL.appendingPathComponent("api/auth/session"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("VeeraClient", forHTTPHeaderField: "X-Requested-With")
        request.httpBody = Data("{}".utf8)

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
            throw URLError(.userAuthenticationRequired)
        }
        let decoded = try JSONDecoder().decode(VeeraSessionResponse.self, from: data)
        self.token = decoded.token
        self.expiresAtMs = decoded.expiresAt
        return decoded.token
    }

    public func postAction(_ body: [String: Any]) async throws -> Data {
        try await authorizedPost(path: "api/action", body: body)
    }

    public func triggerSOS(deviceId: String) async throws {
        _ = try await postAction([
            "type": "kids:sos",
            "deviceId": deviceId
        ])
    }

    public func pushLocation(deviceId: String, lat: Double, lng: Double, address: String) async throws {
        _ = try await postAction([
            "type": "location:update",
            "deviceId": deviceId,
            "lat": lat,
            "lng": lng,
            "address": address
        ])
    }

    public func bindDevice(code: String, childName: String, model: String, guardianConsent: Bool) async throws {
        _ = try await postAction([
            "type": "pairing:bind",
            "code": code,
            "childName": childName,
            "deviceModel": model,
            "guardianConsent": guardianConsent
        ])
    }

    public func requestAiBriefing(deviceId: String, question: String? = nil) async throws -> Data {
        var payload: [String: Any] = ["deviceId": deviceId]
        if let question, !question.isEmpty {
            payload["question"] = question
        }
        return try await authorizedPost(path: "api/ai/safety-report", body: payload)
    }

    public func scanMessageRisk(deviceId: String, text: String) async throws -> Data {
        try await authorizedPost(path: "api/ai/analyze-message", body: [
            "deviceId": deviceId,
            "text": text
        ])
    }

    private func authorizedPost(path: String, body: [String: Any]) async throws -> Data {
        let bearer = try await ensureToken()
        var request = URLRequest(url: baseURL.appendingPathComponent(path))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await session.data(for: request)
        if let http = response as? HTTPURLResponse, http.statusCode == 401 {
            let refreshed = try await ensureToken(forceRefresh: true)
            request.setValue("Bearer \(refreshed)", forHTTPHeaderField: "Authorization")
            let (retryData, retryResponse) = try await session.data(for: request)
            guard let retryHttp = retryResponse as? HTTPURLResponse, (200...299).contains(retryHttp.statusCode) else {
                throw URLError(.badServerResponse)
            }
            return retryData
        }
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
            throw URLError(.badServerResponse)
        }
        return data
    }

    public func connectWebSocket(onMessage: @escaping @Sendable (String) -> Void) async throws {
        let bearer = try await ensureToken()
        guard var components = URLComponents(url: baseURL.appendingPathComponent("ws"), resolvingAgainstBaseURL: false) else {
            return
        }
        components.scheme = (components.scheme == "http") ? "ws" : "wss"
        components.queryItems = [URLQueryItem(name: "token", value: bearer)]
        guard let wsURL = components.url else { return }

        webSocketTask?.cancel(with: .goingAway, reason: nil)
        let task = session.webSocketTask(with: wsURL)
        self.webSocketTask = task
        task.resume()

        Task {
            await listenLoop(task: task, onMessage: onMessage)
        }
    }

    private func listenLoop(task: URLSessionWebSocketTask, onMessage: @escaping @Sendable (String) -> Void) async {
        while task.state == .running {
            do {
                let message = try await task.receive()
                if case let .string(text) = message {
                    onMessage(text)
                }
            } catch {
                break
            }
        }
    }

    public func disconnect() {
        webSocketTask?.cancel(with: .normalClosure, reason: nil)
        webSocketTask = nil
        token = nil
        expiresAtMs = 0
    }
}
