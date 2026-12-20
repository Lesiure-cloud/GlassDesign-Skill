# macOS · SwiftUI

## 接入现有工程

- 先读 macos/Sources/GlassDesignGallery/GlassDesignGalleryApp.swift、GalleryContentView.swift 和 Sections 中与目标控件相同的调用。表单看 FormsSectionView.swift，调光看 TunerSectionView.swift，浮层看 NavigationAndChromeSections.swift。
- 本版 SwiftPM 包在 macos，最低系统声明 macOS 14。依赖使用包产品 GlassDesign、GlassCore。库内按系统能力选择玻璃效果和回退。手写 macOS 26 API 时检查可用性，勿顺手提高现有部署目标。
- 在应用根维护 GlassTheme、GlassOverlayStack 和 GlassToastCenter。沿用宿主已有的注入和通知宿主，避免每张卡新建一份主题。单页可直接用 GlassSection 和 GlassRow，真正需要分栏时才放 GlassAppShell。表单验证、主窗口与弹层的主题读写指向同一个模型。
- Swift 侧从 GlassTheme 读取 colors、radii 和表面参数，布局用 GlassSpacing、GlassMetrics、GlassTypography。GlassCoreBridge.swift 暴露 GlassOpticsEngine。用 GlassOpticsStageSurface 调试预览；原生系统玻璃不会逐项复现所有模拟光学参数。
- 0.15.0 的 GlassNumberField 编辑时保留 draft。测试数字框已聚焦、拖动旁边滑块、取消编辑和重置。样例用已提交值作为数字框的视图标识解决不同步。需要保留连续编辑焦点的页面先检查草稿的提交和失焦顺序，再决定是否沿用。

## 可运行样例

样例源码见 [GlassSettings.swift](../assets/MacSettings/Sources/GlassSettings/GlassSettings.swift)。已有工程只移入需要的视图和绑定，沿用原存储层。独立演示时，SK 为 Skill 根，EXAMPLE 为尚不存在的工作目录。extract 依赖固定版本缓存，首次使用先按 SKILL.md 运行 setup。

~~~sh
python3 "$SK/scripts/glass.py" extract "$EXAMPLE" --example
bash "$EXAMPLE/MacSettings/build.sh"
~~~

脚本在解出的工作副本里构建本机架构 Rust 静态库，编译 SwiftPM，并在 MacSettings/.build/GlassSettings.app 生成临时签名应用。双击打开。需要 Swift、macOS SDK、codesign 和满足 Cargo 清单的 Rust。首次编译可能需要获取锁定依赖。若 cargo 不在 PATH，检查已安装的 rustup 或项目现有 .tooling/cargo 和 .tooling/rustup，优先在当前进程指定 CARGO_HOME、RUSTUP_HOME 与 PATH，不改变全局工具链。

手测顺序为深色、关闭连续圆角、点入数值框、拖动滑块、键入 65 并回车、退出重开。三处读数应一致，模式与圆角应保留。恢复默认后应回到系统、100%、连续圆角开启。

## FFI 与构建

固定版本缓存中有生成过的 Swift 绑定和 C 头，缺少预编译二进制。实际项目构建前核实这些文件与 Rust 核心同版本。构建本机演示的最小命令如下，在可写的 GD 工作副本中运行。

~~~sh
cd "$GD"
CARGO_TARGET_DIR="$PWD/target" cargo build --locked -p glass-ffi --release
mkdir -p macos/Vendor
cp target/release/libglass_ffi.a macos/Vendor/
swift build --package-path macos --product GlassDesignGallery
~~~

仅在确实修改 FFI 或需要重生成绑定时看 docs/08-FFI与构建指南.md 及 scripts/build-macos-ffi.sh。脚本会写生成文件。多架构发布须另验实际架构、签名、动态依赖与目标系统。swift test --package-path macos 依赖 XCTest；若仅安装 Command Line Tools，先核实可用模块。缺少测试框架时仍要做可执行样例与目标应用验证，单列未运行的测试。

## 数值框与滑块冲突时

先看 macos/Sources/GlassDesign/Components/GlassInputs.swift 的 GlassNumberField、commitDraft 和 GlassSlider，再对照样例 GlassSettings.swift 的 intensity。0.15.0 在数字框聚焦时跳过外部值的草稿同步，失焦或提交时会量化并写回。复现用初值 100，点入数字框，滑到 155，再点击空白，核对框、滑块与预览。接着键入 65 并回车，重开读回。若要求保留未提交输入，先定义外部值与草稿冲突时谁优先。样例的 .id(intensity) 会重建输入框，不能保证保留焦点或光标。

构建示例后可在 MacSettings 目录运行 `swift run GlassVisualCheck`，按[回归测试说明](examples.md)核对两种主题的滑块像素和离屏渲染耗时。
