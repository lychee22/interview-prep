# 02 JavaScript 核心

> 简历落点：`JavaScript / TypeScript / ES6+`（专业技能首项）、`封装统一行情数据适配层`（异步与数据流）、`组件映射`与`图表点击事件代理层`（设计模式）、`DOM 更新策略`（事件循环与渲染）、`loading 锁按钮防重复提交`（异步竞态）。
> **这是技术面权重最高的一章，每道题都要能写、能讲。**

---

## 一、考点方向

| 方向 | 简历呼应 |
|---|---|
| 类型与判断 | 基础中的基础，必考 |
| 原型链与继承 | 经典八股 |
| 闭包 / this / 作用域 | 高频，且与"防重复提交、节流防抖"相关 |
| 事件循环 + Promise 原理 | 与"高频报价 DOM 更新"强相关 |
| ES6+ 新特性 | Proxy（Vue3 响应式）、Map/Set（组件映射） |
| 事件机制与事件委托 | 简历"点击事件代理层"直接对应 |
| 设计模式 | 简历"组件映射""事件代理层""复合交互组件" |

---

## 二、核心知识点

### 1. 数据类型与判断 ★★★

- 原始类型 7 种：`string / number / boolean / null / undefined / symbol / bigint` + 引用类型 `object`（含 array/function/date/regexp）。

- **存储差异**：原始类型按值存储于栈，引用类型存地址于堆——影响深/浅拷贝。

- **typeof**：返回字符串；`typeof null === 'object'`（历史 bug）；`typeof function === 'function'`。原理是通过获取EMScript内部给每个值打上的标签来判断类型的。

- **instanceof：原理是在原型链上查找。**弊端是会沿着原型链一直向上查找，只要原型链中出现的类型都会判断为true。不能直接判断基本类型（需要var a = new Number(1)；才能判断）

- **判断数组**：`Array.isArray()` 最优；`Object.prototype.toString.call([]) === '[object Array]'` 最稳（跨 iframe 也准）。

- **完整判断类型工具（面试可写）**：
  
  ```js
  const getType = v => Object.prototype.toString.call(v).slice(8, -1);
  ```
  
- **类型转换**：`==` 的隐式转换规则（null == undefined 为 true，其余尽量用 `===`）；`+` 号字符串拼接陷阱；`!!` 转布尔。

  ![image-20260914171107346](C:\Users\Alychee\AppData\Roaming\Typora\typora-user-images\image-20260914171107346.png)

  解释了为什么 if([])是true，而[] == false是正确的，因为if判断走ToBoolean，而后者要过ToPrimitive。

### 2. 深浅拷贝 ★★★（配合 40 手写题）

- 浅拷贝：`Object.assign`、`{...obj}`、`Array.slice`——只拷贝第一层。

- 深拷贝：`JSON.parse(JSON.stringify(obj))` 的局限：**丢失 undefined/函数/Symbol、Date 变字符串、循环引用报错、NaN/Infinity 变 null**。

- 手写深拷贝要点：递归 + `WeakMap` 缓存解决循环引用 + 处理 Date/RegExp/Map/Set/数组 + 不拷贝原型。

- 简历应用点：行情适配层、弹框配置对象克隆时避免污染原配置。

  ```
  function deepClone(value, clone = new weakMap){
  	if(typeof value != 'object') return value; // 基本类型直接返回值，引用类型需要额外判断。
  	if(value instanceof Date){  }
  }
  ```

  

### 3. 原型与原型链 ★★★

- 三句口诀：
  1. `对象.__proto__ === 其构造函数的 prototype`；
  2. `函数的 prototype.constructor === 函数本身`；
  3. `原型链的尽头是 Object.prototype`，其 `__proto__` 为 null。
  
- `new` 的过程：创建空对象 → 绑定原型 → 绑定 this 执行 → 返回对象（若构造函数返回对象则覆盖）。

