import Foundation
import CoreLocation
import VeeraShared

/// Streams authorized GPS updates from the child's iPhone to Veera Parental Control.
@MainActor
public final class LocationTrackingManager: NSObject, ObservableObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private let client: VeeraSecureClient
    private let deviceId: String

    @Published public private(set) var lastCoordinate: CLLocationCoordinate2D?

    public init(client: VeeraSecureClient, deviceId: String) {
        self.client = client
        self.deviceId = deviceId
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
        manager.allowsBackgroundLocationUpdates = true
        manager.showsBackgroundLocationIndicator = true
    }

    public func requestAndStart() {
        manager.requestWhenInUseAuthorization()
        manager.startUpdatingLocation()
    }

    nonisolated public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let latest = locations.last else { return }
        let coord = latest.coordinate
        Task { @MainActor in
            self.lastCoordinate = coord
            try? await self.client.pushLocation(
                deviceId: self.deviceId,
                lat: coord.latitude,
                lng: coord.longitude,
                address: String(format: "iOS GPS (%.4f, %.4f)", coord.latitude, coord.longitude)
            )
        }
    }
}
