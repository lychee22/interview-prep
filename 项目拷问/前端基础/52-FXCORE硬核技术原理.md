# 52 FXCORE 硬核技术原理（v3 · 深挖底层专用）

> **定位**：51 号《连环追问压力测试》的底层弹药库。当面试官钻到"varint 怎么编码""WebSocket 帧长什么样""为什么 Hooks 没有错误边界"这一层时，靠本文档接住。
> **用法**：每个原理块 = 原理讲解 + **手算/手写例子**（面试可能让你现场推）+ 30 秒话术。不必全文背诵，重点记**手算例子**和**话术**。
> 对应简历 bullet：① protobuf 8KB→2KB ② 错误边界自动降级 ③ 行情适配层+增量渲染 ④ 白屏 620ms→144ms。

---

## 一、Protobuf Wire Format（字节级原理）★★★

### 1. 总原则：一切皆"键值对"，但键是数字

一条 protobuf 消息 = 若干字段的顺序拼接。每个字段编码为：

```
[ Tag 字节 ][ 值的字节 ]
Tag = (field_number << 3) | wire_type
```

**wire_type 表（必背前 3 个）**：

| wire_type | 含义 | 值的编码方式 |
|---|---|---|
| 0 | VARINT | 变长整数（varint） |
| 1 | I64 | 固定 8 字节（double/fixed64） |
| 2 | LEN | 长度分隔（字符串/嵌套消息/repeated） |
| 5 | I32 | 固定 4 字节（float/fixed32） |

**为什么 Tag 要 <<3**：field_number 占高位（最多 2^29 个字段），wire_type 占低 3 位（0-5 刚好 3 位二进制）。一个字节能同时装下"字段号 + 类型"——这就是"没有键名字符串"的替代方案。

### 2. varint：7 bit 一组，小端续位 ★★★（死亡追问点）

规则：整数拆成 7 bit 一组，**从低位到高位**（小端）输出，每组最高位（MSB）是"续位标志"——1 表示后面还有字节，0 表示结束。

**手算 300（必练，面试可能让你现场推）**：

```
300 的二进制：1 0010 1100   （9 位）
拆 7 bit 组（从低位）：0101100 | 0000010
低位组 0101100 = 0x2C，加续位标志 → 1010 1100 = 0xAC
高位组 0000010 = 0x02，无后续 → 0000 0010 = 0x02
结果：300 → [0xAC, 0x02]   （2 字节）
```

**推论（答题加分点）**：
- 0~127 → 1 字节；128~16383 → 2 字节；每多一个字节多 7 bit 范围；
- 所以 protobuf 里**小数字极省**——行情里的字段序号、状态码、精度位数都是小数字；
- 反过来，**64 位大整数要 10 字节**（70 bit 才够 64），比定长 8 字节还大——varint 不是万能的。

### 3. 负数与 ZigZag ★★★（连环追问第二层）

**问题**：int32 的 -1 补码是 0xFFFFFFFF（64 个 1，符号扩展）→ varint 编码要 **10 字节**，负数反而是最贵的。

**解法**：proto 里声明 `sint32/sint64`，编码前先做 **ZigZag 变换**：

```
zigzag(n) = (n << 1) ^ (n >> 31)     // sint32；sint64 用 >> 63
```

把"符号位的有无"映射成"数值大小"：

| 原值 | ZigZag 后 | 字节数 |
|---|---|---|
| 0 | 0 | 1 |
| -1 | 1 | 1 |
| 1 | 2 | 1 |
| -2 | 3 | 1 |
| 2147483647 | 4294967294 | 5 |

**手算 -1**：`(-1 << 1) ^ (-1 >> 31)` = `(-2) ^ (-1)` = 1 → varint 1 字节。负数从 10 字节降到 1-5 字节。

**话术锚点**：行情里的"涨跌值/盈亏"是负数大户，所以 proto 里价格变动类字段用 sint 而不是 int——这一句能体现你真写过 proto。

### 4. 一条行情消息的完整编码（手算级例子）

proto 定义（与后端共同的契约）：

```protobuf
message Tick {
  string symbol    = 1;   // "USD/SGD"
  double bid       = 2;   // wire_type 1，定长 8 字节
  double ask       = 3;
  int64  timestamp = 4;
  uint32 volume    = 5;
}
```

`{symbol:"USD/SGD", bid:1.3456, ask:1.3460, timestamp:1747267200123, volume:890}` 的编码：

