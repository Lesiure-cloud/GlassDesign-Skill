---
name: glass-design
description: 用 Genlue/GlassDesign 真实控件库搭建、迁移、调试或审查设置页与应用界面。用户点名 GlassDesign、Glass Design、glass-web，或已有该依赖且要处理 SwiftUI、Leptos、WebView2、JS、Compose 的控件、主题、液态玻璃调参和交互验收时使用。仅要求磨砂美感、普通 CSS 或 Apple 原生 Liquid Glass 时不主动引入此库。
---

# GlassDesign

- **Skill 策划与制作**　GOLclouds
- **Skill 版本**　2.2.0
- **原始控件库**　[Genlue/GlassDesign](https://github.com/Genlue/GlassDesign)
- **原库版权署名**　Copyright (c) 2026 GlassDesign contributors

先确认使用者从哪里打开界面、谁渲染它、哪个版本提供控件。查项目的启动入口、依赖和锁文件。以实际解析到的源码和本地变更为准，开发机系统不决定交付平台。只读时保持只读，包括不解压、不安装、不生成工程。

## 按任务取证

| 用户想做什么 | 读取与动作 | 交付重点 |
|---|---|---|
| 确认某控件能否使用 | 读下表对应宿主指南，查声明、导出与调用例。JS 单查 kind | 直接答支持范围、参数与限制，给文件行号 |
| 新建或迁移页面 | 加读 [设计与验收](references/design.md)、同版 docs/09-AI审美与布局规范.md 和目标 Gallery 的根布局与相关页面 | 列清原操作与存储字段，先接通一项，再完成其余项。改实际入口 |
| 排查不同步、主题串色、配置丢失 | 读[状态与反例](references/design.md#用一次操作追踪状态)及宿主指南。先复现，跟踪输入到读回的每步值 | 指出首次分歧点，修复后原步骤复测，补一次反向操作 |
| 审查完成度 | 从用户入口追到实际加载的页面、组件声明、回调和存储。审视觉时加读设计指南 | 优先列影响操作的问题、证据和复现方式。逐项区分已接入、保留原生、遗漏与无法确认 |

## 选实际渲染端

| 渲染端 | 先读 | 再查的源码入口 |
|---|---|---|
| SwiftUI | [macOS](references/macos.md) | macos/Sources/GlassDesignGallery/、GlassDesign/、GlassCore/ |
| Leptos 自己渲染页面 | [Windows 与 Web](references/windows-web.md) | 应用/ui/src/、控件/src/lib.rs 的 prelude |
| WebView2、浏览器等由 JS 管理 DOM | [JS 宿主](references/windows-web.md) | web/README.md、web/src/widget.rs、web/smoke.js |
| Jetpack Compose | [Android](references/android.md) | android/glass-gallery/ 的 sections 与 glass-design/ 的 components |

只读相关分支。纯原生窗口先查有没有网页宿主。目标不明且会改变实现时，问清谁负责绘制这一页。没有项目时可用已缓存的固定版说明能力，标明范围。缺指南时回到同版源码、示例和构建文件。缺项目源码时把项目结论留为待确认。

## 遇到接入缺口

按需读[独立接入与回归测试](references/examples.md)。已有项目先核实版本和入口，优先沿用已有实现。

- 缺 glass-core 时核查控件目录的相对依赖。新项目可用 extract --controls，随后用 check --root 检查布局，再从项目入口编译。
- JS 查不到 switch 或 slider 时，确认宿主能否加载额外的 WASM。允许时参照 extract --web-example，把回调接到业务保存，用 update 回填，卸载时 dispose。明确标注这是 Skill 示例接口。
- 面板尺寸不匹配时先看固定滤镜。需要自适应时才接入动态折射，核对缩放、关闭效果和销毁。改视觉时按宿主跑浏览器或 SwiftUI 检查。

## 用脚本核实

SK 取本文件所在目录。Python 3.9+，Windows 可用 py -3。下面按需选用。查现有库时给 find、read、kind 都加上 --root "$GD"，GD 指 GlassDesign 仓库根。脚本不自动跨版本回退。

发布包仅包含 Skill 与独立示例。未指定 --root 时，从本机缓存读取上游 0.15.0。已有项目优先使用项目路径。无本地源码且任务允许下载和写入时，首次执行 python3 "$SK/scripts/glass.py" setup，通过 Git 获取并校验固定版本。只读时跳过 setup，可直接核对上游链接。check 只验证现有文件，缓存缺失时会明确跳过源码检查。

~~~sh
python3 "$SK/scripts/glass.py" check
python3 "$SK/scripts/glass.py" find macos GlassSlider --limit 1
python3 "$SK/scripts/glass.py" read macos/Sources/GlassDesign/Components/GlassInputs.swift --lines 345:370
python3 "$SK/scripts/glass.py" find windows Slider --root "$GD"
python3 "$SK/scripts/glass.py" kind segmented
python3 "$SK/scripts/glass.py" find core alpha_for_intensity
~~~

find 区分大小写，可查 macos、windows、android、web 和共享 Rust 核心 core。输出为声明候选和示例线索，仍需查模块可见性、签名和版本。read 默认前 100 行。kind 不传名称时列出 JS 支持项。查询失败或仓库布局不同，直接查当前版本导出、生成代码和分派逻辑。仅有示例字样不能证明支持。没有 Python 时用编辑器或归档查看器读取相同文件。

新项目确需本地依赖时，用 python3 "$SK/scripts/glass.py" extract "$PROJECT/Vendor/GlassDesign" 写入新目录。独立 Mac 示例见平台指南。固定版本见 [Genlue/GlassDesign 的对应提交](https://github.com/Genlue/GlassDesign/tree/ad6c21c03ac088d481f7f253929eea34b0def8b1)。缓存保留上游许可，省略 CI、仓库级 Cargo 配置、两份根目录预编译 HTML 和带个人路径的构建说明。

## 完成条件

对每项改动核实真实调用、业务回调和状态归属。保留原快捷键、焦点、可访问性与旧配置。按实际入口构建和操作，分别说明源码、构建、运行与视觉检查得到的证据。缺目标设备时列出具体待测动作。仅样例能运行时把结论限定在样例。
