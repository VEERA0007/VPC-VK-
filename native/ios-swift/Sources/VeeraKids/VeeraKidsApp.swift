import SwiftUI

@main
struct VeeraKidsApp: App {
    private let serverURL = URL(
        string: "https://ais-pre-hakhm5zprt2a57ceyg7gzl-994341374433.asia-east1.run.app"
    )!

    var body: some Scene {
        WindowGroup {
            VeeraKidsView(serverURL: serverURL)
        }
    }
}
