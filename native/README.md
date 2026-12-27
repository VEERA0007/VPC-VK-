# Veera — 3 Applications

This repository contains **exactly 3 focused applications** connected to the same live Veera backend:

| # | Application | Folder | Login / Connection |
|---|-------------|--------|--------------------|
| 1 | **Veera Parental Control (Windows)** | `native/windows-parental-control/` | Email + Password login → same parental control view |
| 2 | **Veera Parental Control (Android)** | `native/android-parental-control/` | Email + Password login → same parental control view |
| 3 | **Veera Kids (Android)** | `native/android-kids/` | Pairs via 9-digit code to Parental Control |

## How GitHub Builds Work
Pushing this repository to GitHub triggers `.github/workflows/build-apps.yml`, which builds **3 downloadable app artifacts**:
1. **`veera-parental-control-windows`** — Windows `.exe` (`dotnet publish`)
2. **`veera-parental-control-android`** — Android Parental Control `.apk` (`com.veera.parental`)
3. **`veera-kids-android`** — Android Veera Kids `.apk` (`com.veera.kids`)

Both **Windows** and **Android Parental Control** use the exact same email & password account and render the exact same **Device**, **Location**, **Family**, and **My** screens with zero subscriptions required.
