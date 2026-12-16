# Home and news

The home page presents the upcoming flash campaign hero, the featured-products accordion, the latest announcement panel, and the events band. Users can open the full announcement list and event list and read each detail page; missing content renders a not-found page.

## Sub-features

- `home-hero` shows the featured upcoming campaign title and link `查看场次` to `/campaigns/1`.
- `home-featured` shows `精选军需` with the product accordion; the expanded slice links to the product detail.
- `home-announcements` shows the latest 6 announcements with a `全部公告` link to `/announcements`.
- `announcements-list` lists all 8 seeded announcements with pinned items first and links each title.
- `announcement-detail` renders title, date, pinned marker, and body; unknown IDs show `公告不存在`.
- `events-list` lists ongoing/finished operational events and links each card.
- `event-detail` renders event status, date range, body, and `立即前往` when the event has a campaign; non-flash campaign targets such as `/campaigns/2` show `暂时看不到这场抢购` / `该场次不是限时抢购`; unknown IDs show `活动不存在`.

## How to get to it (user POV)

- Open the site root `/` from the brand wordmark or any page.
- Choose `查看场次` in the home hero to open the featured campaign.
- Choose `全部公告` in the home announcement panel or open `/announcements` directly.
- Choose an announcement title to open `/announcements/<id>`.
- Choose an event card in the home `运营活动` band or open `/events` directly.
- Choose an event card to open `/events/<id>`.

## Driving it with sunshine-verify

Preconditions:

- `doctor` reports `READY http://127.0.0.1:<port>`.
- Fresh browser profile with seed content (MSW content handlers always serve fixed seeds).

- **Open home.** Navigate to `/`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /`. The hero heading includes `暗夜猎手` and `首发`, and page text contains `精选军需`, `公告`, `运营活动`.
- **Home to announcements.** Choose `全部公告`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role link --name "全部公告"`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --selector '[aria-label="公告列表"]'`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 8 条"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs url`. URL is `/announcements`; the list has `赛季 4 停服维护公告` with `置顶`.
- **Announcement detail.** Choose `赛季 4 停服维护公告`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role link --name "赛季 4 停服维护公告"`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "服务器将于 12 月 5 日 02:00 起停服维护"`. URL is `/announcements/1` and the page shows the body text.
- **Unknown announcement.** Navigate to `/announcements/999`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /announcements/999` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "公告不存在"`. The not-found page offers `返回公告列表`.
- **Events list.** Open `/events`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /events` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "破晓之环 手办首发"`. The heading is `运营活动` and list shows seed events.
- **Event detail to non-flash campaign error.** Open `/events/2`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /events/2`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "立即前往"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role link --name "立即前往"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs url`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "暂时看不到这场抢购"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "该场次不是限时抢购"`. URL moves to `/campaigns/2`; campaign 2 is a non-flash `DISCOUNT` campaign, so the campaign page renders its error state.
- **Unknown event.** Open `/events/999`, run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /events/999` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "活动不存在"`.
- **Proof.** Open home (`node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /`), wait for `精选军需` with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "精选军需"`, then run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs screenshot --path .verify/evidence/home-and-news/home.png` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs snapshot --path .verify/evidence/home-and-news/home.aria.txt`. Open the announcement detail (`node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /announcements/1`), wait for `服务器将于 12 月 5 日 02:00 起停服维护`, and save `announcement-detail.png` and `announcement-detail.aria.txt` under the same directory with `screenshot` and `snapshot`.

## Gotchas

- The hero title is split with a `<br>`, so `text --selector h1` prints multiple lines; assert a substring like `暗夜猎手` rather than an exact single-line heading.
- Home announcement panel only shows 6 items; use `/announcements` for the full list.
- Event status badges depend on relative time (`contentEpoch` at page load); assert event title/body instead of a specific `进行中`/`已结束` label.
- Event 2's `立即前往` points to `/campaigns/2`, a non-flash `DISCOUNT` campaign; the campaign page shows `暂时看不到这场抢购` / `该场次不是限时抢购`. Only `/campaigns/1` renders a flash campaign (see `campaign.md`).
- `open --path` is a full navigation and resets in-memory MSW state; content seeds are fixed, so this only matters for stateful features.
