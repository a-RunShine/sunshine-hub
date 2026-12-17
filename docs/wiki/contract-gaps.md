# 契约缺口：抢购页

> **2026-11-17 状态说明（`spec/contract-35-36-37` 终态）**：本页所列契约缺口 1/2/3/4 已随 spec 的 #35（场次详情 oneOf + discriminator）、#36（本场额度 `campaignLimit`、剩余本场额度 `remainingCampaignLimit`、匿名可空语义）、#37（`PURCHASE_COOLDOWN` 409 与编号池异常 500 出口）落地；五态清单的权威定义写进 issue #7 正文（由交付环节写入），本分支只提供素材。
> 下文所有行号与「契约现状」列均指修订前的 `api/openapi.yaml`，作为历史断言保留；核对现状以当前 `api/openapi.yaml` 与生成物 `web/src/types/api.ts` 为准。
> 本页及其它 wiki 正文里出现的 `remainingQuota` 是 2026-11-17 改名前的历史名称，现契约字段为 `remainingCampaignLimit`。
> **2026-11-17 owner 拍板方案 A（冷却作用域补全）**：冷却定为商品级购买限制，按 `productId` 计、跨场生效；`claim` 与 NORMAL/DISCOUNT 共用的 `POST /orders` 同样拦截同一商品，浏览与预约（`reserved`）不拦。
>
> **2026-11-23 复核（`main` = `ab6e032`）**：上文「下一个契约 ticket 的范围」1–8 项契约改动已全部落入 `api/openapi.yaml`（`CampaignDetail` 已于 `:1542-1550` 拆为 `oneOf` + `discriminator`，`FlashCampaignDetail` / `SimpleCampaignDetail` 与 `CampaignInput.campaignLimit` 等均已就位），第 9 项「五种禁用态权威清单」亦已写入 `issue #7` 正文（`:60-70`），下文仍写作「字段待加 / 未拍 / 动作未写入 `#7`」的历史叙述均已 `superseded`。此外 `docs-sync` 第 9 项报告的 6 个端点字符串中，四个 OpenAPI 路径（含本页 `:218` 仅作正面对照的列表接口）均已存在，另两处带 api 路径前缀的命中分别源自 `#2` 规格引用及本页 `:278` 的 MSW 路径注释参数被正则截断，不构成未落盘契约缺口（注：顶部新增 2 行使原 `:10` 起顺移 2 行，如 `:138` 所引 `:124`/`:133` 现位于 `:126`/`:135`）。

**2026-11-16 复核（`main` = `c5b5508`）**，全部行号指 `api/openapi.yaml`，除非另注。issue 行号指 `gh issue view <n> --json body -q .body` 的正文行号。

> **2026-11-16 基准更新（`main` = `3701bd4`）**：PR #30（`742ef1e`）与 PR #28（`3701bd4`）已合并。**但 `api/openapi.yaml`、`src/`、`web/src/` 一个字节都没动**（`git diff c5b5508 origin/main` 核实）——**所以本页所有契约行号、`ErrorCode.java` 行号、前端行号全部仍然有效，九项契约缺口一项都还没修。**
>
> 变的是 **ADR 与 GLOSSARY**：ADR-0012 / 0013 已在 main，**本页引用它们时不再需要「待合分支」限定**；`GLOSSARY.md` 行号有位移（见 [decisions-2026-11-16](decisions-2026-11-16.md) 顶部基准说明）。**issue #2 的行号位移见下方换算表。**
>
> **2026-11-16 补充：`origin/main` 已合进本分支**（合并提交 `1b99c93`，无冲突）。**所以 ADR-0012/0013 与新版 GLOSSARY 现在就在本地**，本页引用它们的行号可直接开文件核；`api/openapi.yaml` 与代码仍未动，那些行号本来就有效。

**2026-11-16 二次复核（本页已随 `23f89d9` 入库，PR #26）**：owner 已拍板**先补契约、再开阶段 1 抢购页**（见 [open-loops](open-loops.md)）。本页因此从「缺口清单」升级为**可决策页**：每处缺口给出具体改法、代价、以及会不会撞 ADR。

**2026-11-16 三次更新：owner 拍板 D1 / D2 / D3，本页多处从「提案」变「已定」。** 决策本身、推翻了哪些 ADR 行、单向门代价，全部记在 [decisions-2026-11-16](decisions-2026-11-16.md)。对本页的直接影响：**缺口 2 的字段定为 `remainingQuota`**（限购可 2 件以上，boolean 不够）、**第五态定为失格/冷却**（永久档取消，改 7 天）。旧提案按本层规矩标 superseded，不静默改写。

**2026-11-16 四次更新：追加 D4（冷却跨场生效、限本商品），并汇总下一个契约 ticket 的范围。** ADR 修订已开 **PR #30**（新增 ADR-0012 / 0013），其中 ADR-0012:33 与 ADR-0013:31（行号按 `e107847`；本页旧版写的 `:29` 是 `083af8c` 的号，已位移）明确把契约缺口留给下一个 ticket——**范围见本页「下一个契约 ticket 的范围」一节**，含本页原五处之外的两处新增（`CampaignInput` 额度字段、`/orders` 的冷却码）。

这一页是**阶段 1 抢购页的前置**。缺口不补，页面写出来就是错的——不是写不完，是写完了对着契约一核发现表达不了。

## ⚠️ 本页的 #2 行号已大面积过时：换算表（2026-11-16）

