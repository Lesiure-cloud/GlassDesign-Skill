# Leptos、Windows 和 JS 宿主

## 先判断谁拥有页面

- Leptos / WASM 页面直接依赖控件 crate。读 应用/ui/src/lib.rs、pages/forms.rs、pages/tuner.rs 和 控件/src/lib.rs 的 prelude。库名为 glass-design，Rust 路径为 glass_design。新应用可看 bootstrap；已有应用保留自己的挂载点，使用 install 的入口不要再 bootstrap 一次。
- JS 宿主只挂局部控件时读 web/README.md、web/src/lib.rs 和 web/smoke.js。支持的 kind 与完整 Leptos 控件集不同。不要为一个表单拆掉原前端。React、Vue 等用宿主生命周期管理挂载与销毁。
- C#、Avalonia 或 Win32 宿主先追踪窗口入口、实际呈现页面的 WebView、消息协议与配置服务。已有嵌入式前端时修改那条路径。纯原生宿主没有现成桥接时说明引入 WebView 的取舍，避免擅自替换整套窗口。

## 状态与资源

用 AppShell、NavColumn、Main、ScrollArea 组织页面，用 Row、Card 和 SectionTitle 分组。Slider 的 value 接收受控值，on_input 做预览，on_change 提交，on_cancel 还原。对照控件源码检查键盘、禁用、焦点和拖动期间的取消。宿主只接受已知消息及合法类型、范围，避免把宿主回传再次作为输入发送。重开页面时从宿主重新读取当前值。

嵌入 JS 时使用相同构建产物的 glass_web.js 和 glass_web_bg.wasm。先初始化模块，再调用 mount_widget(element, kind, props, emit)。根据对应版本契约调用 handle.update，结构变化先 dispose 再挂载。CSS 全局重置可能影响其他界面；glass-defs.svg 作为内联定义只放一次。加载 WASM 需要正确 MIME 类型。Leptos 默认 embedded 会安装样式和滤镜，避免二次注入。

## 验证层次

下列命令在 GD 根验证共享逻辑和前端类型。第二条需要已安装 wasm32-unknown-unknown。项目用其他版本时按当前 manifest 调整。

~~~sh
cargo test --locked -p glass-core -p glass-design --lib
cargo check --locked --target wasm32-unknown-unknown -p glass-design-gallery -p glass-web
~~~

需要 JS 产物时参照 web/README.md。0.15.0 的 scripts/build-web.ps1 使用指定 OutDir、离线 Cargo 缓存和 wasm-bindgen CLI 0.2.130。已有项目遵循自己的构建命令，确认最终应用打包的是新产物。不要把 Gallery 或模拟消息当成业务页面已接入的证据。

Windows 目标上实测 WebView2 加载、首次打开、键盘与输入法、焦点、弹窗、热键、DPI、缩放及重启读回。涉及桌面采样时再查壁纸色彩、窗口遮挡、跨屏与帧率。缺少目标系统就列出待测项，继续可行的本地检查，不为过测试改平台。

## JS 接口实查示例

在 0.15.0 用 kind segmented 查询合约，对照 web/src/widget.rs 的 match kind 和 web/README.md 的 Controlled updates。该版 JS 可用 segmented 做主题二选一，未提供 switch 或 slider。完整 Leptos 里的 Slider 不能直接传给 mount_widget。split-grip 处理窗格宽度。可保留现有滑块并说明覆盖缺口，或使用 [Skill 的独立 WASM 示例](examples.md)挂载真实 Switch 和 Slider。

~~~js
// 初始化 WASM 后调用。current 从宿主读取，commit 接收 "light" 或 "dark"。
function attachTheme(el, current, commit) {
  const widget = mount_widget(el, "segmented", {
    label: "主题", value: current,
    options: [{value: "light", label: "浅色"}, {value: "dark", label: "深色"}]
  }, commit)
  return {
    reflect(value) { widget.update({value}) },
    destroy() { widget.dispose(); widget.free() }
  }
}
~~~

宿主负责给页面应用主题和持久化。收到确认或回滚时用 reflect 回显，update 不会触发 emit。事件在微任务中送达，销毁会取消尚未派发的事件。离页有待保存值时先确认提交，再移除订阅、调用一次 destroy 并移除 DOM。结构属性变化也要重挂。验收时检查一次点击只提交一次，回显不再提交，重进没有重复监听。
