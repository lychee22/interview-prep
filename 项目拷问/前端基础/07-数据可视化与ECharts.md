# 07 数据可视化与 ECharts

> 简历落点：**三段经历全部涉及可视化**——OCBC 交易图表（增量渲染/多周期）、万兴/ACT 的 Vue+ECharts（十万级数据点 -40%）、LLMOps 6 大图表类型与点击事件代理层。这是你最有区分度的模块，**必须讲出深度**。

---

## 一、考点方向

| 方向 | 简历呼应 |
|---|---|
| ECharts 核心概念（canvas/SVG、option、dataset） | 基础必考 |
| 大数据量渲染优化 | 十万级数据点 -40%（必考） |
| 图表组件库封装 | 跨项目复用、团队沉淀 |
| 图表事件与数据穿透 | "点击事件代理层"（必考） |
| 增量渲染 / 多周期切换 | OCBC 行情图表（必考） |
| 选型对比（ECharts vs D3 vs AntV） | 高频场景题 |

---

## 二、核心知识点

### 1. ECharts 核心概念 ★★★

- **渲染器**：`canvas`（默认，大数据量性能好）vs `svg`（小图/缩放清晰/SEO）；按需选择，或 `renderer: 'canvas'`。
- **option 结构**：`title / legend / tooltip / grid / xAxis / yAxis / series / toolbox / dataZoom`；series 是核心，`type` 决定图表类型。
- **三种数据管理方式**：
  1. 传统 `series.data`；
  2. `dataset`（**推荐**）：数据与配置分离，`dataset.source` 二维数组/对象数组，配合 `encode` 映射维度——改数据不动配置、多系列共享数据；
  3. 数据转换 `transform`（聚合/过滤，进阶）。
- **setOption 的合并与更新**：`setOption(option)` 默认 merge；`notMerge: true` 整体替换；`lazyUpdate` 合并同帧多次调用——**高频报价场景用 lazyUpdate 合并**。
- **生命周期 API**：`init / setOption / resize / dispose / clear / getOption`。
- **自适应**：`chart.resize()`，配合 `ResizeObserver`/窗口 resize 节流；容器隐藏时 resize 失效的坑。
- **主题与按需引入**：`echarts/core` + 按需注册 `LineChart/BarChart/...` + 组件 + 渲染器，大幅减小 bundle（大型项目必做，对应"组件库按需"）。

### 2. 大数据量渲染优化 ★★★（简历 -40% 核心）

十万级数据点的瓶颈：**canvas 绘制点数过多 + 每次 setOption 全量重绘 + 数据格式解析慢**。

优化手段（按收益排序，面试全讲）：
1. **dataset 数据管理**：数据与配置分离，`encode` 声明维度，避免逐条组装 series.data；
2. **sampling 采样**：`series.sampling: 'lttb'`（或 average/max），canvas 像素有限，屏幕上看不到的点不画——**LTTB 保留形状特征**，是降点数的利器；
3. **增量渲染（appendData）**：`chart.appendData({ seriesIndex, data })` 只追加尾部数据，**不重算全量**——行情流式数据的核心 API（简历"图表增量渲染"）；
4. **大数据模式**：`dataset` + `large: true / largeThreshold`（折线图 large 模式批量绘制）；
5. **减少响应式开销**：大 option 用 `markRaw`/普通对象，避免 Vue 深度代理；
6. **合理坐标轴**：`axisLabel` 采样显示、dataZoom 视口控制（只渲染可视窗口数据）；
7. **setOption 用 lazyUpdate + 节流**：高频刷新合并成低频重绘（配合 rAF）；
8. **tooltip 优化**：大数据下 tooltip 的 axisPointer 高频计算，可降频或按需触发。

**指标口径（简历数字要能自圆其说）**：首屏渲染耗时 = 从数据就绪到首帧绘制完成，用 Performance 测量；-40% 是 dataset + sampling + large 模式 + 按需注册叠加的效果；给"十万级数据点首屏 2.1s → 1.2s"这类具体口径。

### 3. 图表组件库封装 ★★★（跨项目复用）

封装 BaseChart 组件的层次：
1. **容器层**：统一 init/resize/dispose、防重复 init、容器隐藏处理；
2. **配置层**：默认主题 + 业务 option merge；props：`option / data / theme / loading / renderer`；
3. **事件层**：统一 chart.on 代理（见下）；
4. **扩展层**：tooltip formatter、空数据态、异常兜底。

关键点：
- **option 合并策略**：浅合并 + 深合并（lodash merge）按需；`setOption` 用 merge 保留用户未覆盖配置；
- **自适应与卸载**：ResizeObserver 节流 resize；`dispose()` 必须调用防泄漏；
- **版本/主题统一**：封装层统一 ECharts 版本与注册项，业务不直接 import echarts 全量。

### 4. 图表事件代理层（数据穿透）★★★（简历"看数→定位→分析"）

**需求**：任何图表的数据点/节点点击 → 穿透到详情页/弹框（模型训练监控点 → 训练详情；交易图 → 订单明细）。

**实现**：
```ts
// 图表组件统一注册事件
chart.on('click', (params) => {
  eventBus.emit('chart:click', normalize(params));
});

// 归一化事件对象：图表 id + 系列 + 数据项 + 维度值 + 坐标
function normalize(params) {
  return {
    chartId, seriesName: params.seriesName,
    dataIndex: params.dataIndex, value: params.value,
    point: [params.event.offsetX, params.event.offsetY],
  };
}

// 业务层配置表驱动跳转（无 if-else）
const actions: Record<string, Action> = {
  'train-loss': { type: 'navigate', target: '/training/{id}' },
  'trade-chart': { type: 'modal', component: OrderDetailModal },
};
```
- **设计价值**：图表组件零业务耦合；新图表接入只需注册配置；支持"图内联动 + 图外跳转"两种穿透；
- 事件代理注意：ECharts 的 params.event 是 zrender 事件，要转成统一结构；tooltip/legend 切换等事件区分处理；
- **图表联动**（进阶）：多个图表联动（legend 同步、dataZoom 同步）也可走事件总线。

