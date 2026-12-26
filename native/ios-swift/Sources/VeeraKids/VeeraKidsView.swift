import SwiftUI
import VeeraShared

/// Veera Kids companion UI following Apple iOS 26 Liquid Glass guidelines:
/// - Floating Liquid Glass exclusively on navigation & transient controls.
/// - Clean solid surfaces behind scrollable form/content cards for high legibility.
public struct VeeraKidsView: View {
    private let client: VeeraSecureClient
    @StateObject private var shieldManager = ScreenTimeShieldManager()

    @State private var childName: String = "Arav"
    @State private var pairingCode: String = ""
    @State private var guardianConsent: Bool = false
    @State private var statusMessage: String?
    @State private var isConnected: Bool = false

    public init(serverURL: URL) {
        self.client = VeeraSecureClient(baseURL: serverURL)
    }

    public var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    // Solid content layer for legible reading
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Label("Protected by Veera", systemImage: "checkmark.shield.fill")
                                .font(.headline)
                                .foregroundStyle(Color(red: 0.086, green: 0.639, blue: 0.29))
                            Spacer()
                            Button {
                                Task { await sendSOS() }
                            } label: {
                                Label("SOS", systemImage: "exclamationmark.triangle.fill")
                                    .font(.subheadline.bold())
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(.red)
                        }

                        Text(isConnected ? "Encrypted real-time sync active." : "Connecting to guardian dashboard...")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    .padding(18)
                    .background(Color(.systemBackground), in: RoundedRectangle(cornerRadius: 22, style: .continuous))

                    VStack(alignment: .leading, spacing: 12) {
                        Text("Pair with Veera Parental Control")
                            .font(.headline)

                        TextField("Child Name", text: $childName)
                            .textFieldStyle(.roundedBorder)

                        TextField("9-Digit Pairing Code", text: $pairingCode)
                            .keyboardType(.numberPad)
                            .textFieldStyle(.roundedBorder)

                        Toggle(isOn: $guardianConsent) {
                            Text("Guardian consents to revocable location sharing and Screen Time limits.")
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                        }

                        Button("Connect Securely") {
                            Task { await pairDevice() }
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(pairingCode.count != 9 || childName.isEmpty || !guardianConsent)
                        .frame(maxWidth: .infinity)

                        Button("Enable Screen Time Shield") {
                            Task {
                                do {
                                    try await shieldManager.requestGuardianAuthorization()
                                    statusMessage = "Screen Time authorization granted."
                                } catch {
                                    statusMessage = "Screen Time permission was canceled or requires Family Controls entitlement."
                                }
                            }
                        }
                        .buttonStyle(.bordered)
                        .frame(maxWidth: .infinity)
                    }
                    .padding(18)
                    .background(Color(.systemBackground), in: RoundedRectangle(cornerRadius: 22, style: .continuous))

                    if let statusMessage {
                        Text(statusMessage)
                            .font(.footnote)
                            .foregroundStyle(Color.blue)
                            .padding(14)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.blue.opacity(0.08), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                }
                .padding()
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Veera Kids")
            // Floating Liquid Glass control bar (iOS 26+)
            .safeAreaInset(edge: .bottom) {
                HStack(spacing: 16) {
                    Button {
                        Task { await runAiCheck() }
                    } label: {
                        Label("AI Check-In", systemImage: "sparkles")
                            .font(.subheadline.weight(.semibold))
                    }
                    Divider().frame(height: 18)
                    Button(role: .destructive) {
                        Task { await sendSOS() }
                    } label: {
                        Label("Emergency", systemImage: "bell.badge.fill")
                            .font(.subheadline.weight(.semibold))
                    }
                }
                .padding(.horizontal, 20)
                .padding(.vertical, 12)
                .glassEffect(.regular.interactive(), in: .capsule)
                .padding(.bottom, 8)
            }
            .task {
                do {
                    try await client.connectWebSocket { _ in
                        Task { @MainActor in
                            isConnected = true
                        }
                    }
                    isConnected = true
                } catch {
                    statusMessage = "Could not connect to Veera sync server."
                }
            }
        }
    }

    private func pairDevice() async {
        do {
            try await client.bindDevice(
                code: pairingCode,
                childName: childName,
                model: "iPhone",
                guardianConsent: guardianConsent
            )
            statusMessage = "Paired \(childName) securely with Veera Parental Control."
        } catch {
            statusMessage = "Pairing failed: \(error.localizedDescription)"
        }
    }

    private func sendSOS() async {
        do {
            try await client.triggerSOS(deviceId: "kid-arav")
            statusMessage = "Emergency SOS alert delivered to guardian."
        } catch {
            statusMessage = "SOS failed: \(error.localizedDescription)"
        }
    }

    private func runAiCheck() async {
        do {
            _ = try await client.requestAiBriefing(deviceId: "kid-arav")
            statusMessage = "AI safety check-in sent to Veera Parental Control."
        } catch {
            statusMessage = "AI check-in unavailable right now."
        }
    }
}
