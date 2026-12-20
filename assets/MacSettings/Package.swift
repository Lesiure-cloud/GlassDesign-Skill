// swift-tools-version: 5.10
import PackageDescription

let package = Package(
    name: "GlassSettings",
    platforms: [.macOS(.v14)],
    dependencies: [.package(path: "../GlassDesign/macos")],
    targets: [
        .executableTarget(name: "GlassSettings", dependencies: [
            .product(name: "GlassDesign", package: "macos"),
            .product(name: "GlassCore", package: "macos")
        ]),
        .executableTarget(name: "GlassVisualCheck", dependencies: [
            .product(name: "GlassDesign", package: "macos"),
            .product(name: "GlassCore", package: "macos")
        ])
    ]
)
