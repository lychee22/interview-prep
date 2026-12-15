# 01 前端基础：HTML 与 CSS

> 简历落点：`postcss-px-to-viewport 视口适配`（万兴移动版）、`WebView 内嵌页面裁剪`、`iframe 微前端`、`多端适配方案`。CSS 是"简单但考得细"的部分，重点在布局、盒模型、BFC、移动端适配。

---

## 一、考点方向

| 方向 | 面试官想验证什么 |
|---|---|
| 盒模型 / 布局 | 是否真的写过复杂布局，能否说清 Flex/Grid 取舍 |
| BFC / 层叠上下文 | 原理性理解，常见坑（margin 塌陷、清除浮动） |
| 移动端适配 | 简历明确写了 px-to-viewport，必被追问原理 |
| 响应式 / 多端 | 简历写了 PC + WebView 双形态，必考 |
| 重排重绘（CSS 层面） | 与 09 性能优化呼应 |

---

## 二、核心知识点

### 1. 文档与语义化 ★★

- **语义化标签**：`header / nav / main / section / article / aside / footer / figure`。
  - 好处：SEO 友好、无障碍（屏幕阅读器）、代码可维护、结构清晰。
  - 面试一句话：语义化 = 用"表示含义"的标签代替"表示样式"的 div，是结构层的事。
- **块级 vs 行内 vs 行内块**：
  - 块级（div/p/h1）：独占一行，可设宽高、margin/padding 上下生效。
  - 行内（span/a/strong）：不换行，宽高无效，margin/padding 上下不生效。
  - 行内块（img/button/input 或 `display:inline-block`）：不换行但可设宽高。
- **DOCTYPE 与渲染模式**：`<!DOCTYPE html>` 触发标准模式，否则怪异模式（盒模型行为不同）。
- **meta 标签**：`viewport`、`charset`、`description`、`X-UA-Compatible`。

### 2. 盒模型 ★★★

- `content-box`（默认）：`width = content`，实际占地 = content + padding + border。
- `border-box`：`width = content + padding + border`，padding/border 内缩。**布局首选**，全局设置：
  ```css
  * { box-sizing: border-box; }
  ```
- 面试高频题：**"content-box 和 border-box 的区别？为什么推荐 border-box？"**
  - 答：border-box 下改 padding/border 不会撑破定宽容器，百分比宽度 + 内边距组合不再溢出的经典坑，Flex/Grid 里也更可控。
- `margin` 塌陷：垂直相邻 margin 取较大者（父子/兄弟），解决：BFC、padding、border。

### 3. BFC（块级格式化上下文）★★★

- 定义：一个独立的渲染区域，内部元素布局不会影响外部。
- **触发条件**：`float 非 none`｜`position: absolute/fixed`｜`display: inline-block / table-cell / flex / grid`｜`overflow: hidden/auto/scroll`｜`contain: layout`。
- **经典应用**：
  1. 清除浮动（父容器 overflow:hidden 或 display:flow-root）；
  2. 防止 margin 塌陷；
  3. 阻止元素被浮动元素覆盖（两栏布局）；
  4. 防止子元素撑破父容器。
- 面试题：**"如何解决父元素高度塌陷？"** → ① `overflow:hidden`（BFC）② 伪元素 `::after{content:'';display:block;clear:both}` ③ `display:flow-root`。

### 4. 层叠上下文与 z-index ★★★

- 层叠上下文由触发属性创建：`z-index(非auto)+position`、`opacity<1`、`transform`、`filter`、`will-change`、`flex 子项 + z-index` 等。
- **z-index 只在同一层叠上下文内比较**——这是最常考的坑：
  - 两个父元素 `z-index` 相同，子元素再大也压不过另一个父元素。
- 回答要点：先看是否创建了新的层叠上下文，再看同级比较。

### 5. 布局：浮动 / 定位 / Flex / Grid ★★★

