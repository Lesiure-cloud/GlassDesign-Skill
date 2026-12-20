# GlassDesign Skill

**GOLclouds** · v2.2.0 · [上游控件库 Genlue/GlassDesign](https://github.com/Genlue/GlassDesign) · [Skill 使用说明](SKILL.md)

让 Codex 根据项目实际使用的 GlassDesign 版本，把设置页里的按钮、开关、滑块和数值框接到真实业务状态。适用于 macOS SwiftUI、Android Compose、Leptos 和由 JavaScript 管理页面的 WebView2 或浏览器宿主。

## 可以直接这样问

> 用 $glass-design 审查当前设置页。逐项检查哪些控件已经替换，哪些只出现在演示页。只读，给出文件位置。

> 用 $glass-design 排查玻璃强度不同步。滑块调到 155%，数字框仍显示 100%。检查失焦、回车和重开后的值。

> 用 $glass-design 实现黑白前景和全彩模式切换。保留壁纸、照片的色彩，验证切回时强调色恢复。

## 安装

在目标 Git 项目根目录执行。已有同名 Skill 时，请先比较两个版本。以下命令安装到当前项目，详见 [Codex Skills 文档](https://developers.openai.com/codex/skills/)。

~~~sh
git clone https://github.com/Lesiure-cloud/GlassDesign-Skill.git .agents/skills/glass-design
cd .agents/skills/glass-design
python3 scripts/glass.py check
~~~

脚本使用 Python 3.9+ 标准库。Windows 可将 python3 换成 py -3。安装后在项目中输入 $glass-design 调用。

## 选择源码

**项目已有 GlassDesign 源码**　将 --root 指向控件库仓库根目录，即可直接查询，保留本地改动和当前版本。此方式无需下载缓存。

~~~sh
python3 scripts/glass.py find macos GlassSlider --root /path/to/GlassDesign
~~~

**没有现成源码**　从上游获取一次 [0.15.0 对应提交](https://github.com/Genlue/GlassDesign/tree/ad6c21c03ac088d481f7f253929eea34b0def8b1)。setup 使用 Git 下载并校验文件内容，成功后写入用户缓存目录。此后这些查询可以离线执行。

~~~sh
python3 scripts/glass.py setup
python3 scripts/glass.py check
python3 scripts/glass.py find android GlassSwitch
python3 scripts/glass.py find windows Slider
python3 scripts/glass.py find core alpha_for_intensity
python3 scripts/glass.py kind segmented
~~~

例如，0.15.0 的 Leptos 提供 Slider，但 JS 挂载接口未实现 slider。用 kind 查看全部可挂载项，用 read 按行核实签名。check 在没有缓存时仅检查 Skill 文件。

## 接入控件并验证

- **Leptos 依赖**　用 `extract 目标目录 --controls` 同时提取控件和 glass-core。用 `check --root 目标目录` 核对目录与版本，再在应用中编译。
- **JS 开关与滑块**　用 `extract 目标目录 --web-example` 创建独立示例。它调用真实 Leptos 控件，支持按面板尺寸生成折射，无需修改上游。原库的 mount_widget 接口保持不变。
- **回归测试**　[完整命令与判断标准](references/examples.md)包含浏览器交互、明暗主题截图、降级行为、SwiftUI 像素检查和耗时测量。

## 运行 macOS 示例

准备好固定版本缓存、Swift、macOS SDK、Rust 和 Cargo，在独立的新目录构建。已有同名目录时请换一个路径。

~~~sh
python3 scripts/glass.py extract ../glass-settings-demo --example
bash ../glass-settings-demo/MacSettings/build.sh
open ../glass-settings-demo/MacSettings/.build/GlassSettings.app
~~~

更多细节见 [macOS](references/macos.md)、[Android](references/android.md)、[Windows 与 Web](references/windows-web.md) 和 [设计验收清单](references/design.md)。

## 署名与许可范围

- **Skill 策划与制作**　GOLclouds
- **上游项目**　[Genlue/GlassDesign](https://github.com/Genlue/GlassDesign)，独立维护。本项目为第三方配套工具。
- **上游控件许可**　[控件目录的 MIT 许可](https://github.com/Genlue/GlassDesign/blob/ad6c21c03ac088d481f7f253929eea34b0def8b1/控件/LICENSE) 标明 Copyright (c) 2026 GlassDesign contributors。使用各模块时请查看其对应许可。

本仓库提供 Skill、查询脚本与独立示例，不打包上游库。上游的许可仅适用于其覆盖的内容。本仓库的原创内容暂未另行授予开源许可。
