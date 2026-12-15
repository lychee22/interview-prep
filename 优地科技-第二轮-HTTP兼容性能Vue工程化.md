# 优地面试 · 第二轮突击：HTTP / 兼容 / 性能 / Vue / 工程化 / 自我介绍

> 简历依据：wondercv 版《刘丽芝 tel-19849189130 前端开发工程师》（唯一口径）。所有话术里的数字均来自该简历原文。
> 用法：每题先看「一句话答案」，再看「追问」；带 ★ 的是简历原文直接对应的，必须能讲 90 秒。

---

## 一、自我介绍（90 秒 · 逐字稿）

> 面试官好，我是刘丽芝，湖南科技大学计算机科学与技术专业本科，2 年多前端经验。
>
> 我现在在长亮科技香港代表处，做新加坡 OCBC 银行的外汇交易平台 FXCORE，覆盖外汇买卖、实时报价、图表分析这条链路。我在里面主要负责四块：一是推动行情传输从 JSON 换成 protobuf，报文从 8KB 降到 2KB；二是设计了组件级错误边界，行情异常时自动降级到兜底组件，恢复从人工分钟级变成自动秒级，交易时段 0 重大故障；三是首页渲染优化，白屏从 620ms 降到 144ms；四是封装了统一的行情数据适配层，屏蔽 REST 和 WebSocket 的差异，做增量渲染和多周期切换。
>
> 之前在万兴科技中台做了半年多，独立交付了用户中心和订阅授权系统。用户中心是 20 亿用户的账号中台，我做了 PC/移动/WebView 三端适配、微信学生认证 OAuth、设备管理和高危操作防护；订阅授权里修了 qiankun 微前端 HMR 被沙箱劫持的问题，保存到预览从 15s 降到 2s，也推动了多租户数据隔离方案。
>
> 更早在厦门深度赋智实习，用 Vue + ECharts 做过 LLMOps 平台的数据可视化引擎，封装过图表点击穿透和 TSX 多重弹框。
>
> 技术栈上 Vue2/Vue3 全家桶和 React 都熟，WebSocket、protobuf、性能优化和错误边界是我做得最深的几块。我对贵公司机器人调度 + 地图可视化这个方向很感兴趣，实时数据流和大量要素渲染是我已有的基础，希望有机会深入聊聊。

**要点**：不主动提 Cesium 缺口（等面试官问 JD 时再用清单 A1 的话术接）。如果面试官先问"你了解我们 JD 里的地图要求吗"，再答。

---

## 二、HTTP（JD 第 3 条"Http 等相关技术"）

### 2.1 HTTP 版本演进 ★
- **HTTP/1.1**：持久连接（keep-alive）、管线化但有队头阻塞（HTTP 层）、文本协议。
- **HTTP/2**：二进制分帧、**多路复用**（一个 TCP 连接并发多请求，解决 HTTP 层队头阻塞）、**头部压缩 HPACK**、服务端推送、按流优先级。但 TCP 层仍有队头阻塞（丢包阻塞所有流）。
- **HTTP/3**：基于 **QUIC（UDP）**，流独立，解决 TCP 层队头阻塞；内置 TLS 1.3；连接迁移（切网络不断连）。
- **追问：为什么 HTTP/2 多路复用后还要 HTTP/3？** → TCP 丢一个包，所有流都等重传；QUIC 在 UDP 上自己做可靠传输，每个流独立。

### 2.2 强缓存 vs 协商缓存 ★（和你 144ms 白屏相关）
| | 强缓存 | 协商缓存 |
|---|---|---|
| 头 | `Cache-Control: max-age=N` / `Expires` | `ETag`/`If-None-Match`、`Last-Modified`/`If-Modified-Since` |
| 是否发请求 | **不发**（内存/磁盘缓存读） | 发请求，304 则用缓存 |
| 优先级 | 优先 | 其次 |
| 注意 | `no-cache` 是"每次协商"不是"不缓存"；`no-store` 才是不存 | `ETag` 比 `Last-Modified` 精确（秒级 / 内容 hash） |

**实践话术**：我们构建产物带 contenthash，`Cache-Control: max-age=31536000, immutable` 走强缓存；`index.html` 用 `no-cache` 每次协商，保证发版后能拿到新的资源 hash。这是首页白屏优化里"脚本加载"那一环。

