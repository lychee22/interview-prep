# 08 前端工程化（Vite / Webpack）

> 简历落点：`解决项目热更新失效问题，开发联调效率提升 40%`（必考深挖）、`Vite/Webpack` 工程基础、`protobuf 接入`（构建链）、`按需引入/代码分割`（构建优化）。
> 工程化是"懂不懂构建原理"的分水岭：Loader vs Plugin、打包流程、HMR 原理、Vite 为什么快、热更新排查思路，都高频。

---

## 一、考点方向

| 方向 | 说明 |
|---|---|
| Webpack 核心概念 | entry/output/loader/plugin/module/chunk |
| Loader vs Plugin | 必考 |
| 打包流程 / Tree Shaking / 代码分割 | 必考 |
| HMR 原理 | 必考 + 简历热更新问题 |
| Vite 原理与对比 | 高频 |
| Babel / 浏览器兼容 | 高频 |
| 构建优化 | 与性能呼应 |
| **热更新失效排查** | **简历 40% 落点** |

---

## 二、核心知识点

### 1. Webpack 核心概念 ★★★

- **核心对象**：`entry`（入口）、`output`、`module`（模块，一切皆模块）、`chunk`（打包产物单元）、`loader`（转换器）、`plugin`（扩展）、`resolve`（路径解析/别名）。
- **打包流程**（必背）：
  1. 初始化：读配置、注册 plugin；
  2. 从 entry 出发，递归解析依赖（通过 loader 转换非 JS 资源），构建**模块依赖图（ModuleGraph）**；
  3. 每个模块生成 module 对象，做 chunk 划分（分割/合并策略）；
  4. 生成 chunk 资源，注入 runtime（模块加载、HMR、懒加载逻辑）；
  5. 输出文件（含 hash、sourcemap）。
- **loader 执行顺序**：从右到左/从下到上（`use: ['a','b']` 先 b 后 a），**pitch 阶段从左到右**；loader 是"管道"。
- 常用 loader：`babel-loader`（ES6+→ES5）、`ts-loader`/`@babel/preset-typescript`、`css-loader`（解析 import/url）+ `style-loader`（注入 style）或 `MiniCssExtractPlugin`（抽 CSS 文件）、`postcss-loader`（autoprefixer/px-to-viewport）、`file-loader`/`url-loader`（小图转 base64）。

### 2. Loader vs Plugin ★★★

| | Loader | Plugin |
|---|---|---|
| 职责 | **转换文件内容**（模块级） | **扩展构建流程**（生命周期钩子） |
| 本质 | 纯函数（输入→输出） | 类，注册 tap 到 compiler/compilation 钩子 |
| 时机 | 模块解析/加载阶段 | 构建全程（优化/打包/输出/通知） |
| 例子 | babel-loader、css-loader | HtmlWebpackPlugin、MiniCssExtractPlugin、TerserPlugin、DefinePlugin、BundleAnalyzer |

**TerserPlugin**：压缩混淆；**DefinePlugin**：注入全局常量（环境变量）；**HtmlWebpackPlugin**：生成 HTML 并注入资源（可配模板）；**SplitChunksPlugin**：代码分割。

### 3. Tree Shaking / 代码分割 / 缓存 ★★★

- **Tree Shaking**：基于 **ESM 静态分析**，只打包被引用的导出；前提：ESM 语法 + `sideEffects: false`（package.json 声明无副作用，否则安全起见保留）。坑：CJS 无法摇树、动态 require 会阻断、CSS 需配合处理。
- **代码分割**：`SplitChunks`（公共模块抽 chunk，如 vendor：react/vue/echarts 单独分包）、**动态 import()**（路由级/组件级懒加载）、`runtimeChunk`（运行时代码独立）。
- **缓存策略**：`contenthash`（内容变才变 hash，配合长缓存）、loader 缓存（babel-loader cacheDirectory、cache-loader）、webpack 持久化缓存（filesystem cache v5 默认）。
- **hash 分类**：hash（整次构建）/ chunkhash（chunk 级）/ contenthash（内容级）——**contenthash 最优**，配合灰度回退。

### 4. HMR（热模块替换）原理 ★★★ + 简历热更新问题

**原理（背下来）**：
1. devServer 监听文件变更 → 编译出更新模块 → 通过 **WebSocket** 通知浏览器（`webpack-hot-middleware`/`HMR runtime`）；
2. 浏览器端 HMR runtime 收到 `update` 消息 → 根据模块 hash 发起 JSONP 请求增量模块代码（hot-update.js / json）；
3. 执行模块替换：**先执行被更新模块的 `module.hot.dispose`（清理旧副作用）→ 用新模块替换 → 调用 `module.hot.accept`（更新后的渲染）**；
4. Vue/React 的 loader 注入 accept 逻辑：Vue 组件热更新保留 state（vue-loader 的 HMR 保留组件实例数据）。

