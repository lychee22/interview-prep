# 02 TradingView Datafeed 契约：快照 + 订阅的严格边界

> 取证来源：TradingView 官方文档 Datafeed API（cn.tradingview.com/charting-library-docs/latest/connecting_data/Datafeed-API/，2025-10 抓取）
> 适用：Charting Library（高级图表库 Advanced Charts）与 Lightweight Charts 的数据设计思想同源

---

## 1. Datafeed 是什么

Datafeed（数据源适配器）是你写给图表库的一个对象，图表库在需要数据时**反向调用**你的方法。你通过回调把数据喂回去。五个核心方法：

| 方法 | 调用时机 | 你要做什么 |
|---|---|---|
| `onReady`（就绪） | 图表初始化 | 回传配置：支持的周期、交易所、搜索能力 |
| `resolveSymbol`（解析代码） | 切换品种 | 回传品种元数据：价格精度、时区、交易时段 |
| `getBars`（取历史K线） | 首次加载/向左滚动翻页 | REST 拉历史，一次性回传数组 |
| `subscribeBars`（订阅实时更新） | 历史加载完成后 | 建 WS 订阅，每个 tick 回调最新一根 |
| `unsubscribeBars`（退订） | 切换品种/周期 | 关闭 WS 订阅，释放资源 |

```mermaid
sequenceDiagram
    participant L as 图表库
    participant D as 你的 Datafeed
    participant R as REST 后端
    participant W as WS 网关

    L->>D: onReady()
    D-->>L: configurationData
    L->>D: resolveSymbol(AAPL)
    D-->>L: symbolInfo(精度/时区/时段)
    L->>D: getBars(AAPL, 1D)
    D->>R: GET /history?...
    R-->>D: bars[]
    D-->>L: onHistoryCallback(bars)
    L->>D: subscribeBars(AAPL, 1D, onTick, subscriberUID)
    D->>W: WS SUBSCRIBE
    loop 每 tick
        W-->>D: trade/depth 推送
        D-->>L: onTick(最后一根bar)
    end
    L->>D: unsubscribeBars(subscriberUID)
    D->>W: WS UNSUBSCRIBE
```

---

## 2. subscribeBars 三条铁律（官方文档原文摘录 + 解释）

### 铁律一：只能更新最后一根，或追加新的一根

> 官方原文（翻译）："你只能更新最后一根 K 线（14:00）或追加更新的一根（15:00）。**不能用这个方法修改历史 K 线**，否则会触发 `putToCacheNewBar: time violation`（缓存新K线：时间越界）错误。"

**为什么**：图表内部维护一个按时间排序的缓存数组。插入历史位置需要数组搬移 + 视图索引重建，成本 O(n) 且会破坏已渲染的帧。追加式更新是 O(1)。

### 铁律二：同时间戳 = 整根替换（不是合并字段）

> 官方示例：最新一根是 `{time: 1419411578413, open: 10, high: 12, low: 9, close: 11}`，你回调 `{time: 1419411578413, open: 10, high: 14, low: 9, close: 14}`——库会**整根替换**。

**工程含义**：你的聚合器必须在内存里维护"当前正在生长的 K 线"的完整 OHLCV（开高低收量），每个 tick 到来时算好完整四价，然后整根推给库。**不能只推 close**——open/high/low 会被 undefined 污染。

### 铁律三：改历史必须整体重置

> 官方原文（翻译）："如需修改历史数据，应调用 `onResetCacheNeededCallback`（通知重置缓存），然后调用 `chart.resetData()`（重置图表数据）重绘。"

典型场景：除权除息（ex-dividend adjustment）、交易所数据回补修正。此时不能走 subscribeBars，必须走"重置"路径让图表清空缓存重新 getBars。

---

## 3. 多订阅管理：切换周期时的"双活窗口"

官方文档明确指出一个容易被忽略的坑：