**2026-11-16 复核发现**：决策 worker 已重写 issue #2（**436 行 → 465 行**，PR #30 那一轮）。**本页与 [decisions-2026-11-16](decisions-2026-11-16.md)、[open-loops](open-loops.md) 旧版里所有 `#2:NNN` 与「issue #2 第 NNN 行」都写于重写之前**，直接跳过去会落到别的内容上。

**旧断言不删（本层规矩），按下表换算读**：

| 旧引用 | 现位置 | 内容也变了吗 |
| --- | --- | --- |
| `#2:135`（`t_allocation`）、`#2:177`（`uk_purchase`）、`#2:130`（`t_product`） | **不变** | 表结构块未动 |
| `#2:185-191`（Redis 键块） | **`:189-195`** | 键名与描述已改 |
| `#2:187`（`limit` 键） | **`:191`** | **键名已改成 `limit:{campaignId}:{realNameHash}`** |
| `#2:188`（`miss` 键） | **`:192`** | 描述改为「冷却计数，限本商品、跨场累计」，**类型仍是 `string`** |
| `#2:190`（`campaign:detail` 缓存键） | **`:194`** | 不变 |
| `#2:194`（限购键挂 productId 的论证） | **已删除** | 代之以 `:208`「冷却的作用域已拍板」 |
| `#2:196`（失格规则） | **`:206` + `:208`** | **永久失格已取消**，改两档冷却 |
| `#2:209` / `:209-211`（Lua `EXISTS` → `-1`） | **`:232-234`** | `:251` 新增「这段脚本只表达一件」的更正 |
| `#2:213`（`GET stockKey or '-1'`） | **`:236`** | 不变 |
| `#2:214-216`（`stock < 1` → `-2`） | **`:237-239`** | 不变 |
| 「issue #2 第 228 行」（Lua 返回码） | **`:253`** | `-1` 改为「已购**或已达本场额度**」，并**要求冷却态有独立返回码** |
| `#2:263`（逻辑过期） | **`:290`** | 不变 |
| `#2:265`（宁可给 2 秒前的数字） | **`:292`** | 不变 |
| `#2:402`（限购测试**四种**） | **`:429`** | **已重写为九种**，含跨场冷却、限本商品、`POST /api/orders` 也查冷却 |

**为什么不在正文里逐个改数字**：改了就把「这一页曾经照着旧 spec 写」这段历史抹掉了，而本页多处论证正是针对旧文本的。**换算表 + 保留旧号**比静默改写更符合 [index](index.md) 的第 3 条规矩。**下次真正动契约时，按现号重写正文并删掉本表。**

相关页：[index](index.md) · [stages](stages.md) · [open-loops](open-loops.md) · [decisions](decisions.md) · [decisions-2026-11-16](decisions-2026-11-16.md) · [issue-3-review](issue-3-review.md) · [guardrails](guardrails.md)

## 这件事验证了交接记录的判断

**2026-11-16 交接记录**建议「阶段 1 从抢购页开始」，理由是它交互最复杂，**早做能暴露契约缺口**。

**判断成立，而且比预期更早兑现**：下面五处缺口是**读契约读出来的，一行页面代码都还没写**。阶段 0 的完成标准里「OpenAPI 通过 Redocly 校验，无 `$ref` 断链」（issue #7）全绿——**结构合法不等于语义够用**。Redocly 拦不住「这个页面需要的字段不存在」。

## 已经够用的部分

| 页面需要 | 契约提供 | 位置 |
| --- | --- | --- |
| 开售倒计时（服务端校时） | `CampaignDetail.serverTime` + `startAt` | `:1290`、`:1281` |
| 付款倒计时 | `ClaimResult.payDeadline` + `serverTime` | `:1349`、`:1352` |
| 抢到即显示编号 | `ClaimResult.collectibleNumber`，形如 `0427` | `:1346` |
| 失败因·已购 | `ALREADY_PURCHASED` / 409 | `:260-265` |
| 失败因·售罄 | `SOLD_OUT` / 410 | `:266-271` |
| 未实名态 | `Me.realNameVerified`（required） | `:1634`、`:1641` |

`serverTime` 的存在直接回应了 issue #7 风险段那条「倒计时要用服务端时间，别用客户端时间」。编号即时可见对应 [ADR-0001](../adr/0001-claim-binds-collectible-number.md)。

## 五种禁用态：已定清单（2026-11-16，D3）

**2026-11-16 owner 拍板 D3**：第五态确认为**失格 / 冷却**，五态清单至此有权威定义。**未实名与未登录不是禁用态**（理由见下）。决策记录见 [decisions-2026-11-16](decisions-2026-11-16.md)。

| 禁用态 | 数据来源 | 契约现状 |
| --- | --- | --- |
| 未开售 | `status=UPCOMING`（`:1287`）、`CAMPAIGN_NOT_STARTED`（`ErrorCode.java:24`） | 够用 |
| 已结束 | `status=ENDED`、`CAMPAIGN_ENDED`（`ErrorCode.java:25`） | 够用 |
| 售罄 | Lua `-2`（#2:214-216、228）→ `allocation.available=0` | 受缺口 3 阻；**不是终态**，见 ADR-0003:13 |
| 已购 / 额度用尽 | **`remainingQuota = 0`**（缺口 2 新增字段）。**每场独立额度，不跨场累计**（D1） | **字段待加**，改法已定 |
| 失格 / 冷却 | 两档（2026-11-18 调整阈值）：7 天滚动窗口内第 1、2 次未支付关单仅警告不冷却；第 3 次 → 24h；第 4 次起 → **7 天**。**作用域＝本商品，跨场生效**（D4）：首发场触发的冷却，同商品的折扣场也拦 | **无错误码，Lua 也没实现**；折扣场走 `/orders`，那里也没声明 |

