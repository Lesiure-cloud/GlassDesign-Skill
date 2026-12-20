# 独立接入与回归测试

从 Skill 根目录执行。需要 Python 3.9+ 和 Git。首次使用示例前运行 `python3 scripts/glass.py setup` 校验并缓存 [固定提交 ad6c21c](https://github.com/Genlue/GlassDesign/tree/ad6c21c03ac088d481f7f253929eea34b0def8b1)。提取示例时不会覆盖已有目录。源码缓存不含 Cargo、npm 依赖，首次构建通常仍需联网。下面三种用法相互独立。

## 在 Leptos 项目中使用本地依赖

这个提交的 glass-design 和 glass-core 均为 0.15.0。上游控件 README 里的 v0.8.2 示例对应旧版本。以当前 manifest、Cargo.lock 和实际解析路径为准。只复制控件目录会丢失相邻的 crates/glass-core。

~~~sh
python3 scripts/glass.py extract ../my-app/vendor/GlassDesign --controls
python3 scripts/glass.py check --root ../my-app/vendor/GlassDesign
~~~

把路径换成实际项目位置。在消费项目 Cargo.toml 的 [dependencies] 中加入下列依赖，已有项先核对版本与 feature。

~~~toml
glass-design = { path = "vendor/GlassDesign/控件" }
leptos = { version = "0.8", features = ["csr"] }
~~~

在消费项目执行 `cargo check --target wasm32-unknown-unknown`。检查失败时用 `cargo tree -p glass-design` 查看实际依赖。check --root 只核对本示例需要的目录、资源与声明版本，无法证明本地内容与固定提交一致。查询其他版本仍可使用 find、read 和 kind 的 --root。精简目录不包含 Gallery、JS 宿主或构建脚本。

## 在 JS 页面挂载开关与滑块

上游固定版的 mount_widget 提供 17 个 kind。这里的 mountSetting 来自 Skill 示例，单独编译为 WASM，调用上游 Leptos 的 Switch 和 Slider。宿主已有同类能力时优先复用。引入第二个 WASM 模块前，评估体积、启动时间和样式冲突。

准备 Rust 和 Cargo，两个上游 crate 声明 Rust 1.88 起。缺少工具时按需运行 `rustup target add wasm32-unknown-unknown` 和 `cargo install wasm-bindgen-cli --version 0.2.130 --locked`。构建会核对 CLI 与 Cargo.lock 的版本。

~~~sh
python3 scripts/glass.py extract ../glass-web-demo --web-example
cd ../glass-web-demo/WebSettings
python3 build.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
~~~

打开 http://127.0.0.1:8000/ 。点击折射开关、拖动滑块、刷新并核对状态。示例只用浏览器本地存储。接入应用时把 save 换成业务提交，失败时用上一次确认的值回填。实际加载入口见 [index.html](../assets/WebSettings/index.html)。

- 在模块中导入 settings.js 的 init 和 mountSetting，先 await init()。用空元素作为挂载点，分别提供 label、初值和回调。开关提交字符串 "true" 或 "false"，请用严格相等比较。滑块提交数字字符串，宿主用 Number 转换并核对范围。
- 用返回句柄的 update({ checked })、update({ value, min, max, step }) 或 update({ disabled }) 静默回填。滑块拖动时内部预览，提交时才调用宿主。卸载前调用 dispose()，不要额外调用 free()。
- 保留 dist 的模块相对路径、WASM MIME 类型和一份内联滤镜定义。glass.css 包含全局规则，嵌入已有页面前检查作用域。

## 按面板尺寸生成折射

上游固定版的 glass-defs.svg 含 12 个滤镜。尺寸合适时沿用预设。需要任意宽高时，可对未指定 data-glass 的 Auto 面板或胶囊调用 [attachRefraction](../assets/WebSettings/responsive.js)，配合同目录 settings.css 使用。它复用上游光学函数，尺寸稳定 80 ms 后生成位移图。销毁前调用返回的清理函数。

验证时改变面板宽度、切换 blur 和 solid，再恢复自动模式。检查减少透明度、高对比度、局部 data-gd-solid 和宿主内容安全策略。浏览器支持 CSS 语法也可能没有正确渲染 SVG，必须看像素差异。无法使用时保留静态材质。此示例没有为其他形状或原生端增加滤镜。

## 重跑验收

**Web**　在构建好的 WebSettings/tests 下用 Node 22+ 执行。默认使用本机 Chrome，Windows 默认 Edge。可将 GD_BROWSER 设为浏览器可执行文件的绝对路径。

~~~sh
npm ci --ignore-scripts
npm test
~~~

测试覆盖键盘、指针取消、禁用、回填、销毁、尺寸变化、折射开关与刷新读回。输出在 WebSettings/target/glass-visual/。三张基准图来自 macOS Chrome 159，420 × 240，设备像素比 1。任一 RGB 通道差值超过 12 计入变化，超过总像素 1% 则失败。自动折射还必须改变超过 100 个像素。跨浏览器先人工核对差异，确认设计变更后才在独立副本设 GD_UPDATE_GOLDEN=1 重建，再取消该变量复测。

benchmark.json 记录位移场计算与每批 1000 次同步回填的耗时。预热 5 次后取 50 次中位数和 P95。同机同版本对照，另测 GPU 合成、启动时间与内存。Chromium 结果不能替代 WebView2 宿主和 Android 设备验收。

**macOS**　在 Skill 根执行下列命令。需要 macOS SDK、Swift 和 Rust 工具链。

~~~sh
python3 scripts/glass.py extract ../glass-mac-demo --example
cd ../glass-mac-demo/MacSettings
bash build.sh
swift run GlassVisualCheck
~~~

检查 SwiftUI 滑块在明暗主题下从 25 到 75 的中段像素变化和两端稳定性，输出离屏渲染耗时。窗口焦点、系统辅助功能与应用设置读回仍需在实际入口验证。