### 2.3 HTTPS
- 握手：ClientHello（带支持的 cipher suite + 随机数）→ ServerHello + 证书 → 客户端验证证书链 → 密钥交换（ECDHE）→ 生成会话密钥 → 对称加密通信。
- TLS 1.3 简化为 1-RTT，0-RTT 恢复。
- **追问：中间人怎么防？** → 证书链验证（CA 签名）+ 域名校验；证书固定（pinning）在 App/WebView 里能做。

### 2.4 Cookie 属性（和你登录态 / OAuth 相关）
- `Secure`：仅 HTTPS；`HttpOnly`：JS 读不到（防 XSS 窃取）；`SameSite=Strict|Lax|None`：防 CSRF，`None` 必须配 `Secure`。
- 跨域 iframe / WebView 场景第三方 Cookie 受限 → 我们用 token 放 header + 后端种一方 Cookie。
- **追问：token 存哪？** → 我们 access token 存内存 + refresh 走 HttpOnly Cookie；纯 localStorage 方案 XSS 风险高，但简单场景可接受。

### 2.5 跨域
- 同源 = 协议 + 域名 + 端口全同。
- 简单请求（GET/HEAD/POST 且 Content-Type 为 form 类）直接发，看响应头；非简单请求先 `OPTIONS` 预检，带 `Access-Control-Request-Method/Headers`。
- 响应头：`Access-Control-Allow-Origin`（不能 `*` 同时带 credentials）、`Allow-Credentials`、`Allow-Headers`、`Allow-Methods`、`Max-Age`（预检缓存）。
- **实践话术**：万兴用户中心有 WebView 内嵌页 + 微信 OAuth 回调，都是跨域场景；OAuth 回调走 redirect 不受 CORS 约束，但回调后 postMessage 回父页要校验 `event.origin`。
- 开发态：Vite `server.proxy` / Webpack devServer proxy，原理是服务端转发不受同源策略限制。

### 2.6 WebSocket（简历第 4 条 ★）
- 握手：`GET` + `Upgrade: websocket` + `Connection: Upgrade` + `Sec-WebSocket-Key` → 服务端 `101 Switching Protocols` + `Sec-WebSocket-Accept`（Key + GUID 的 SHA-1）。
- 之后是双工二进制帧，帧类型：文本/二进制/ping/pong/close。
- **实践话术**：行情推送用 WebSocket，我做了三件事：① 心跳 ping/pong + 超时判断断连；② 指数退避重连（1s→2s→4s，上限 30s）；③ 重连后拉一次快照补齐断线期间的数据。
- **追问：WebSocket vs SSE vs 轮询？** → WebSocket 双工、二进制友好（protobuf 需要它）；SSE 单向文本、基于 HTTP、自动重连；轮询最简单但浪费。
- **追问：wss 和 ws？** → wss 是 TLS 上的 WebSocket。

### 2.7 常见状态码
301 永久重定向（可缓存，POST 变 GET）/ 302 临时 / 304 协商命中 / 401 未认证（我们触发刷新 token）/ 403 无权限（我们触发 403 拦截页）/ 404 / 429 限流 / 502 网关错误 / 504 网关超时。

---

## 三、浏览器兼容（JD 第 2 条"对页面性能和浏览器兼容有丰富实践经验"）

### 3.1 简历锚点：专业技能"熟悉 jQuery 原生开发与跨浏览器兼容问题排查" + "三端多端适配"

两个真实案例，都来自万兴用户中心（PC 网页 + Windows/Mac 客户端 WebView 双形态运行）。

#### 案例一：iOS"全屏"后按钮被挤到下一行（字体放大导致的布局错乱）

**现象**：iPhone 用户点"全屏"后，页面上本来一行的按钮换行到下一行，布局错乱。

**根因（面试官要听的技术解释）**：
- iOS Safari 长期没有给页面提供标准 Fullscreen API（`requestFullscreen` 在 iPhone 上页面级不可用，只有视频元素在 iOS 16.4+ 支持）。用户看到的"全屏"其实是 **横屏 + 页面被拉伸铺满**，不是真正的全屏模式。
- 铺满过程中视口宽度变大，iOS 的**自动字体放大**（`-webkit-text-size-adjust: auto`，文本调整器 Text Autosizing）会按比例把正文字体放大，而我们的容器宽度是按 vw / 百分比走的，**字体放大的比例 > 容器变宽的比例**，文字撑开了按钮宽度，flex 一行放不下就折行了。
- Android Chrome 有标准 Fullscreen API，真全屏时不会触发这个放大，所以只在苹果用户上出现。