- 继承方式对比（面试常问）：原型链继承 / 组合继承（构造+原型）/ 寄生组合继承（**最佳**）/ ES6 `class extends`。

- `instanceof` 原理：沿 `__proto__` 链查找右侧 prototype。手写实现见 40。

- 面试题：**"a instanceof b 判断的是 a 的原型链上有没有 b.prototype，而不是类型"**。

  

  用代码来解释显示原型、隐式原型、原型对象、原型链

  ```
  核心等式：实例.proto === 构造函数.prototype
  // 1. 定义构造函数
  function Person(name) {
    this.name = name
  }
  
  // ✨ Person是函数，函数拥有【显式原型】Person.prototype，这就是【原型对象】
  console.log(Person.prototype) 
  // {constructor: ƒ Person(), …}
  
  // 原型对象自带 constructor，指回构造函数
  console.log(Person.prototype.constructor === Person) // true
  
  // 2. new 创建实例
  const p1 = new Person('张三')
  
  // p1 是对象，对象拥有【隐式原型】[[Prototype]]，调试用 __proto__ 查看
  console.log(p1.__proto__)
  // {constructor: ƒ Person(), …}
  
  // 🔑最重要等式：实例隐式原型 === 构造函数的显式原型(原型对象)
  console.log(p1.__proto__ === Person.prototype) // true
  console.log(Object.getPrototypeOf(p1) === Person.prototype) // true，标准写法
  
  // 3. 给原型对象上添加方法，所有实例共享
  Person.prototype.sayHi = function () {
    console.log(`hi, ${this.name}`)
  }
  
  p1.sayHi() // hi, 张三
  // p1自身没有sayHi，沿着隐式原型链找到 Person.prototype.sayHi
  ```

  - 


### 4. 作用域、闭包与 this ★★★

- **作用域**：全局 / 函数 / 块级（let/const）；`var` 无块级作用域 + 变量提升（hoisting）+ 可重复声明。
- **闭包**：函数 + 其词法作用域的组合。应用：**节流防抖、柯里化、私有变量、单例、React/Vue 事件回调保留状态**。
  - 可能带来的问题：内存占用，状态污染，性能开销，可读性，旧值问题
  - 能产生的效益：私有化封装、模块化、记忆化缓存、节流防抖保存timer、状态保持（react hooks）
  - 使用建议：自由变量不需要的适合设置为null、对象缓存使用weakmap、使用let而不是var。

- **闭包内存泄漏**：闭包长期持有大对象、循环里绑定事件未解绑、定时器未清理。
- **this 指向四规则**：默认绑定（window/undefined）→ 隐式绑定（obj.fn()）→ 显式绑定（call/apply/bind）→ new 绑定（优先级最高）。
- 箭头函数：无自身 this（继承外层）、无 arguments、不能 new、不能做构造函数。
- **call/apply/bind 区别**：call 传参列表、apply 传数组、bind 返回新函数（不立即执行，可预绑定参数）。
- 面试题：**"输出题：`var obj={fn:function(){console.log(this)}}; var f=obj.fn; f();`"** → window（隐式绑定丢失）。

​	**闭包：一个函数引用自由变量。指能够访问自由变量的函数。**

> 闭包三要素：函数嵌套、自由变量、函数引用自由变量、内部函数在外部可达可访问（也就是是否逃逸出去）。

### 5. 事件循环（Event Loop）★★★（必考，简历强关联）

**浏览器事件循环**：

> 浏览器事件循环是一个单线程调度器。完整生命周期是：
> 一个任务-》清空微任务-》时机合适调度渲染（requestAnimationFrame）-》执行空闲回调-》循环

**Vue利用nextTick在微任务队列中实现DOM更新**

React在微任务中计划更新（调度），在宏任务中分片可中断执行（实现了可中断渲染）