> **2026-11-17 注**：上表现状列里「折扣场走 `/orders`，那里也没声明」已过时——`PURCHASE_COOLDOWN` 已在 `/orders` 的 409 声明；作用域经 owner 方案 A 拍板：商品级、跨场生效，NORMAL/DISCOUNT 的直接下单同样拦截，浏览与预约不拦。

**⚠️ 第四态与第五态的作用域故意不一致（D1 vs D4）**：额度按 `campaignId` **重置**，冷却按 `productId` **累计**。**这不是漏改**——额度服务运营复售，冷却服务风控，换场不能洗白未支付记录。详见 [decisions-2026-11-16](decisions-2026-11-16.md) 的 D4。**别把两个键的 scope「修」成一致。**

### 推导版（2026-11-16 早先，历史保留）

> **2026-11-16 更正（部分 superseded）**：下表是 owner 拍板前的推导，**两行已被上表取代**——「已购/限购」行引 ADR-0002:16 的**跨场累计**作依据，D1 已推翻它；「失格/冷却」行引 #2:196 的**永久失格**，D2 已取消永久档。其余三行不变。保留下表以显示依据是怎么变的。

「五种按钮禁用态」这个数字来自 issue #7 第 58 行与交接记录，当时**权威清单不存在**——不在 #7、不在 #2、不在契约、不在任何 ADR。下表是推导，**逐态标注依据强度**。

| 禁用态 | 依据强度 | 数据来源 | 契约现状 |
| --- | --- | --- | --- |
| 未开售 | **spec 有据** | `status=UPCOMING`（`:1287`）、`CAMPAIGN_NOT_STARTED`（`ErrorCode.java:24`） | 够用 |
| 已结束 | **spec 有据** | `status=ENDED`、`CAMPAIGN_ENDED`（`ErrorCode.java:25`） | 够用 |
| 售罄 | **spec 有据** | Lua `-2`（#2:214-216、228）→ `allocation.available=0` | 受缺口 3 阻 |
| 已购 / 限购 | **spec 有据** | Lua `-1`（#2:209-211）、[ADR-0002](../adr/0002-purchase-limit-on-real-name.md):16 跨场累计 | **字段不存在**，受缺口 2 阻 |
| 失格 / 冷却 | **spec 有据、契约无落点** | #2:196「24h 内累计 3 次未支付永久失格；不足 3 次的最后一次关闭后 24h 自动恢复」、#2:402 把它列为必测项；**现行阈值（2026-11-18）**：7 天滚动窗口内前两次仅警告，第 3 次 24h、第 4 次起 7 天 | **无错误码，Lua 也没实现** |

**当时「五」这个数字是推断，不是权威定义。** 前四态每一态都能在 spec 里指到句子；第五态（失格）能指到句子，但**契约与脚本两侧都没有它**：`ErrorCode` 枚举（`:1085-1112`）里没有对应码，Lua（#2:209）只查 `EXISTS limitKey`，失格用户会拿到 `-1 已购`，文案是「这件商品你已经买过了」（`ErrorCode.java:29`）——**他根本没付过钱**。这是 spec 自身的矛盾，不是契约漏写。**D2 定了冷却时长，但没解决「Lua 分不清已购与失格」这条**，仍需新增错误码与脚本分支。

### 未实名与未登录**不是**禁用态

**2026-11-16 判定，同日 owner 拍板 D3 确认**：这两态必须是**可点的拦截态**，不能禁用。

[ADR-0009](../adr/0009-real-name-at-purchase.md):3 明写「点『立即抢购』时如果还没实名，弹录入表单，**填完自动继续原来的抢购动作，不让用户重新点一次**」。按钮禁用掉，这条路径就断了。未登录同理——跳登录再回跳，`web/src/lib/redirect.ts:10` 的 `buildLoginUrl` 已经是为此写的。

`Me.realNameVerified` 已在 required 里（`:1634`），`web/src/stores/auth.ts:42` 的 `needRealName()` 也已就位（旧号 `:57`，见下条更正），**做可点拦截不需要改契约**。

> **2026-11-22 行号更正（Issue #84）**：上文引用的 `web/src/lib/redirect.ts`（旧 `:10`）与 `web/src/stores/auth.ts`（旧 `:57`）行号已 **superseded**；清理源码注释后，`buildLoginUrl` 现位于 `web/src/lib/redirect.ts:82`，`needRealName()` 现位于 `web/src/stores/auth.ts:42-45`（`buildLoginUrl` 后续又位移，2026-12-17 复核为 `:82`）。上文引用的 `ErrorCode.java` `c5b5508` 旧行号（`:24` / `:25` / `:29`）亦随之位移至 `CAMPAIGN_NOT_STARTED` `:21`、`CAMPAIGN_ENDED` `:22`、`ALREADY_PURCHASED` `:25`。

「抢购中」的转圈是 in-flight 态，issue #7 第 58 行已把它与「按钮禁用态」并列单列，不占这五个名额。

> **2026-11-16 更正（superseded）**：本页旧版缺口 5 给的候选清单是「未开售、已结束、售罄、已购/限购、**未实名**」。**该清单已被上表取代**——把未实名算进禁用态违反 ADR-0009:3。旧清单保留在此处以显示它曾被误判：凑够五个不代表凑对了，第五个应当是**失格/冷却**。

## 缺口 1：失败第三因在契约里不可达