```
字段1 string → tag=(1<<3)|2=0x0A + 长度0x07 + "USD/SGD" 7字节   = 9 字节
字段2 double → tag=(2<<3)|1=0x11 + 定长8字节                    = 9 字节
字段3 double → tag=0x19 + 8字节                                 = 9 字节
字段4 varint → tag=(4<<3)|0=0x20 + 1747267200123(6字节varint)    = 7 字节
字段5 varint → tag=0x28 + 890(2字节varint 0xFA 0x06)             = 3 字节
合计 ≈ 37 字节
```

对应的 JSON：`{"symbol":"USD/SGD","bid":1.3456,"ask":1.346,"timestamp":1747267200123,"volume":890}` ≈ 95 字节。**同一条数据，键名重复占了 JSON 大头**；行情快照带多档盘口（10 档 bid + 10 档 ask，每档又是 price/volume），重复 40 次键名，这就是 8KB→2KB 的结构性来源。

### 5. "8KB→2KB 为什么超过官方 30-60%"（诚实答法）

- 官方口径是"一般业务消息"的平均压缩比；
- 行情快照是**极端键名密集型**数据：多档盘口结构重复、字段名长（timestamp/lastPrice/orderBook）、数值小（varint 优势大）；
- 所以实测 -75% 是**数据结构特例**，不是吹牛，也不是所有接口都能到这个比例。**主动说清这一点反而加分**（说明你懂口径）。

### 6. protobufjs 两种用法（前端工程细节）

| 方式 | 原理 | 性能 |
|---|---|---|
| **静态编译**（`pbjs -t static-module`） | 构建期把 .proto 生成 JS 类，encode/decode 是**写死字段号的函数** | 快（V8 可内联优化） |
| 反射模式（`protobuf.parse` 加载 .proto） | 运行时解析 schema，动态查表 | 慢（每次查 field 定义） |

**项目话术**：生产用静态编译（decode 是生成好的固定函数，热路径无反射）；反射模式只用在本地联调（改 proto 不用重新生成）。二进制流 → `Root.decode(new Uint8Array(arrayBuffer))` → 结构化对象。

### 7. 高频比较题：为什么不用 msgpack / gzip(JSON)？

| 方案 | 体积 | 解析 | 强类型 | 答题要点 |
|---|---|---|---|---|
| **protobuf** | 小（字段号+varint） | 快（按字节读） | ✅ schema 契约 | 多语言代码生成、金融行业标准（Murex 生态也认） |
| msgpack | 中等（仍保留键名的压缩形式） | 中 | ❌ 弱 | 体积优势不如 proto，且无契约 |
| gzip(JSON) | 传输小（甚至更小） | **解析慢**：先解压再 JSON.parse，CPU 双倍 | ❌ | 压缩不解决"键名重复的解析成本"，WS 二进制帧场景还要多一道解压；且 gzip 对小报文（几 KB）压缩率有限、还引入缓冲延迟 |
| 直接换 thrift/flatbuffers | 相近 | flatbuffers 零拷贝更快 | ✅ | flatbuffers 生态偏游戏/嵌入式；团队协作成本高，无显著收益 |

**核心答题逻辑**：gzip 解决的是"传输体积"，没解决"解析耗时 + 类型契约"；protobuf 两个都解决，且是金融行业通用语言。

### 8. 30 秒话术

> "protobuf 体积小是因为三个机制：字段号代替键名、varint 变长整数、定长类型直接二进制落盘。解析快是因为按 Tag 字节就能定位字段，不用像 JSON 那样逐字符扫描匹配键名。负数字段我们会用 sint32 配合 ZigZag，否则 -1 这种值 varint 编码要 10 字节。前端用 protobufjs 静态编译模式，decode 是生成好的固定函数，没有运行时反射。"

---

## 二、WebSocket 协议细节（帧级原理）★★★

### 1. 握手：借 HTTP 的壳（必背）

```
GET /market-feed HTTP/1.1
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==        ← 客户端随机 16 字节 base64
Sec-WebSocket-Version: 13

HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Sec-WebSocket-Accept: s3pAAWDBEXU5f8LJ2E0mnMSX0tM=  ← 服务端应答
```

**Accept 的算法（连环追问点）**：`base64( SHA-1( Sec-WebSocket-Key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11" ) )`——magic GUID 是 RFC 6455 写死的。目的不是加密，是**防普通 HTTP 服务器误应答 + 确认对方真的会说 WebSocket**。