**浮动（了解即可，现在少用）**：`float` 使元素脱离文档流但仍占行框，需清除浮动。缺点：影响兄弟元素、高度塌陷。

**定位**：`relative`（相对自身偏移，占位）、`absolute`（相对最近定位祖先）、`fixed`（相对视口）、`sticky`（吸顶，滚动到阈值后固定）。absolute 的"包含块"是最近非 static 祖先。

**Flex（高频，必须滚瓜烂熟）**：
- 容器：`flex-direction / justify-content / align-items / flex-wrap / gap`。
- 项目：`flex-grow / flex-shrink / flex-basis`（简写 `flex: 1` = `1 1 0%`）、`align-self / order`。
- **经典题：Flex 中 flex:1 / flex:auto / flex:0 的区别**：
  - `flex:1` → `1 1 0%`：均分剩余空间（初始 0，可增长可收缩）；
  - `flex:auto` → `1 1 auto`：按内容大小再分配；
  - `flex:none` → `0 0 auto`：固定内容宽度不伸缩。
- **经典题：flex 布局下文本溢出省略**：子项设 `min-width:0`（flex 项默认 min-width:auto 会被内容撑破）。
- **垂直水平居中**（至少背 3 种）：① flex ② grid ③ absolute+transform ④ table-cell。

**Grid（进阶加分）**：`grid-template-columns/rows`、`grid-area`、`fr` 单位、`gap`。适合二维布局（表格类、Dashboard），Flex 适合一维。面试题：**"Flex 和 Grid 怎么选？"** → 一维用 Flex，二维用 Grid；Grid 做整体页面骨架，Flex 做行内排列。

### 6. 选择器与优先级 ★★★

- 权重：`!important > 内联 > ID(100) > 类/属性/伪类(10) > 类型/伪元素(1) > *`。
- 注意：**权重相同按后出现者生效**；`!important` 在同级内联上仍可能被覆盖（内联+important）。
- 常用选择器：属性选择器 `[type="text"]`、`:nth-child(n)`、`:not()`、`:is()/:where()`（:where 权重为 0）、后代/子代/相邻兄弟。

### 7. 响应式与移动端适配 ★★★（简历重点）

**视口（viewport）**：
```html
<meta name="viewport" content="width=device-width, initial-scale=1.0">
```
- 作用：让布局视口 = 设备宽度，否则移动端按 980px 渲染再缩放。
- 相关概念：布局视口 / 视觉视口 / 理想视口；`devicePixelRatio`（dpr）。

**适配方案对比（必考）**：

| 方案 | 原理 | 优点 | 缺点 |
|---|---|---|---|
| rem + 动态根字号 | 按屏幕宽设置 html font-size | 等比缩放 | 字体/边框易失真 |
| **vw/vh + px-to-viewport**（简历用） | 1vw = 视口宽 1% | 纯 CSS、无 JS、与设计稿 1:1 | 极小屏/大屏极端情况需配合 max/min |
| 媒体查询断点 | @media 分段 | 可控性强 | 工作量大 |
| 百分比 | 相对父元素 | 简单 | 依赖父级，不精确 |

**postcss-px-to-viewport 原理（简历点名，必被追问）**：
- 是一个 PostCSS 插件，构建时把 CSS 里的 `px` 转成 `vw`：`375px 设计稿下 10px → 10/375*100 = 2.6667vw`。
- 可配置项：`viewportWidth`（设计稿宽度 375/750）、`unitPrecision`、`selectorBlackList`（排除）、`minPixelValue`（小于某值不转换）。
- 为什么用它而不是 rem：无需 JS 计算根字号、转换精确、代码干净；配合 `postcss-viewport-units` + `viewport-units-buggyfill` 处理兼容。
- **常见坑（加分点）**：`1px` 边框被转成 0.267vw 在低 dpr 下显示模糊 → 用 `minPixelValue` 排除或用 border-image/伪元素方案保留 1px。

