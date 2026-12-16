# Product detail and checkout

Product detail lets a user inspect a product, choose a SKU, pick a shipping address for physical goods, and click `立即下单` to create an order and land on its detail page. Order detail shows status and line items, lets the user `立即支付` or `取消订单`, and the order list shows that user's orders.

## Sub-features

- `product-detail` shows product kind, limited badge, name, description, price, stock, limits, SKU radio group `规格`, and `立即下单`.
- `product-sku` changes selected SKU price/stock when choosing another radio option.
- `product-physical` shows `收货地址` selector for physical products and auto-selects the default address; button stays disabled without an address.
- `order-create` creates an order from `立即下单` and navigates to `/orders/<orderNo>` in the same SPA session.
- `order-detail` shows status (`待支付`/`已支付`/`已关闭`/`已退款`), countdown, order number, amount, freight, item list `订单商品明细`, and action buttons.
- `order-pay` changes `待支付` to `已支付` and shows hint `订单已支付，不可重复支付，也不可取消。`
- `order-cancel` changes `待支付` to `已关闭` and shows hint `订单已关闭，无法支付或取消。`
- `order-list` at `/orders` lists the current user's orders with status and total.
- `product-not-found` shows `商品不存在` for unknown IDs.
- `order-not-found` shows `订单不存在` for unknown/foreign order numbers.

## How to get to it (user POV)

- Choose `游戏道具` or `实体周边`, then choose a product card to open `/products/<id>`.
- On product detail, choose a SKU radio and click `立即下单`.
- On `/orders` (account menu `我的订单`), choose an order to open `/orders/<orderNo>`.
- On order detail, click `立即支付` or `取消订单`.

## Driving it with sunshine-verify

Preconditions:

- `doctor` reports `READY http://127.0.0.1:<port>`.
- Fresh profile is logged in as `demo`; do not reload the page between creating an order and inspecting it, because mock orders live in memory.

- **Virtual product detail.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /virtual`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role link --name "幽影长弓 磁轨狙击"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "立即下单"`. URL is `/products/4`; heading is `幽影长弓 磁轨狙击`; price shows `¥168`; SKU group has `默认`.
- **Create virtual order.** Click `立即下单`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "立即下单"`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "商品明细"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs url`. URL matches `/orders/SO...`; detail shows `待支付`, order number, `幽影长弓 磁轨狙击`, `默认`, `收藏编号 0427`, and amount `¥168`.
- **Pay order.** On that detail page, click `立即支付`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "立即支付"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "订单已支付，不可重复支付，也不可取消。"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs text --selector 'section[aria-label="订单详情"]'`. The status reads `已支付` and pay/cancel buttons are disabled.
- **Confirm in order list.** Open the account menu and choose `我的订单`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "个人账户菜单"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role menuitem --name "我的订单"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --selector '[aria-label="订单列表"]'`. The new order appears with `已支付` alongside seeded orders.
- **Cancel seeded unpaid order.** Open `/orders`, choose `订单号 SO-UNPAID-1`, then cancel. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /orders`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role link --name "订单号 SO-UNPAID-1"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "待支付"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "取消订单"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "订单已关闭，无法支付或取消。"`. Status becomes `已关闭`.
- **Physical product with default address.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /products/3`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "收货地址"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "默认"`. Product is `赛季队服`; SKU `黑色 L 码` is selected; default address `林晚` is pre-selected. Click `立即下单` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "商品明细"`; order detail shows the physical item and `待支付`.
- **Missing product.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /products/999` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "商品不存在"`.
- **Unknown order.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /orders/SO-NOPE` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "订单不存在"`.
- **Stock-insufficient scenario.** On `/products/4`, switch the Mock panel select with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs select --role combobox --name "选择假后端场景" --value "order-stock-insufficient"`, click `立即下单` with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "立即下单"`, and wait for `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "库存不足，暂时无法下单"`. URL stays `/products/4`; no order is created. Reset with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs select --role combobox --name "选择假后端场景" --value "happy"` or any full-page `open --path`.
- **Proof.** Recreate an order and capture before/after pay in one uninterrupted SPA session: run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /products/4`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "立即下单"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "立即下单"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "商品明细"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs url` (confirm `/orders/SO...`). Save the unpaid state with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs screenshot --path .verify/evidence/checkout-orders/order-unpaid.png`. Click `立即支付` with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "立即支付"`, wait for `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "订单已支付，不可重复支付，也不可取消。"`, then save `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs screenshot --path .verify/evidence/checkout-orders/order-paid.png` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs snapshot --path .verify/evidence/checkout-orders/order-paid.aria.txt`.

## Gotchas

- Any `open --path` reload resets in-memory orders to seeds; a newly created order disappears after reload. Prove creation and payment in one uninterrupted SPA session.
- Fresh profile starts logged in as `demo`; if you log out first, clicking `立即下单` gets a 401, and the API client (`web/src/api/client.ts`) performs a full-page redirect to `/login?next=<encoded product path>` (for `/products/4`, `/login?next=%2Fproducts%2F4`). The page does not remain on the detail with an inline `请先登录` alert; wait for `登录账号`.
- `立即下单` is disabled until the default address loads for physical products; wait for `收货地址` / `默认` before clicking.
- Product cards are links whose accessible name contains kind/limited/price text, so `click --role link --name "幽影长弓 磁轨狙击"` matches by substring; use `--exact` only with the full computed name.
- The order detail URL contains a timestamp-based order number (`SO...`); assert the `/orders/SO` prefix instead of a fixed number.
