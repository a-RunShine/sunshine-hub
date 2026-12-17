---
name: verify-sunshine-bombadil
description: Fuzz the Sunshine-FPS official storefront on mock data with Bombadil property-based browser testing. Use when checking for white screens, uncaught exceptions, broken routes or stuck loading states across the React UI, or when running a one-command headless Bombadil test against the local Vite + MSW frontend.
---

# Verify Sunshine-FPS with Bombadil

Bombadil 用属性测试随机点击、输入、滚动和前进后退，在真实 Chrome 里探索 `web/` 的 React 单页应用。前端仍跑在 `vite dev` + MSW 内存 Mock 上，不需要 Spring Boot、MySQL、Redis 或 RocketMQ。受测对象与 `.claude/skills/verify-sunshine-fps/` 相同，只是这里用随机探索而不是固定脚本步骤。

只覆盖浏览器黑盒行为：白屏、未捕获异常、未处理的 Promise 拒绝、`console.error`、页面导航 4xx/5xx、卡住的加载态。后端 Java 服务、真实数据库并发、接口契约测试都不在范围内，仍需单独验证。

## Prerequisites

`@antithesishq/bombadil` 已作为 `web/` 的 devDependency 安装（`web/package.json`），也在 `web/tsconfig.json` 的检查范围内。

需要一个 Chrome 或 chrome-headless-shell 可执行文件：

- 默认找系统安装的 Chrome。macOS 一般是 `/Applications/Google Chrome.app`。
- 不在默认位置时用 `BOMBADIL_CHROME` 指向实际可执行文件，runner 会把它转成 Bombadil 的 `CHROME`。
- 想用更快的 `chrome-headless-shell`：

```bash
npx @puppeteer/browsers install chrome-headless-shell@stable
BOMBADIL_CHROME=/绝对路径/chrome-headless-shell BOMBADIL_CHROME_VARIANT=headless-shell \
  node web/scripts/run-bombadil.mjs --time-limit 30s
```

本机验证期不需要浏览器时先看 `sunshine-verify.mjs` 的 `VERIFY_CHROME` 约定；Bombadil 用自己的 `BOMBADIL_CHROME`，互不影响。

## One-command run

仓库根目录：

```bash
env -u NODE_ENV pnpm --dir web bombadil
```

或直接：

```bash
node web/scripts/run-bombadil.mjs --time-limit 60s
```

runner `web/scripts/run-bombadil.mjs` 会：

- 若 `web/node_modules/vite` 没装，先执行 `env -u NODE_ENV pnpm --dir web install --frozen-lockfile`；
- 挑一个空闲 `127.0.0.1` 端口，以去掉 `NODE_ENV` 的子进程直接启动 `web/node_modules/vite` dev server（cwd 为 `web/`，保留 SPA fallback 与 MSW）；这段启动与等待逻辑在 `web/scripts/lib/local-web-lifecycle.mjs`，与 `sunshine-verify.mjs` 共用；
- 等 `http://127.0.0.1:<port>/` 与 `/mockServiceWorker.js` 都返回 200；Vite 子在就绪前退出（启动失败或端口占用）时立即非 0 退出并打印 `.verify/bombadil-vite.log`，不再空等 45 秒超时；
- 运行 `bombadil browser test --headless --no-sandbox --time-limit <time> --instrument-javascript=inline --output-path .verify/traces/bombadil.bin http://127.0.0.1:<port> web/bombadil/sunshine.ts`；
- 结束后停掉 Vite 与 Bombadil 子进程组，不占端口、不碰 `.verify/run`；`SIGINT` 下同样清理并以 130 退出，已写出的 trace 与 Vite 日志保留；
- 把 Vite 日志写到 `.verify/bombadil-vite.log`，把 trace 写到 `.verify/traces/bombadil.bin`。

默认时间限制 `30s`；`--time-limit` 支持 `15s`、`1m` 等，也可以用环境变量 `BOMBADIL_TIME_LIMIT` 指定。`--exit-on-violation` 可在第一次违规时立即退出，适合调 spec 时快速看反馈。