### 2. 帧结构逐字节拆解 ★★★（死亡追问点）

```
 0               1               2               3
 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1
+-+-+-+-+-------+-+-------------+-------------------------------+
|F|R|R|R| opcode|M| Payload len |    Extended payload length    |
|I|S|S|S|  (4)  |A|     (7)     |            (16/64)            |
|N|V|V|V|       |S|             |  (if 126 → 2字节; if 127 → 8字节)|
+-+-+-+-+-------+-+-------------+-------------------------------+
|                     Masking-key (0 或 4 字节)                  |
|                     (仅客户端→服务端必须有)                      |
+-------------------------------+-------------------------------+
|                     Payload Data (XOR 掩码后)                   |
+---------------------------------------------------------------+
```

- **FIN**：1 = 这是完整消息；0 = 分片，等 continuation 帧（opcode 0x0）拼；
- **opcode**：`0x1` 文本（JSON 场景）｜`0x2` 二进制（**protobuf 走这里**）｜`0x8` 关闭｜`0x9` ping｜`0xA` pong；
- **MASK**：客户端→服务端**必须置 1** 并带 4 字节掩码，payload 逐字节 `XOR mask[i % 4]`；服务端→客户端不掩码。目的是防代理缓存污染攻击（老 HTTP 代理会误解析明文帧）；
- **Payload len 三段式**：≤125 直接放 7 位；126 → 接下来 2 字节是真实长度（126~65535）；127 → 接下来 8 字节（大消息）。

**答题锚点**："行情走 WS 时用二进制帧（opcode 0x2）装 protobuf 字节流，比文本帧（0x1）装 JSON 少了 Base64 膨胀 33% 的问题"——这一句能把 protobuf 和 WS 两条 bullet 串起来。

### 3. 心跳设计（参数要能报出来）

```
客户端每 30s 发 ping（opcode 0x9）→ 服务端回 pong（0xA）
超过 2 个周期（60s）没收到 pong → 主动断开，进入重连流程
```

**为什么不用应用层 JSON 当心跳**：ping/pong 是协议帧，不进 JS 消息回调，开销最小；有些代理（nginx `proxy_read_timeout` 默认 60s）会掐空闲连接，心跳同时是 keepalive。

### 4. 断线重连：指数退避 + 抖动 + 订阅重放 ★★★

```js
class Reconnector {
  attempt = 0;
  schedule() {
    const base = Math.min(1000 * 2 ** this.attempt, 30000); // 1s→2s→4s…上限30s
    const jitter = Math.random() * base * 0.3;              // 抖动：防集体同时重连雪崩
    setTimeout(() => this.connect(), base + jitter);
  }
  onOpen() {
    this.attempt = 0;
    this.resubscribe(savedSubscriptions);  // 订阅重放：重连后补发所有 subscribe
    this.resyncSnapshot();                 // 快照校准：断线期间的增量可能缺失
  }
}
```

三个组件各自的目的：
- **指数退避**：服务端故障时别用固定间隔轰炸它；
- **抖动（jitter）**：行情服务重启的瞬间，几千个客户端同时重连会把服务再打挂——随机错开；
- **订阅重放 + 快照校准**：断线期间丢的 tick 靠"重新拉一次 REST 快照 + 从快照时间戳续订"补齐，这就是适配层里 REST 兜底的用法。

### 5. 前端二进制链路

```
ws.binaryType = 'arraybuffer'          // 不设的话收到的是 Blob（异步，多一次开销）
ws.onmessage = (e) => {
  const tick = TickRoot.decode(new Uint8Array(e.data));  // protobufjs 解码
  adapter.emit(tick);                   // 进统一数据模型，上层无感知
}
发送同理：ws.send(TickRoot.encode(msg).finish())
```

### 6. 30 秒话术

> "WebSocket 握手借 HTTP 101 完成协议升级，之后全是二进制帧。行情我们用 opcode 0x2 的二进制帧装 protobuf，避免文本帧 Base64 膨胀。稳定性上三个设计：30 秒协议级心跳探活、指数退避加随机抖动重连防雪崩、重连成功后先重放订阅再拉一次 REST 快照校准断线期间丢的数据——这也是适配层要同时保留 REST 能力的原因。"

---

## 三、ErrorBoundary 机制原理 ★★★

### 1. React 错误传播机制（为什么"边界"能拦截）

