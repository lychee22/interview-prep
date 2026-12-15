# 05 Vue 框架（Vue2 / Vue3）

> 简历落点：`Vue2 / Vue3`（专业技能第一项）、`Vue + ECharts 核心图表模块`（ACT 项目）、`热更新`（工程化关联）、`组合式 API`（Vue3 工程）。
> 面试中 Vue 是重头戏：响应式原理、diff、生命周期、组件通信必考；Vue2→3 差异高频；源码级别（nextTick、响应式边界）是区分度。

---

## 一、考点方向

| 方向 | 说明 |
|---|---|
| 响应式原理 | 必考（defineProperty vs Proxy） |
| 虚拟 DOM 与 diff | 必考 |
| 生命周期 | 必考 |
| 组件通信 | 高频 |
| Vue2 → Vue3 差异 | 高频 |
| 组合式 API / 源码 | 加分 |
| 性能优化（keep-alive/懒加载） | 与简历性能点呼应 |

---

## 二、核心知识点

### 1. 响应式原理 ★★★

**Vue2（Object.defineProperty）**：
- 对 `data` 的每个属性用 `Object.defineProperty` 重写 getter/setter；getter 里做**依赖收集**（Dep 记录 Watcher），setter 里触发**派发更新**（notify Watcher → 更新视图）。
- **三大局限（必答）**：
  1. **无法监听新增/删除属性** → 需要 `Vue.set / vm.$set`、`Vue.delete`；
  2. **数组下标/长度变更无法触发** → 重写了 7 个数组方法（push/pop/shift/unshift/splice/sort/reverse）；
  3. **初始化时递归遍历所有属性**，深度对象性能开销大。
- 对象深度监听靠递归 observe；数据量大的数组逐个 defineProperty 有性能问题。

**Vue3（Proxy）**：
- 用 `Proxy` 代理整个对象，**动态增删属性、数组下标、Map/Set 都能拦截**，无需 $set；`Reflect` 保持默认行为语义。
- **惰性**：`reactive` 默认深层代理，但嵌套对象在 get 时才代理（懒代理），初始化性能更好。
- **依赖收集与触发**：`track`（effect → targetMap）→ `trigger`；effect（副作用）即渲染 watcher/computed/watch。
- 源码级回答（加分）：`targetMap: WeakMap<target, Map<key, Dep>>`；Dep 用 Set 存 effect；收集 key 与 3 个 flag（ITERATE_KEY 等）。
- **ref vs reactive**：`ref` 用于基本类型（内部包一层 `{value}`，有 `.value` 自动解包）；reactive 用于对象；`toRefs` 解构保持响应性。

### 2. 虚拟 DOM 与 diff 算法 ★★★

- **为什么虚拟 DOM**：JS 对象描述 DOM，diff 在 JS 层比较，**批量最小化真实 DOM 操作**（重排重绘次数）；跨平台（渲染到 DOM/SSR/小程序）。
- **Vue2 diff（双端比较）**：同层比较、4 个指针（头头/尾尾/头尾/尾头）+ 乱序时用 key 建索引表；O(n) 优化。
- **Vue3 diff（patchKeyedChildren）**：**最长递增子序列（LIS）** 算法求最少移动，比 Vue2 更快。
- **key 的作用与坑**：key 帮助复用/移动节点；**用 index 做 key 的问题**：列表增删/排序时节点复用错乱（输入框内容串位、组件状态错乱）——用唯一 id。这是高频手写讲解题。
- **patch 流程**：diff 后进入 patchVNode：属性更新、事件更新、子节点递归 diff、调用 updated 钩子。

### 3. 生命周期 ★★★

**Vue2**：`beforeCreate → created → beforeMount → mounted → beforeUpdate → updated → beforeDestroy → destroyed` + `activated/deactivated`（keep-alive）+ `errorCaptured`。
**Vue3**：`beforeUnmount/unmounted`（替代 beforeDestroy/destroyed）；组合式 API 中对应：`onMounted/onUpdated/onUnmounted/onBeforeUnmount`；`onActivated` 等。

- **高频辨析**：
  - created vs mounted：created 时 DOM 未挂载，可访问 data/methods；mounted 时可操作 DOM、发起依赖 DOM 的请求。
  - **请求放 created 还是 mounted？** → 都可以（created 更早），但注意 SSR 场景 created 也会执行，请求应放 mounted 或客户端守卫；组件级数据请求放 mounted 更常见。
  - **beforeDestroy 里清理**：定时器、事件监听、订阅（EventBus off）、ECharts dispose（**简历图表场景：组件卸载必须 dispose 图表实例防内存泄漏**）。