**解决**：
1. **在 html 层锁死字号缩放**：`html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }` 禁止系统自动放大字体；再配合 `max-font-size` / `min-font-size`（或用 `clamp()`）保证极端屏幕下字体不会无限放大或缩小。
2. **布局层兜底**：按钮容器加 `flex-wrap: nowrap` + `min-width: 0`，按钮设 `white-space: nowrap`；关键容器用 `max-width` / `min-width` 限制缩放范围，避免被内容撑破。
3. **结果**：全屏后按钮不再换行。

**追问准备**：
- **为什么 Android 没问题？** → Android Chrome 支持标准 Fullscreen API，真全屏不会触发字体放大；iOS 没有页面级全屏，是横屏铺满 + 系统字体放大。
- **`text-size-adjust: 100%` 和 `user-scalable=no` 区别？** → 前者只关系统的"自动字体放大"（Text Autosizing），用户手动双指缩放仍可用，不影响无障碍；后者禁掉用户缩放，有争议，我们不用。
- **`-webkit-` 前缀为什么要写？** → iOS Safari 对无前缀版本支持较晚，两个都写兼容旧版本。
- **如果面试官追问 iOS 版本** → 诚实：iOS 16.4 开始视频元素支持 fullscreen，页面级 `requestFullscreen` 更晚；我们当时的用户基数大部分还是旧版本，不能依赖这个 API。

#### 案例二：测试改 UA 就能用 PC 打开移动端页面 → 新增触屏嗅探

**现象**：测试同学在 PC 浏览器里把 user-agent 改成 iPhone，就能直接访问移动端页面，说明原来**只靠 UA 判断设备不安全**，也不可靠。

**根因**：
- UA 是客户端可任意修改的字符串，WebView 场景下客户端还会自定义 UA，所以单看 UA 既**可伪造**（安全问题）也**不可靠**（WebView UA 不标准）。

**解决（对应简历"UA + 屏幕宽度双维度设备嗅探"）**：
- 在 UA 基础上叠加**屏幕宽度阈值**（如 `< 768px` 视为移动端）做第二维度判断，两者任一命中走移动端路由；再配合 `max-width` / `min-width` 媒体查询兜底样式。
- 路由级分流：不同路由映射不同 layout，PC 端独立迭代不被移动端样式污染，实现"同一域名一套构建产物多端部署"。
- **可以补充的加强项**（被问"还能怎么做"时说）：`'ontouchstart' in window || navigator.maxTouchPoints > 0` 做**触屏嗅探**作为第三个信号；`window.matchMedia('(pointer: coarse)')` 判断主输入是触摸；服务端也做一次 UA 校验，前端判断只影响渲染、不承担安全职责。

**追问准备**：
- **为什么不是只看宽度？** → 折叠屏 / 平板 / PC 缩小窗口时宽度接近移动端，单看宽度会误判；所以双维度。
- **前端判断能当安全手段吗？** → 不能。前端嗅探只决定渲染哪套页面，真正的权限和数据安全由后端鉴权负责（呼应简历里"权限过滤下沉后端"那条）。
- **触屏嗅探一定准吗？** → 不一定，触屏笔记本、带鼠标的平板会误判，所以是多信号综合 + 路由兜底，不是单点依赖。
- **为什么要路由分流而不是纯响应式？** → 两端差异大（交互形态、页面裁剪、WebView bridge），响应式一套样式维护成本高；路由分流让 PC / 移动独立迭代，一套构建产物靠路由决定渲染哪套 layout。

### 3.2 兼容方法论（面试官想听的是"你怎么排查"）
1. **先定位**：看 Console 报错 + Can I use 查特性支持 + 判断是语法不支持还是 API 不存在。
2. **语法层**：Babel + browserslist；**API 层**：core-js / polyfill.io / 特性检测 `'IntersectionObserver' in window`。
3. **CSS 层**：autoprefixer、postcss-preset-env、`@supports` 渐进增强。
4. **运行时兜底**：特性检测 > UA 嗅探（和你 UA+宽度双维嗅探对比：那是业务路由需要，能力检测仍用特性判断）。
5. **构建约束**：`.browserslistrc` 写死目标，CI 跑 `eslint-plugin-compat`。