- 同步代码 → 执行栈；
- 微任务（microtask）：`Promise.then / queueMicrotask / MutationObserver`；
- 宏任务（macrotask）：`setTimeout / setInterval / I/O / UI 渲染 / 用户点击、requestAnimationFrame(特殊)`；
- 每轮：**清空整个微任务队列 → 取一个宏任务执行 → 再清空微任务 → 渲染**（渲染时机在宏任务间隙，浏览器会合并）。
- **Node 事件循环**：`timers → pending → poll → check( setImmediate ) → close`，每阶段间清空微任务；process.nextTick 优先级最高。
- **经典输出题**（背下来）：
  ```js
  console.log(1);                       // 1
  setTimeout(() => console.log(2));     // 宏任务
  Promise.resolve().then(() => console.log(3)); // 微任务
  console.log(4);                       // 4
  // 输出: 1 4 3 2
  ```
- **为什么 0ms setTimeout 也不是立即执行**：最少 4ms 钳制 + 宏任务排队。
- **简历落地话术**："OCBC 高频报价场景，我把同一帧内的多次 DOM 更新合并进微任务/用 rAF 批量执行，避免每次报价都触发同步重排，从而降低主线程阻塞"（详见 09）。

### 6. Promise 与异步 ★★★（必考 + 手写）

- Promise是一个代表异步操作最终返回成功或者失败的对象

- Promise 三态：pending / fulfilled / rejected，状态不可逆。

- 链式调用：`then` 返回新 Promise，可透传、可中断（返回 rejected）、`catch` 捕获、`finally` 收尾。

- **静态方法**：
  - `Promise.all`：全部成功返回数组，一个失败即失败（**快速失败**）——注意"一个失败整体失败"的坑，可用 allSettled 替代；
  - `Promise.race`：谁先完成谁决定；
  - `Promise.allSettled`：全部返回结果（成功/失败都返回）；
  - `Promise.any`：第一个成功；全失败才失败。
  
- **async/await 本质**：generator + 自动执行器，是 Promise 的语法糖；await 后面的代码相当于放进微任务。

- **错误处理**：`try/catch + await`；Promise 内部异常自动变 rejected。

- **防重复提交（简历：loading 锁）**：
  ```js
  let pending = false;
  async function submit() {
    if (pending) return;
    pending = true; // loading 置灰
    try { await api(); } finally { pending = false; }
  }
  ```
  
- **并发控制**（异步池）：限制并发数、失败重试、请求取消（AbortController）。

- 手写题：Promise 实现、all/race、串行执行、并发限制（见 40 文档）。

### 7. ES6+ 高频特性 ★★★

- `let/const`：块级作用域、TDZ（暂时性死区）、const 引用不可改（对象内容可改）。
- **解构**：数组/对象解构、默认值、重命名；`交换变量 [a,b]=[b,a]`。
- **展开运算符**：浅拷贝、合并、函数传参；`rest` 剩余参数。
- **Map / Set / WeakMap / WeakSet**（简历"组件映射"用 Map）：
  - Map 的 key 可为任意类型、有序、`size`；Set 去重 `[...new Set(arr)]`；
  - WeakMap key 必须对象、弱引用（不阻止 GC）、不可遍历——适合做私有变量、缓存（避免内存泄漏）。
- **Proxy / Reflect**（Vue3 响应式基础，05 模块详述）：Proxy 可拦截 get/set/has/deleteProperty 等 13 种操作；Reflect 保证语义正确（返回布尔/抛错）。
- **Symbol**：唯一值，内置 Symbol.iterator / Symbol.toPrimitive。
- **迭代器与 for...of**：对象实现 `[Symbol.iterator]` 才能 for...of；generator 的 `yield`。
- **模块化**：ESM（import/export，静态分析、tree-shaking 友好）vs CommonJS（require/module.exports，动态）；`import()` 动态导入（代码分割）。
- 其他：`?.` 可选链、`??` 空值合并（与 `||` 区别：`0||'a'` → 'a'，`0??'a'` → 0）、`Object.fromEntries`、`Array.at`。

### 8. 事件机制与事件委托 ★★★（简历"点击事件代理层"）

