# 06 React 与组件化

> 简历落点：`iframe 微前端渐进式集成方案，将 React 图表子系统嵌入存量 jQuery 交易页`（OCBC 项目）。
> 简历以 Vue 为主、React 为辅，但**面试官很可能盯住"jQuery 存量页 + React 子系统 + postMessage"这个架构问题深挖**。React 基础按中高频准备，集成方案按必考重点准备。

---

## 一、考点方向

| 方向 | 说明 |
|---|---|
| JSX / 组件 / 渲染机制 | 基础必考 |
| Hooks | 高频（函数组件时代核心） |
| 组件通信 / 状态管理 | 高频 |
| React 生命周期（类组件） | 了解（新项目少用） |
| React vs Vue 对比 | 高频辨析题 |
| **React 嵌入 jQuery 存量页** | **简历核心，必考深挖** |

---

## 二、核心知识点

### 1. JSX 与渲染 ★★

- JSX = JS 语法糖，编译成 `React.createElement(type, props, children)`；**不是 HTML**（属性 camelCase：`className`、`htmlFor`）。
- **React 元素 vs 组件**：元素是描述（对象），组件是函数/类返回元素。
- 条件渲染：`&&`（注意 `0 && ...` 渲染 0 的坑）、三元、变量。
- 列表渲染必须 `key`（同上章 key 的道理）；diff 用 key 复用。

### 2. 组件与 Props ★★

- 函数组件（推荐）/ 类组件（了解生命周期：constructor → render → componentDidMount → shouldComponentUpdate → componentDidUpdate → componentWillUnmount）。
- **props 单向数据流**、不可变；`children` 组合。
- 受控 vs 非受控组件：受控 = 值由 state 控制（value + onChange）。

### 3. Hooks ★★★（必考）

- **useState**：状态；更新是**异步批量**的（React 18 自动批处理）；更新函数 `setCount(c => c+1)`。
- **useEffect**：副作用（请求/订阅/DOM 操作/定时器）；依赖数组控制执行；**返回清理函数**（卸载时执行：清定时器/取消订阅——对应图表实例 dispose）。
  - 空依赖 `[]` = 挂载时执行一次；依赖变化才重跑；`useEffect` 执行时机在渲染提交后（不影响首屏的同步绘制）。
- **useMemo / useCallback**：缓存计算结果/函数引用，避免子组件因引用变化重渲；**依赖必须正确**，否则脏数据。
- **useRef**：可变引用（不触发重渲）+ 访问 DOM；**注意与 useState 的区别**。
- **自定义 Hook**：`useXxx` 封装逻辑复用（和 Vue composable 思想一致）——简历可以讲"把图表初始化/事件/销毁封装成 useChart"。
- **React 18**：并发特性（useTransition、useDeferredValue）、`createRoot`、自动批处理。
- **useEffect vs useLayoutEffect**：useLayoutEffect 在 DOM 变更后同步执行（避免闪烁，如测量布局）；useEffect 异步，绝大多数场景用 useEffect。

### 4. 组件通信与状态 ★★

- 父→子 props；子→父 回调；跨层级 Context（`createContext` + `useContext`）；复杂状态 Redux/Zustand（Redux Toolkit 现代写法）；全局弹框/消息用 Context + 命令式 API。
- **状态提升**（lifting state up）：兄弟共享状态提升到公共父级。

### 5. 性能优化（React 侧）★★

- memo（浅比较 props）避免无谓重渲；useCallback/useMemo 配合；
- 列表虚拟化（react-window/react-virtualized）；
- **懒加载**：`React.lazy` + `Suspense`（路由级）；
- 避免内联对象/函数造成子组件每次重渲；
- React DevTools Profiler 定位瓶颈。

### 6. React vs Vue 对比 ★★★（高频大题）

| 维度 | React | Vue |
|---|---|---|
| 模板 | JSX（JS 表达式，更灵活） | 模板（HTML 语法，更易读）+ JSX 支持 |
| 响应式 | 手动状态 + setState 触发重渲（不可变数据） | 自动依赖追踪（可变数据，defineProperty/Proxy） |
| 更新粒度 | 组件级重渲（靠 memo 优化） | 依赖级精确更新（模板编译时标记） |
| 状态管理 | Redux/Zustand/Context | Vuex/Pinia/provide-inject |
| 生态/范式 | 函数式、Hooks 为主流 | Options + Composition |
| 学习曲线 | JSX + Hooks 概念多 | 模板直观、API 丰富 |
| 适用 | 大型复杂交互、跨平台 RN | 快速交付、中后台、国内团队主流 |

**答题框架**：先给核心哲学差异（"数据驱动视图的两种实现"：React 显式 setState + 不可变，Vue 隐式依赖追踪 + 可变），再展开具体点，最后落到自己项目（Vue 为主 + React 图表子系统共存）——证明两种都实际用过。

### 7. React 嵌入 jQuery 存量页 ★★★（简历核心，重点准备）

**背景**：OCBC 交易平台是多年 jQuery 存量系统，图表模块要用 React 重构，但不能推翻重建。

**方案（iframe 微前端）**：
```
jQuery 主页面（父窗口）
   └── <iframe src="react-app"> React 图表子系统（子窗口）
       通信：postMessage（双向）+ 登入态透传
```

**为什么选 iframe 而不是直接挂载 React 到 jQuery 页面？**
1. **隔离**：React 子系统独立构建/部署/依赖（React 版本、webpack 配置互不干扰），jQuery 全局变量/插件不会污染 React；
2. **渐进式**：图表子系统独立迭代，主页面零改造，风险可控；
3. **权限/容器**：金融后台对权限、白名单、审计要求高，iframe 天然形成边界；
4. 缺点也答：通信成本、加载开销、SEO 无要求（内网后台）、路由/滚动条割裂——**权衡后 iframe 最稳**。