### 3.3 高频兼容题
- 移动端 1px 问题 → `transform: scale(0.5)` 伪元素或 `viewport` 的 `initial-scale` 按 dpr。
- 移动端点击 300ms 延迟 → `touch-action: manipulation` / `width=device-width` 已解决。
- iOS 输入框聚焦键盘弹起 → `scrollIntoView` + 延时。
- `position: fixed` 在 iOS WebView 键盘弹起失效 → 改 `absolute` + 外层容器。
- 图片 3px 空隙 → `display: block` / `vertical-align: bottom`。

---

## 四、页面性能（JD 第 2 条 · 你的王牌 ★★★）

### 4.1 指标（必背）
| 指标 | 含义 | 良好阈值 |
|---|---|---|
| TTFB | 首字节时间 | < 800ms |
| FCP | 首次内容绘制 | < 1.8s |
| LCP | 最大内容绘制（主内容可见） | **< 2.5s** |
| INP | 交互到下次绘制（替代 FID） | **< 200ms** |
| CLS | 累积布局偏移 | **< 0.1** |
| TTI | 可交互时间 | — |
| TBT | 总阻塞时间（主线程长任务） | — |

测量工具：Chrome DevTools Performance / Lighthouse / `PerformanceObserver`（`largest-contentful-paint`、`layout-shift`、`event` 条目）/ web-vitals 库 / 真实用户 RUM。

### 4.2 简历原文 ★："主导首页渲染优化方案：针对首页首屏存在接口串行等待与脚本全量加载、白屏时间过长的问题，通过接口并行聚合 + 路由级代码分割 + 骨架屏/关键内容优先渲染，将白屏时间从约 620ms 降至 144ms"

**90 秒讲法**：
> 问题：FXCORE 首页白屏约 620ms。我用 Performance 面板拆了时间，发现两块大头：一是首屏要 3-4 个接口，而且是串行的——前一个返回才能发下一个；二是脚本全量加载，首屏只用到行情看板，但把交易录入、设置这些模块都一起下了。
>
> 做了三件事：① 接口并行聚合——把没有依赖关系的接口用 Promise.all 并行，有依赖的推后端做成一个聚合接口（BFF），首屏一次请求拿全；② 路由级代码分割——Vue Router 懒加载 `() => import()`，首屏只加载行情看板 chunk，Vite 自动分包 + 预加载关键 chunk；③ 骨架屏 + 关键内容优先渲染，先出结构再填数据，用户感知更快。
>
> 结果：白屏 620ms → 144ms，交易席位批量接入时体验明显提升。

**追问准备**：
- **怎么测的？** → Performance 面板看 `navigationStart → first paint`，也用 `performance.getEntriesByType('paint')` 里的 `first-contentful-paint`，取多次平均；上线后用 `PerformanceObserver` 做轻量上报。
- **哪个贡献最大？** → 接口并行（串行等待大约占一半以上）。
- **代码分割后会不会有瀑布？** → 会，所以对路由 chunk 做 `<link rel="prefetch">` / Vite 的 `modulepreload`，并在空闲时预取。
- **骨架屏怎么做？** → 路由进入时先渲染骨架组件，数据到了再切换；骨架和真实布局一致避免 CLS。

### 4.3 简历原文 ★："十万级数据量图表渲染稳定性提升约 40%"
> 场景是 LLMOps 的训练指标监控，折线/散点到十万级点。做了：① `dataset` 替代 series data 直传，减少 ECharts 内部转换；② `sampling: 'lttb'` 降采样（保形状）；③ `large: true` 大数据模式；④ 按需引入 ECharts 模块（减小 bundle）；⑤ 实例用 `markRaw` 包，避免被 Vue 响应式劫持；⑥ 数据更新用 `setOption` 带 `notMerge: false` 增量合并。
- **追问：为什么 markRaw？** → ECharts 实例内部有大量属性和循环引用，被 Proxy 深度劫持会严重拖慢初始化。

