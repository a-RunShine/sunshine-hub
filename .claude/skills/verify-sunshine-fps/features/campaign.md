# Flash campaigns

`/campaigns/:campaignId` is the flash-campaign detail page. A `FLASH` campaign shows its title, remaining allocation, server-calibrated countdown, an optional reservation action for upcoming campaigns, and a claim button whose disabled reason reflects not-started, ended, sold-out, limit-reached, or cooldown states. Non-flash campaigns and unknown IDs render explicit error states.

## Sub-features

- `campaign-detail` shows the campaign title, `剩余份数：<n> 份`, countdown (`距开售` / `距结束` / `冷却剩余`), reservation button for upcoming campaigns, and `立即抢购`.
- `campaign-reserve` toggles `预约` / `取消预约` on an upcoming `FLASH` campaign and persists the reservation through the next detail reload.
- `campaign-claim-blocked` disables `立即抢购` with a visible reason: `未开售`, `已结束`, `售罄`, `剩余本场额度已用尽`, or `购买冷却中`.
- `campaign-non-flash-error` renders `暂时看不到这场抢购` and `该场次不是限时抢购` when the campaign exists but is not type `FLASH` (for example `/campaigns/2`).
- `campaign-not-found` renders `场次不存在` and `返回首页` for unknown IDs (`/campaigns/999`).

## How to get to it (user POV)

- From the home hero, choose `查看场次` (`/campaigns/1`).
- From product detail `/products/1`, choose `去抢购` (`/campaigns/1`).
- From an event detail with a campaign, choose `立即前往` (`/campaigns/2` for seed event 2).
- Open `/campaigns/<id>` directly.

## Driving it with sunshine-verify

Preconditions:

- `doctor` reports `READY http://127.0.0.1:<port>`.
- Fresh browser profile; the seeded campaign read/reserve states do not require login.

- **Upcoming campaign and reservation toggle.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /campaigns/1`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "暗夜猎手 首发"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "剩余份数"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "距开售"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "取消预约"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "立即抢购"`. Seed reservation is active so `取消预约` is present and `立即抢购` is disabled with `未开售`. Click `取消预约` with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "取消预约"`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --not-text "取消预约"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "预约"`; the button flips to `预约`. Click `预约` with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "预约"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "取消预约"`; reservation returns.
- **Limit-reached campaign.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /campaigns/3`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "暗夜猎手 返场抢购"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "剩余份数"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "剩余本场额度已用尽"`. `立即抢购` is disabled.
- **Non-flash campaign.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /campaigns/2`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "暂时看不到这场抢购"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "该场次不是限时抢购"`. URL stays `/campaigns/2`.
- **Unknown campaign.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /campaigns/999`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "场次不存在"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "返回首页"`.
- **Scenario override on the next request.** On `/campaigns/1`, switch the Mock panel select with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs select --role combobox --name "选择假后端场景" --value "detail-cooldown"`, then click `取消预约` with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "取消预约"`. The reserve reload fetches the scenario detail and shows `暗夜猎手 返场（冷却演示）`, `购买冷却中`, and `冷却剩余`; `立即抢购` is disabled.
- **Proof.** From a fresh `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /campaigns/1`, wait for `暗夜猎手 首发` and `取消预约`, then run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs screenshot --path .verify/evidence/campaign/campaign-detail.png` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs snapshot --path .verify/evidence/campaign/campaign-detail.aria.txt`. Click `取消预约`, wait `--not-text "取消预约"`, and capture the unreserved state with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs snapshot --path .verify/evidence/campaign/campaign-unreserved.aria.txt`; then click `预约`, wait `--text "取消预约"`.

## Gotchas

- Mock scenario selection is in-memory only: any full-page `open --path` resets the panel to `happy`. Select a scenario first, then trigger an API request without a full navigation (button action or in-app link) for the override to apply.
- Seed campaign details never make `立即抢购` clickable: `/campaigns/1` and `/campaigns/4` are `UPCOMING`, `/campaigns/3` has `remainingCampaignLimit: 0`, and `/campaigns/2` is a non-flash `DISCOUNT` campaign. Claim success/failure branches (`claim-cooldown`, `claim-real-name-required`, etc.) cannot be clicked through from these seeds.
- `/campaigns/2` is a seeded `DISCOUNT` campaign; the page intentionally renders the error state `该场次不是限时抢购`, so do not assert a campaign title there.
- Countdown values are server-calibrated and tick every second; assert labels such as `距开售` or `冷却剩余` rather than exact remaining time.
- `open --path` is a full navigation and resets in-memory mutations such as reservations.
