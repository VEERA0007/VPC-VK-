# Veera Native Applications

These native companion projects connect directly to your deployed **Veera** backend over TLS 1.2/1.3 using short-lived signed session tokens held strictly in memory (never written to disk), origin verification, and server-side Gemini AI endpoints.

> **Important:** Native Android APKs, iOS IPAs, and Windows EXEs cannot be compiled inside this browser preview environment. Open each folder in its platform IDE below to build and sign installers.

## 1. Android — Kotlin + Jetpack Compose + Material 3 Expressive
- **Folder:** `native/android-kotlin/`
- **IDE:** Android Studio (latest stable)
- **What’s included:**
  - `VeeraSecureClient.kt` — TLS-only OkHttp client + authenticated WebSocket (`/ws?token=...`) + AI endpoints
  - `VeeraAppBlockerService.kt` — `AccessibilityService` enforcing blocked packages & device lock
  - `VeeraLocationService.kt` — Foreground GPS service with visible guardian-consent notification
  - `VeeraKidsScreen.kt` & `MainActivity.kt` — Jetpack Compose / Material 3 UI with 9-digit pairing, guardian consent, SOS, and AI check-in
- **Configure:** Update `VEERA_SERVER_URL` in `build.gradle.kts` if you deploy to a custom HTTPS domain.

## 2. iOS — Swift 6 + SwiftUI + Liquid Glass
- **Folder:** `native/ios-swift/`
- **IDE:** Xcode (macOS, iOS 26 SDK+)
- **What’s included:**
  - `VeeraSecureClient.swift` — Swift 6 `actor` networking client using ephemeral `URLSession` (TLS 1.2+) + `URLSessionWebSocketTask`
  - `ScreenTimeShieldManager.swift` — `FamilyControls` / `ManagedSettings` shield enforcement
  - `LocationTrackingManager.swift` — `CoreLocation` authorized GPS updates
  - `VeeraKidsView.swift` & `VeeraKidsApp.swift` — SwiftUI UI with Liquid Glass floating controls over solid content surfaces
- **Configure:** Enable the **Family Controls** capability/entitlement in Xcode Signing & Capabilities, and update `serverURL` in `VeeraKidsApp.swift` if needed.

## 3. Windows — C# 14 (.NET 10) + WinUI 3 + Fluent 2
- **Folder:** `native/windows-csharp/`
- **IDE:** Visual Studio 2022/2026 with **.NET Desktop & Windows App SDK** workload
- **What’s included:**
  - `VeeraSecureClient.cs` — TLS 1.2/1.3 `HttpClient` + `ClientWebSocket` with in-memory session tokens
  - `WindowsAppGuardService.cs` — Desktop executable guard honoring an allow-safe system process list
  - `MainWindow.xaml` & `MainWindow.xaml.cs` — Fluent 2 Mica backdrop control window with remote lock/pause/unlock, AI Safety Briefing, and AI Message/Link Risk Scanner
- **Configure:** Update `VeeraServerUrl` in `MainWindow.xaml.cs` if deploying to a custom domain.