### 4.4 简历原文 ★："高频行情刷新重构，封装统一行情数据适配层，屏蔽 REST 与 WebSocket 数据源差异，实现图表增量渲染与多周期灵活切换"
> 背景：行情 WebSocket 数据无序到达，之前是来一条就全量重绘，多周期切换时数据错乱。
> 做法：① 数据源与视图隔离——REST 快照和 WS 增量统一成一个 `MarketDataStore`，对外只暴露订阅接口；② 按 tick 增量渲染，只更新变化的 series 数据，不重建 option；③ rAF 合并同一帧内的多次更新；④ 多周期切换时用本地缓存 + 按时间窗口聚合。
- **追问：增量渲染怎么保证不乱序？** → 用序号/时间戳去重排序，旧 tick 丢弃。

### 4.5 性能优化通用清单（被问"你一般怎么做性能优化"）
- 网络：CDN、HTTP/2、强缓存 + contenthash、gzip/brotli、图片 WebP + 懒加载 + 尺寸适配。
- 体积：Tree-shaking、按需引入、代码分割、依赖分析（`rollup-plugin-visualizer`）、 moment→dayjs。
- 渲染：虚拟滚动（你万级列表经验在 v3 已删，谨慎提——只说"了解"）、防抖节流、`v-memo`、`shallowRef`、避免主线程长任务。
- 度量：先测后优化，每次只改一项看指标。

---

## 五、Vue 响应式（JD 第 5 条 · Vue/React 熟练其一）

### 5.1 Vue2 vs Vue3 响应式 ★
| | Vue2 | Vue3 |
|---|---|---|
| 实现 | `Object.defineProperty` 劫持 getter/setter | `Proxy` 代理整个对象 |
| 新增/删除属性 | 需 `Vue.set` / `Vue.delete` | 直接支持 |
| 数组索引/length | 不支持（重写了 7 个变异方法） | 直接支持 |
| 嵌套 | 初始化时递归劫持（性能开销） | **惰性递归**（访问时才代理） |
| Map/Set | 不支持 | 支持（Vue 3.x 用 `reactive` 包装） |
| 性能 | 初始化慢 | 初始化快，代理有微小开销 |

### 5.2 ref vs reactive
- `ref`：任意值，访问要 `.value`，重新赋值不丢响应式（因为 `.value` 是 setter）。适合基本类型、需要整体替换的对象、组件实例/DOM 引用。
- `reactive`：对象类型，直接访问，但**解构会丢响应式**、整体重新赋值会丢引用。适合表单等结构固定的对象。
- 解构 reactive 要用 `toRefs` / `toRef`。

### 5.3 computed vs watch vs watchEffect
- `computed`：有缓存，依赖不变不重算，必须有返回值，不要有副作用。
- `watch`：监听指定源，可拿 `oldValue`，默认惰性，`immediate` / `deep` / `flush: 'post'`。
- `watchEffect`：立即执行，自动收集依赖，拿不到旧值。
- **场景**：搜索关键词防抖用 `watch` + `debounce`；派生数据用 `computed`；副作用（请求、DOM 操作）用 `watchEffect`。

### 5.4 nextTick 原理
Vue 的 DOM 更新是**异步批量**的：数据变化后把 watcher/render effect 推入队列，在微任务里去重后统一执行（Vue 3 用 `Promise.resolve().then`），`nextTick` 就是在这个队列后面追加回调。所以改完数据想拿 DOM 要等 `nextTick`。

### 5.5 组件通信
props / emits / `v-model`（Vue 3.4 `defineModel()`）/ provide-inject / Pinia / 作用域插槽 / `expose` / `$refs` / 事件总线（不推荐）。

### 5.6 Vue3 性能相关 API
- `v-memo`：缓存模板片段，依赖数组不变跳过 diff。
- `shallowRef` / `shallowReactive`：只代理顶层，大列表可用。
- `markRaw`：跳过代理（ECharts、Mapbox、Cesium 实例**都必须包**，否则初始化极慢）。
- `keep-alive`：组件缓存，列表页→详情页返回不重渲染。
- `defineAsyncComponent` + `Suspense`：异步组件。

### 5.7 Vue3 diff
- 静态提升（静态节点提升到 render 外）、Patch Flag（编译时标记动态属性类型）、Block Tree（动态节点收集到 block，跳过静态比对）、`key` 做 map 复用 + 最长递增子序列减少 DOM 移动。
- **`key` 为什么不能用 index？** → 插入/删除时 index 变化导致错误复用，状态错乱。

