# 03 Binance 现货行情：容灾与断网处理的教科书实现

> 取证来源：`binance/binance-spot-api-docs` 仓库（官方维护），以下引用均标注中英双语版文件与行号
> 核心文件：`web-socket-streams_CN.md`（WebSocket 流文档）、`errors_CN.md`（错误码）

---

## 1. 连接生命周期管理（官方硬性规则）

| 规则 | 原文位置 | 工程动作 |
|---|---|---|
| 连接有效期 ≤24 小时 | web-socket-streams_CN.md L11 | 定时器到 23.5h 主动换新连接（灰度切换，不断流） |
| 服务器每 20 秒发 PING | L13 | 客户端只需被动应答 PONG |
| 60 秒内没收到 PONG 即断开 | L14 | 客户端pong超时 = 服务端判死；客户端还需自己的 ping 探活 |
| PONG 的 payload 必须与 PING 一致 | L15 | 实现里直接 echo 原文 |
| 允许主动发 PONG（keepalive） | L16 | 建议 payload 为空 |
| 单连接每秒最多 5 条消息 | L25-29 | 订阅/退订请求要做客户端队列 + 限速 |
| 超限断开，反复超限封 IP | L29 | 指数退避（Exponential Backoff）+ 抖动（Jitter） |
| 服务器关闭前发 `serverShutdown` 事件 | L12 | 收到该事件立即换节点，不等断开 |

### 心跳拓扑图

```mermaid
sequenceDiagram
    participant C as 客户端
    participant S as Binance WS 网关
    Note over S: 每 20s 发 PING
    S->>C: PING (payload)
    C-->>S: PONG (echo payload)  # 60s 内必须回
    Note over C: 客户端自己的业务探活:
    C->>S: (可选) 空 PONG
    alt 60s 未回 PONG
        S->>C: 断开连接
        C->>C: onclose → 重连队列(退避+jitter)
    end
    Note over C,S: 24h 到期前主动迁移
    C->>S: 新连接建立
    C->>S: 旧连接 unsubscribe + close
```

**重连策略伪代码**（面试白板级）：

```ts
class ReconnectingWS {
    private attempt = 0;
    private maxDelay = 30_000;
    connect() {
        this.ws = new WebSocket(url);
        this.ws.onopen = () => { this.attempt = 0; this.resubscribeAll(); };
        this.ws.onclose = (e) => {
            if (e.code === 1006 || this.shouldRetry) {
                const delay = Math.min(this.maxDelay,
                    Math.pow(2, this.attempt++) * 1000 + Math.random() * 1000); // jitter
                setTimeout(() => this.connect(), delay);
            }
        };
    }
}
```

要点：**抖动（Jitter）防止雪崩**——如果 1 万个客户端同时被断，无抖动的重连会在同一秒打爆网关。

---

## 2. 深度流（Depth Stream）快照对齐算法（官方 7 步，可直接背）

来源：web-socket-streams_CN.md L610-618 "如何正确在本地维护一个 order book 副本"

```
1. 打开 WS 深度流连接（如 wss://stream.binance.com:9443/ws/bnbbtc@depth）
2. 开始缓存收到的增量事件，记录第一个事件的 U 值（firstUpdateId）
3. 调 REST GET /api/v3/depth?symbol=BNBBTC&limit=5000 拉深度快照
4. 若快照 lastUpdateId ≤ 缓存的首个事件 U → 快照太旧，回到步骤 3 重拉
5. 丢弃缓存中 u ≤ lastUpdateId 的所有事件（这些已被快照包含）
6. 用快照初始化本地 order book，本地更新 ID = lastUpdateId
7. 依次应用缓存中的事件 + 后续所有事件
```

**增量事件应用规则**（L640-648）：

```
规则一（过期事件）：事件 u < 本地更新ID → 忽略（重复投递）
规则二（缺口检测）：事件 U > 本地更新ID + 1 → 缺口！丢弃本地 order book，从步骤 2 全量重同步
规则三（正常应用）：通常下一个事件 U = 上一事件 u + 1，逐价位应用：
    - 价位不存在 → 插入
    - 数量为 0  → 删除该价位
    - 否则     → 更新数量
应用完后：本地更新 ID = 事件 u
```

