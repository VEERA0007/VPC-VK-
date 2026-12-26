using System.Net.Http.Headers;
using System.Net.WebSockets;
using System.Security.Authentication;
using System.Text;
using System.Text.Json;

namespace VeeraWindows.Services;

/// <summary>
/// High-security Veera API &amp; WebSocket client (C# 14 / .NET 10).
/// - Enforces TLS 1.2/1.3 only via SocketsHttpHandler.
/// - Obtains short-lived signed session tokens from /api/auth/session.
/// - Keeps session tokens strictly in memory (never written to disk or registry).
/// </summary>
public sealed class VeeraSecureClient : IDisposable
{
    private readonly Uri _baseUri;
    private readonly HttpClient _http;
    private ClientWebSocket? _webSocket;
    private string? _sessionToken;
    private long _expiresAtMs;
    private readonly SemaphoreSlim _tokenLock = new(1, 1);

    public VeeraSecureClient(string baseUrl)
    {
        _baseUri = new Uri(baseUrl.TrimEnd('/') + "/");
        var handler = new SocketsHttpHandler
        {
            SslOptions =
            {
                EnabledSslProtocols = SslProtocols.Tls12 | SslProtocols.Tls13
            },
            PooledConnectionLifetime = TimeSpan.FromMinutes(5)
        };
        _http = new HttpClient(handler)
        {
            BaseAddress = _baseUri,
            Timeout = TimeSpan.FromSeconds(25)
        };
    }

    private async Task<string> EnsureSessionTokenAsync(bool forceRefresh = false, CancellationToken ct = default)
    {
        await _tokenLock.WaitAsync(ct);
        try
        {
            var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            if (!forceRefresh && !string.IsNullOrEmpty(_sessionToken) && nowMs < _expiresAtMs - 30_000)
            {
                return _sessionToken;
            }

            using var req = new HttpRequestMessage(HttpMethod.Post, "api/auth/session")
            {
                Content = new StringContent("{}", Encoding.UTF8, "application/json")
            };
            req.Headers.Add("X-Requested-With", "VeeraClient");

            using var res = await _http.SendAsync(req, ct);
            res.EnsureSuccessStatusCode();
            var json = await res.Content.ReadAsStringAsync(ct);
            using var doc = JsonDocument.Parse(json);

            _sessionToken = doc.RootElement.GetProperty("token").GetString()
                ?? throw new InvalidOperationException("Missing session token in response.");
            _expiresAtMs = doc.RootElement.GetProperty("expiresAt").GetInt64();
            return _sessionToken;
        }
        finally
        {
            _tokenLock.Release();
        }
    }

    public Task<string> SetDeviceLockAsync(string deviceId, bool locked, CancellationToken ct = default) =>
        AuthorizedPostAsync("api/action", new { type = "device:toggle_lock", deviceId, locked }, ct);

    public Task<string> PauseDeviceAsync(string deviceId, int minutes, CancellationToken ct = default) =>
        AuthorizedPostAsync("api/action", new { type = "device:pause", deviceId, minutes }, ct);

    public Task<string> RequestAiBriefingAsync(string deviceId, string? question = null, CancellationToken ct = default) =>
        AuthorizedPostAsync("api/ai/safety-report", new { deviceId, question }, ct);

    public Task<string> ScanMessageRiskAsync(string deviceId, string text, CancellationToken ct = default) =>
        AuthorizedPostAsync("api/ai/analyze-message", new { deviceId, text }, ct);

    private async Task<string> AuthorizedPostAsync(string relativePath, object payload, CancellationToken ct)
    {
        var token = await EnsureSessionTokenAsync(false, ct);
        var serialized = JsonSerializer.Serialize(payload);

        using var req = BuildAuthorizedRequest(relativePath, token, serialized);
        using var res = await _http.SendAsync(req, ct);
        if (res.StatusCode == System.Net.HttpStatusCode.Unauthorized)
        {
            token = await EnsureSessionTokenAsync(true, ct);
            using var retryReq = BuildAuthorizedRequest(relativePath, token, serialized);
            using var retryRes = await _http.SendAsync(retryReq, ct);
            retryRes.EnsureSuccessStatusCode();
            return await retryRes.Content.ReadAsStringAsync(ct);
        }

        res.EnsureSuccessStatusCode();
        return await res.Content.ReadAsStringAsync(ct);
    }

    private static HttpRequestMessage BuildAuthorizedRequest(string path, string token, string jsonBody)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, path)
        {
            Content = new StringContent(jsonBody, Encoding.UTF8, "application/json")
        };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return req;
    }

    public async Task ConnectWebSocketAsync(Action<string> onMessage, CancellationToken ct)
    {
        var token = await EnsureSessionTokenAsync(false, ct);
        var wsScheme = _baseUri.Scheme == "http" ? "ws" : "wss";
        var wsUri = new Uri($"{wsScheme}://{_baseUri.Authority}/ws?token={Uri.EscapeDataString(token)}");

        _webSocket?.Dispose();
        _webSocket = new ClientWebSocket();
        await _webSocket.ConnectAsync(wsUri, ct);

        var buffer = new byte[64 * 1024];
        while (_webSocket.State == WebSocketState.Open && !ct.IsCancellationRequested)
        {
            using var ms = new MemoryStream();
            WebSocketReceiveResult result;
            do
            {
                result = await _webSocket.ReceiveAsync(buffer, ct);
                if (result.MessageType == WebSocketMessageType.Close)
                    return;
                ms.Write(buffer, 0, result.Count);
            } while (!result.EndOfMessage);

            if (result.MessageType == WebSocketMessageType.Text)
            {
                onMessage(Encoding.UTF8.GetString(ms.ToArray()));
            }
        }
    }

    public void Dispose()
    {
        _webSocket?.Dispose();
        _http.Dispose();
        _tokenLock.Dispose();
        _sessionToken = null;
    }
}
