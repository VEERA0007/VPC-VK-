import Foundation
#if canImport(FamilyControls) && canImport(ManagedSettings)
import FamilyControls
import ManagedSettings
#endif

/// Enforces native iOS Screen Time & App Blocking using Apple's FamilyControls
/// and ManagedSettings frameworks (requires Family Controls entitlement in Xcode).
@MainActor
public final class ScreenTimeShieldManager: ObservableObject {
    @Published public private(set) var isAuthorized: Bool = false
    @Published public private(set) var isShieldActive: Bool = false

    #if canImport(ManagedSettings)
    private let store = ManagedSettingsStore()
    #endif

    public init() {}

    public func requestGuardianAuthorization() async throws {
        #if canImport(FamilyControls)
        try await AuthorizationCenter.shared.requestAuthorization(for: .child)
        self.isAuthorized = true
        #endif
    }

    public func setAllAppsShielded(_ locked: Bool) {
        self.isShieldActive = locked
        #if canImport(ManagedSettings)
        store.shield.applicationCategories = locked
            ? .all()
            : nil
        #endif
    }

    public func clearAllRestrictions() {
        self.isShieldActive = false
        #if canImport(ManagedSettings)
        store.clearAllSettings()
        #endif
    }
}