```mermaid
flowchart TD
    A["WS 深度流连接"] --> B["缓存增量事件<br/>记录首个 U"]
    B --> C["REST 拉快照"]
    C --> D{"lastUpdateId > 首个U?"}
    D -- 否 --> C
    D -- 是 --> E["丢弃 u ≤ lastUpdateId 的事件"]
    E --> F["快照 → 本地 book<br/>id = lastUpdateId"]
    F --> G{"下一事件"}
    G -- "u < id" --> H["忽略(重复)"] --> G
    G -- "U > id+1" --> I["缺口! 丢弃本地<br/>回到 B 重同步"]
    G -- "正常" --> J["逐价位应用<br/>id = u"] --> G
```

**为什么是教科书**：
1. **快照与增量的衔接靠 ID 区间校验**，不靠时间戳——时间在分布式系统里不可靠；
2. **缺口检测是主动抛出 + 全量重同步**，不做"尽力而为的缝合"——缝合失败比重同步更危险；
3. **重复投递是常态**（u < id 忽略），幂等设计让重连后的补偿投递无害化。

---

## 3. REST 限流与封禁（errors_CN.md 取证）

| 错误 | 含义 | 官方建议 |
|---|---|---|
| HTTP 429 | 请求权重超限（Too many requests） | 立即退避，等 Retry-After |
| HTTP 418 | IP 被自动封禁（IP aut-banned）| 已被禁，只能等解封 |
| -1003（L25） | "IP被禁止，直到%s。**请使用 WebSocket Streams 进行实时更新，以免被禁**" | 官方明确：实时数据必须走 WS |
| -1015（L67） | "Too many connection attempts from IP; current limit is %s" | 连接尝试也要限速 |

**架构含义**：行情系统的 REST 只用于三类场景——历史回补、快照对齐、初始化。任何把实时行情轮询化（polling）的设计都注定被限流打死。

---

## 4. 断网全场景决策表（面试必备）

| 场景 | 检测信号 | 处理动作 |
|---|---|---|
| 服务端主动断开 | `serverShutdown` 事件 / close code | 立即连新节点，缓存增量事件期间不丢数据 |
| 网络闪断 | `onclose` (code 1006) | 指数退避重连；重连成功后按"深度同步算法"全流程走 |
| pong 超时 | 客户端 60s 没回 pong | 服务端断开 → 同上 |
| 客户端离线 | `navigator.onLine === false` / WS error | 暂停订阅重建，UI 显示"重连中"遮罩；恢复后全量重同步 |
| 半开连接（TCP 存活但应用层死了） | 应用层心跳超时 | 客户端主动 kill + 重连 |
| 快照接口 429 | HTTP 429 | 退避后重试拉快照；期间 WS 事件继续缓存（有上限，如 5000 条） |
| 事件缓存溢出 | 缓存条数超限 | 直接放弃缓存，从零开始全流程（宁可重拉，不缝合） |

**一个容易忽略的细节**：重连后的第一条消息必须是"新连接的订阅请求"，而不是"旧订阅的重放"——因为旧连接上的订阅状态在服务端已不存在。正确的重连 = 新连接 + 重发订阅 + 快照对齐三件事。

---

## 5. 面试问答预演

**Q：为什么 24h 强制断线？客户端该怎么处理才优雅？**
A：服务端做有状态负载均衡（会话粘性），24h 强制过期是为了让客户端定期"洗牌"重新连到健康节点，防止僵尸连接累积。客户端优雅做法是提前（比如 23.5h）建新连接、并行推送、旧连接排空后关闭——做到用户无感切换，而不是等 24h 被动断开再重连。

**Q：深度流为什么不直接推全量快照，而要快照+增量？**
A：全量 5000 档每秒推一次的带宽是增量方案的几个数量级倍。增量只推变化的价位，日常盘口 99% 的价位不变。代价是客户端状态机复杂化（需要同步算法），这是典型的"带宽换复杂度"取舍。

**Q：如果缺口检测发现丢了一个事件，为什么不尝试向交易所"补拉"那一个事件？**
A：交易所不提供按 UpdateId 点播单个事件的接口；即使有，在丢包网络下"补拉"本身也可能再丢，无限循环。全量重同步的代价是固定的（一次 REST 快照），收敛性有保证。

**Q：你们项目里心跳是谁的责任，客户端还是服务端？**
A：两层都要。Binance 是服务端主动 ping（20s 一次），客户端被动 pong——这覆盖了"客户端假死"的检测；但服务端网关重启、中间 LB 静默丢连接时服务端不会 ping 成功，所以客户端还需要**自己的应用层心跳**（定期发空 PONG 或业务 ping），超时主动重连。单侧心跳只能检测单侧故障。