> 当用户从 1D 切到 5m 时，图表库**先**对 5m 调 `subscribeBars`，**短暂延迟后**才对 1D 调 `unsubscribeBars`。这段窗口内有两个活跃订阅者，你必须**同时给两个订阅者推送**（1D 推日线的最后一根，5m 推五分钟线的最后一根），直到库退订 1D。

**工程实现清单**：

```ts
// 伪代码：订阅注册表
const subscribers = new Map<listenerGuid, {
    symbol: string; resolution: string;
    onTick: (bar: Bar) => void;
    lastBarTime: number;
}>();

function subscribeBars(symbolInfo, resolution, onTick, listenerGuid, onResetCache) {
    subscribers.set(listenerGuid, { symbol: symbolInfo.ticker!, resolution, onTick, lastBarTime: 0 });
    wsGateway.acquire(symbolInfo.ticker!, resolution);  // 引用计数，同一 symbol+resolution 共享一条 WS 流
}

function unsubscribeBars(listenerGuid) {
    const sub = subscribers.get(listenerGuid);
    subscribers.delete(listenerGuid);
    wsGateway.release(sub.symbol, sub.resolution);      // 计数归零才真正退订
}

// tick 分发：同一 tick 喂给该 symbol 的所有订阅者，各自按周期聚合
function onExchangeTick(symbol: string, price: number, volume: number, ts: number) {
    for (const sub of subscribers.values()) {
        if (sub.symbol !== symbol) continue;
        const bar = aggregator.advance(sub.symbol, sub.resolution, ts, price, volume);
        sub.onTick(bar);   // 整根 OHLCV
    }
}
```

---

## 4. 回调必须异步（官方警告）

> "所有回调必须**异步调用**。在 JS 事件循环语境下，回调只能在不同的宏任务（MacroTask）中触发。同步调用会导致 `Uncaught RangeError: Maximum call stack size exceeded`（栈溢出）。"

若数据已在手，官方给出的写法：

```js
setTimeout(() => { historyCallback(data); }, 0);
```

**面试一句话**：图表库内部的调用链是同步递归的，同步回调会让"请求数据→收到数据→处理数据→又请求数据"在同一栈帧里递归爆栈；宏任务边界天然打断这条链。

---

## 5. Lightweight Charts 与 Charting Library 的差异速查

| 维度 | Lightweight Charts（开源） | Charting Library / Advanced Charts（商业授权） |
|---|---|---|
| 数据接入 | 你直接调 `series.update()` / `series.setData()` | 必须实现 Datafeed 接口，库主动调你 |
| 内置功能 | 裸 K 线 + 基础图形 | 指标、绘图工具、比较序列、多图布局 |
| 快照+订阅模式 | 你自己组装 | 库内置：getBars 快照 + subscribeBars 增量 |
| 适合 | 自有渲染栈/轻量嵌入 | 完整交易终端 |

**共性设计思想**（面试可引用）：无论哪个版本，"历史走快照、实时走增量、改历史走重置"的三分法不变——这正是下一章 Binance 容灾的镜像设计。

---

## 6. 面试问答预演

**Q：为什么 getBars 和 subscribeBars 要分开，不能一个接口又拉历史又推实时？**
A：两个关注点完全不同——getBars 是无状态请求-响应，天然可缓存、可重试、可分页；subscribeBars 是有状态长连接，需要心跳、重连、退订。混在一个接口里会让缓存失效逻辑和连接生命周期纠缠。分离后还能各自独立扩容：REST 加 CDN/缓存层，WS 网关做连接池。

**Q：subscriberUID 为什么要库生成而不是业务生成？**
A：库可能对同一 symbol+resolution 发起多个订阅（比如用户开两个布局窗口），UID 是库侧的生命周期句柄。业务侧生成容易和业务状态耦合，导致退订时机对不上。

**Q：如果运维要"盘中修正一根历史 K 线"，怎么办？**
A：走重置路径——聚合器修正该 bar 后，对每个活跃订阅先 onResetCacheNeededCallback()，再 chart.resetData()。图表会清空缓存重新调 getBars。代价是一次全量重载，所以修正操作要批量合并（比如每分钟最多一次），避免风暴。