### 4. 组件通信（全家桶）★★★

| 方式 | 场景 |
|---|---|
| props / emit | 父子（v-model 本质 `:model-value` + `@update:model-value`） |
| provide / inject | 跨层级（祖先→子孙，Vue3 响应式） |
| ref / $refs | 父直接调用子方法 |
| eventBus（Vue2）/ mitt | 兄弟/跨组件（注意泄漏：卸载时 off） |
| Vuex / Pinia | 全局共享状态 |
| $attrs / $listeners | 透传属性事件（封装组件） |
| slot 插槽 | 布局/模板分发（作用域插槽 v-slot） |

**Vuex 核心概念**：state/getters/mutations（同步）/actions（异步，可含副作用）/modules；**Pinia**：去 mutation、TS 友好、模块扁平、组合式写法。简历项目如果是 Vue3 就用 Pinia。

### 5. Vue2 → Vue3 差异（高频）★★★

1. **响应式**：defineProperty → Proxy（$set 废弃、数组/新增属性自动响应）；
2. **组合式 API**：setup / `<script setup>`（编译优化、更简洁）；逻辑复用从 mixins → composables（**自定义 hook 模式**）；
3. **全局 API 迁移**：`Vue.use → app.use`、`Vue.prototype → app.config.globalProperties`；
4. **Fragment / Teleport / Suspense**：多根节点、传送门（弹框挂 body）、异步组件状态；
5. **性能**：静态节点提升（hoisting）、PatchFlag 标记动态节点、事件缓存、diff 更快；
6. **v-model 多值绑定**（`:value` 改 `:model-value`）、`v-if/v-for` 优先级变化（Vue3 中 v-if 优先于 v-for，Vue2 相反——官方不推荐同元素使用）；
7. **移除**：filter、$on/$off、options API 保留但推荐组合式。

### 6. 模板编译 / 指令 / 计算属性 ★★

- **模板编译**：模板字符串 → AST → 优化（标记静态/动态）→ 渲染函数（render）→ VNode。
- **v-if vs v-show**：v-if 真正的条件渲染（销毁/创建，有切换开销）；v-show 是 display 切换（初始渲染开销，切换快）；频繁切换用 v-show，首屏按条件用 v-if。
- **v-for 与 key**（见上）；**v-for 与 v-if 不建议同元素**。
- **computed vs watch vs methods**：
  - computed：**有缓存**，依赖不变不重算，同步返回；适合派生状态；
  - watch：监听变化执行副作用（异步、数据请求、深度监听 deep、immediate）；
  - methods：每次渲染都执行。
- **nextTick 原理（加分）**：数据变化 → 更新是异步批量（任务队列合并同一 tick 的更新）→ nextTick 回调在 DOM 更新后执行；Vue2 用微任务优先（Promise/MutationObserver）降级 setTimeout；Vue3 用 Promise。**高频题："修改 data 后立即读 DOM 拿不到新值？" → 用 nextTick。**

### 7. 性能优化（Vue 侧）★★（与 09 呼应）

- `keep-alive`：缓存组件实例（列表回退、tab 切换），注意内存与 activated 逻辑；
- **异步组件/路由懒加载**：`defineAsyncComponent`、`import()` 动态 import 路由；
- v-for 加稳定 key、大数据列表虚拟滚动（可引 1.5s→200ms 项目）；
- 减少深层响应式：`shallowRef/shallowReactive`、`markRaw`（图表配置这种大对象可不做响应式，**ECharts option 常配合 markRaw/普通对象避免深度监听开销**）；
- 组件按需引入（Element Plus 按需、ECharts 按需注册）；
- 避免在模板里写复杂表达式/函数调用（每次渲染重算）。

### 8. 生态要点 ★★

- **Vue Router**：hash vs history 模式（history 需服务端配置 fallback）；导航守卫（全局/路由/组件内）；动态路由。
- **Element Plus / Ant Design Vue**：按需引入、主题定制（CSS 变量）、表单校验、Table 性能注意点。
- **Vuex/Pinia 数据流**：模块化、命名空间。
- **双向绑定 v-model 自定义组件**：`modelValue` + `update:modelValue`。