**1px 问题**：dpr=2 时 CSS 1px 物理上是 2px，视觉偏粗。方案：`transform: scale(0.5)`、`viewport 按 dpr 缩放`（rem 方案常用）、`box-shadow` 模拟。

**多端适配（简历：PC 网页 + WebView 双形态）**：
- 简历方案：**UA + 屏幕宽度双维度设备嗅探 + 路由分流**（详见 22-业务模块）。为什么要双维度？因为 WebView 的 UA 可能伪装 PC、或客户端 UA 不标准，宽度阈值（如 <768px 视为移动）作为兜底。
- WebView 内嵌页注意点：无地址栏、无系统分享、视口与原生导航栏叠加、`window.open`/下载/跳转外链受限、返回键处理、字体缩放跟随系统。

### 8. 隐藏元素的三种方式 ★★

| 方式 | 是否占位 | 是否可交互 | 是否触发重排 |
|---|---|---|---|
| `display:none` | 否 | 否 | 重排 |
| `visibility:hidden` | 是 | 否 | 重绘 |
| `opacity:0` | 是 | 是（可点） | 合成层（不重排） |

### 9. 动画与 GPU 加速 ★★

- 能用 `transform`/`opacity` 实现的动画不要用 `top/left/width/height`（后者触发重排，前者走合成器）。
- `will-change: transform` 提示浏览器提前建合成层，滥用会爆内存。
- `requestAnimationFrame` 用于 JS 动画（与 09 模块呼应，简历高频报价 DOM 更新）。

### 10. 其他高频细节点 ★★

- **CSS 选择器性能**（了解）：`*` 慢、类选择器快；现代浏览器差异已很小。
- **link vs @import**：link 并行下载、不阻塞渲染（异步）、@import 串行且阻塞。
- **重排（reflow）重绘（repaint）**：改几何属性→重排；只改颜色→重绘。触发：增删 DOM、改尺寸、读 offsetWidth 强制同步布局（详看 09）。
- **CSS 变量**：`:root{ --primary:#409EFF }`，`var(--primary)`，配合主题切换（企业控制台/多主题场景可用）。
- **preload / prefetch**：`<link rel="preload">` 提前加载当前页关键资源；`prefetch` 空闲加载下一跳资源。

---

## 三、高频面试题 + 参考回答

1. **请解释一下 BFC，怎么触发，有什么作用？**
   → 独立渲染区域。触发：overflow 非 visible、float、absolute/fixed、inline-block、flex/grid、flow-root。作用：清除浮动、防 margin 塌陷、防覆盖、独立布局。

2. **垂直水平居中一个不定宽高的元素，写几种方式？**
   → ① flex：`display:flex; align-items:center; justify-content:center`；② grid：`display:grid; place-items:center`；③ 定位：`position:absolute; top:50%; left:50%; transform:translate(-50%,-50%)`；④ table-cell。

3. **移动端适配你都用过哪些方案？px-to-viewport 的原理？**
   →（结合简历）万兴用户中心移动版用 UA+宽度双维嗅探路由分流，适配层用 postcss-px-to-viewport 把设计稿 px 编译成 vw；原理是 PostCSS 构建期转换；rem 方案需要 JS 设根字号；对比各自取舍。补充 1px 处理与 WebView 特例。

4. **Flex 布局有哪些坑？**
   → ① 文本溢出需 `min-width:0`；② flex:1 与 flex:auto 区别；③ 换行后间距用 gap 而非 margin；④ 嵌套 flex 时 align 继承问题。

5. **z-index 失效的常见原因？**
   → ① 父元素未创建层叠上下文或 z-index 被同级压制；② position 未设置（z-index 只对定位元素/flex 子项生效）；③ opacity/transform 创建了新上下文导致比较层级变化。