React 渲染是**递归的**：`renderWork(ComponentA)` → 递归渲染其子组件。任何一个子组件 render/生命周期里 throw，异常会**沿调用栈向上冒**——默认一路炸到 root，整个应用卸载（白屏）。

**ErrorBoundary 的原理**：React 在异常冒泡经过每个类组件时检查——它有没有 `getDerivedStateFromError` 或 `componentDidCatch`？有就"截停"：把错误交给它，卸载它的子树，渲染降级 UI。**就像 DOM 事件的冒泡捕获，不过是发生在 render 阶段**。

### 2. 两个生命周期各自的职责（必背区别）★★★

| 生命周期 | 调用时机 | 允许的副作用 | 职责 |
|---|---|---|---|
| `static getDerivedStateFromError(error)` | **render 阶段**（降级 UI 渲染前） | ❌ 纯函数，不能上报 | 返回 state → 切换到降级 UI |
| `componentDidCatch(error, info)` | **commit 阶段**（降级 UI 上屏后） | ✅ 可以副作用 | 上报 Sentry、打日志（info.componentStack 是组件栈） |

**追问"为什么拆成两个"**：React 的 render 阶段可能被并发模式打断重放，不允许副作用——所以"切 UI"和"上报"分开，各在自己安全的阶段执行。**能说出这句 = 原理层满分**。

### 3. 为什么函数组件/Hooks 没有错误边界（高频追问）★

官方口径：错误边界的语义是"**子树渲染失败时替换子树**"——这是**位置属性**（包裹在哪里），不是**逻辑属性**（组件内部状态）。Hooks 是组件内部逻辑，没有"包裹子树"的能力。所以错误边界必须是**包含子树的组件**，目前只有 class 组件能实现这两个生命周期。函数组件里用 `react-error-boundary` 库（它内部就是一个 class）。

### 4. 能捕获 / 不能捕获（背成条件反射）★★★

| ✅ 能捕获 | ❌ 不能捕获 |
|---|---|
| 子组件渲染期错误 | **事件处理器内的错误**（不发生在渲染期） |
| 子组件生命周期错误 | **异步代码**（setTimeout / Promise reject / async） |
| 子组件构造函数错误 | 服务端渲染 SSR |
| | 错误边界**自身**的错误 |
| | lazy 组件加载前的模块错误（部分版本） |

不能捕获的三类兜底：事件处理 → 自己 try/catch；异步 → `window.addEventListener('unhandledrejection')`；同步 → `window.onerror`；资源加载 → 捕获阶段 error 事件。

### 5. 降级状态机（"自动秒级恢复"的骨架）★★★

```
normal ──渲染异常──▶ degraded（展示快照兜底 UI + 上报告警）
   ▲                    │
   │              异步重初始化（指数退避，上限 N 次）
   │                    │
auto-restore◀──成功────recovering
   │                    │
   └── 返回正常组件      失败次数 ≥ N → locked（锁定降级态，只留"联系运维/刷新"）
```

**关键设计（防死循环追问的标准答案）**：
1. 降级后**自动重试有上限**（如 3 次），超限进入 locked 终态，等人工介入——避免"崩溃→重初始化→再崩溃"循环烧 CPU；
2. locked 终态 UI 上必须有**明确的人工出口**（刷新 / 反馈），不能假装正常；
3. 每次状态迁移都打点，监控大盘能区分 degraded（自愈了）和 locked（需要人工）。

### 6. Vue 对照（FXCORE 主栈也要会）★

- `errorCaptured(err, instance, info)`：捕获**子孙组件**错误，`return false` 阻止继续向上冒泡（相当于"截停"）；
- `app.config.errorHandler`：全局最后防线；
- Vue 没有内置"降级 UI"生命周期——降级要自己在 errorCaptured 里改状态 + v-if 切换，所以 React 的 ErrorBoundary 语义更完整，这也是图表子系统用 React 包错误边界的原因之一。

### 7. 30 秒话术

> "错误边界的原理是 React 渲染异常沿组件树向上冒泡，遇到实现了捕获生命周期的类组件就被截停。两个生命周期分工：getDerivedStateFromError 在 render 阶段纯函数切降级 UI，componentDidCatch 在 commit 阶段做上报——拆开是因为 render 阶段不允许副作用。降级不是一个终态而是一个状态机：降级→自动重初始化（有次数上限）→成功热替换回原组件，或超限锁定等人工。异步和事件错误它管不了，所以还要配 unhandledrejection 和 window.onerror 做全局兜底。"

---

## 四、高频渲染管线（16.7ms 里的事）★★★

