# 03 TypeScript

> 简历落点：`JavaScript / TypeScript`（专业技能）、`TSX 设计多重弹框方案`（ACT 项目）、`iframe 微前端里 React 图表子系统`（TSX 组件）、`TypeScript 严格模式工程实践`。
> TS 一般考：类型系统基础、泛型、类型守卫、工具类型、和框架的结合。**结合简历里 TSX 多重弹框往工程实践上引。**

---

## 一、考点方向

| 方向 | 说明 |
|---|---|
| 基础类型与接口 | 必考 |
| 泛型 | 高频，必会写 |
| 类型守卫 / 断言 | 高频 |
| 高级类型 / 工具类型 | 进阶加分 |
| TS 与 Vue/React 结合 | 简历 TSX 直接相关 |
| 工程实践 | 严格模式、tsconfig、any 治理 |

---

## 二、核心知识点

### 1. 基础类型体系 ★★★

- 原始类型：`string / number / boolean / null / undefined / symbol / bigint / void / never / unknown / any`。
- **any vs unknown vs never**（高频辨析）：
  - `any`：放弃类型检查，污染；
  - `unknown`：类型安全版 any——不能直接调用属性/方法，需先收窄（typeof/自定义守卫）；
  - `never`：不可能的值（函数永不返回/穷尽检查），可做 `exhaustive check`。
- **数组**：`number[]` 与 `Array<number>`；**元组**：`[string, number]`，可选元素 `[string, number?]`，rest `[string, ...number[]]`。
- **字面量类型与联合**：`type Direction = 'up' | 'down'`；`const` 断言 `as const`。
- **接口 interface vs 类型别名 type**（高频）：
  - interface 可合并（同名自动合并）、可 extends（继承）；type 更灵活（联合/交叉/映射）；
  - 对象类型推荐 interface，联合/工具类型用 type；现代 TS 两者差异在缩小，面试答出"可扩展性 + 声明合并"即可。
- `readonly` 只读、`?` 可选属性、索引签名 `[key: string]: any`。

### 2. 函数与泛型 ★★★

```ts
// 函数类型
type Fn = (a: number, b: number) => number;
// 泛型函数
function identity<T>(arg: T): T { return arg; }
// 泛型约束
function getLen<T extends { length: number }>(arg: T): number { return arg.length; }
// 泛型接口/类
interface Box<T> { value: T; }
```
- **泛型约束 extends**、**默认类型参数**、**多类型参数**（`<K, V>`）。
- 面试题：**"泛型有什么用？"** → 抽象类型关系、保证输入输出类型一致、组件复用（Vue3 的 `defineProps<{...}>()` 就是泛型）。
- 重载（overload）：同一函数多签名。
- 剩余参数、`this` 类型标注（`this: void`）。

### 3. 类型守卫与断言 ★★★

- **收窄方式**：`typeof`（原始类型）、`instanceof`、`in`（属性存在）、`===`（字面量）、`Array.isArray`。
- **自定义类型守卫**：
  ```ts
  function isFish(pet: Animal): pet is Fish { return (pet as Fish).swim !== undefined; }
  ```
  `pet is Fish` 即类型谓词，收窄后续分支。
- **类型断言**：`as` / 非空断言 `!`（`el!`）；断言是把双刃剑，只在确信时用。
- **可辨识联合（discriminated union）**：共同字面量字段区分联合成员——**多重弹框/多类型消息场景核心**：
  ```ts
  type Modal = 
    | { kind: 'confirm'; title: string; onOk: () => void }
    | { kind: 'form'; fields: Field[] }
    | { kind: 'toast'; level: 'info' | 'error' };
  // 通过 kind 收窄后各分支类型安全
  ```

### 4. 高级类型与工具类型 ★★（进阶）

- **内置工具类型（必背）**：
  - `Partial<T>`（全可选）、`Required<T>`（全必填）、`Readonly<T>`；
  - `Pick<T, K>`（挑属性）、`Omit<T, K>`（排除属性）；
  - `Record<K, V>`（构造映射对象）——**组件映射表常用**：
    ```ts
    type ChartMap = Record<'line' | 'bar' | 'pie', FC>;
    ```
  - `Exclude<T, U>` / `Extract<T, U>`、`NonNullable<T>`；
  - `ReturnType<F>` / `Parameters<F>` / `InstanceType<C>`——**从函数推断类型**，弹框配置/事件参数常用。
- **条件类型**：`T extends U ? X : Y`；`infer`（推断）：`type Unwrap<T> = T extends Promise<infer R> ? R : T`。
- **映射类型**：`{ [K in keyof T]: ... }`——`Partial` 就是这么实现的。
- **模板字面量类型**：`type Event = \`on${Capitalize<K>}\``。

### 5. TS 与框架结合（简历直接相关）★★★

**TSX（TS + JSX，React）**：
- 组件 props 类型化：
  ```tsx
  interface ModalProps { title: string; visible: boolean; onClose: () => void; }
  const ConfirmModal: FC<ModalProps> = ({ title, visible, onClose }) => {...};
  ```
