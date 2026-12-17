---
name: verify-sunshine-fps
description: Verify user-facing behavior of the Sunshine-FPS official storefront (React 18 + Vite web app backed by in-browser MSW mocks) by launching the dev server locally, driving it through headless Chrome, capturing screenshots/text evidence, and cleaning up. Use when verifying a frontend change, reproducing a storefront bug, or proving a catalog, checkout, account, or content flow works end to end.
---

# Verify Sunshine-FPS

Sunshine-FPS 的用户界面是 `web/` 下的 React 单页应用。开发模式（`vite dev`）启动时，`web/src/main.tsx` 会先注册 MSW Service Worker，再用内存种子数据和 `localStorage` 里的身份状态响应全部 `/api/*` 请求，所以验证前端不需要启动 Spring Boot、MySQL、Redis 或 RocketMQ。界面、路由、状态和接口契约都在浏览器里真实运行。

本技能覆盖主界面（Web UI）。后端 Java 服务与真实接口不在本技能范围内，需要单独起 `docker compose` 中间件和 Spring Boot。

## Launch

在仓库根目录执行 `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs launch`。它会挑一个空闲本机端口，以去掉 `NODE_ENV` 的子进程直接启动 Vite dev + MSW，缺 `web/node_modules/vite` 时先装依赖，并等到 `http://127.0.0.1:<port>/` 和 `/mockServiceWorker.js` 都返回 200。本机 shell 预设的 `NODE_ENV=production` 会污染 Vite，所以必须由 helper 摘掉，不要自己直接跑 `vite` 或 `pnpm dev`；启动与等待逻辑在 `web/scripts/lib/local-web-lifecycle.mjs`，与 Bombadil runner 共用。进程号、端口和日志位置写到 `.verify/run/state.json`，Vite 日志在 `.verify/run/vite.log`；`SIGINT` 会停掉 Vite 进程组并以 130 退出，日志与 `.verify/evidence` 保留。

就绪标准：`launch` 输出 `Launched Sunshine-FPS web (dev + MSW mocks) at http://127.0.0.1:<port>`，随后 `doctor` 输出 `READY ...`。

每次验证使用独立端口和一次性 Chrome profile（`.verify/run/chrome-profile`），不会碰你平时开着的开发服务器或浏览器。一个工作区同时只跑一个验证实例；需要并行时用独立 worktree。

## Doctor

启动后、以及任何状态看起来不对时先跑 `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs doctor`。它只读检查记录的 Vite 进程仍存活、端口由该进程及其子进程监听、应用外壳（含 `id="root"`）与 `/mockServiceWorker.js` 可访问、`/src/main.tsx` 含 `enableMocking`、当前提交与 `web/node_modules`，以及已启动的验证 Chrome 是否存活；父 shell 的 `NODE_ENV` 只打印 `INFO`，不参与失败判定。

任一项失败会打印 `FAIL` 并以非 0 退出。先 `cleanup` 再重新 `launch`，不要带着失败实例继续驱动。

## Drive

所有浏览器动作都通过同一个 helper 脚本，完整命令、选项和默认值看 `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs --help`。首次浏览器命令会自动启动 headless Chrome（默认 `/Applications/Google Chrome.app`，可用环境变量 `VERIFY_CHROME` 指向其他 Chrome/Chromium），CDP 连到一次性 profile。

驱动规则：

- 用角色（`button`、`link`、`searchbox`、`menuitem`、`heading`）、可访问名称（`aria-label`、按钮/链接文案、表单 label）和已有 `aria-label` 区域，不用坐标或 tab 顺序。CSS 选择器只留给已有 `aria-label` 的区域，或作为最后的兜底。
- 按表单 label 填值；控件没有可见 label 时改用 `--role` + `--name`（例如搜索框）。表单控件 id 清单见 `features/README.md`。
- 动作后等 `wait --text` / `wait --selector`，不要用固定 sleep。
- 每条功能的完整操作路径、可观察结果和陷阱先读 `features/README.md`，再读对应 `features/<feature>.md`。文案、路由、查询参数照抄 feature 文件。
- 开发期右下角「Mock 场景」下拉框只影响同一 SPA 会话里后续的 API 请求；任何整页 `open --path` 或刷新都会重置回 `happy`。要精确触发失败分支，先切换场景，再用站内动作触发请求而不整页导航。场景 id 与响应见 `web/src/mocks/scenarios.ts`，示例路径见 `features/campaign.md` 与 `features/checkout-orders.md`。
- 全新的 Chrome profile 默认已登录 `demo`，基线状态与未登录路径的操作方式见 `features/README.md` 与 `features/account-access.md`。

## Evidence

证据统一写在 `.verify/evidence/<feature-id>/` 下（已加入 `.gitignore`，不要提交）：

- 界面结果：`screenshot` 留视口截图；`snapshot` 留当前 URL、可见控件清单和整页文字。
- 状态变化：用 `url` 记录地址变化（例如筛选后的查询参数），用 `text --selector` 记录结果区域文字（例如订单状态从 `待支付` 变成 `已支付`）。
- 副作用：用 `storage --get sunshine:msw:identity` 看身份是否持久化；购物车、订单、地址、履约等内存 Mock 数据在同一页面会话里用界面列表/详情复核，不要靠刷新页面后查找，因为刷新会重置内存 Mock 数据。
- 动作和结果都要留：先记录点击/填写前的关键状态，再记录操作后的页面文字、URL、截图。只截最终画面不算完整证据。
- 必须走真实用户路径，不用内部 setter 或测试专用接口制造状态。外部系统只有 MSW 这一层本来就是前端开发期的后端替身，可以用种子数据和 Mock 场景驱动，但不要绕过 UI 直接改内存对象。
- 用 `--path` 写的相对路径会相对仓库根解析；证据文件在 `cleanup` 之后必须仍然存在。

## Cleanup

验证结束后（以及每次失败尝试后）执行 `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs cleanup`。它只终止 `.verify/run/state.json` 里记录的验证 Chrome 和 Vite 进程组，删除 `.verify/run`，不会按进程名误杀，也不会删 `.verify/evidence`；进程组终止和进程存活判断同样在 `web/scripts/lib/local-web-lifecycle.mjs`，与 Bombadil runner 共用。

确认输出 `Stopped verification Chrome and Vite processes and removed .verify/run.`，并且 `.verify/evidence/` 里的证据文件仍在（`snapshot`/`screenshot` 输出过路径即可核对）。不要用 `pkill`、按进程名杀进程或删整个 `.verify/` 目录。

## 随机探索（Bombadil）

需要随机探索页面、抓白屏、未捕获报错、坏路由或卡住的加载态时，改用 `.claude/skills/verify-sunshine-bombadil/SKILL.md`；运行参数与默认值看 `node web/scripts/run-bombadil.mjs --help`。

需要精确触发某个模拟失败场景（例如库存不足、地址上限）或复现固定操作路径时，仍用本技能的 `launch` / `doctor` / 浏览器命令 / `cleanup` 脚本。Bombadil 的细节以该技能为准。

## Helpers

- `.claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs`：本技能唯一 helper，支持 `launch`、`doctor`、`cleanup` 和浏览器命令；完整用法以 `--help` 为准。
- `.verify/run/`：运行期状态、Vite/Chrome 日志和一次性浏览器 profile，由 `cleanup` 删除。
- `.verify/evidence/`：验证证据，由 `cleanup` 保留。