### 1. 一帧的时序（必背图）

60fps → 每帧 **16.7ms** 预算：

```
[ 宏任务 task ] → [ 微任务队列清空 ] → [ requestAnimationFrame 回调 ]
→ Style 计算 → Layout 布局 → Paint 绘制 → Composite 合成
（剩余时间 → requestIdleCallback）
```

**答题锚点**：
- rAF 回调在**样式计算之前**执行——所以"把 DOM 更新放进 rAF"能保证本帧内只写一次、渲染一次；
- 微任务在每次宏任务后、rAF 前清空——**Promise.then 里改 DOM 会在同一帧生效**，所以高频数据先攒进微任务/rAF 队列，合并后一次提交；
- 长任务（>50ms）会连续吃掉多帧预算 → 掉帧。Long Tasks API（`PerformanceObserver` 监听 `longtask`）能拿到证据。

### 2. rAF 批量合并 + lazyUpdate（报价场景核心代码）

```js
class TickBatcher {
  pending = new Map();        // symbol → 最新报价（同币对只留最新 = lazyUpdate）
  scheduled = false;
  push(tick) {
    this.pending.set(tick.symbol, tick);       // 同帧多次推送只保留最新
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      renderCells([...this.pending.values()]); // 每帧最多一次 DOM 更新
      this.pending.clear();
    });
  }
}
```

两个机制一句话：**lazyUpdate = 同一数据只留最新值**（中间值没有渲染意义）；**rAF = 把 N 次推送折叠成每帧 1 次提交**。每秒 100 条报价 → 不合并是 100 次 DOM 更新，合并后最多 60 次，且每次只更新变化的单元格。

### 3. 环形缓冲区（Ring Buffer）★★★（可能让手写）

**为什么用**：行情流无限长，数组 `push` 会无限涨（内存泄漏 + 全量遍历变慢）。环形缓冲**固定容量、新数据覆盖最旧数据**——"最近 N 条"正好是图表唯一需要的东西。

```js
class RingBuffer {
  constructor(capacity) {
    this.buf = new Array(capacity);
    this.cap = capacity;
    this.head = 0;      // 写指针
    this.size = 0;
  }
  push(item) {
    this.buf[this.head] = item;
    this.head = (this.head + 1) % this.cap;
    this.size = Math.min(this.size + 1, this.cap);
  }
  toArray() {  // 按时间顺序返回
    if (this.size < this.cap) return this.buf.slice(0, this.head);
    return [...this.buf.slice(this.head), ...this.buf.slice(0, this.head)];
  }
}
```

要点：`% cap` 取模回卷；满容量后 push 自动覆盖最旧；`toArray` 从 head 切分保证时间有序。内存 O(1) 稳定，push O(1)。

### 4. LTTB 采样（说得出原理就赢了）

问题：图表点数超过像素数（宽 800px 的图画 10 万个点没有意义还卡）。普通等间隔采样会丢掉峰值（毛刺）。

**LTTB（Largest-Triangle-Three-Buckets）**：把数据分桶，每桶选一个点——选**与前一个选中点、下一桶均值点构成的三角形面积最大**的那个点。面积大 = 偏离均值趋势远 = 信息量大（峰值/突变被优先保留）。ECharts 的 `sampling: 'lttb'` 内置。

**话术**："我们图表层 sampling 用 lttb 而不是 average——average 会把毛刺抹平，而行情里的毛刺恰恰是交易员最关心的极值。"

### 5. K 线增量聚合（多周期的核心算法）★★★

一条 tick 进来，归到哪个周期桶：

```
bucketKey = Math.floor(timestamp / periodMs) * periodMs
// 例：periodMs=60000（1m），tick 时间戳 1747267205123 → 桶起始 1747267200000
```

桶内增量维护（不用每次重算全量）：

```
新桶 → open = 该桶第一条 tick 的价格
已有桶 → close = 最新价；high = max(high, 价)；low = min(low, 价)；volume += 量
```

**跨周期边界（易翻车点）**：切换周期（1m→5m）**不能**用 1m 的 close 简单拼——5m 的 high/low 必须取 1m 桶的 max(high)/min(low) 聚合（因为 1m 桶内可能已有极值被 close 抹掉）。正确做法是**从原始 tick 或最小周期桶向上聚合**，每档周期独立缓存聚合结果，切换时先渲染缓存再异步拉增量。

### 6. 30 秒话术

