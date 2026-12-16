# Account access and settings

Users can log out from the account menu, log in with username/password, register a new account, access protected pages only while logged in, and view account summary and change password on `/settings`. Identity persists across reloads in `localStorage`, while other mock data resets.

## Sub-features

- `auth-logout` signs out from account menu item `退出`; menu shows `未登录访客`.
- `auth-guard` redirects protected routes (`/orders`, `/items`, `/fulfillments`, `/addresses`, `/settings`) to `/login?next=<path>` when logged out.
- `auth-login` accepts seeded `demo` / `12345678`, persists identity, and returns to `next`.
- `auth-login-error` shows alert `用户名或密码不对` for wrong credentials.
- `auth-register` creates a new account (username 3–32 chars letters/digits/underscore, password 8–64) and logs in.
- `auth-register-error` shows `这个用户名已经被占用` for duplicate username.
- `auth-session-persist` restores logged-in identity after full page reload via `sunshine:msw:identity`.
- `settings-summary` at `/settings` shows username and real-name status (`未实名` / `已实名`).
- `settings-password` changes password, logs out, and redirects to `/login` with notice `密码已修改，请用新密码重新登录`.

## How to get to it (user POV)

- Click `个人账户菜单` in the top-right header, then choose `退出` (or any account menu item).
- Open `/login` directly or get redirected there from a protected page.
- Choose `去注册` on the login page or open `/register`; choose `去登录` to return.
- Click `个人账户菜单` → `账号设置` or open `/settings`.

## Driving it with sunshine-verify

Preconditions:

- `doctor` reports `READY http://127.0.0.1:<port>`.
- Fresh profile starts logged in as `demo`; logout first to test guest/login paths.

- **Logout.** Open `/`, then use account menu. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "个人账户菜单"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --selector '[role="menu"]'`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role menuitem --name "退出"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs storage --get sunshine:msw:identity`. Stored JSON has `"activeUsername":null`; opening the menu again shows `未登录访客`.
- **Protected redirect.** With logged out state, run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /orders`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs url`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "登录账号"`. URL is `/login?next=%2Forders`.
- **Login error.** On `/login`, fill `demo` + wrong password. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --label "用户名" --value "demo"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --label "密码" --value "wrongpass"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "登录"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "用户名或密码不对"`.
- **Login success and return.** Fill correct credentials and submit. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --label "用户名" --value "demo"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --label "密码" --value "12345678"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "登录"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "我的订单"`. URL returns to `/orders`; `storage --get sunshine:msw:identity` shows `"activeUsername":"demo"`.
- **Register new account.** With logged out state (repeat the logout steps above if needed; visiting `/login` or `/register` while logged in redirects to `/` or `next`), pick a unique username such as `verify_user_01`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /register`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --label "用户名" --value "verify_user_01"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --label "密码" --value "verifypass1"`, `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs fill --label "确认密码" --value "verifypass1"`, and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs click --role button --name "注册"`. It navigates to `/`; `storage --get sunshine:msw:identity` contains `"activeUsername":"verify_user_01"`.
- **Duplicate register error.** Log out first, then open `/register` with username `demo`, password `verifypass1`, confirm `verifypass1`; run the same fills and click `注册`, then `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "这个用户名已经被占用"`.
- **Session persistence across reload.** While logged in as `demo` (or the newly registered user), run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs open --path /settings` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "账号设置"`. Settings loads instead of redirecting to login; page shows the username and `未实名`.
- **Change password.** On `/settings`, fill `当前密码` with the current password (`12345678` for demo), `新密码` and `确认新密码` with `verifypass2`, then click `确认修改`. Run `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs wait --text "密码已修改，请用新密码重新登录"` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs url`. URL is `/login?next=%2Fsettings`; logging in with `verifypass2` returns to `/settings` (`wait --text "账号设置"`), while the old password shows `用户名或密码不对`.
- **Proof.** Save `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs screenshot --path .verify/evidence/account-access/settings.png` and `node .claude/skills/verify-sunshine-fps/scripts/sunshine-verify.mjs snapshot --path .verify/evidence/account-access/settings.aria.txt`, plus the storage output showing changed identity.

## Gotchas

- Fresh profile is already logged in as `demo`; if a recipe expects guest state, log out first. Visiting `/login` or `/register` while logged in redirects to `next` (or `/`), so always log out before opening those pages. Logout menu closes immediately after clicking `退出`, so `wait --text "未登录访客"` will time out unless you reopen the account menu.
- Identity is the only mock state persisted across reloads (`sunshine:msw:identity`); accounts created in memory are persisted by the identity store, but orders/addresses/catalog mutations are not.
- Changing password logs the account out; the new password must be used for subsequent login. Use a disposable profile or create a new account so you do not depend on old credentials afterward.
- `fill --label "确认密码"` targets the register confirm password (id `register-confirm-password`); settings confirm field label is `确认新密码`.
- Password fields have a visibility toggle button named `显示密码` / `隐藏密码`; clicking it only toggles visibility and is not required for filling.