**页面需要**：失败三因之一是「编号池异常」。issue #2 第 228 行写明 Lua 返回 `-3` = 编号池与配额不同步，**属于配置错误，要告警，不能当成普通售罄咽下去**。

**契约提供**：`UNIT_POOL_INCONSISTENT` 只出现在 `ErrorCode` 枚举里（`:1099`），**全文再无第二处**。后端 `src/main/java/com/sunshinefps/shared/ErrorCode.java:31` 把它映射到 `HttpStatus.INTERNAL_SERVER_ERROR`（500）。

而 `POST /campaigns/{campaignId}/claim`（`:238`）声明的响应只有 **201 / 401 / 403 / 409 / 410 / 429**（`:246`、`:252`、`:254`、`:260`、`:266`、`:272`）——**没有任何 5xx**。

**为什么卡**：契约没给这个错误留出口。前端按契约生成类型、按声明的响应写分支，就写不出第三因的处理；MSW 也造不出这个响应。`web/src/api/client.ts:59-63` 的 5xx 分支会把 message 统一兜底成「服务出了点问题，稍后再试」，`code` 虽然保留（`:61`），但**契约没承诺 500 会带 `UNIT_POOL_INCONSISTENT`**，前端不能依赖一个没写下来的行为。

告警语义（「不能当普通售罄」）在契约里完全没有落点。

### 改法（2026-11-16 提案）

给 claim 补 `'500'` 响应，`$ref` 到 `Error`，description 列出 `UNIT_POOL_INCONSISTENT` 与 `INTERNAL_ERROR` 两个码。

- **撞不撞 ADR**：**不撞，反而是兑现**。[ADR-0001](../adr/0001-claim-binds-collectible-number.md):16 已要求「整个操作失败并抛出可识别的业务异常」，契约缺出口才是没落实 ADR。
- **代价**：`client.ts:59-63` 对所有 5xx 覆盖文案，所以用户看到的仍是通用兜底。**这是可接受的**——`code` 保留可供前端分支，告警是服务端职责，spec 要的是「要告警」而不是「给用户看不同文案」。若 owner 要区分文案，得改 `client.ts`，那属于代码改动、不在契约范围。
- **相邻但不同**：#3 的 P2-1 指出 Lua 把「键不存在」和「库存为 0」合并成 `-2 售罄`（#2:213 的 `or '-1'`），与 `-3` 要告警的原则自相矛盾。**那是脚本语义问题，本缺口是契约出口问题**，两件事，别合并成一个 ticket。见 [issue-3-review](issue-3-review.md)。

> **2026-11-22 更正（`main` = `567fd6a`，针对 `:124` 与 `:133` 的 `superseded` 断言）**：上文 `:124`「`web/src/api/client.ts:59-63` 的 5xx 分支会把 message 统一兜底成『服务出了点问题，稍后再试』」与 `:133`「`client.ts:59-63` 对所有 5xx 覆盖文案」**均已过时（superseded）**。自 commit `92061f1`（PR #55）起，`web/src/api/client.ts:60-68` 的 5xx 分支改为保留响应体内的服务端 `message` 原文，仅在 `body?.message` 缺失时回落兜底文案；`web/src/views/campaign/claimFailure.ts:81-94,135` 对 `UNIT_POOL_INCONSISTENT` 与 `INTERNAL_ERROR` 亦配置 `preserveServerMessage: true` 透传服务端提示。双层错误模型与服务端脱敏边界见 [ADR-0015](../adr/0015-two-layer-error-model.md)。原文 `:124` 与 `:133` 按历史记录保留。
>
> **2026-11-22 行号更新（Issue #84）**：随 Issue #84 清理源码注释，本节引用的 `ErrorCode.java:31`（`c5b5508` 旧号）与上条 `567fd6a` 快照里的 `web/src/api/client.ts:60-68`、`web/src/views/campaign/claimFailure.ts:81-94,135` 均已 **superseded**；现行位置分别为 `src/main/java/com/sunshinefps/shared/ErrorCode.java:24`（`UNIT_POOL_INCONSISTENT`）、`web/src/api/client.ts:53-61` 与 `web/src/views/campaign/claimFailure.ts:58-71,105`。

## 缺口 2：点击前拿不到「已购 / 限购」状态

**页面需要**：按钮禁用态要在**点击前**就渲染出来。已购的人不该看到一个能点的「立即抢购」。

**契约提供**：`CampaignDetail`（`:1267`）的字段是 `id / name / type / productId / startAt / endAt / status / serverTime / allocation / discountPrice / reserved`。**没有 `purchased`、没有 `alreadyPurchased`、没有 `purchaseLimit`、没有 `totalLimit`**。

限购数字只在 `ProductDetail` 上（`totalLimit:1179`、`purchaseLimit:1182`，两者都是 `[integer, 'null']` 且**不在 required 里**，`:1164`）。而且那是**商品级**的静态配置，不是「当前用户买过没有」。

**为什么卡**：判断「已购」的唯一途径是**真的 POST 一次 claim，吃一个 409**。这意味着：

- 禁用态渲染不出来，只能渲染成可点，点了再报错。
- 想预取状态就得发一次有副作用的请求——claim 会扣配额、建订单（`:242`）。**不能拿它当查询用。**
- 限购状态在点击前完全不可见。**2026-11-16 更正**：本条原文写的是「跨 Campaign 累计限购（ADR-0002、ADR-0010）」，**D1 已推翻跨场累计**（见 [decisions-2026-11-16](decisions-2026-11-16.md)）；「点击前不可见」这个问题本身不变，变的只是额度的 scope。

### 改法（2026-11-16 已定，D1）

