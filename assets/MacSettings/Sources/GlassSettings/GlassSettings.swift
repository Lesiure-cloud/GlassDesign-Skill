import SwiftUI
import GlassCore
import GlassDesign

@main
struct GlassSettingsApp: App {
    @State private var theme = GlassTheme(themeMode: .system, locale: .zhCn)
    @State private var toasts = GlassToastCenter()
    @State private var overlays = GlassOverlayStack()

    var body: some Scene {
        WindowGroup("GlassDesign · 外观设置") {
            AppearanceSettings()
                .environment(\.glassToastCenter, toasts)
                .environment(\.glassOverlayStack, overlays)
                .glassThemeRoot(theme: theme)
                .frame(minWidth: 530, minHeight: 390)
        }
        .defaultSize(width: 580, height: 416)
    }
}

struct AppearanceSettings: View {
    @Environment(\.glassTheme) private var theme
    @AppStorage("appearance") private var mode = "系统"
    @AppStorage("intensity") private var intensity = 100.0
    @AppStorage("smooth") private var smooth = true

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: GlassSpacing.s7) {
                preview
                GlassSection("界面外观", showsDivider: false) {
                    VStack(spacing: GlassSpacing.s1) {
                        GlassRow("明暗模式", showsSeparator: true) {
                            GlassSegmented(
                                options: ["系统","浅色","深色"].map { GlassSegmentedOption(id: $0, label: $0) },
                                selection: $mode, size: .sm
                            )
                        }
                        GlassRow("玻璃强度 (%)", showsSeparator: true) {
                            GlassSlider(value: $intensity, min: 20, max: 200, step: 5, label: "玻璃强度")
                                .frame(width: 184)
                            GlassNumberField(value: $intensity, min: 20, max: 200, step: 5, label: "玻璃强度", width: 96)
                                // 0.15.0 retains a focused field's draft when a sibling updates its value.
                                .id(intensity)
                        }
                        GlassRow("连续圆角") {
                            GlassToggleSwitch(isOn: $smooth).accessibilityLabel("连续圆角")
                        }
                    }
                }
                HStack {
                    Text("GlassDesign \(GlassCoreBridge.version)")
                        .font(GlassTypography.caption).foregroundStyle(theme.colors.textSecondary)
                    Spacer()
                    GlassButton("恢复默认", systemImage: "arrow.counterclockwise") {
                        mode = "系统"
                        intensity = 100
                        smooth = true
                    }
                }
            }
            .padding(GlassSpacing.s8)
        }
        .background(theme.colors.surfaceWindow)
        .glassScrollEdgeStyle(.soft, for: .top)
        .onChange(of: mode, initial: true) { _, value in
            theme.themeMode = value == "深色" ? .dark : value == "浅色" ? .light : .system
        }
        .onChange(of: intensity, initial: true) { _, value in
            theme.glassIntensity = min(2, max(0.2, value / 100))
        }
        .onChange(of: smooth, initial: true) { _, value in theme.cornerSmooth = value }
    }

    private var preview: some View {
        let shape = RoundedRectangle(cornerRadius: theme.radii.lg, style: .continuous)
        return ZStack {
            shape.fill(theme.colors.accent.opacity(0.05))
            Circle().fill(theme.colors.accent.opacity(0.30)).frame(width: 125).offset(x: -126, y: 26)
            Circle().fill(theme.colors.accent.opacity(0.17)).frame(width: 175).offset(x: 126, y: -36)
            GlassOpticsStageSurface(kind: .panel, optics: theme.optics(for: .panel), in: shape) {
                HStack(spacing: GlassSpacing.s4) {
                    GlassIcon(GlassGeneratedTokens.IconKey.sparkles, size: 18, color: theme.colors.accent)
                    Text("面板预览").font(GlassTypography.headline)
                    Spacer()
                    Text(theme.glassIntensity, format: .percent.precision(.fractionLength(0)))
                        .font(GlassTypography.mono)
                }
                .foregroundStyle(theme.colors.textPrimary)
                .padding(GlassSpacing.s6)
                .frame(maxWidth: 270)
            }
        }
        .frame(height: 108)
        .clipShape(shape)
    }
}
