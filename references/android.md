# Android · Kotlin / Jetpack Compose

读 android/glass-gallery/src/main/kotlin/com/glassdesign/gallery/ 下的 GlassGalleryApp.kt、GalleryState.kt 和 sections/BasicsAndFormsScreens.kt。光学调节看 sections/TunerScreen.kt，导航看 sections/NavigationAndOverlaysScreens.kt。从 android/glass-design/src/main/kotlin/com/glassdesign/ 下的 components、theme 和 glass 查定义。

- 0.15.0 包含 :glass-core-ffi、:glass-design、:glass-gallery。前两个为库和桥接，最后一个仅供演示。核对项目 Gradle、Kotlin、Compose 版本和 ABI。示例使用 compileSdk 36、minSdk 26、JDK 17，Gradle 配置看 android/gradle。
- 入口沿用 GlassTheme 与 GlassAppShell。GlassSectionTitle、GlassRow、GlassSwitch、GlassSlider 等从 com.glassdesign.components 导入。可编辑状态由调用方提供，页面绑定 ViewModel 或已有状态。旋转和进程重建分别验收，不把 remember 等同于持久化。
- 沿用系统栏及键盘 insets。高频操作按 Gallery 使用 GlassTopVeil 和 GlassLiquidBottomTabs，触控区域至少 48dp。视觉圆形采用 CircleShape，检查扩大触控区域后按压光是否仍在轮廓内。
- 先核实目标 ABI 的 JNI 库。缺少时阅读 scripts/build-android-ffi.sh 与 docs/08-FFI与构建指南.md，检查 NDK、cargo-ndk、Rust targets 和 UniFFI 后再在工作副本中生成。不要手改生成绑定。
- 在 android 目录按工程可用的 Gradle 启动器运行 :glass-design:testDebugUnitTest 和 :glass-gallery:assembleDebug。此源码快照只有 wrapper 配置，不假设自带 gradlew。实际交付还要构建业务模块。用设备或模拟器分别验证目标 ABI 启动、低版本回退、高对比度、系统明暗、字体缩放、键盘、旋转和返回手势。未运行的设备检查明确列出。

## 追查数值取整

用 find android quantize 核对 GlassCoreBridge 和 GlassFallbackCore，接着用 find core quantize 对照 Rust 实现与 FFI 调用。0.15.0 的 GlassSlider 通过 onValueChange 回传 Double，默认步长 1.0。若旧控件连续可调，要确认业务精度。Rust 的 step ≤ 0 会按 1 处理。核对 JNI 可用和回退两条路径的边界值、半步值及重开读回。未看到保存实现时，不能凭一次赋值断言重启后仍保留。