> "一帧 16.7ms，报价处理链路是：WS 推送 → protobuf 解码 → 攒进 pending Map（同币对只留最新）→ rAF 里一次性提交 DOM，每帧最多一次更新，且只改变化的单元格。数据侧用固定容量环形缓冲存最近 N 条，内存稳定 push O(1)。图表层用 lttb 采样保极值。多周期 K 线是增量聚合：按时间戳取整定桶，桶内只维护开高低收四个统计量，切周期时从最小周期向上聚合而不是拿 close 拼，否则会丢极值。"

---

## 五、白屏测量原理（144ms 的科学依据）★★★

### 1. FP / FCP / LCP 的精确定义

| 指标 | 定义 | 144ms 是哪个 |
|---|---|---|
| **FP**（first-paint） | 首个像素渲染（含背景色/骨架屏） | ✅ **简历口径** |
| FCP（first-contentful-paint） | 首个**内容**渲染（文字/图片/Canvas） | 比 FP 晚 |
| LCP | 视口内最大内容元素渲染完成 | 最晚，Core Web Vitals |

**测量代码**：

```js
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.name === 'first-paint') report(entry.startTime);  // 就是这个数
  }
}).observe({ type: 'paint', buffered: true });

// HTML 内联打点（SSR/无 Observer 环境兜底）：head 内同步记录 performance.now()，
// 与 navigationStart 相减
```

### 2. 为什么用中位数不用平均（必背）

性能数据是**长尾分布**：99 条 150ms + 1 条网络抖动 5s → 平均值被拉到 650ms，完全失真。中位数抗长尾，还能再报 P75/P90（"我们 P75 是 210ms"）体现分位数意识。**面试官问"144ms 是平均吗"——答中位数，并主动说为什么**。

### 3. 白屏拆解与各优化项的对应关系

```
导航 → DNS → TCP → TLS → TTFB → HTML 解析 → (阻塞 JS/CSS) → 首帧
```

| 优化措施 | 砍掉的是哪段 | 效果量级（项目实测） |
|---|---|---|
| 接口并行聚合（Promise.all + BFF） | TTFB 后的**串行等待** | 400ms→80ms（最大头） |
| 路由级代码分割 | HTML 解析后**JS 下载+执行** | 首屏 chunk 缩小 ~60% |
| 虚拟滚动 | 首帧的 Layout/Paint | 长列表渲染 80ms→20ms |
| 骨架屏 | **不改变 FP 数字**，改善等待感知 | 感知优化 |
| 关键 CSS 内联 | render-blocking 的 CSS 往返 | 小但稳 |

**诚实点（面试官常挖）**：骨架屏不影响 FP 指标——骨架屏本身就是 FP 的一部分。它的价值是把"白屏等待"变成"结构等待"，用户体感完全不同。**主动说清指标与体感的区别 = 加分**。

### 4. 防性能回归

- **性能预算（budget）**：CI 里卡首屏 chunk 体积（如 >300KB 构建失败）；
- 真机监控：PerformanceObserver 上报 FP/P75，大盘设阈值告警；
- 每次发版对比上一版指标（回归 >10% 自动阻断）。

### 5. 30 秒话术

> "144ms 是 FP 口径——PerformanceObserver 监听 first-paint，多设备多次采样取中位数，不用平均是因为性能数据长尾严重。拆解下来最大头是接口串行等待，改 Promise.all 并行加 BFF 聚合从 400 到 80 毫秒；其次是路由分包砍掉非首屏 JS。骨架屏我要说明它不改善 FP 指标本身，改善的是等待体感——指标和体感是两回事。防回归靠 CI 性能预算加线上 P75 监控。"

---

## 六、考前速记：5 个"死亡追问"一句话答案

| 追问 | 一句话答案 |
|---|---|
| varint 手算 300 | 二进制 100101100 → 7bit 两组 → 续位标志 → `0xAC 0x02` |
| 负数为什么贵 / 怎么办 | int 负数符号扩展后 varint 要 10 字节；用 sint + ZigZag（-1→1，1→2）降到 1 字节 |
| WS Accept 怎么算 | `base64(SHA-1(Key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))` |
| 为什么 Hooks 没有错误边界 | 错误边界是"子树位置"属性不是"组件内部逻辑"属性，Hooks 无法包裹子树；用 react-error-boundary（内部是 class） |
| 切 K 线周期直接拼 close 行吗 | 不行，high/low 必须从原始 tick/最小周期桶向上聚合，否则丢极值 |
