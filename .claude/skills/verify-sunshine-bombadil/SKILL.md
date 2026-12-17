---
name: verify-sunshine-bombadil
description: Fuzz the Sunshine-FPS official storefront on mock data with Bombadil property-based browser testing. Use when checking for white screens, uncaught exceptions, broken routes or stuck loading states across the React UI, or when running a one-command headless Bombadil test against the local Vite + MSW frontend.
---

# Verify Sunshine-FPS with Bombadil

Bombadil 用属性测试随机点击、输入、滚动和前进后退，在真实 Chrome 里探索 `web/` 的 React 单页应用。前端仍跑在 `vite dev` + MSW 内存 Mock 上，不需要 Spring Boot、MySQL、Redis 或 RocketMQ。受测对象与 `.claude/skills/verify-sunshine-fps/` 相同，只是这里用随机探索而不是固定脚本步骤。

只覆盖浏览器黑盒行为：白屏、未捕获异常、未处理的 Promise 拒绝、`console.error`、页面导航 4xx/5xx、卡住的加载态。后端 Java 服务、真实数据库并发、接口契约测试都不在范围内，仍需单独验证。

## When to use

需要随机探索页面、抓白屏、未捕获报错、坏路由或卡住的加载态时用本技能。需要精确触发某个模拟失败场景（例如库存不足、地址上限）或复现固定操作路径时，用 `verify-sunshine-fps` 的固定步骤脚本；它的 `launch` / `drive` / `cleanup` 也能给 Bombadil 复现提供运行中的 mock 前端。

## Run

用法、参数、环境变量、默认值、输出路径、退出码和浏览器前提以脚本自己的 `--help` 为准：

```bash
node web/scripts/run-bombadil.mjs --help
```

仓库根目录下 `env -u NODE_ENV pnpm --dir web bombadil` 与 `node web/scripts/run-bombadil.mjs` 等价。浏览器路径用 `BOMBADIL_CHROME` / `BOMBADIL_CHROME_VARIANT`，与 `sunshine-verify.mjs` 的 `VERIFY_CHROME` 互不影响。

## Spec

`web/bombadil/sunshine.ts` 重新导出 Bombadil 默认浏览器属性（`noUncaughtExceptions`、`noUnhandledPromiseRejections`、`noConsoleErrors`、`noHttpErrorCodes`）和默认动作生成器 `defaultActions`，另加两条自有属性：

- `neverBlankScreen`：`#root` 无子节点或页面无文字时，必须在 10 秒内进入非空白状态；
- `loadingStateResolves`：出现「正在加载…」「正在加载场次…」「正在恢复登录状态…」之一时，必须在 10 秒内消失。

## Violation triage

MSW 场景失败（例如 `order-stock-insufficient` 的 409、登录失败的 401）是 XHR 响应，默认 `noHttpErrorCodes` 只检查页面导航的 `responseStatus`，不会把它们误判成页面错误。出现违规时先分三类，不要先改断言：

1. 真实前端 bug——修代码；
2. MSW 预期失败分支被界面临时漏接——修界面或 Mock 场景；
3. spec 断言写错——改 `web/bombadil/sunshine.ts` 里对应的属性。

**不要删掉默认属性来消音。** 默认属性覆盖的正是本技能要抓的几类黑盒故障；断言不对就修断言，不是删检查。

## Inline instrumentation

默认 `inline` 插桩不是随便选的：Vite dev 的模块脚本偶然会让 Bombadil 的文件级插桩报 `failed getting response body`，随后 `no actions available` 中断。只用 inline 后本地连续多轮未再出现该中断。需要文件级覆盖信息时可以用环境变量覆盖为 `BOMBADIL_INSTRUMENT_JAVASCRIPT=files,inline`，但要预期这个已知抖动。

## Inspect / reproduce / shrink

Bombadil 跑完会打印完整的 `bombadil browser inspect` 与 `--reproduce` 命令，直接照抄，保持相同的 `--headless`、`--no-sandbox` 与插桩选项。`inspect` 会起本地网页查看 trace 且不改 trace；`bombadil trace <trace-file>` 在终端列状态，加 `--screenshots <dir>` 落盘截图。复现和缩小（`bombadil browser shrink`）都需要运行中的 mock 前端，用 `verify-sunshine-fps` 的 `launch` 起、`cleanup` 收；复现和缩小尽量用与原来相同的端口和选项，divergence 失败时回到原 trace 检查状态。

## Boundaries

- 浏览器黑盒，只验证 mock 数据路径。MSW 的失败场景由 dev 面板下拉框控制，随机探索一般不会主动选择指定场景；需要精确覆盖某个失败分支时，用 `verify-sunshine-fps` 的固定步骤脚本。
- 不能替代后端接口契约、订单/抢购并发、数据库事务、真实登录态或支付链路的测试。
- 不检查视觉像素/布局和无障碍规范；截图只作为违规 trace 的证据。
- 本地跑通前没有接入 blocking CI gate。若未来在稳定机器上时间短且结果稳定，可加 non-blocking job，但不得设为 required。