- 传播三阶段：**捕获（capture）→ 目标 → 冒泡（bubble）**；`addEventListener` 第三个参数 true=捕获，默认冒泡。
- **事件委托**：把子元素事件绑到父元素，利用冒泡统一处理。优点：少绑定、动态元素自动生效。
- **阻止**：`stopPropagation()` 阻止传播；`preventDefault()` 阻止默认行为（如 a 跳转）；`stopImmediatePropagation()` 阻止同元素后续监听。
- 自定义事件：`new CustomEvent('xx', {detail})` + `dispatchEvent`——组件间解耦通信。
- 简历对应："图表点击事件代理层，支持从任意图表数据点/节点一键穿透至详情页"——本质就是统一的事件委托 + 数据穿透协议（见 07/23）。
- 注意：**ECharts 事件 vs DOM 事件**是两套体系，ECharts 用 `chart.on('click', params)`，图表 DOM 上绑原生事件拿不到数据点 params。

### 9. 设计模式（面试加分，简历可直接引用）★★

- **发布订阅（EventBus）** vs **观察者**：观察者=目标直接通知观察者（强耦合）；发布订阅=通过事件中心解耦（消息总线）。简历"复合交互组件"内部可用。
- **策略模式**：一组算法可替换（如行情数据源的 REST/WS 适配，见 07）。
- **工厂/映射表**：简历"使用 map 与对象进行组件映射，实现多页面动态展示"——用配置驱动渲染，避免 if-else 地狱：
  ```js
  const renderers = { line: LineChart, bar: BarChart, pie: PieChart };
  const Comp = renderers[type] ?? Fallback;
  ```
- **单例**：全局唯一实例（登录态管理、弹框管理器）。
- **代理模式**：拦截转发（数据适配层、事件代理层）。
- **命令/责任链（了解）**：请求处理链（拦截器/中间件）。

### 10. 其他必会 ★★

- **数组常用 API 与手写**：map/filter/reduce（**手写 reduce 必会**）、flat、去重、排序（手写快排）。
- **字符串**：`replaceAll / includes / padStart / startsWith`。
- **垃圾回收**：标记清除为主（引用计数有循环引用问题）；V8 分代回收（新生代 Scavenge / 老生代 标记清除+整理）。
- **内存泄漏四来源**：全局变量、定时器/监听器未清理、闭包误用、DOM 引用未释放。
- **严格模式**：'use strict'，消除静默错误、禁止未声明赋值、this 不指向全局。
- **防抖/节流**（必会 + 手写，见 40）：防抖=停止触发后执行（搜索框）；节流=固定频率执行（滚动、高频刷新）。简历"高频报价刷新"= 节流 + 批量合并。





---

## 其他知识点

谈谈对Array、Object、Function的了解，可以从：**构造函数、静态方法、静态属性、实例方法**展开描述。



## 三、高频面试题 + 参考回答

1. **事件循环讲一遍，宏任务微任务区别？**
   → 微任务在每一轮宏任务后立即清空、优先于下一个宏任务；渲染在宏任务与微任务清空后发生。例：setTimeout 回调里再 promise.then，then 先执行。

2. **闭包是什么？有什么应用和坑？**
   → 函数+词法环境。应用：防抖节流、私有变量、柯里化、工厂函数。坑：内存泄漏——闭包持有大对象/循环绑定事件；解决：及时置空、解绑监听。

3. **this 的指向怎么判断？箭头函数呢？**
   → 四规则 + 优先级；箭头函数无 this。配合输出题练习。

4. **Promise 和 async/await 的区别？异常怎么捕获？**
   → async/await 是语法糖，代码更线性；区别在错误处理（try/catch vs .catch）、可读性、调试；await 只能用在 async 函数内（顶层 await 除外）。

5. **怎么实现一个防抖/节流？应用场景？**
   → 见 40 手写。防抖：搜索联想、窗口 resize；节流：滚动加载、高频报价渲染。