### 5.8 Vue vs React（面试官可能问"你两个都用，说说区别"）
- 响应式 vs 不可变：Vue 追踪依赖自动更新；React 靠 `setState` 触发 + 手动 `useMemo/useCallback`。
- 模板 vs JSX：模板编译期可以做静态优化；JSX 灵活但运行时开销大。
- Hooks 限制：React 有调用顺序限制；Vue 组合式 API 可以条件调用（`watch` 等）但 `ref` 等仍有 best practice。
- 我的实际：万兴 Vue2/3 全家桶 + Pinia/Vuex，DevFlow 个人项目用 React 19 + React Query（如果被问到）。

---

## 六、工程化 / 模块化 / 前后端分离（JD 第 5、6 条）

### 6.1 Vite 为什么快 ★
- **dev**：基于浏览器原生 ESM，**不打包**，按需编译请求的模块；依赖用 esbuild 预构建（Go 写的，比 JS 快 10-100 倍）；HMR 不随项目变大变慢（模块级热更）。
- **build**：Rollup 打包，Tree-shaking、代码分割。
- **追问：Vite 和 Webpack 区别？** → Webpack 是 bundle 思路，先全量构建再启动；Vite 是 ESM 思路，边跑边编译。生产 Vite 用 Rollup。
- **追问：Vite 的 HMR 原理？** → 服务端 watch 文件变化，通过 WebSocket 推 `hot-update` 消息，客户端 HMR runtime 用 `import.meta.hot.accept` 注册的回调做模块替换，不用整页刷新。

### 6.2 Webpack 核心
- entry / output / loader（处理非 JS 资源，从下到上、从右到左执行）/ plugin（基于 Tapable 事件流，作用于整个构建生命周期）/ mode。
- 构建优化：`thread-loader` 并行、`cache` 持久化缓存、`splitChunks` 分包、`DllPlugin`（现在用得少了）、`externals` + CDN。

### 6.3 Tree-shaking 原理
- 基于 ESM **静态结构**（`import`/`export` 在编译期确定），Rollup/Webpack 做可达性分析，去掉没被引用的 export。
- 前提：无副作用 → `package.json` `"sideEffects": false`，生产模式默认开启；CommonJS 动态 `require` 无法静态分析，所以不能 tree-shake。
- **实践**：ECharts 按需引入 `import { LineChart } from 'echarts/charts'`；Element Plus 用 `unplugin-vue-components` 自动按需。

### 6.4 模块化
- ESM vs CommonJS：ESM 编译期加载、值引用、同步；CJS 运行时加载、值拷贝、可动态。
- 循环依赖：ESM 用引用绑定，执行时可能拿到 undefined（TDZ）；CJS 拿到部分导出。
- 项目里的模块化：`utils/` 纯函数、`composables/` 组合式逻辑、`api/` 按业务域拆、路径别名 `@/`。

### 6.5 前后端分离 / 规范
- 统一响应 `{ code, data, message }`；axios 拦截器：请求注入 token，响应拦截 401 → 刷新 token → 重放请求（用队列防止并发刷新），403 → 跳无权限页，其他 code → 全局消息 + 错误码映射文案（**简历里"推动设备超限状态码统一映射文案"就是这块**）。
- 联调：Apifox/Swagger 看接口文档，Mock（mock.js / Apifox mock），约定字段命名和分页格式。
- Git 协作：feature 分支 → MR/PR → code review → squash merge；commit 规范 `feat/fix/perf/refactor`；rebase 保持线性；`.gitattributes` 锁换行符。

### 6.6 qiankun 微前端 + HMR 沙箱劫持（简历原文 ★★★ 必背）

**简历原文**：
> "针对 qiankun 微前端子应用 HMR 被沙箱劫持导致热更新失效、反复整体刷新阻塞联调的问题，定位并修复（dev 关闭沙箱 / 改 Vite 联邦），单次保存-预览从约 15s 降至约 2s，开发联调效率提升约 40%。"

