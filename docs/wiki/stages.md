# 阶段进展

**规格的权威来源是 GitHub Issues，不在仓库里**：`#2` = 完整规格，`#7` = 实施路径与阶段划分（commit `54c42a6` 把规格与实施计划移出仓库）。本页只记无法从仓库或 GitHub 直接找回的决策、理由与教训，不抄 PR / issue 的实时状态，也不复制 spec 正文。

实时状态以查询为准（只跑命令，不抄结果）：

```sh
gh issue list -R a-RunShine/sunshine-hub --state open
gh pr list -R a-RunShine/sunshine-hub --state all
gh issue view 7 -R a-RunShine/sunshine-hub
```

相关页：[index](index.md) · [open-loops](open-loops.md) · [contract-gaps](contract-gaps.md) · [decisions](decisions.md)

## 阶段结构与依赖（以 issue #7 为准）

四阶段：**0 契约与骨架** → **1 前端可点**（MSW mock 跑通主流程，类型从 OpenAPI 生成）→ **2 后端核心**（按契约实现接口，顺序按依赖排）→ **3 联调、压测与收尾**（关 MSW、压测报告、超卖对账、README、演示脚本）。

依赖图 `0 ──┬──> 1 ──┐ / └──> 2 ──┴──> 3`。**阶段 1 与阶段 2 之间没有依赖，可并行；唯一硬依赖是阶段 0 的契约。**

阶段 1 的 **7 个区域**（issue #7 页面清单）：身份、商城、交易、资产、售后、内容、管理。完成标准：主流程能从注册一路点到退款；关掉网络不白屏、给错误态而不是一直转圈；每个数据页面都有加载态和空态。

抢购页单独优先（issue #7 明写「先做成能对着人演示的原型」）：倒计时、按钮禁用态、抢购中转圈、成功编号展示、失败三因。前置契约缺口见 [contract-gaps](contract-gaps.md)。

阶段 2 的十步依赖序：

1. 身份（账号、实名指纹、SESSION 会话）
2. 商品（Product / Sku / Campaign / Allocation 的管理端接口）
3. 缓存层（商品详情的逻辑过期与空值标记）
4. 抢购（Lua 脚本、MQ 异步落库）
5. 订单与支付（状态机、乐观锁、回调幂等）
6. 履约（拆单、发货、签收）
7. 退款（申请、同意、确认收货、回调）
8. 延迟任务（超时关单、回流释放、预约提醒）
9. 限流（AOP 加注解，三维度）
10. 内容（公告、活动）

**1–5 是必须打通的最小闭环**（注册→浏览→抢购→下单→支付）。issue #7 原话：「闭环不通不做分支」，6–10 都是这条链路上的分支。

阶段 2 完成标准三条硬指标：1000 线程抢 100 份成功数恰好 100；同一 `trade_no` 回调五次只产生一条记录；以及「限购跨 Campaign 累计生效」——最后这条与 ADR-0012（额度按场独立、不跨场累计）冲突，按 ADR-0012 为准。

## 更正：契约规模不是「38 接口 30 schema」

2026-11-16 交接记录写的「38 接口 30 schema」不准：`api/openapi.yaml` 里 **38 是 path 数**，不是接口数——operation 当时是 **40**（`/campaigns/{campaignId}/reserve` 有 POST + DELETE，`/addresses` 有 GET + POST）；schema 31，`operationId` 全篇 0 个，前端生成类型只能按路径取键。

**CI 的 redocly lint 绿只证明结构合法，结构合法与数字准确是两件事。** 要数规模时直接数当前 `api/openapi.yaml`，path 与 operation 分开数；每次数字会随契约改动变化，别抄文档里的旧数字。

## ticket 拆分与标签

实现前必须先按垂直切片拆 ticket，ticket 按模块边界拆（`identity` / `catalog` / `trade` / `content` / `shared`，见 [decisions](decisions.md)）。`module:*` 标签在第一个模块落地时按模块名建立，此后每个 issue 至少带一个（根 `AGENTS.md` 约定）；现有标签与 issue 用 `gh label list -R a-RunShine/sunshine-hub` 查。

## 阶段 1 vs 阶段 2 的选择（2026-11-16）

阶段 0 完成后先补契约、再开阶段 1 抢购页（理由见 [contract-gaps](contract-gaps.md)：契约是阶段 1 与 2 的唯一硬依赖，不补两边都会照着不足的契约往下写）。阶段 1 与阶段 2 无代码依赖，可并行。

先做抢购页的建议后来被验证：**还没写页面代码，读契约就读出了五处缺口**，见 [contract-gaps](contract-gaps.md)。

2026-11-16 交接记录里的建议是**先做五个区域**（身份、商城、交易、资产、售后），内容页与管理端后置：这五个覆盖主流程「注册→浏览→抢购→支付→道具库→退款」，内容页与管理端不在闭环上。**交接记录里写的「八个区域」是错的，issue #7 的清单是七个**——区域数错了会连带影响排期估算，引用前先对照权威规格。

## 复盘节奏

每个阶段收尾时复盘一次。前两次复盘成果已落成 `scripts/` 和 CI 检查——**复盘要产出护栏，不只是产出感想**。具体拦什么、哪条只是 advisory，见 [guardrails](guardrails.md)。