### 5. 增量渲染与多周期切换 ★★★（OCBC 行情图表）

- **增量渲染**：行情是流式数据（每秒多条 tick），全量 setOption 会卡——用 `appendData` 只追加，或维护环形缓冲 + 只更新尾部区域；配合 sampling 控制点数上限（只保留最近 N 根 K 线 + 采样历史）；
- **多周期切换**（1m/5m/15m/日/周）：切换周期 = 换数据聚合粒度。优化：① 每个周期独立缓存数据/聚合结果 ② 切换时优先展示缓存，异步拉取增量 ③ 聚合计算放 Web Worker（进阶）④ 切换动画用过渡避免闪烁；
- **K 线 + 指标**：蜡烛图 + MA/BOLL 副图；大数据下分主图/副图 grid 布局；缩放 dataZoom 联动。

### 6. 选型对比（场景题）★★

| 库 | 特点 | 适用 |
|---|---|---|
| ECharts | 开箱即用、功能全、中文文档、canvas 大数据友好 | 业务图表、大屏、报表（简历主选） |
| D3 | 底层、自由度高、学习曲线陡 | 定制化极强/研究型可视化 |
| AntV G2/G2Plot | 图形语法、统计图表强 | 数据分析类 |
| ECharts 对比补充：SVG 模式小图清晰；WebGL（echarts-gl）3D/海量散点 | | |

**选型话术**：项目要求快速交付 + 大数据量 + 团队熟悉 → ECharts；若遇到"需要完全自定义视觉/复杂交互图形"，会用 D3 或 canvas 自绘补充。

---

## 三、高频面试题 + 参考回答

1. **ECharts 怎么实现大数据量高性能渲染？**
   → 按上面 8 条展开，突出 dataset、sampling(lttb)、large 模式、appendData 增量、按需注册、减少响应式。

2. **canvas 和 svg 渲染器怎么选？**
   → 数据量大/频繁更新 → canvas；图表少/交互精细/需要缩放清晰 → svg；也可按图表类型混合。

3. **图表组件怎么封装？怎么避免每次 option 全量 setOption 的性能问题？**
   → 分层封装 + option merge + setOption lazyUpdate/notMerge 策略 + 增量 appendData。

4. **图表点击穿透怎么设计？**
   → 事件代理层 + 归一化事件 + 配置表驱动（见上）。强调"组件零业务耦合"。

5. **图表和框架（Vue/React）怎么集成？内存泄漏怎么防？**
   → 生命周期里 init/dispose，卸载时 dispose + 移除 resize 监听 + eventBus 取消订阅；markRaw 避免深度响应式。

6. **行情图表每秒几十次刷新，怎么保证不卡？**
   → 环形缓冲 + appendData 增量 + sampling 限点 + rAF 节流渲染 + 虚拟化可见窗口 + 主线程最小化（批量 DOM/Canvas 更新）。

---

## 四、简历定制：面试官会怎么问 → 你该怎么答

**Q1："十万级数据点首屏渲染 -40%，具体优化过程讲一下？"**
- 答：先测量（Performance 面板 + 打点）定位：① 数据组装慢——逐条构造 series.data，改成 dataset + encode；② 绘制慢——全量点数绘制，加 sampling 'lttb' + large: true；③ 包体积——全量 echarts 改为按需注册（只引折线/柱状/散点等用到的），首屏 JS 降；④ 响应式——大 option 用 markRaw 免深度代理；⑤ 首帧前先渲染粗采样，再细化（渐进渲染）。五项叠加 -40%，十万点从约 2s 到 1.2s 左右（按你们实际口径）。

**Q2："增量渲染和多周期切换具体怎么做的？"**
- 答：行情侧维护 K 线环形缓冲（如 500 根上限 + 历史采样），新 tick 用 appendData 追加尾部，只有最后一根变化时用 setOption 局部更新，不重建全量 series；多周期切换：每个周期独立缓存聚合数据，切换先展示缓存（零等待）再异步拉增量，聚合在数据层完成，图表层只换 dataset，配置复用。

**Q3："'封装统一行情数据适配层'和图表的关系？"**
- 答：适配层在上游，把 REST 快照/轮询和 WebSocket 推送统一成同一份"行情模型 + 订阅 API"，输出按时间排序、去重后的增量流；图表组件在下游只订阅数据流，用 appendData 增量渲染。两者解耦后，切换数据源（REST→WS）图表零改动。

**Q4："如果让你做一个通用图表组件库，你会怎么设计？"**
- 答：四层（容器/配置/事件/扩展）+ 约定：① 统一注册 echarts 模块与主题 ② props 收 option+data，内部 merge 默认值 ③ 统一事件代理与穿透协议 ④ 自适应/卸载/异常兜底内置 ⑤ 文档 + 示例页面（storybook/演示站）⑥ 版本锁定与升级策略。落地到团队就能沉淀"图表即服务"。

**Q5："遇到过图表渲染错乱/空白的问题吗？"**
- 答：常见几类：① 容器 display:none 时 init 尺寸为 0 → 用 visible 后再 init 或 resize；② 数据维度不匹配（encode 配错/空数据）→ 统一校验 + 空态兜底；③ 卸载未 dispose 导致重复 canvas 叠加/内存涨 → 生命周期统一收口；④ setOption 全量替换导致联动状态丢失 → 用 merge 语义。都沉淀成 BaseChart 组件的默认行为。