退出码沿用 Bombadil：`0` 到时正常结束（无违规）、`2` 有属性违规、`1` 运行出错（如没有可用动作、浏览器没起来）。runner 对 Vite 启动失败也会以非 0 退出。

`--instrument-javascript=inline` 是本仓库默认值：Vite dev 的模块脚本偶然会让 Bombadil 的文件级插桩报 `failed getting response body`，随后 `no actions available` 中断。只用 inline 插桩后本地连续多轮未再出现该中断。需要文件级覆盖信息时可覆盖环境变量 `BOMBADIL_INSTRUMENT_JAVASCRIPT=files,inline`，但要知道这个抖动。

## Spec

`web/bombadil/sunshine.ts`：

- 重新导出 Bombadil 默认浏览器属性：`noUncaughtExceptions`、`noUnhandledPromiseRejections`、`noConsoleErrors`、`noHttpErrorCodes`；
- 导出默认动作生成器 `defaultActions`（点击、输入、滚动、导航、等待），它由 `@antithesishq/bombadil/browser/defaults` 提供；
- `neverBlankScreen`：`#root` 无子节点或页面无文字时，必须在 10 秒内进入非空白状态；
- `loadingStateResolves`：出现「正在加载…」「正在加载场次…」「正在恢复登录状态…」之一时，必须在 10 秒内消失。

没有额外黑名单或白名单。MSW 场景失败（例如 `order-stock-insufficient` 的 409、登录失败的 401）是 XHR 响应，默认 `noHttpErrorCodes` 只检查页面导航的 `responseStatus`，不会把它们误判成页面错误。如果出现 `noConsoleErrors` 或异常违规，先按下面三条分诊：真实前端 bug、MSW 预期失败分支被界面临时漏接、spec 断言不对。不要把默认属性整体删掉来消音。

## Inspect / reproduce / shrink

查看 trace：

```bash
./web/node_modules/.bin/bombadil browser inspect .verify/traces/bombadil.bin
./web/node_modules/.bin/bombadil trace .verify/traces/bombadil.bin --state 20..40
```

`inspect` 会起本地网页，不会修改 trace；`trace` 在终端列出每个状态、动作和 URL，加 `--screenshots <dir>` 可把各状态截图落盘。

复现之前先让 mock 前端保持运行：

```bash
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs launch
cat .verify/run/state.json   # 取 port
./web/node_modules/.bin/bombadil browser test --headless --no-sandbox \
  --instrument-javascript=inline \
  --reproduce .verify/traces/bombadil.bin \
  http://127.0.0.1:<port> web/bombadil/sunshine.ts
```

Bombadil 每次跑完也会打印完整的 `inspect` / `--reproduce` 命令，直接复制即可，注意保持相同的 `--headless`、`--no-sandbox` 与插桩选项。

缩小违规 trace（实验功能）：

```bash
./web/node_modules/.bin/bombadil browser shrink --headless --no-sandbox \
  --instrument-javascript=inline \
  --trace .verify/traces/bombadil.bin \
  --output-path .verify/traces/bombadil-min.bin --output-path-overwrite \
  --time-limit 60s \
  http://127.0.0.1:<port> web/bombadil/sunshine.ts
```

复现和缩小尽量用与原来相同的 Vite 端口/选项；如果 divergence 失败，按 Bombadil 提示回到原 trace 检查状态。用完记得：

```bash
node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs cleanup
```

## Boundaries

- 浏览器黑盒，只验证 mock 数据路径。MSW 的失败场景由 dev 面板下拉框控制，随机探索一般不会主动选择指定场景；需要精确覆盖某个失败分支时，用 `verify-sunshine-fps` 的固定步骤脚本。
- 不能替代后端接口契约、订单/抢购并发、数据库事务、真实登录态或支付链路的测试。
- 不检查视觉像素/布局和无障碍规范；截图只作为违规 trace 的证据。
- 本地跑通前没有接入 blocking CI gate。若未来在稳定机器上时间短且结果稳定，可加 non-blocking job，但不得设为 required。