---

## 三、高频面试题 + 参考回答

1. **Vue2 响应式原理讲一下？Vue3 为什么改用 Proxy？**
   → 见上完整展开。答完主动补：$set 的由来、数组方法重写、Proxy 的 13 种拦截、懒代理、性能差异。

2. **computed 和 watch 的区别？**
   → computed 缓存 + 派生值；watch 副作用 + 深度监听。举例：筛选列表用 computed；监听设备状态变化做文案映射用 watch。

3. **为什么用 key？index 为什么不行？**
   → 复用/移动/更新效率 + 状态正确性；index 会导致节点错位复用（重点讲"列表勾选/输入后插入元素状态错乱"场景）。

4. **nextTick 原理？**
   → 异步批量更新 + 微任务回调；源码：更新调度器 queueWatcher 合并同 tick 更新，flushSchedulerQueue 后执行 nextTick 回调队列。

5. **Vue3 组合式 API 相比 Options 有什么优势？**
   → 逻辑内聚（同一业务代码放一起）、复用靠 composables 免 mixins 冲突、TS 推导好、tree-shaking 友好、代码组织清晰。给简历例子：图表逻辑抽成 useChart composable。

6. **v-model 怎么实现？自定义组件怎么支持 v-model？**
   → 语法糖 = `:value + @input`（Vue2）/ `:model-value + @update:model-value`（Vue3）；自定义组件接收 modelValue prop 并 emit update:modelValue；多参数 v-model:xxx。

7. **keep-alive 是什么？什么时候用？**
   → 缓存组件实例避免重复渲染销毁；列表页→详情页返回保留滚动/筛选状态；注意：被缓存组件不会重新 mounted，数据刷新要放 activated。

8. **响应式数据量大时有什么性能问题？怎么解决？**
   → defineProperty 全量代理 + 深层递归；方案：Vue3 懒代理、shallowRef/markRaw（图表 option 用 markRaw）、大数据列表虚拟滚动、只监听必要字段。

---

## 四、简历定制：面试官会怎么问 → 你该怎么答

**Q1："你的项目里 Vue 用了哪些版本？有没有升级迁移经验？"**
- 答：万兴中台老系统主要是 Vue2 + Element UI，新模块和 ACT 平台用 Vue3 + Element Plus/组合式 API。做过一次 Vue2 存量页迁移 Vue3 的评估：差异点主要是响应式 API（$set → 直接赋值）、生命周期改名、全局 API（Vue.use → app.use）、v-model 语义；老页面有大量 $set/this.$on 和过滤器，迁移成本高，所以采取"新模块 Vue3、老模块渐进改造 + iframe 桥接"策略，这也是我理解渐进式改造的起点。

**Q2："图表模块怎么和 Vue 结合？卸载时怎么处理 ECharts？"**
- 答：封装 `BaseChart` 组件：props 收 option/theme，`onMounted` 时 init，`watch(option)` 深比较后 `setOption`（notMerge 按需），`onBeforeUnmount` 时 `dispose()` 并清掉 resize 监听（防内存泄漏）。大配置用 shallowRef/markRaw 减少响应式开销；resize 用 ResizeObserver 节流。事件通过 chart.on 统一代理层转发（见 07）。

**Q3："列表筛选 1.5s→200ms，Vue 侧做了什么？"**
- 答：① 筛选逻辑从 computed 里每依赖变化全量重算，改成**预计算索引/分组**（先把万级数据按筛选字段建 Map 索引，筛选变 O(1) 查找）② 渲染层大数据用**虚拟滚动/分页**（只渲染可视区）③ 输入防抖（300ms）④ 排查出**非必要响应式**：把不参与 UI 的中间数据用普通对象/ref 包裹避免深层监听。三者叠加从 1.5s 到 200ms。（详见 09）

**Q4："热更新失效问题在 Vue 项目里怎么定位的？"**
- 答：现象：改 .vue 文件页面不热更。排查：① 终端无 recompiling 日志 → 文件未被 watch（watch 配置/新目录未纳入）② 有日志但浏览器不更新 → HMR 客户端连接断/缓存（devServer 配置 allowedHosts、hmr 心跳）③ babel-loader cacheDirectory 与内存缓存冲突。最后是①+③组合：目录监听范围配错 + loader 缓存脏。修好后热更新恢复，联调效率 +40%。（详见 08）
