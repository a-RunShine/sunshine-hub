# Catalog browse and filter

The catalog shows virtual items at `/virtual` and physical merchandise at `/merch` using one shared view: a searchable subject directory, category tabs, a limited-only toggle, keyword search, count display, product cards, empty state, and URL-synchronized filters. Legacy `/products` links redirect to the matching storefront.

## Sub-features

- `catalog-virtual` opens `/virtual` with title `游戏道具`, delivery cue, 4 seeded virtual products, and virtual categories only.
- `catalog-merch` opens `/merch` with title `实体周边`, delivery cue, 2 seeded physical products, and physical categories only.
- `catalog-category` filters by a category tab via `?categoryId=<id>` and resets page.
- `catalog-subject` selects a subject in `游戏主体目录` via `?subjectId=<id>`, with collapsible `枪械` / `近战武器` / `角色` groups and a name filter.
- `catalog-keyword` filters by product name/description via `?keyword=...` and exposes `清空`.
- `catalog-limited` toggles `仅看限量` via `?limited=true`.
- `catalog-clear` restores all products with `清空全部筛选`.
- `catalog-empty` shows `PageState` empty plus `清空搜索与筛选` when no product matches.
- `catalog-url-sync` survives refresh/share because filters live in the URL query string.
- `catalog-legacy-redirect` redirects `/products` to `/virtual`, and `/products?kind=PHYSICAL...` to `/merch` preserving other params.

## How to get to it (user POV)

- Choose `游戏道具` in the top navigation (`/virtual`).
- Choose `实体周边` in the top navigation (`/merch`).
- Open a legacy `/products` link; it redirects to `/virtual` or `/merch`.
- On either catalog page, use the category tabs, the left `游戏主体目录` rail (or mobile `游戏主体目录` toggle), the `搜索商品` searchbox, and the `仅看限量` button.
- Choose a product card to open `/products/<id>`.

## Driving it with sunshine-verify

Preconditions:

- `doctor` reports `READY http://127.0.0.1:<port>`.
- No prior catalog mutation is needed; seeds provide 4 virtual products (IDs 4, 5, 1, 6) and 2 physical products (IDs 2, 3).

- **Virtual catalog.** Open `/virtual`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /virtual`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 4 件"`. Heading is `游戏道具`; category tabs are `全部`, `武器皮肤`, and `角色皮肤`; cards show `虚拟道具`.
- **Physical catalog.** Open `/merch`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /merch`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 2 件"`. Heading is `实体周边`; category tabs are `全部`, `徽章`, `手办`, and `服饰`.
- **Category filter.** On `/merch`, choose `手办`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "手办"`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 1 件"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs url`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "破晓之环 典藏手办"`. URL contains `categoryId=4`.
- **Subject filter.** Open `/virtual`, then choose `AWP`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /virtual`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "AWP"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 2 件"`. URL contains `subjectId=1`; list contains `幽影长弓 磁轨狙击` and `黑曜双枪典藏套装`.
- **Keyword filter.** Open `/virtual` and type `幽影`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /virtual`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --role searchbox --name "搜索商品" --value "幽影"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 1 件"`. URL contains `keyword=%E5%B9%BD%E5%BD%B1`; list shows only `幽影长弓 磁轨狙击`.
- **Limited filter.** Clear search by navigating again, then toggle `仅看限量`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /virtual`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "仅看限量"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 3 件"`. URL contains `limited=true`; `疾风行动 战术冲锋枪` is absent.
- **Combine and clear.** With filters active, run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "清空全部筛选"`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 4 件"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs url`. URL returns to `/virtual` with no query string.
- **Empty state.** On `/virtual`, run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --role searchbox --name "搜索商品" --value "不存在的商品"`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 0 件"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "清空搜索与筛选"`.
- **Legacy redirect.** Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path "/products?kind=PHYSICAL&categoryId=4"`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs url` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 1 件"`. URL is `/merch?categoryId=4` and the heading is `实体周边`.
- **Open product from card.** Return to `/virtual` with `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /virtual`, then run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role link --name "幽影长弓 磁轨狙击"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "立即下单"`. URL is `/products/4`.
- **Proof.** Recreate the keyword-filtered result: run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /virtual`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --role searchbox --name "搜索商品" --value "幽影"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "共 1 件"`. Then run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs screenshot --path .verify/evidence/catalog-browse/keyword-filtered.png`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs snapshot --path .verify/evidence/catalog-browse/keyword-filtered.aria.txt`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs url`. Evidence shows `/virtual?keyword=...`, count `共 1 件`, and the filtered card.

## Gotchas

- Do not use `fill --label "搜索商品"`: that searchbox uses `aria-label`, not a `<label>` element. Use `fill --role searchbox --name "搜索商品"`.
- The directory rail has its own `过滤目录条目` searchbox; desktop 1440×900 shows it. Clicking a subject filters products but does not filter the rail counts.
- `/virtual` seed category `武器皮肤` contains all 4 virtual products, so choosing it changes the URL to `categoryId=1` but keeps `共 4 件`; use `/merch` + `手办` to prove a count change.
- Seed has only 6 products total and page size is 12, so pagination controls never render from seed data; pagination is not verifiable through the current seed without adding products.
- `open --path` reloads the page; filters are URL-driven so they restore, but any in-memory catalog mutation would reset.