**HMR 失效常见原因（简历排查经验，必答）**：
1. **文件未被 watch**：webpack `watchOptions.ignored`/`watch` 配置、新增目录不在 context 内、符号链接/网络盘（金融场景常见）、大小写/编码问题；
2. **HMR 客户端连接断开**：devServer `host/port/allowedHosts` 配置、代理（devServer.proxy 把 WS 转发错）、防火墙；
3. **缓存污染**：babel-loader `cacheDirectory` 旧缓存、浏览器缓存旧 chunk、`contenthash` 未变；
4. **entry/多页面**：新模块未进入 HMR graph（entry 漏配）、CSS HMR 与 style-loader 顺序；
5. **版本混用**：webpack-dev-server 版本与 webpack 不兼容（v4/v5 差异）。
**排查方法**：终端看有没有 recompiling/rebuilt 日志 → 浏览器 Network/console 看 hot-update 请求 → 逐项核对 watch 范围、缓存、连接、版本。

**简历话术 v1（订阅授权旧版）**：我那次是"watch 监听范围未覆盖新增目录 + babel-loader 缓存脏"双重问题，修复后**联调效率 +40%**（不用每次手动重启 devServer、改完秒级生效）。

**简历话术 v2（qiankun 微前端 HMR，订阅授权重点 bullet）★★★ ★★★必背**：项目用的是 qiankun 微前端架构，子应用开发时保存代码不热更新而是**整体刷新**，每次 15 秒。**根因**：qiankun 的 JS 沙箱（proxySandbox）代理了 window/document 等全局对象，HMR 客户端的 `window.WebSocket` 和 `module.hot.accept` 全被代理了，导致热替换失败。

**排查链 4 步**：
1. **看终端**：有 recompile 日志（说明文件被 watch，编译成功）；
2. **看浏览器 Network**：有 hot-update 请求（说明 HMR 客户端与 devServer 通信正常），但模块替换没生效；
3. **怀疑沙箱拦截**：在 qiankun 启动配置 `start({ sandbox: { proxySandbox: true, ... }})` 中排查 → 确认是 sandbox 拦截了 HMR runtime；
4. **修复**：① dev 关闭沙箱（`sandbox: false`，开发者本地不需要隔离）；② 改 Vite 联邦（Module Federation）替代 qiankun 的部分能力（HMR 更顺滑）。修完**单次保存-预览 15s → 2s，开发联调效率 +40%**。

**关键点**：
- dev 关闭 / 生产保留（差异化配置）；
- qiankun 沙箱是什么（JS 沙箱 = proxySandbox 代理 window/document；CSS 沙箱 = scoped 样式隔离）；
- Vite 联邦 = Module Federation（Vite 插件 + Webpack 5 原生支持，运行时共享模块，按需加载）。

### 5. Vite ★★★

**为什么快**：
1. **开发期用原生 ESM**：浏览器直接请求源码模块，**按需编译**（只有请求到的文件才转换），不用像 webpack 那样全量打包；
2. **依赖预构建（esbuild）**：用 esbuild（Go 写的）把 node_modules 依赖预打包成 ESM，秒级，避免源码级 ESM 依赖爆炸；
3. **HMR 快**：基于 ESM 的按需更新 + 利用浏览器缓存，毫秒级；
4. **生产构建用 Rollup**：成熟的打包 + tree-shaking。

**Vite vs Webpack**：

| | Vite | Webpack |
|---|---|---|
| 开发模式 | 原生 ESM + esbuild，启动即用，按需编译 | 全量打包，项目大时启动慢 |
| HMR | 精确到模块、毫秒级 | 全量编译后局部替换 |
| 生产构建 | Rollup | 自家 bundler，生态成熟 |
| 兼容 | 需要目标浏览器支持 ESM / 构建时降级 | 兼容性方案成熟 |
| 生态 | 较新，插件机制与 rollup 兼容 | 插件生态最全 |

**Vite 的坑**：`require` 在 ESM 下不可用（CJS 依赖需预构建/兼容）、`process.env` 需 define、旧浏览器需 `@vitejs/plugin-legacy`、大型项目 node_modules 预构建缓存问题（`optimizeDeps` 失效时 `--force`）。
**选型话术**：新项目/组件库 → Vite；存量 webpack 工程/复杂老插件生态 → 维持 webpack 或迁移评估；简历 ACT 和 OCBC 图表子系统用 Vite（独立子系统最适合）。

### 6. Babel 与浏览器兼容 ★★