**90 秒讲法**：
> 订阅授权管理系统用的是 qiankun 微前端，我是子应用。开发时有个问题：保存代码不热更新，而是整个子应用刷新，一次 15 秒左右，一天下来联调非常慢。
>
> 排查分四步：① 先看终端，有 recompile 日志，说明文件 watch 和编译正常；② 浏览器 Network 看，`hot-update.json` 请求有发出，说明 HMR 服务端推送正常，但页面没有做模块替换；③ 那问题在客户端 runtime。qiankun 的 JS 沙箱（proxySandbox）是用 Proxy 代理了一个 fake window 给子应用，Vite 的 HMR client 在子应用里初始化时，访问 `window.__vite_plugin_react_preamble_installed__` 这类全局变量、以及创建 WebSocket 时拿到的是 fake window，HMR runtime 注册的 `import.meta.hot.accept` 回调执行环境不对，热替换失败，退化成整页刷新。
>
> 修复：① 开发态关闭 qiankun 沙箱——`start({ sandbox: false })`，本地开发不需要隔离，生产仍保留；② 把部分需要共享的模块改成 Vite 的 Module Federation（联邦），共享依赖走联邦而不是沙箱代理。修完保存到预览 2 秒左右，联调效率提升约 40%。

**追问准备**：
- **qiankun 沙箱是什么？** → JS 沙箱：Proxy 代理 fake window，子应用的全局变量写在 fake window 上，卸载时清空；CSS 沙箱：`scoped`（给选择器加前缀）或 `strictStyleIsolation`（shadow DOM）。
- **qiankun 原理？** → 基于 single-spa，HTML Entry：主应用 fetch 子应用 HTML，解析出 entry script 和 CSS，执行 script 时经过沙箱包装，代理 window。
- **dev 关闭沙箱安全吗？** → 安全，本地只有自己一个子应用，没有隔离需求；生产环境沙箱是合规要求（多子应用），必须保留。
- **为什么不整体换掉 qiankun？** → 主应用和接入规范是团队定的，推不动整体迁移；联邦只解决共享模块的问题，沙箱在 dev 关掉是改动最小的方案。
- **qiankun vs Module Federation？** → qiankun 是**应用级**隔离（沙箱、路由、样式）；MF 是**模块级**共享（运行时共享依赖、独立部署）。
- **Vite 子应用接 qiankun 有什么坑？** → Vite ESM 的 script 不能被 qiankun 的 HTML Entry 直接执行（需要 `vite-plugin-qiankun`）；HMR 沙箱劫持就是我遇到的。
- **15s → 2s 怎么测的？** → 保存文件到页面反映变化，用 Performance 录制或手动计时多次取平均。

---

## 七、可能被问到的"为什么"类问题（和这几块相关）

- **"你简历写精通 HTML/CSS/JS，精通到什么程度？"** → 谦逊接法：精通不敢说，但常见布局、BFC、重排重绘、事件循环、闭包原型链这些能讲清楚，并且有实际排查经验——直接举 iOS 全屏字体放大和 UA 嗅探两个案例。
- **"说一下你遇到过的最难的兼容问题？"** → 案例一（iOS 全屏按钮换行）：现象 → 根因（没有页面级全屏 API，横屏铺满 + Text Autosizing 字体放大）→ 修复（`text-size-adjust: 100%` + `max/min-width` + `nowrap`）→ 验证。
- **"你性能优化这么多，怎么证明是你的功劳？"** → 说明个人边界：首页优化是我主导的（方案设计 + 实施），protobuf 是我推动前后端一起做的，错误边界是我设计的组件。
- **"如果让你做一个地图页面，性能上你会注意什么？"** → 把地图当可视化：瓦片按需加载（和虚拟滚动同思路）、实例 markRaw、数据更新节流到 rAF、分层渲染只重绘变化层、大点位用聚合或 Canvas 层。

---

## 八、考前 10 分钟速记

| 数字/词 | 对应 |
|---|---|
| 620ms → 144ms | 首页白屏：接口并行 + 路由分割 + 骨架屏 |
| 8KB → 2KB | protobuf 替代 JSON |
| 15s → 2s / +40% | qiankun HMR 沙箱劫持修复 |
| -40% | 十万级图表：dataset + lttb + large + markRaw |
| LCP < 2.5s / INP < 200ms / CLS < 0.1 | Core Web Vitals |
| Proxy / 惰性递归 | Vue3 响应式 |
| hot-update.json 有但没替换 | HMR 沙箱劫持的判断依据 |
| ESM 静态 + sideEffects:false | Tree-shaking |
| Secure / HttpOnly / SameSite | Cookie 三属性 |
| `text-size-adjust: 100%` | iOS 全屏按钮换行：禁系统字体放大，用户手动缩放不受影响 |
| UA 可伪造 → UA + 宽度双维嗅探 | 用户中心三端适配案例 |