**字段定为 `remainingQuota: [integer, 'null']`**——当前购买人在**本场**还能拿几件。`null` = 匿名（与缺口 4 同一套语义），`0` = 额度用尽 → 按钮禁用。

**为什么不是 boolean**：D1 允许每场每人 2 件以上，`purchased: boolean` 只能表达「买过/没买过」，买了一件之后还剩一件时它会错误地禁用按钮。

> **2026-11-16 更正（superseded）**：本节旧版提案是「`purchased: [boolean,'null']` + `purchaseLimit`，形态待 #3 P0-9 拍板，若 FLASH 恒 1 件则 boolean 更省」。**该提案已被上面取代**——D1 明确 N 可 >1，boolean 分支不再成立。旧提案保留以显示这个字段类型曾经是悬而未决的。

**连带变化：`purchaseLimit` 从「商品级冗余」变成「场次级原生字段」。** D1 把「每人最多几件」移到**发布活动时由运营配置**，所以它天然属于 Campaign，不再需要从 `ProductDetail`（`:1182`）冗余过来。旧版担心的「两处读模型不同源」代价**因此消失**。它是否必填，随缺口 3 的 `oneOf` 拆分一起定。

**两条语义必须写进契约 description，否则前后端会各自理解错**：

1. **按实名算，不按账号算。** [ADR-0002](../adr/0002-purchase-limit-on-real-name.md) 的主结论保留，所以同一实名下的两个账号看到**同一个** `remainingQuota`。
2. **只反映本场，不跨场累计。** D1 推翻了 ADR-0002:16。所以额度用尽时的文案是「**本场**额度已用完」，**不是**「这件商品你已经买过了」——后者会让用户以为换一场也没用，而实际上换一场就有新额度。

**代价**：`remainingQuota` 是用户专属字段，**不能进共享缓存**，见下方「共享缓存」一节。

**阻塞关系（2026-11-16 更新）**：

- **#3 P0-9 已从「待 triage」变成「已触发、必须修」**——D1 要求 N>1，而 `uk_purchase (purchaser_hash, product_id, limit_flag)`（#2:177）只能表达 1 件。**索引机制不换，`remainingQuota` 就没有可信的数据来源。**
- **#3 P0-7 的「永久失格无处安放」已由 D2 解决**（永久档取消）。但**键生存期矛盾仍在**：`miss` 计数的 scope 与清零规则本次没拍，见 [decisions-2026-11-16](decisions-2026-11-16.md) 末节。
- 限购键改挂 `campaignId` 是**单向门**，见 [decisions-2026-11-16](decisions-2026-11-16.md)。

## 缺口 3：`allocation` 不是必填，售罄态可缺

**页面需要**：剩余份数展示 + 售罄禁用态。

**契约提供**：`CampaignDetail.required` = `[id, name, type, productId, startAt, status, serverTime]`（`:1269`）——**`allocation` 不在里面**（`:1294`）。`Allocation` 自身五个字段倒是全 required（`:1326`），恒等式 `available + occupied + pendingRepool + sold = total` 写在 `:1325`。

**为什么卡**：契约允许 200 响应不带 `allocation`。前端生成的类型里它是可选的，于是每个用到剩余份数的地方都得写一遍「没有 allocation 怎么办」。**售罄禁用态失去可靠依据**——`status` 只有 `UPCOMING / ONGOING / ENDED`（`:1287`），**没有 `SOLD_OUT`**，所以售罄只能从 `allocation.available` 推，而它可以不存在。

> **2026-11-16 更正（superseded）**：本页旧版在这里写「要么把 `allocation` 提进 required，要么给 `status` 加终态」。**这两条按字面做都会撞 ADR，已被下面的改法取代。** 旧说法保留以显示它曾被当成等价二选一——它们不是。

### 改法（2026-11-16 提案）

**⚠️ 护栏一：`allocation` 不能无条件塞进 required。** [ADR-0004](../adr/0004-product-and-campaign-separated.md) 把商品与售卖方式拆两层，只有 FLASH 有 Allocation；契约自己也写了「只有限时抢购需要配额」（`:781`）。NORMAL / DISCOUNT 场次没有配额，无条件 required 会让这两类场次的合法响应变成非法。

**⚠️ 护栏二：不要给 `status` 加 `SOLD_OUT`。** [ADR-0003](../adr/0003-repool-as-delayed-release.md):13 明写「待回流的配额在延迟窗口内对用户不可见……这意味着**『售罄』是可能被撤回的状态，前端不能把它画成终态**」。`status` 是**时间轴**（UPCOMING/ONGOING/ENDED），把售罄塞进去等于把两条轴混成一条，并诱导前端把它当终态画。

**推荐**：`CampaignDetail` 拆成 `oneOf` + `discriminator: type`——`FlashCampaignDetail`（`allocation` required）与 `SimpleCampaignDetail`（无 `allocation`，有 `discountPrice`）。`status` 保持纯时间轴。

**代价**：生成的 TS 类型变成联合，**所有消费点都要 narrow**，MSW handler 也要按 type 造数据。`if/then`（JSON Schema 2020-12，OpenAPI 3.1 允许）更轻，但 openapi-typescript 对它的支持差，实际不可用。

### 共享逻辑过期缓存的连带后果（2026-11-16）

**售罄数字可能滞后约 2 秒，禁用态必须能自己恢复。**

spec 的缓存策略是逻辑过期 + 返回旧值：`campaign:detail:{campaignId}` 是**一个共享缓存键**（#2:190），读到逻辑过期就返回旧值并异步重建（#2:263），且明写「宁可给用户一个 **2 秒前的库存数字**，也不能让他排队」（#2:265）。