- 事件类型：`React.MouseEvent<HTMLButtonElement>`；ref 类型 `useRef<HTMLDivElement>(null)`。
- **多重弹框方案的类型化设计（简历 ACT 项目）**：用**弹框注册表 + 可辨识联合**管理多级弹框：
  ```ts
  type DialogName = 'confirm' | 'params' | 'data-preview' | 'node-detail';
  interface DialogState { name: DialogName; payload: ...; }
  ```
  由统一 DialogHost 渲染，避免"弹框嵌套弹框"高耦合、难维护问题——面试重点讲这个（见 23）。

**Vue3 + TS**：`defineProps<{...}>()`、`defineEmits<{...}>()`、`ref<T>()`、`computed<T>`、`generic` 组件 `<script setup lang="ts" generic="T">`。

### 6. 工程实践 ★★

- **tsconfig 关键项**：`strict`（含 noImplicitAny、strictNullChecks、noUnusedLocals 等）、`target`、`module`、`paths` 路径别名、`declaration`。
- **strictNullChecks**：`null/undefined` 不能直接赋值给普通类型——高频：`el?.querySelector()` 返回 `Element | null`。
- **any 治理**：`no-explicit-any` 规则；用 `unknown` + 收窄替代；接口层类型统一收口（后端返回类型集中定义）。
- **声明文件**：`.d.ts`、`declare module`（第三方无类型时兜底）、`@types/*`。
- **enum vs 字面量联合**：const enum 编译期内联；现代实践更推荐字面量联合 + as const（更安全、无运行时产物）。

---

## 三、高频面试题 + 参考回答

1. **any、unknown、never 的区别？**
   → any 关闭检查；unknown 需要收窄才能用；never 表示不可能类型，用于穷尽检查。答的时候给场景：接口数据用 unknown + 守卫，穷尽 switch 分支用 never。

2. **interface 和 type 的区别？**
   → interface 可合并可继承，面向对象风格；type 更强大（联合/交叉/映射）。对象优先 interface，复杂组合用 type。

3. **泛型是什么？举个实际例子？**
   → 定义时不指定、使用时推断。例子：Vue3 `defineProps<T>()`、泛型组件、`useFetch<T>()` 返回 `Ref<T | null>`。

4. **什么是类型守卫？写过自定义守卫吗？**
   → 收窄联合类型的手段。自定义：`isFish(pet): pet is Fish`。项目里：后端返回的未知数据（unknown）用守卫收窄成具体业务类型。

5. **说说你对工具类型的理解，Partial 怎么实现的？**
   → `type Partial<T> = { [P in keyof T]?: T[P] }`；映射类型遍历 keyof。背几个常用：Pick/Omit/Record/ReturnType。

6. **TS 在项目里给你带来了什么收益？**（结合简历）
   → ① 接口类型集中定义，联调期问题前置（字段名/类型不匹配编译期暴露）② 重构安全（改类型全局报错）③ 弹框/组件 props 类型化，调用方提示清晰 ④ 配合严格模式，null 判断强制处理，减少线上 bug。面试补充：我们团队把 `strict` 打开、禁 any，接口层用 zod/类型收口。

7. **enum 和 const 对象/字面量联合怎么选？**
   → 推荐 `as const` 字面量联合：无运行时开销、支持字符串值、类型更精确；enum 有反向映射和数字枚举的意外行为。

---

## 四、简历定制：面试官会怎么问 → 你该怎么答

**Q1："你说用 TSX 设计多重弹框方案，解决高耦合、难维护问题，展开讲讲？"**
- 答：背景是 ACT 平台弹框多、层级深（确认→参数配置→数据预览→节点详情层层嵌套），原来每个页面自己管弹框，打开/关闭/传参散落，加一个弹框要改多处，还容易层叠错乱。我的方案：① **弹框注册表**：`Map<DialogName, DialogComponent>` 统一注册，页面只声明"我要打开哪个弹框 + payload"；② **单一 DialogHost 容器**：所有弹框由 Host 统一渲染，通过栈管理层级（打开顺序/关闭回调/遮罩层联动）；③ **类型化配置**：每个弹框 props 用 TS 可辨识联合定义，payload 类型安全；④ 打开/关闭统一走事件总线，业务组件不再直接引弹框组件。结果：新增弹框只需注册 + 配置，模块间零直接依赖，维护成本明显下降。TS 在这里的价值就是把"弹框协议"固化成类型，编译期就拦住传参错误。

**Q2："严格模式（strict）开吗？遇到的最大的坑是什么？"**
- 答：开。最大的坑是存量代码大量 `可能为 null` 的 DOM/数据引用在 strictNullChecks 下报错——我们通过渐进式收紧：先开核心业务目录，存量代码用非空断言标注 TODO 逐步收敛；新代码严格。另一个是第三方库缺类型，用 .d.ts 兜底并尽量找 @types 替代。

**Q3："泛型组件怎么用？"**（如果面试官看到你用 Vue3）
- 答：`<script setup lang="ts" generic="T extends BaseItem">`，比如写一个通用表格组件 `Table<T>`，props 的 columns 配置和 data 类型联动，slot 也能拿到 T 的类型提示。

**Q4："后端接口数据你怎么保证类型安全？"**
- 答：接口层统一收口——按模块建 `types/api.ts`，响应包一层 `ApiResponse<T>`；运行时再用 zod 做轻量校验（尤其第三方/历史接口），避免后端改了字段前端黑盒。数据量大时用校验 + 兜底默认值，保证图表渲染不因脏数据崩。