6. **== 和 === 的区别？**
   → === 不隐式转换；== 转换规则（null==undefined、对象转原始值 valueOf/toString、字符串与数字互转）。建议一律 ===，特殊情况显式转换。

7. **如何避免重复提交/竞态？**（简历 loading 锁）
   → 提交锁（pending 标志 + loading 置灰）+ 按钮禁用；接口侧：请求序号/AbortController 丢弃过期响应；防抖。例子：高危操作里"所有修改类操作 loading 锁按钮防重复提交"。

8. **深拷贝和浅拷贝的区别？JSON 深拷贝有什么坑？**
   → 见上。

9. **Map 和 Object 的区别？什么时候用 Map？**（简历组件映射）
   → key 类型（Map 任意类型）、顺序、size、遍历、性能（频繁增删用 Map）。组件映射用 Map 或对象都可以，对象字面量更直观，Map 适合动态 key/频繁增删。

10. **解释一下 Generator 和迭代器。**
      → 状态机、惰性求值、yield 暂停；async/await 底层是 generator + 自动执行器；应用：异步流程控制、无限序列。

---





## 四、简历定制：面试官会怎么问 → 你该怎么答

**Q1："你封装统一行情数据适配层屏蔽 REST 和 WebSocket 差异，怎么设计的？"**

- 答：核心是**策略 + 代理**思想。定义统一接口 `subscribe(symbol, cb)` / `unsubscribe` / `getSnapshot`，内部根据数据源类型注册不同实现：REST 用轮询+增量拉取，WebSocket 用推送+心跳重连。对上层暴露一致 API 和统一的数据模型（时间戳、bid/ask、变化量），上层图表只管消费。还要处理乱序、断线重连、订阅去重。这是典型的适配器模式，代码上用了 Map 维护 symbol→订阅者列表。（详细话术见 07、20）

**Q2："高频报价刷新为什么会导致主线程阻塞？你怎么解决的？"**
- 答：高频场景下每条报价都触发 setState/DOM 更新，浏览器要反复重排重绘，主线程被占满导致 UI 卡顿甚至白屏。解决：① 节流合并——把同一帧内多条报价合并成一次更新（rAF 批量）② 只更新变化的单元格而不是整行 ③ 增量渲染 + 虚拟列表（只渲染可视区）④ 用 requestIdleCallback 处理低优先级任务。结果：交易时段 0 重大前端故障。（详见 09）

**Q3："'解决项目热更新失效问题'，具体是什么问题、怎么排查的？"**
- 答：现象是改了代码页面不自动刷新。排查链：① 先看 devServer 是否报错、终端有没有 recompile 日志 ② 确认监听范围——webpack watch 默认监听项目目录，若新加文件在监听范围外会失效 ③ 确认缓存——babel/loader 缓存（cacheDirectory）和浏览器缓存导致旧模块 ④ 多页面/多入口时 entry 配置导致模块未纳入 HMR graph ⑤ 我那次是 watch 目录配置 + cache 双重问题，修复后联调效率 +40%。（详见 08）

**Q4："图表点击事件代理层怎么实现的？"**
- 答：ECharts 每个图表实例统一注册 click 监听，把 params（系列名、数据项、图表 id、维度值）归一化成统一事件对象，通过全局事件总线抛给业务层；业务层用配置表（图表 id → 详情路由/弹窗）决定穿透行为。好处：图表组件无业务耦合、新增图表零改动接入、支持"看数→定位→分析"闭环。（详见 07、23）

**Q5："你说擅长用 AI 工具，具体怎么提效的？"**
- 答：Codex/Claude Code 用在：① 重复性 CRUD 页面/表单快速生成 ② 复杂函数单测补齐 ③ 正则、序列化、兼容性代码这类"查证型"任务 ④ 代码 review 和重构建议。原则：AI 生成必须 review + 跑测试，关键路径（交易/支付）代码人工把关。（详见 12）
