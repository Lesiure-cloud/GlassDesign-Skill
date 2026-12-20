import AppKit
import GlassCore
import GlassDesign
import SwiftUI

// Probe rendered pixels, independent of fonts and the OS appearance preference.
@MainActor
func render(_ theme: GlassTheme, value: Double) throws -> NSBitmapImageRep {
    let view = GlassSlider(value: .constant(value), label: "Amount")
        .frame(width: 240, height: 48)
        .background(theme.colors.surfaceWindow)
        .glassThemeRoot(theme: theme)
    let renderer = ImageRenderer(content: view)
    renderer.scale = 1
    guard let image = renderer.cgImage, image.width == 240, image.height == 48 else {
        throw CheckError.invalidImage
    }
    return NSBitmapImageRep(cgImage: image)
}

enum CheckError: Error {
    case invalidImage, unchangedTrack, wrongTheme
}

func sample(_ image: NSBitmapImageRep, x: Int, y: Int) throws -> NSColor {
    guard let color = image.colorAt(x: x, y: y)?.usingColorSpace(.sRGB) else {
        throw CheckError.invalidImage
    }
    return color
}

func delta(_ a: NSColor, _ b: NSColor) -> CGFloat {
    max(abs(a.redComponent - b.redComponent), abs(a.greenComponent - b.greenComponent),
        abs(a.blueComponent - b.blueComponent))
}

@MainActor
func check() throws {
    let light = GlassTheme(themeMode: .light)
    let dark = GlassTheme(themeMode: .dark)
    for theme in [light, dark] {
        let low = try render(theme, value: 25)
        let high = try render(theme, value: 75)
        // Only the middle segment should change from empty to filled.
        for x in [24, 120, 216] {
            let diff = try delta(sample(low, x: x, y: 24), sample(high, x: x, y: 24))
            guard x == 120 ? diff > 0.10 : diff < 0.05 else { throw CheckError.unchangedTrack }
        }
        let corner = try sample(low, x: 3, y: 3)
        guard theme.isDark ? corner.redComponent < 0.5 : corner.redComponent > 0.5 else {
            throw CheckError.wrongTheme
        }
        var samples = [Double]()
        for i in 0..<55 {
            let start = ProcessInfo.processInfo.systemUptime
            try autoreleasepool { _ = try render(theme, value: Double(i)) }
            if i >= 5 { samples.append((ProcessInfo.processInfo.systemUptime - start) * 1_000) }
        }
        samples.sort()
        print(theme.isDark ? "dark" : "light",
              String(format: "slider render: median %.3f ms, p95 %.3f ms", samples[24], samples[47]))
    }
}

try MainActor.assumeIsolated { try check() }