**通信协议设计（必背）**：
```js
// 消息类型枚举
const MSG = { INIT_SESSION: 'init_session', RENDER_CHART: 'render_chart', CHART_CLICK: 'chart_click', LOGOUT: 'logout' };

// 父 → 子：登入态透传（token 不进 URL，防泄漏）
iframeEl.contentWindow.postMessage(
  { type: MSG.INIT_SESSION, token, user: {...} },
  'https://react-sub.chart.example.com'   // 显式 targetOrigin
);

// 子 → 父：图表点击穿透回主页面
window.parent.postMessage({ type: MSG.CHART_CLICK, payload: {...} }, parentOrigin);

// 接收端统一校验 origin + 白名单
window.addEventListener('message', e => {
  if (!ALLOWED_ORIGINS.has(e.origin)) return;
  switch (e.data?.type) { ... }
});
```

**登入态透传细节**：
- 为什么不用共享 Cookie：跨域 iframe 的第三方 Cookie 被浏览器策略限制（SameSite=Lax/None 限制、ITP），且 token 放 URL 有泄露风险；
- 流程：父页登录态就绪 → postMessage 初始化会话 → 子页校验后建立内存会话 → ack；父页登出/令牌刷新 → 广播同步；子页接口 401 → 通知父页跳登录。
- **安全**：targetOrigin 白名单、e.origin 校验、token 仅内存持有（+ HttpOnly Cookie 兜底）、消息协议版本号。

**渐进式改造的后续步骤（展示思考深度）**：先 iframe 隔离运行 → 稳定后小范围把 iframe 换成同页挂载（React 18 createRoot 挂到 jQuery 页指定容器）→ 逐步迁移其他模块 → 最终统一工程。面试官会喜欢"有路线图"的答案。

---

## 三、高频面试题 + 参考回答

1. **React 的函数组件和类组件区别？为什么推荐函数组件？**
   → 函数组件轻量、无 this、Hooks 复用逻辑；类组件有生命周期/this 绑定问题；现在官方主推函数组件 + Hooks。

2. **useEffect 的依赖数组怎么用？为什么不能漏依赖？**
   → 依赖决定副作用何时重跑；漏依赖 = 闭包捕获旧值（stale closure）；空数组只挂载执行；函数依赖用 useCallback 稳定引用。

3. **useMemo 和 useCallback 区别？什么时候用？**
   → useMemo 缓存值、useCallback 缓存函数引用；配合 React.memo 减少子组件重渲；不要过度使用（本身有开销）。

4. **React 中如何避免组件不必要的重渲染？**
   → memo、useMemo/useCallback、状态提升到合适层级、key 稳定、列表虚拟化、React.memo 浅比较注意对象字面量。

5. **React 和 Vue 的区别？**（大题，见对比表）

6. **为什么不用共享 Cookie 给 iframe 传登录态？**（简历定制）
   → 第三方 Cookie 被浏览器限制（SameSite、Safari ITP），不稳定；token 进 URL 有泄露；postMessage + 内存会话更可控。补充：我们还会校验消息来源和协议。

7. **React 18 的并发特性了解吗？**
   → 自动批处理、useTransition（低优先级更新不阻塞输入）、useDeferredValue（延迟派生值）、Suspense。了解即可，可诚实说"生产场景主要用了批量更新带来的收益"。

---

## 四、简历定制：面试官会怎么问 → 你该怎么答

**Q1："把 React 图表子系统嵌进 jQuery 交易页，除了 iframe 还有别的方案吗？为什么最终选 iframe？"**
- 答：候选方案三个：① 直接挂载（createRoot 挂到指定容器）——最轻，但 React 和 jQuery 全局冲突风险高、部署耦合、两套依赖互相污染，金融系统稳定性要求高不敢冒；② 微前端框架（qiankun/Module Federation）——能力全但引入成本高，存量 jQuery 页不是标准的应用入口，改造成本大，团队初期也用不上全部能力；③ iframe——隔离彻底、独立部署、最小侵入。我选了③，并设计了 postMessage 通信协议 + 登入态透传 + origin 白名单。后续演进路线是：iframe 稳定后，把简单场景切到同页挂载验证，最终按模块逐步迁移。

**Q2："postMessage 通信怎么保证安全？"**
- 答：四层：① targetOrigin 显式指定白名单域，绝不传 '*'；② 接收端校验 e.origin 是否在白名单；③ 消息带 type + version 协议，未知类型丢弃；④ token 只在内存会话，不落 localStorage，不做成 URL 参数。父页登出广播 logout，子页清会话。

**Q3："登入态透传的完整流程？如果 token 过期怎么办？"**
- 答：父页登录 → 生成 token → iframe 加载完成 → 父发 INIT_SESSION（token+user）→ 子页校验来源 → 子页调后端 /session 换取自己的会话凭证 → ack。token 过期：子页接口返回 401 → 子页发 SESSION_EXPIRED 给父页 → 父页刷新 token 或统一跳登录 → 重新透传。避免重复认证，用户无感。

**Q4："这个方案有什么代价？你后来怎么权衡的？"**
- 答：代价：① iframe 加载多一层网络请求，首屏略慢（我们做了骨架和预加载）② 通信异步化，部分同步交互要改事件驱动 ③ 滚动条/弹框层级在 iframe 边界处要特判。权衡：这些代价换来稳定性和独立性，对金融系统值得；后续演进同页挂载可逐步消除。