6. **iframe 有哪些优缺点？（简历用了 iframe 微前端）**
   → 优点：天然隔离（样式/JS/全局变量）、互不阻塞、部署独立、兼容旧系统。缺点：通信靠 postMessage、加载开销大、SEO 差、路由/登录态/滚动条难统一、跨域 Cookie 麻烦。→ 引导到 11 模块深聊微前端选型。

---

## 四、简历定制：面试官会怎么问 → 你该怎么答

**Q1："你说移动端用 postcss-px-to-viewport 做适配，为什么不直接用 rem？"**
- 答：两个方案我都对比过。rem 依赖 JS 在运行时改 html 根字号，首屏有一帧字体跳动，且 1px 边框在 rem 下换算误差更明显；px-to-viewport 是构建期纯静态转换，产物直接是 vw，和设计稿比例完全一致，也不需要额外 JS。另外我们通过 minPixelValue 和 selectorBlackList 保留了 1px 边框和个别关键字体大小。结合我们 WebView 内嵌场景，还要考虑客户端 WebView 字体缩放跟随系统设置，vw 方案对整页缩放的表现也更好。

**Q2："UA + 屏幕宽度双维度嗅探，为什么需要两个维度？"**
- 答：单看 UA 不可靠——客户端 WebView 的 UA 经常自定义，可能伪装成 PC 或缺失移动端标记；单看宽度也不行——平板/折叠屏宽度接近 PC。所以双维度：先查 UA 关键字（Android/iOS/Mobile），再叠加屏幕宽度阈值（<768px）判断，两者任一命中走移动端，且路由级分流（不同路由映射不同 layout），保证 PC 端独立迭代不被移动端样式污染。

**Q3："WebView 内嵌页有什么坑？你的页面裁剪和列表非实时刷新是什么场景？"**
- 答：WebView 主要坑在：① 视口/安全区（iPhone 刘海屏 safe-area）② 原生导航栏与页面头部叠加 ③ 外链跳转/下载被拦截 ④ 返回键与页面内部返回栈冲突 ⑤ 系统字体缩放导致布局错乱。设备管理模块里，页面在客户端内是裁剪过的窄容器展示，且客户端列表不会主动实时刷新，所以我针对"WebView 生命周期+非实时刷新"设计了缓存与手动刷新兜底策略（详见 22 模块话术）。

**Q4："为什么推荐 border-box？项目里怎么落地的？"**
- 答：全局 `*{box-sizing:border-box}`，配合 Element Plus / Ant Design 组件（它们默认 border-box），避免组件内边距撑破布局；旧项目 jQuery 页面里我也局部引入，改造存量页时避免大范围回归。

**Q5（进阶）："如果给你一个新项目，移动端适配方案你会怎么选？"**
- 答：优先 vw 方案（px-to-viewport）做常规 H5；如果产品要求"整页等比缩放"（类似游戏页/海报页）选 rem+动态根字号；如果只是内容流页面，甚至可以只用 max-width 容器 + 媒体查询 + 弹性布局，少用单位转换。核心是看页面形态是"等比展示型"还是"内容阅读型"。



## 细节知识点

1. #### all：inherit、initial、unset、revert

   > 用于清空乱七八糟的样式污染。：**可以一次性给几乎全部 CSS 属性统一设置**
   >
   > 例外：`direction`、`unicode‑bidi` 不受 `all` 影响。

2. 类选择器

   > .notebox.danger 这样是同时拥有两个类才匹配（交集）
   >
   > 有空格就是选择有notebox和danger类的（并集）



3. window.devicePixelRatio （**DRP 设备像素比**，window上的只读属性，返回 物理像素/css像素比）

   考点：

   1. 可用于高清图片适配

   2. 当屏幕缩放时，drp会改变。

   3. ```
      devicePixelRatio = 设备像素 / CSS像素
      ```

   4. 使用matchMedia监听而不是resize

   > https://www.doubao.com/thread/wf309d8c4d96d6c85
   >
   > 物理像素可以理解为屏幕上真实存在的最小发光点（硬件概念）=设备像素