两条后果：

1. **售罄禁用态不是终态**，与 ADR-0003:13 一致。回流释放后 `available` 会回升，页面必须靠**刷新按钮或短轮询**重新取数，否则用户被永久锁在一个已经撤回的售罄态外面。
2. **用户专属字段不能进这份缓存**。`reserved`（`:1299`）与新增的 `remainingQuota`（缺口 2，2026-11-16 定名）是**按人**的，而缓存键只按 `campaignId`。把它们烘进缓存 JSON 会让 A 用户看到 B 用户的预约状态与剩余额度。必须在**缓存读出之后叠加**，这一点要写进契约 description，否则后端会照着共享键直接序列化。**D1 把限购键也改挂 `campaignId`，但那不改变这一条**——限购键按人区分（`{campaignId}:{realNameHash}`），缓存键不按人。

## 缺口 4：匿名接口返回用户专属字段

**页面需要**：未登录也能看抢购页（浏览不该强制登录）。

**契约提供**：`GET /campaigns/{campaignId}` 标了 `security: []`（`:222`），即**不需要认证**；但同一响应里的 `reserved` 描述是「**当前用户**是否已预约」（`:1299-1301`）。

**为什么卡**：匿名请求时 `reserved` 该是什么？`false`、`null`、还是省略？契约没说，而它是 `boolean` 非 nullable。**前端与后端会各自猜一个**，这正是 issue #7 风险段说的「契约不准导致返工」。

对照：`/campaigns/upcoming` 同样 `security: []`（`:198`），但返回的 `CampaignSummary` 没有用户专属字段，所以没这个问题。

### 改法（2026-11-16 提案）

**保留 `security: []`**（浏览不强制登录，与 ADR-0009 把实名后置到抢购前的思路一致），把用户专属字段改成**三态可空**：

- `reserved: [boolean, 'null']`，description 明写「未登录时为 null」
- 缺口 2 新增的 `remainingQuota` 同样 `[integer, 'null']`（2026-11-16 定名，原提案叫 `purchased`）
- 并在 schema description 里声明这些字段**在缓存读出后叠加，不进缓存 JSON**（理由见缺口 3 的缓存一节）

**撞不撞 ADR**：不撞。ADR-0008 只管会话存储与 CSRF，不管匿名读语义。

**代价**：`null` 与「零值」的区别要前端逐处判——`reserved` 的 `null` 是「不知道」、`false` 是「知道没预约」；`remainingQuota` 的 `null` 是「不知道」、`0` 是「额度用尽」。把两者混同会让匿名用户看到「已预约 / 额度用尽」的反面文案，而不是「登录后可预约 / 登录后可抢」。

**弱相关**：#3 的 P1-7 指出 `t_reserve` 无 `(campaign_id, account_id)` 唯一索引，重复预约会插多行。那影响 `reserved` 的**正确性**，不影响它的**可空语义**，两件事。

## 缺口 5：五种禁用态没有任何权威清单

**页面需要**：issue #7 与交接记录都说抢购页有「**五种按钮禁用态**」。

**契约提供**：**没有这份清单。** 不在 issue #7，不在 issue #2，不在 `api/openapi.yaml`，不在任何 ADR。issue #2 第 228 行只给了 Lua 层的 `0 / -1 / -2 / -3`——那是**后端脚本返回码**，不是前端按钮状态，两者不是一一对应（`-3` 是配置错误，不该表现为一个禁用态）。

**为什么卡**：五这个数字没有可核对的来源。**推导结果见本页上方「五种禁用态」一节**，含逐态依据强度与「未实名/未登录不是禁用态」的判定。

**改法（2026-11-16 已定，D3）**：这是**人写的定义**，不是 schema 改动。**owner 已确认第五态为失格/冷却**，权威清单见本页上方「五种禁用态：已定清单」。**剩下的动作是把那张表落进 issue #7 的抢购页段落**，逐态标注数据来源——**本层不改 issue**，属决策同步那一轮的工作。

> **2026-11-16 更正（superseded）**：本节旧版写「**在 owner 确认「五」的口径之前不要开工**」。**该阻塞已解除**，D3 已拍。旧句保留以显示这里曾经卡过。

**新增错误码的机器耦合（2026-11-16）**：第五态（失格/冷却）要落地就得新增错误码（例如 `PURCHASE_DISQUALIFIED`）。**必须同时改两处**：`src/main/java/com/sunshinefps/shared/ErrorCode.java` 与 `api/openapi.yaml` 的 `ErrorCode` 枚举（`:1085`）。`src/test/java/com/sunshinefps/ErrorCodeContractTest.java:29-46` 直接比对两边成员，**漏一边就红**，而且它只比常量名，不比文案与状态码（`:22` 注释）。这条是 blocking，不是 advisory——与术语检查不同，见 [guardrails](guardrails.md)。

> **2026-11-22 行号与出处更新（Issue #84）**：上文引用的 `ErrorCodeContractTest.java:29-46` 旧行号与「`:22` 注释」已 **superseded**；清理源码注释后，`errorCodeEnumMatchesContract` 现位于 `src/test/java/com/sunshinefps/ErrorCodeContractTest.java:24-41`，契约只锁枚举常量名的边界见 [ADR-0015](../adr/0015-two-layer-error-model.md)。

## 下一个契约 ticket 的范围（2026-11-16）

