#!/usr/bin/env bash
#
# check-glossary.sh 的轻量断言脚本。仓库没有 shell 测试框架，这里只做：
# 实跑脚本 + 解析输出 + 几条确定性断言，不引入依赖。
#
# 覆盖：
# - C 与 UTF-8 两种 locale 下候选词集合逐字节一致，退出码都是 0（advisory 不变）
# - 候选里没有 mojibake、单字碎片、截断词
# - 「大区」在被检查词表内，并能在 ADR-0009 / ADR-0011 报出候选
# - 收藏编号 / 资源 ID / 抢购场景 / 剩余量 不误报
# - 输出里不再出现 `binary file matches`
# - GLOSSARY.md 缺失时维持既有前置失败行为（exit 1 + 提示文案）
#
# 取值方式：涉及「某词命中了哪些文件」的断言，都对 CHECK_GLOSSARY_FULL=1
# 的全量输出取证；默认展示模式每词只 head -3，不能拿来判断完整命中集合。
# 匹配 / 白名单 / 复合词保护只有 check-glossary.sh 里一份实现，测试不复制。
#
# 用法：./scripts/test-check-glossary.sh

set -uo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root" || exit 1

failures=0
fail() { echo "✗ $*"; failures=$((failures + 1)); }
pass() { echo "✓ $*"; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# --- 默认展示模式：两种 locale ---
LC_ALL=C ./scripts/check-glossary.sh >"$tmp/C.out" 2>&1
c_exit=$?
LC_ALL=en_US.UTF-8 ./scripts/check-glossary.sh >"$tmp/utf8.out" 2>&1
u_exit=$?

# --- 全量模式：不截断，仅供断言取完整命中集合 ---
CHECK_GLOSSARY_FULL=1 LC_ALL=en_US.UTF-8 ./scripts/check-glossary.sh >"$tmp/full.out" 2>&1
full_exit=$?

if [ "$c_exit" -eq 0 ]; then pass "C locale 退出码 0（advisory）"; else fail "C locale 退出码 $c_exit"; fi
if [ "$u_exit" -eq 0 ]; then pass "UTF-8 locale 退出码 0（advisory）"; else fail "UTF-8 locale 退出码 $u_exit"; fi
if [ "$full_exit" -eq 0 ]; then pass "全量模式退出码 0"; else fail "全量模式退出码 $full_exit"; fi

# 候选词条目：形如 `── 词（N 处）`
terms_of() { grep -a '^── ' "$1" | sed -E 's/^── (.*)（[0-9]+ 处）$/\1/'; }

terms_of "$tmp/C.out" | sort -u >"$tmp/C.terms"
terms_of "$tmp/utf8.out" | sort -u >"$tmp/utf8.terms"

if cmp -s "$tmp/C.terms" "$tmp/utf8.terms"; then
  pass "两种 locale 候选词集合逐字节一致"
else
  fail "两种 locale 候选词集合不一致："
  diff "$tmp/C.terms" "$tmp/utf8.terms" | sed 's/^/    /' >&2
fi

# --- 无 mojibake / 单字碎片 / 已知截断词 ---
if python3 - "$tmp/utf8.terms" <<'PY'
import sys
bad = []
for line in open(sys.argv[1], encoding="utf-8"):
    t = line.strip()
    if not t:
        continue
    if "\ufffd" in t:
        bad.append(f"mojibake 词条: {t!r}")
    if len(t) == 1:
        bad.append(f"单字碎片: {t!r}")
for b in bad:
    print(b)
sys.exit(1 if bad else 0)
PY
then
  pass "无 mojibake、无单字碎片"
else
  fail "存在 mojibake 或单字碎片"
fi

fragment_hits=0
for bad in 件号 单 号 类 费 活动 类型; do
  if grep -qx "$bad" "$tmp/utf8.terms"; then
    fail "截断/碎片词仍在候选：$bad"
    fragment_hits=1
  fi
done
[ "$fragment_hits" -eq 0 ] && pass "已知截断词（件号/单/号/类/费/活动/类型）均不在候选"

# --- 「大区」必须被收进排除词并能报出候选 ---
if grep -q '_Avoid_:.*大区' GLOSSARY.md; then
  pass "GLOSSARY.md 已把「大区」列入排除词"
else
  fail "GLOSSARY.md 未把「大区」列入排除词"
fi

if grep -aq '^── 大区（' "$tmp/full.out"; then
  pass "脚本把「大区」报为候选"
else
  fail "脚本未把「大区」报为候选"
fi

# 某词小节下的全部命中行；从全量输出取，不受 head -3 截断影响。
# 注意：不要写成 `section_of ... | grep -q ...`。本脚本带 pipefail，
# grep -q 匹配后立刻退出会关闭管道读端，上游 awk 收到 SIGPIPE（141），
# 管道状态取到 141 被 if 判假，明明命中也会报未命中（间歇红，负载越高越易踩）。
# 必须先把结果取到变量，再对变量匹配。
section_of() { # $1 词条, $2 文件 → 打印该词条小节下的命中行
  awk -v prefix="── $1（" '
    $0 ~ ("^" prefix) { in_section = 1; next }
    /^── / { in_section = 0 }
    in_section { print }
  ' "$2"
}

for adr in 0009-real-name-at-purchase.md 0011-no-regional-stock.md; do
  sec=$(section_of 大区 "$tmp/full.out")
  if grep -q "docs/adr/$adr" <<<"$sec"; then
    pass "「大区」候选命中 $adr"
  else
    fail "「大区」候选未命中 $adr"
  fi
done

# --- 误报不得出现（对全量命中集合断言）---
if grep -qx 'ID' "$tmp/utf8.terms"; then
  fail "资源标识 ID 被误报为候选"
else
  pass "资源标识 ID 不进候选"
fi
if grep -qx 'item' "$tmp/utf8.terms"; then
  fail "item（items / order_item）被误报为候选"
else
  pass "item 不进候选"
fi

sec=$(section_of 编号 "$tmp/full.out")
if grep -q '收藏编号' <<<"$sec"; then
  fail "「收藏编号」被「编号」子串误报"
else
  pass "「收藏编号」不因含「编号」被报"
fi
sec=$(section_of 抢购场 "$tmp/full.out")
if grep -q '抢购场景' <<<"$sec"; then
  fail "「抢购场景」被「抢购场」子串误报"
else
  pass "「抢购场景」不被「抢购场」命中"
fi
sec=$(section_of 余量 "$tmp/full.out")
if grep -q '剩余量' <<<"$sec"; then
  fail "「剩余量」被「余量」子串误报"
else
  pass "「剩余量」不被「余量」命中"
fi

# --- 默认展示模式仍截断：每个词最多 3 行命中，超出时有「……还有 N 处」 ---
# 不用 awk 匹配多字节标题 `──`：CI 的 mawk 在 C locale 下认不出它，
# 计数会跨小节累加，本地 gawk 却正常。改用 grep -n 找标题行号（字面字节匹配，
# 跨实现稳定），再按行号切片，只统计非空、非提示行。
starts=$(grep -n '^── ' "$tmp/utf8.out" | cut -d: -f1)
bad=0
prev=
for start in $starts; do
  if [ -n "$prev" ]; then
    end=$((start - 1))
    count=$(sed -n "$((prev + 1)),${end}p" "$tmp/utf8.out" | grep -av '……还有' | grep -cv '^$' || true)
    [ "$count" -gt 3 ] && bad=1
  fi
  prev=$start
done
if [ -n "$prev" ]; then
  total=$(wc -l < "$tmp/utf8.out")
  count=$(sed -n "$((prev + 1)),${total}p" "$tmp/utf8.out" | grep -av '……还有' | grep -cv '^$' || true)
  [ "$count" -gt 3 ] && bad=1
fi
if [ "$bad" -eq 0 ]; then
  pass "默认模式每词最多展示 3 行命中"
else
  fail "默认模式出现超过 3 行命中（截断行为被改动）"
fi

if grep -aq '……还有' "$tmp/utf8.out"; then
  pass "默认模式超出 3 行时有「……还有 N 处」提示"
else
  fail "默认模式缺少「……还有 N 处」截断提示"
fi

# --- 不再有 binary file matches 警告 ---
if grep -aqi 'binary file matches' "$tmp/utf8.out" || grep -aqi 'binary file matches' "$tmp/C.out"; then
  fail "输出里仍有 grep binary file matches 警告"
else
  pass "无 binary file matches 警告"
fi

# --- GLOSSARY.md 缺失：既有前置失败行为保持原样 ---
miss_dir="$tmp/missing"
mkdir -p "$miss_dir/scripts"
cp scripts/check-glossary.sh "$miss_dir/scripts/"
( cd "$miss_dir" && ./scripts/check-glossary.sh >out.txt 2>err.txt )
miss_exit=$?
if [ "$miss_exit" -eq 1 ]; then
  pass "缺 GLOSSARY.md 时前置失败 exit 1"
else
  fail "缺 GLOSSARY.md 时退出码 $miss_exit（应为 1）"
fi
if grep -q '找不到 GLOSSARY.md' "$miss_dir/err.txt"; then
  pass "缺 GLOSSARY.md 的提示文案保持原样"
else
  fail "缺 GLOSSARY.md 的提示文案缺失"
fi

fixture="$tmp/changed-repo"
mkdir -p "$fixture/scripts"
cp scripts/check-glossary.sh "$fixture/scripts/"
cat >"$fixture/GLOSSARY.md" <<'MD'
# Fixture

**Campaign（售卖活动）**：
一次有明确规则的售卖。
_Avoid_: 促销、原型、系列、Drop、编号
MD
mkdir -p "$fixture/src"
printf '历史行：促销文案\n' >"$fixture/src/base.md"
printf '保留旧行：促销文案\n另一条旧行\n' >"$fixture/src/edited.md"
git -C "$fixture" -c init.defaultBranch=main init -q
git -C "$fixture" add -A
git -C "$fixture" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -qm base

mkdir -p "$fixture/docs/wiki" "$fixture/docs/adr"
printf '本次新增原型与系列假数据\n新增 Drop 与 Dropped 字样\nDropped 不应命中\n收藏编号 A-001\n' >"$fixture/src/new.md"
printf '墓碑里的促销引用\n' >"$fixture/docs/wiki/tombstone.md"
printf '决策记录里的原型引用\n' >"$fixture/docs/adr/0001-tombstone.md"
printf '保留旧行：促销文案\n另一条旧行\n新增行：原型出现\n' >"$fixture/src/edited.md"
git -C "$fixture" add -A
git -C "$fixture" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -qm change

changed_out="$tmp/changed.out"
( cd "$fixture" && ./scripts/check-glossary.sh --changed=HEAD~1 >"$changed_out" 2>&1 )
changed_exit=$?

if [ "$changed_exit" -eq 0 ]; then
  pass "--changed 退出码 0（advisory 不变）"
else
  fail "--changed 退出码 ${changed_exit}（应为 0）"
fi

if grep -aq '^── 原型（' "$changed_out"; then
  pass "--changed 报出新增行里的「原型」"
else
  fail "--changed 未报出新增行里的「原型」"
fi

if grep -aq '^── 系列（' "$changed_out"; then
  pass "--changed 报出新增行里的「系列」"
else
  fail "--changed 未报出新增行里的「系列」"
fi

if grep -aq '^src/new.md:1: 本次新增原型与系列假数据$' "$changed_out"; then
  pass "--changed 输出 path:line 与命中行"
else
  fail "--changed 未按 path:line 输出命中行"
fi

if grep -aq '^src/new.md:2: 新增 Drop 与 Dropped 字样$' "$changed_out"; then
  pass "--changed 对英文词命中独立词 Drop"
else
  fail "--changed 未命中新增行的独立词 Drop"
fi

if grep -aq '^src/new.md:3:' "$changed_out"; then
  fail "--changed 把 Dropped 当成独立词 Drop"
else
  pass "--changed 不把 Dropped 当成独立词 Drop"
fi

if grep -aq '^── 编号（' "$changed_out"; then
  fail "--changed 未对「收藏编号」做复合词保护"
else
  pass "--changed 对「收藏编号」做复合词保护"
fi

if grep -aq '以上是本次新增行的候选，仍需人工判断' "$changed_out"; then
  pass "--changed 末尾有「仍需人工判断」提示"
else
  fail "--changed 缺少末尾提示"
fi

if grep -aq 'src/base.md' "$changed_out"; then
  fail "--changed 报了未改动的旧行（src/base.md）"
else
  pass "--changed 不报未改动的旧行"
fi

if grep -aq '^src/edited.md:3: 新增行：原型出现$' "$changed_out"; then
  pass "--changed 报出改动文件的新增行（行号正确）"
else
  fail "--changed 未正确报出改动文件的新增行"
fi

if grep -aq '^src/edited.md:1:' "$changed_out"; then
  fail "--changed 报了改动文件里保留的旧行（src/edited.md:1）"
else
  pass "--changed 不报改动文件里保留的旧行"
fi

if grep -aq 'docs/wiki/tombstone.md' "$changed_out"; then
  fail "--changed 扫了 docs/wiki/ 新增行"
else
  pass "--changed 跳过 docs/wiki/ 新增行"
fi

if grep -aq 'docs/adr/0001-tombstone.md' "$changed_out"; then
  fail "--changed 扫了 docs/adr/ 新增行"
else
  pass "--changed 跳过 docs/adr/ 新增行"
fi

noop_out="$tmp/changed-noop.out"
( cd "$fixture" && ./scripts/check-glossary.sh --changed=HEAD >"$noop_out" 2>&1 )
noop_exit=$?
if [ "$noop_exit" -eq 0 ] && grep -aq '本次新增行没有命中任何排除词' "$noop_out"; then
  pass "--changed 无新增命中时输出 no-op"
else
  fail "--changed 无新增命中时缺少 no-op 提示（退出码 ${noop_exit}）"
fi

missing_out="$tmp/changed-missing.out"
( cd "$fixture" && ./scripts/check-glossary.sh --changed >"$missing_out" 2>&1 )
missing_exit=$?
if [ "$missing_exit" -eq 0 ] && grep -aq '找不到基准 origin/main' "$missing_out"; then
  pass "--changed 默认基准缺失时提示并退出 0"
else
  fail "--changed 默认基准缺失时行为不符（退出码 ${missing_exit}）"
fi

echo
if [ "$failures" -eq 0 ]; then
  echo "全部断言通过。"
  exit 0
else
  echo "$failures 条断言失败。"
  exit 1
fi
