# Addresses, inventory, and fulfillment

Logged-in users manage shipping addresses at `/addresses` (list, create, edit, delete, set default, max 10), view owned virtual items and collectibles at `/items`, manage post-purchase physical fulfillments at `/fulfillments` (filter by status, confirm receipt, request refund), and inspect refund details at `/refunds/<refundNo>`.

## Sub-features

- `address-list` shows seeded 3 addresses with receiver, phone, address text, and a `默认` badge; heading `收货地址`.
- `address-create` opens `新增收货地址` form with labels `收货人`, `手机号`, `省`, `市`, `区/县`, `详细地址`; valid save appends a row and updates `共 N 条`.
- `address-edit` opens form titled `编辑收货地址` prefilled and saves updates.
- `address-default` `设为默认` moves the `默认` badge to that row.
- `address-delete` removes the row immediately.
- `address-validation` shows `请填写收货人` / `请填写 11 位手机号` etc. for invalid input.
- `items-library` lists 3 seeded owned items under heading `我的道具库`, including collectible number `0427` for `破晓之环 典藏手办`.
- `fulfillments-list` lists 6 seeded fulfillments under heading `我的履约单` with status filters `全部` / `待发货` / `已发货` / `已签收` / `已完成`.
- `fulfillment-sign` `确认签收` on a `SHIPPED` physical row changes it to `已签收` with sign time.
- `refund-request` `申请退款` opens `退款申请表单` with `退款原因`, submits to `/refunds/<refundNo>` showing `退款详情` and `待审核`.
- `refund-detail` renders refund number, status, amount, times, reason; rejected refunds show `驳回原因` alert.

## How to get to it (user POV)

- Open the account menu (`个人账户菜单`) and choose `收货地址` (`/addresses`), `我的库存` (`/items`), or `我的履约单` (`/fulfillments`).
- On `/addresses`, click `新增收货地址`, or `编辑` / `设为默认` / `删除` on a row; submit with `保存` or dismiss with `取消`.
- On `/fulfillments`, use status filter buttons, `确认签收`, or `申请退款`; refund submission lands on `/refunds/<refundNo>`.

## Driving it with sunshine-verify

Preconditions:

- `doctor` reports `READY http://127.0.0.1:<port>`.
- Fresh profile is logged in as `demo`; do not reload between mutation and verification because mock addresses/fulfillments/refunds are in-memory.

- **Address book.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /addresses`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 3 条"`. Page shows seeded `林晚` default address and `周野`.
- **Create address.** Click `新增收货地址`, fill fields, save. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "新增收货地址"`, then `fill --label "收货人" --value "验证收货人"`, `fill --label "手机号" --value "13900000001"`, `fill --label "省" --value "江苏省"`, `fill --label "市" --value "南京市"`, `fill --label "区/县" --value "玄武区"`, `fill --label "详细地址" --value "中山路 99 号"` (each via `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs ...`), then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "保存"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 4 条"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "验证收货人"`.
- **Address validation.** Click `新增收货地址`, fill `手机号` with `123`, click `保存`, and run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "请填写 11 位手机号"`. The row count stays unchanged.
- **Set default / edit / delete a row.** Scope clicks with `--within <row text>` so repeated button labels target the intended row. For the created row: `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "设为默认" --within "验证收货人"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "编辑" --within "验证收货人"`, `fill --label "收货人" --value "验证收货人改"`, `click --role button --name "保存"`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "验证收货人改"`. Delete with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "删除" --within "验证收货人改"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 3 条"`.
- **Owned items.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /items`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "我的道具库"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "收藏编号"`. Page shows `幽影长弓 磁轨狙击`, `暗夜猎手 限定皮肤`, `破晓之环 典藏手办`, and `0427`.
- **Fulfillments and filter.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /fulfillments`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 6 条"`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "已发货"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 1 条"`. URL contains `status=SHIPPED` and row `SO-SEED-1` is shown.
- **Confirm receipt.** On the `SO-SEED-1` row click `确认签收`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "确认签收" --within "SO-SEED-1"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "暂时没有内容，稍后再来看看"`, then choose `已签收` with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "已签收"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "签收时间"`. Row status changes to `已签收`; the active `已发货` filter correctly hides the row after signing.
- **Refund request.** Reset the fulfillments page to seeds and clear the `status=SIGNED` filter (`SO-SEED-6` has no open refund): run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /fulfillments` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 6 条"`. Then click `申请退款` within `SO-SEED-6`, fill `退款原因` with `验证退款申请`, click `提交申请`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "申请退款" --within "SO-SEED-6"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --label "退款原因" --value "验证退款申请"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "提交申请"`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "退款详情"`. URL is `/refunds/RF...`; page shows `待审核`, reason `验证退款申请`, and amount `¥199`.
- **Rejected refund detail.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /refunds/RF-SEED-REJECTED` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "驳回原因"`. Page shows status `已驳回` and reason `商品已签收且无质量问题，不符合退款条件`.
- **Proof.** Open addresses (`node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /addresses`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 3 条"`), then run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs screenshot --path .verify/evidence/addresses-fulfillments/addresses.png` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs snapshot --path .verify/evidence/addresses-fulfillments/addresses.aria.txt`. Open `/refunds/RF-SEED-REJECTED` (`node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /refunds/RF-SEED-REJECTED`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "驳回原因"`), then run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs screenshot --path .verify/evidence/addresses-fulfillments/refund-rejected.png` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs snapshot --path .verify/evidence/addresses-fulfillments/refund-rejected.aria.txt`.

## Gotchas

- `open --path` reloads and resets in-memory addresses, fulfillments, and refunds to seeds; verify mutations within the same SPA session.
- Many rows share button labels (`编辑`, `删除`, `申请退款`, `确认签收`); always add `--within "<unique row text>"` such as `SO-SEED-1` or the receiver name.
- Seed fulfillment `SO-SEED-1` and `SO-SEED-3` already have open refunds (`REQUESTED` / `APPROVED`), so requesting another refund there returns `这个履约单已有进行中的退款申请`; use `SO-SEED-6` for a successful new refund.
- Address creation is validated client-side: phone must match `1[3-9]` + 9 digits; empty fields show specific errors.
- Filtering fulfillments updates the URL (`?status=SHIPPED` etc.) via `useSearchParams`; clicking the filter again resets to `全部`.