**来源**：决策 worker 在 **ADR-0012:33** 与 **ADR-0013:31**（行号按 `e107847`）里明确记了「契约缺口，本轮不改，契约修订是下一个 ticket」，加上本页原有的五处。**合并成一份范围，避免开重票。**

> **2026-11-16 更正（部分 superseded）**：本节旧版把第 5 项写成「**D4 的推论，ADR-0013:29 没点这一处**」。**该判断已被后续提交采纳**——`e107847` 的 ADR-0013:44 与重写后的 #2:269 都明写「折扣场不经过抢购 Lua，冷却必须在那条路径上另行校验」，#2:429 还加了专测 `POST /api/orders` 冷却的用例。**所以它不再是「wiki 独有发现」，而是已进 spec 与 ADR 的约束**；但**契约文件里仍未声明**，所以第 5 项照样在本 ticket 范围内。旧句保留以显示这条推论是怎么被采纳的。

| # | 改动 | 位置 | 来源 |
| --- | --- | --- | --- |
| 1 | **`CampaignInput` 加「本场每人最多几件」字段** | `:1302-1322`，现有字段只有 name/type/productId/startAt/endAt/discountPrice | **ADR-0012:33**。**本页原五处没覆盖这一处**——它是运营配置入口，D1 的写侧 |
| 2 | `CampaignDetail` 加 `remainingQuota: [integer,'null']` + 本场额度配置字段 | `:1267` | 缺口 2 / ADR-0012:33 |
| 3 | **`ProductDetail.purchaseLimit` 怎么处置** | `:1182`，仍挂商品级 | ADR-0012:33 点了它，但**不能直接删**：ADR-0012:11 明确虚拟道具侧仍「一个账号一件」，商品级限购对那一套继续有效 |
| 4 | `ErrorCode` 加冷却码，claim 的 409 声明它 | 枚举 `:1085`；claim 409 `:260-265` 现只有 `ALREADY_PURCHASED`/`CAMPAIGN_NOT_STARTED`/`CAMPAIGN_ENDED` | **ADR-0013:31**（`e107847`）/ 缺口 5。**spec 已采纳**：#2:253 明写「冷却态需要一个能与 `-1` 区分开的独立返回码」 |
| 5 | **`POST /orders` 的 409 也要声明冷却码** | `:345-350`，现只有 `STOCK_INSUFFICIENT` | **D4 的推论，现已被 spec 与 ADR 双双采纳**：#2:269「冷却判定两条路径都要做……折扣场就是绕过冷却的后门」、ADR-0013:44 同义，#2:429 第九个测试用例专测 `POST /api/orders` 冷却。**契约侧仍未声明，所以仍在本 ticket 范围内** |
| 6 | claim 补 `'500'`（`UNIT_POOL_INCONSISTENT`） | `:238-273` | 缺口 1 |
| 7 | `CampaignDetail` 拆 `oneOf`，FLASH 侧 `allocation` required | `:1269`、`:1294` | 缺口 3，**改法仍未拍** |
| 8 | `reserved` 改可空 + 声明用户专属字段在缓存读出后叠加 | `:1299`、`:222` | 缺口 4 |
| 9 | 五态清单落进 issue #7 抢购页段落 | #7 第 58 行附近 | 缺口 5，**人写，不是 schema** |

**新增错误码必须两边同步**（`ErrorCode.java` + 契约枚举），否则 `ErrorCodeContractTest` 红，见 [guardrails](guardrails.md)。

**不在本 ticket 范围**：Lua 的计数语义改造、唯一索引换机制、冷却键结构设计、`miss` 的滑动窗口数据结构——那些是后端实现与 #3 P0-7/P0-9，ADR-0012:31-32 与 ADR-0013:27（`e107847`；旧号 `:25`）都明写本轮只记约束不做设计。**`string` 计数键那条未结设计项见 [open-loops](open-loops.md)。**

## 附带：MSW 造不出失败态

**2026-11-16 复核**：`web/src/mocks/handlers.ts`（旧行号 `:109-119`）的 claim handler **无条件返回 201**。七个 handler 里没有任何一个返回 409 / 410 / 500。

所以即使契约补齐了，**当前 mock 也演示不了三种失败因**。这与 [open-loops](open-loops.md) 旧版记的「MSW handler 只有骨架用的几条」（已随 `#32` / PR #44 关闭）是同一件事的两面。

> **2026-11-22 行号与状态更新（Issue #84）**：上文引用的 `web/src/mocks/handlers.ts`（旧行号 `:109-119`）及「无条件返回 201、七个 handler 造不出失败态」断言均已 **superseded**。后续实现已引入场景注册表（`web/src/mocks/scenarios.ts`），经 Issue #84 清理源码注释后，`POST /api/campaigns/:campaignId/claim` handler 曾位于 `web/src/mocks/handlers.ts`（旧行号 `:651-663`；2026-12-17 复核：handler 已拆到 `web/src/mocks/handlers/campaigns.ts:58-87`），按请求头 `X-Mock-Scenario` 返回对应失败态（含 `409` / `410` / `500` 等），缺省仍回 `201`。

## 结论

五处缺口里，**缺口 1、2、3、4 都要改 `api/openapi.yaml`**，缺口 5 要先有一份人写的定义。全部属于阶段 0 的产物范围，**不是阶段 1 的实现细节**。

按 issue #7 的依赖图，阶段 0 的契约是阶段 1 与阶段 2 的**唯一硬依赖**。这几处不补，两个阶段都会照着不足的契约往下写。

