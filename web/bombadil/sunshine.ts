import { always, eventually, now } from "@antithesishq/bombadil";
import { extract } from "@antithesishq/bombadil/browser";
import { defaultActions } from "@antithesishq/bombadil/browser/defaults";
import {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
} from "@antithesishq/bombadil/browser/defaults/properties";

export {
  defaultActions,
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
};

const booting = extract((state) => {
  const root = state.document.getElementById("root");
  return (
    root === null ||
    root.children.length === 0 ||
    (state.document.body?.innerText ?? "").trim() === ""
  );
});

const loadingVisible = extract((state) => {
  const text = state.document.body?.innerText ?? "";
  return (
    text.includes("正在加载…") ||
    text.includes("正在加载场次…") ||
    text.includes("正在恢复登录状态…")
  );
});

export const neverBlankScreen = always(
  now(() => booting.current).implies(
    eventually(() => !booting.current).within(10, "seconds"),
  ),
);

export const loadingStateResolves = always(
  now(() => loadingVisible.current).implies(
    eventually(() => !loadingVisible.current).within(10, "seconds"),
  ),
);
