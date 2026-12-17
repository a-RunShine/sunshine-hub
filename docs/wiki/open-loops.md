# 未结的环

本页只记无法从仓库或 GitHub Issues/PR 实时读出的内容：已拍板决策与理由、仍未决的设计项、已知暗坑与教训。**issue / PR 的开放与合并状态不在这里抄录**——按日期罗列的「open issue N 个」「PR 已合并」快照会过期，新会话先读到错误结论。

实时状态以查询为准（只跑命令，不抄结果）：

```sh
gh issue list -R a-RunShine/sunshine-hub --state open
gh pr list -R a-RunShine/sunshine-hub --state all
gh issue list -R a-RunShine/sunshine-hub --state open --label needs-triage
gh label list -R a-RunShine/sunshine-hub
```

相关页：[index](index.md) · [stages](stages.md) · [contract-gaps](contract-gaps.md) · [decisions-2026-11-16](decisions-2026-11-16.md) · [issue-3-review](issue-3-review.md) · [guardrails](guardrails.md) · [environment](environment.md)

## 已拍板（2026-11-16，D1–D4）

决策全文、推翻的 ADR 行与单向门代价在 [decisions-2026-11-16](decisions-2026-11-16.md)，落地结论在 [ADR-0012](../adr/0012-per-campaign-purchase-limit.md) 与 [ADR-0013](../adr/0013-two-tier-cooldown.md)。要点：

- **D1**：限时抢购每人限购可配置、可 2 件以上，**每场独立额度、不跨场累计**，按实名判定。契约字段 `remainingQuota`（后改名 `remainingCampaignLimit`）。
- **D2**：取消永久失格，改两档冷却、到期自动恢复，**不需要人工解封入口**。阈值于 2026-11-18 调整为 7 天滚动窗口计数：第 1、2 次仅警告，第 3 次 24h，第 4 次起 7 天，计数跨 24h 冷却保留。
- **D3**：第五个禁用态 = 失格/冷却；未实名/未登录不是禁用态（点击后弹表单或跳登录，填完自动继续原动作）。
- **D4**：冷却跨场生效、限本商品——`miss` 与冷却键挂 `productId`。**与 D1 是有意的不对称**（额度按场重置给运营复售，惩罚按商品累计给风控），owner 就是冲着补回 D1 丢掉的反黄牛能力选的，不要「修」成一致。
- **2026-11-17 owner 方案 A**：NORMAL 常规售卖同样受冷却约束，商品级按 `productId` 跨场生效；`claim` 与 `POST /orders` 都拦截，浏览与预约不拦。
- **限购键改名是单向门**：`limit:{productId}:{realNameHash}` → `limit:{campaignId}:{realNameHash}`；旧键数据不迁移，回退等于额度清零重卖，要干净回滚必须先做键迁移（推演见 ADR-0012:21）。
- **唯一索引机制必须换**：`uk_purchase (purchaser_hash, product_id, limit_flag)` 只能表达 1 件，N>1 不换机制就没有可信额度来源；索引变更本身也是单向门（ADR-0012:27）。

## 仍未决与待设计

### `miss` 计数窗口的规则与存储结构（归 #3 P0-7，仍未设计）

- 规则是 7 天滚动窗口累计，但 `miss:{productId}:{realNameHash}` 是 `string` 计数键——`INCR`/TTL 只能做固定窗口，表达不了滚动语义，要 ZSET 存时间戳等结构。**数据结构谁都没定**：D2 定时长、D4 定作用域。
- 仍未定项（ADR-0013 的 2026-11-18 补记）：7 天窗口起点怎么算、冷却期间是否继续累计、窗口滚过之后如何清零、用什么结构存。
- **独立冷却键也还没设计**：spec 目前只有 `miss` 一个键；D4 定的是这个尚未存在的键的作用域。
- **不要与限流那处 ZSET 混为一谈**：限流用的 ZSET 滑动窗口（成员用请求 ID 去重）与 `miss` 无关。`#3` P0-7 提议给 `miss` 用 ZSET 存时间戳只是候选方案，不是已定答案，且成员选取规则与限流正好相反。两处都叫「ZSET 滑动窗口」，引用时必须点名是哪一处。

### 构造陷阱：`#3` P0-7 的「改法」提案有两项已被推翻

`#3` 正文里 P0-7 的改法提案（2026-11-16 评审提议，未落地）拆三个键，照抄会建错两个：

| 提案 | 状态 |
| --- | --- |
| `rate:{productId}:{hash}`（额度标记，永久） | **错**：D1 / ADR-0012 定的是挂 `campaignId`、每场独立重置 |
| `miss:{productId}:{hash}`（ZSET 滑动窗口） | **仍成立**：正是尚未设计的滑动窗口机制，`productId` scope 由 D4 确认 |
| `ban:{productId}:{hash}`（失格，永久 + 人工解封） | **已被否掉**：D2 / ADR-0013 取消永久失格，不要人工解封入口 |