**2026-11-16 补充：补契约本身也有前置。** 缺口 2 的字段形态与第五态的语义压在 #3 的 **P0-7（限购键生存期矛盾、永久失格无处安放）与 P0-9（唯一索引只能表达 1 件）** 上。这两条不 triage，契约改出来的字段类型可能是错的。逐条重叠分析见 [issue-3-review](issue-3-review.md)。

> **2026-11-16 三次更新（部分 superseded）**：上面这段的**字段形态部分已解**——D1 定了 `remainingQuota`，D2 定了两档冷却，D3 定了第五态。**但 P0-9 反而更硬了**：D1 要求 N>1，唯一索引机制**必须换**，从「待 triage 的缺陷」变成「已触发的必修项」。P0-7 的永久失格部分已解，键生存期与 `miss` scope 仍未定。

## 拍板状态（2026-11-16）

> **2026-11-16 更正（superseded）**：本节旧版是「需要 owner 拍板的四个问题」，四条均带 wiki 推荐。**其中三条已拍，一条仍未拍**，旧问题列表保留在下面以显示当时的推荐与最终结果的差异。

### 已定

| 问题 | 结论 | 决策 |
| --- | --- | --- |
| 「五」的口径 | 第五态 = **失格/冷却**；未实名/未登录**不是**禁用态 | **D3**，与 wiki 推荐一致 |
| 限购字段形态 | **`remainingQuota: [integer,'null']`**，不用 boolean | **D1**，走了 wiki 列的第二分支 |
| 永久失格是否进首版 | **永久档取消**，改**两档冷却**：7 天滚动窗口内前两次仅警告不冷却，第 3 次 → 24h；第 4 次起 → **7 天**（2026-11-18 调整阈值），均自动恢复，**不需人工解封入口** | **D2**（阈值 2026-11-18 补记调整），**与 wiki 推荐不同** |
| 冷却的作用域 | **挂 `productId`，跨场生效限本商品**；与额度的按场重置形成**有意的不对称** | **D4**（2026-11-16 追加） |

**D2 与旧推荐的差异值得记一笔**：wiki 当时推荐「只做 24h 一档，永久档显式记为范围外」。owner 选的是**保留重档但把它变可逆**——惩戒力度保住了，误伤变成有界。这比「砍掉重档」更贴合 #2:196 原本的反黄牛意图。

### 仍未拍

- **`CampaignDetail` 的拆分方式**（缺口 3）：wiki 仍推荐 `oneOf` + `discriminator(type)`，代价是前端全量 narrow。**未拍。**
- **`miss` 计数的清零规则、窗口起点与数据结构**：~~scope 也未定~~ **2026-11-16 更正：scope 已由 D4 定为 `productId`**；**2026-11-18 拍板窗口语义为 7 天滚动窗口，计数跨 24h 冷却保留（不清零）**。仍未定：窗口起点如何计算、冷却期间是否继续累计、窗口滚过之后计数如何清零、用什么数据结构存；#3 P0-7 附带的「string 做不了滑动窗口」问题 D2/D4 都没碰。见 [decisions-2026-11-16](decisions-2026-11-16.md) 末节。
- **NORMAL 常规售卖是否也受冷却约束**：D4 只说折扣场。**未定，别自行推广。**

> **2026-11-17 已决（owner 方案 A）**：NORMAL 常规售卖同样受冷却约束。冷却为商品级购买限制，按 `productId` 计、跨场生效，`claim` 与 NORMAL/DISCOUNT 的 `POST /orders` 都拦截；浏览与预约不拦。原「未定，别自行推广」按历史断言保留。

> **2026-11-23 更正（`main` = `ab6e032`，`:264` 与 `:307`「`CampaignDetail` 拆分未拍」已 `superseded`）**：`CampaignDetail` 拆分方式已落入 `api/openapi.yaml:1542-1550`（PR #38 / `6acedd7`，采用 `oneOf` + `discriminator: type` 区分 `FlashCampaignDetail` 与 `SimpleCampaignDetail`），上文「仍未拍」清单中仅剩 `miss` 滚动窗口的数据结构、窗口起点与清零规则仍待后续后端实现阶段定稿；其余第 1–9 项（含 `issue #7:60-70` 五态权威清单）均已落地，详见顶部 `2026-11-23` 复核说明。
>
> **2026-11-28 补充（`main` = `f7651da`，`issue #2` 行号位移提示）**：`gh issue view 2` 实测（`updatedAt: 2026-11-25T02:59:28Z`，随开放态 PR #95 同步正文，PR #95 尚未合入 `main`）由 465/466 行增至 472 行，在 `:384` 前补入 `/api/auth/*` 与 `/api/me*` 共 6 行；上文换算表 `:47` 所指测试段落（原 `#2:402` → `:429`）随之顺移至 **`:435`**，此前 `:130`–`:292` 未发生位移。

### 旧问题列表（2026-11-16 早先，历史保留）

1. **「五」的口径**：第五态是失格/冷却吗？**推荐是**，并明文排除未实名与未登录（否则违反 ADR-0009:3）。
2. **限购字段形态**：`purchased: boolean` 还是 `remainingQuota: integer`？**推荐先拍 P0-9**；若确认 FLASH 恒 1 件，boolean 更省。
3. **`CampaignDetail` 拆分方式**：**推荐 `oneOf` + `discriminator(type)`**，代价是前端全量 narrow。
4. **永久失格是否进首版**：**推荐只做 24h 冷却档**，永久失格 + 人工解封显式记为范围外——[ADR-0002](../adr/0002-purchase-limit-on-real-name.md):5 已否掉客服申诉通道，做永久就得配解封入口，超出阶段 1。