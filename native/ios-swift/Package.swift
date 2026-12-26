// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "VeeraIOS",
    platforms: [
        .iOS(.v26)
    ],
    products: [
        .library(name: "VeeraShared", targets: ["VeeraShared"]),
        .library(name: "VeeraKids", targets: ["VeeraKids"])
    ],
    targets: [
        .target(
            name: "VeeraShared",
            path: "Sources/VeeraShared"
        ),
        .target(
            name: "VeeraKids",
            dependencies: ["VeeraShared"],
            path: "Sources/VeeraKids"
        )
    ]
)