`#3` 是 P0 清单，读起来像待办指令；旧改法藏在审查报告里，不在 spec 里，是又一次「概念改一半」。triage `#3` 时要按 D1/D2/D4 重写该段，或至少加一句指向本页与 ADR-0012/0013。分析见 [issue-3-review](issue-3-review.md)（该页另有 `#3` 自身过时项的更正）。

**行号基准**：issue #2 曾被重写（436 → 465 行），wiki 里旧的 `#2:NNN` 大面积过时，换算表在 [contract-gaps](contract-gaps.md) 顶部；ADR 与 `GLOSSARY.md` 的位移基准在 [decisions-2026-11-16](decisions-2026-11-16.md) 顶部。引用前先查。

## 阶段 2 第一轮留下的实现缺口（2026-12-11 记录，2026-12-17 对照 main `144567c` 复核仍成立）

接手抢购（claim）、订单、支付前先读：

- **管理端端点没有鉴权。** `/admin/campaigns` 与 catalog 的三个 `/admin/*` 控制器没有校验；契约声明 403，代码永不返回 403。管理端鉴权推迟为阶段 2 单独决定，**是 owner 要先拍板的缺口，不是实现遗漏**。
- **CSRF 写请求头未执行。** ADR-0008 要求写请求带 `X-Requested-With`，目前只配了 `SameSite=Lax` 与 HttpOnly，没有校验 filter，回调白名单也无从谈起。
- **`ADDRESS_IN_USE` 永不可达。** 删除地址不检查未支付订单引用，订单表还不存在；契约里的 409 要等订单票补。
- **同一商品多场 FLASH 被明确拒绝。** `t_unit` 唯一索引是 `(product_id, collectible_number)`，编号按商品唯一；第二场返回 400 `BAD_REQUEST`（不是静默 500），还不支持一场一段编号区间。多场如何分编号需要单独设计。
- **`remainingCampaignLimit` 是存根。** 已登录恒返回 `campaignLimit`，`cooldownUntil` 恒 `null`。抢购与冷却票落地时必须换成按实名累计，否则限购口径全错。
- **契约与实现的小出入。** `CampaignInput.startAt` 契约未标 required，代码 `@NotNull`；`reserve` / `stats` / `repool` 的 404/400 未在契约声明。改契约要 owner 确认。
- **地址上限 10 条有并发窗口。** 先 count 后 insert，无数据库约束兜底。
- **RocketMQ 消费者启动失败改为容错 + 10 秒重连。** 无 Broker 时应用能起、日志报错、Broker 恢复后自动接上，不是 fail-fast；测试上下文依赖这个语义，别改回 fail-fast。

## 环境与护栏里仍未结的

- **`~/.m2/toolchains.xml` 是机器本地前提**，仓库里没有模板；换机器 toolchain 会失败且报错不指向原因，待决定是提交模板还是写进 README。细节见 [environment](environment.md)。
- **GitHub Actions 部分仍在 v4**：`checkout`、`setup-node`、`pnpm/action-setup` 仍是 v4（`setup-java` 已升 v5）。见 [guardrails](guardrails.md)。
- **术语检查仍 advisory、恒 `exit 0`**，且 `--exclude='GLOSSARY.md'` 让术语表内部自相矛盾机器抓不到；修不修 blocking、豁免机制如何设计，见 [guardrails](guardrails.md)。**判断时注意**：ADR 墓碑里保留的旧词（如 ADR-0002 的「一人一单」）是有意保留的历史原文，人应判保留而非改——这正是「`grep` 能找到一半，哪条算旧词靠人判断」的例子。
- **机器扫 issue 正文不做（2026-12-11 决定，`#27` 已关闭 `wontfix`）。** 理由：触发实例（`#7` 含「实名、大区」）已修完；人工兜底仍在（改 issue 正文必须把 before/after 贴进 PR 正文，见 [workflow](workflow.md)）；为两篇正文维护抓取、token、分页与定时任务代价大于收益，且扫出来大多是误报。以后再有人提，先看这条，不要再开票。

## 历史教训

- **交接记录里的 PR / 分支状态要用 `gh` 复核，别直接信**（2026-11-16 实测：交接写「待用户合并」时 PR 已合并）。合并、关闭、删远端分支也都以 `gh pr view` 为准。
- 本页曾按日期罗列 open issue 数量、PR 合并快照与层层 `superseded` 更正文，已删除；那些事实全部可以从 GitHub 实时查到，保留它们只会让新会话先读到过期结论。可复用的判断已收进上文各节，其余工作方式教训（白话提问、读别的 worker 的分支记 SHA、基线落后时把 main 合进来）在 [workflow](workflow.md)。