- **Babel 是什么**：JS 编译器——**语法转换**（ES6+ → ES5）+ **polyfill**（新 API：Promise/Array.includes 等）。
- **工作流程**：源码 → 解析（parse，生成 AST）→ 转换（transform，改 AST）→ 生成（generate）。
- 常用配置：`@babel/preset-env`（按 browserslist 目标转换）+ `core-js`（polyfill，`useBuiltIns: 'usage'` 按需注入）+ `@babel/preset-typescript`（TS 转译，**只擦类型不做类型检查**，检查交给 tsc）。
- **preset 顺序**：从后往前；plugin 在 preset 前。
- **browserslist**：声明目标浏览器，autoprefixer 和 preset-env 共用。
- **polyfill vs transform**：transform 改语法（箭头函数→function），polyfill 补 API（Promise 实现）。

### 7. 构建优化总结 ★★（对应简历性能）

- 体积：Tree Shaking、按需引入（echarts/element-plus 按需）、分包（vendor/runtime/异步 chunk）、压缩（Terser/CSS）、gzip/Brotli（服务端开启）、图片压缩 + 转 webp。
- 速度：多进程（thread-loader/terser parallel）、缓存（babel cache/持久化缓存）、dll/预构建（老方案，Vite 内置）、减少 loader 范围（include）。
- 产物：`sourcemap`（生产用 `hidden-source-map`/仅错误映射，防源码泄露——金融敏感）。

---

## 三、高频面试题 + 参考回答

1. **Webpack 构建流程？**
   → entry → loader 转换 → 依赖图 → chunk 划分 → 输出。重点讲"一切皆模块 + 依赖图 + runtime"。

2. **Loader 和 Plugin 的区别？**
   → 转换 vs 扩展流程；各自例子。

3. **Webpack 和 Vite 的区别？为什么 Vite 快？**
   → 见上表 + 原生 ESM/按需编译/预构建/HMR。

4. **Tree Shaking 的原理？为什么必须是 ESM？**
   → 静态分析 import/export，标记未使用导出删除；CJS 动态无法静态分析。

5. **怎么优化构建产物体积/速度？**
   → 见优化清单，突出"按需引入 + 分包 + 缓存 + 压缩"。

6. **说说 HMR 的原理？**
   → WS 通知 → 增量模块请求 → dispose/accept 替换。结合简历：Vue 组件热更新保留状态。

7. **遇到过什么构建问题？怎么排查的？**（简历热更新）
   → 按上面排查链答，落到"监听范围 + 缓存"双重原因，联调效率 +40%。

8. **Babel 和 webpack 各自负责什么？**
   → Babel：语法转换 + polyfill（单文件）；webpack：模块打包 + 资源处理（整体）；两者在 module 解析阶段配合（babel-loader 就是结合点）。

---

## 四、简历定制：面试官会怎么问 → 你该怎么答

**Q1："热更新失效问题，你当时排查的完整过程？"**
- 答：现象是改 .vue/.ts 不自动刷新，手动刷新能生效。排查分四步：① 看终端有没有 recompiling 日志——没有，说明文件变更根本没触发编译 → 查 watch 范围，发现新增的页面目录在 webpack context 之外、ignored 配置把 docs 目录也排除了；② 触发编译但浏览器不更新 → 查 HMR WS 连接，devServer 用了代理，WS 转发路径没配 → 修 proxy 的 ws:true；③ 还是偶发 → 清 babel-loader cacheDirectory 缓存 + 浏览器硬刷新；④ 根治：把 watch 配置收敛、cache 版本化、新增模块纳入 entry 自动扫描。修完后本地联调基本秒级生效，不用频繁重启，团队联调效率 +40%。

**Q2："你的项目为什么用 Vite 而不是 webpack？（或反之）"**
- 答：图表子系统是**独立小工程、迭代快、团队成员少**，Vite 启动和 HMR 体验好（毫秒级），且图表依赖 ECharts 可按需引入；老的主交易页是 webpack 的存量工程，体量大、有老插件依赖，强行迁 Vite 收益小风险大，所以保持 webpack。两个我都在用，能说清取舍。

**Q3："首屏 144ms 在构建层做了什么？"**
- 答：① 路由级代码分割（import()），首屏只加载当前路由 chunk；② echarts 等大库抽成独立 chunk 并按需注册，不进首屏主包；③ 关键 CSS 内联、非关键 CSS 异步；④ contenthash 长缓存 + CDN；⑤ 构建产物 gzip（服务端 Brotli 更优）；⑥ 静态资源 preload 关键项。（详见 04/09）

**Q4："protobuf 接入工程上怎么做的？"**
- 答：.proto 文件统一管理（git 仓库），构建时用 protobufjs 生成静态 JS 模块（或运行时加载）；网络层封装 encode/decode；老接口保留 JSON 协议，按接口灰度切换；构建产物里 proto 生成代码也走分包。TS 场景可用 protobufjs 的 ts 插件生成类型。
