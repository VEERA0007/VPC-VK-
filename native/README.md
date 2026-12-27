# Veera — 3 Applications (Personal Full-Clone Suite)

This repository contains **exactly 3 applications** connected to the same encrypted HTTPS/WSS Veera backend with **zero subscriptions required**:

| # | Application | Folder | Login / Connection |
|---|-------------|--------|--------------------|
| 1 | **Veera Parental Control (Windows)** | `native/windows-parental-control/` | Email + Password login → same parental control view |
| 2 | **Veera Parental Control (Android)** | `native/android-parental-control/` | Email + Password login → same parental control view |
| 3 | **Veera Kids (Android)** | `native/android-kids/` | Pairs via 9-digit code + customizable HTTPS server URL |

## Features Implemented in Veera Kids (Sideloaded Personal APK)
- **Visible launcher icon & persistent foreground notifications** (transparent operation; no hidden icon or secret dialer code).
- **Usage Access (`VeeraUsageReporter`)**: Reports daily screen time, per-app usage, newly installed apps, battery level, charging state, and Wi-Fi/5G/LTE network.
- **Accessibility App Blocker (`VeeraAppBlockerService`)**: Enforces Instant Block, blocked apps, and active Downtime schedule windows (hydrated across reboots).
- **Notification Monitoring (`VeeraNotificationService`)**: Syncs non-ongoing notifications with automatic keyword risk flagging and 48-hour server retention pruning.
- **Live GPS & Driving Speed (`VeeraLocationService` + `VeeraBootReceiver`)**: Continuous location + speed reporting, geofence alerts, and automatic restart after reboot.
- **Screen Mirroring (`VeeraScreenMirrorService`)**: Real Android `MediaProjection` foreground service streaming JPEG frames over WSS.
- **Remote Camera & One-Way Audio (`VeeraMediaStreamService`)**: Real `Camera2` (front/rear) + 16kHz mono PCM16 `AudioRecord` foreground service streaming over WSS.
- **Device Admin Protection (`VeeraDeviceAdminReceiver`)**: Optional visible Android Device Admin anti-uninstall toggle.
- **WebRTC Signaling Relay**: Server WSS relay (`webrtc:signal`) ready for peer-to-peer WebRTC media connections.

## How GitHub Builds Work
Pushing this repository to GitHub triggers `.github/workflows/build-apps.yml`, which builds **3 downloadable artifacts**:
1. **`veera-parental-control-windows`** — Windows `.exe` (`dotnet publish`)
2. **`veera-parental-control-android`** — Android Parental Control `.apk` (`com.veera.parental`)
3. **`veera-kids-android`** — Android Veera Kids `.apk` (`com.veera.kids`)

Both **Windows** and **Android Parental Control** share the exact same email & password account and render **Device**, **Location**, **Family**, and **My** with zero subscriptions.
