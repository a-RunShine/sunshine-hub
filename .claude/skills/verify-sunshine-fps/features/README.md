# Sunshine-FPS verification map

This directory is the maintained source for verifying the user-facing behavior of the Sunshine-FPS storefront. Read this index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Launch from the repository root with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs launch`.
- The helper starts `vite dev` on a free `127.0.0.1` port with in-browser MSW mocks; no backend or Docker middleware is needed.
- `doctor` must report `READY http://127.0.0.1:<port>` before any drive.
- Every run gets a fresh headless Chrome profile under `.verify/run/chrome-profile`; the fresh mock identity is logged in as `demo` / `12345678` unless the flow logs out first.
- Seed data: 6 products (VIRTUAL: 4, PHYSICAL: 2), 5 categories, 7 subjects, 8 announcements, upcoming flash campaign id 1, 3 seeded addresses, seeded orders (including `SO-UNPAID-1`, `SO-PAID-1`, `SO-CLOSED-1`), seeded fulfillments and refunds.
- Mock catalog, order, address, and refund state lives in page memory. A full page navigation (`open --path ...` or browser reload) resets that state to seeds; only identity (`localStorage` key `sunshine:msw:identity`) survives reload. Drive multi-step mutations through in-app links/clicks without reloading.

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Enter the app with `open --path <route>` and act through visible controls.
- Prefer ARIA roles and accessible names over CSS selectors or DOM position. Use CSS selectors only for existing `aria-label` regions such as `[aria-label="商品列表"]` and `section[aria-label="订单详情"]`.
- Treat every command as literal. Keep quoted labels, route paths, and query-parameter names unchanged.
- Use `wait --text` or `wait --selector` after actions that fetch mock data; do not use fixed sleeps. `wait` times out after 8s by default (`--timeout <ms>`). Role/name matching is substring by default; `--exact` matches the full accessible name.
- Use fresh Chrome profile per run for isolated `localStorage`; clean up with `cleanup` after every attempt.
- Put evidence under `.verify/evidence/<feature-id>/`; never delete evidence during cleanup.
- Form controls carry stable ids and labels: `login-username`, `login-password`, `register-username`, `register-password`, `register-confirm-password`, `address-receiver`, `address-phone`, `address-province`, `address-city`, `address-district`, `address-detail`. Prefer `fill --label`; use `--role` + `--name` for unlabeled controls such as the `搜索商品` and `过滤目录条目` searchboxes. Mock scenario ids live in `web/src/mocks/scenarios.ts`.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- UI proof includes an ARIA/text snapshot and a screenshot with app identity visible.
- Record the feature ID and entry point used with every artifact.
- Mutation proof includes a second user-facing view of the changed state (for example the order detail after clicking `立即支付`, or the account identity in the menu after logout).
- Report an unreachable path with the attempted command and the unmet precondition. If seed data lacks a precondition a journey needs, report a failure and add the reason under that feature's `Gotchas`.
- Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order:

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with sunshine-verify` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Home and news](./home-and-news.md) covers the home hero, featured products accordion, announcements, and events list/detail.
- [Catalog browse and filter](./catalog-browse.md) covers `/virtual`, `/merch`, legacy `/products` redirect, category/subject/keyword/limited filters, URL sync, pagination, and empty state.
- [Product detail and checkout](./checkout-orders.md) covers product detail SKU selection, physical address selection, creating an order, and order list/detail with pay and cancel.
- [Account access and settings](./account-access.md) covers logout, login, registration, session persistence, account settings, and change password.
- [Addresses, inventory, and fulfillment](./addresses-fulfillments.md) covers address book CRUD/default, owned item library, fulfillment list/filter/sign, and refund requests.
- [Flash campaigns](./campaign.md) covers `/campaigns/:campaignId` flash detail, reservation toggle, blocked claim states, non-flash error, unknown campaign, and Mock scenario switching.
