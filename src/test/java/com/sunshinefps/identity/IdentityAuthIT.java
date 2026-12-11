package com.sunshinefps.identity;

import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.sunshinefps.identity.internal.persistence.AccountEntity;
import com.sunshinefps.identity.internal.persistence.AccountMapper;
import com.sunshinefps.support.AbstractSessionIT;
import jakarta.servlet.http.Cookie;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

class IdentityAuthIT extends AbstractSessionIT {

    @Autowired private AccountMapper accountMapper;

    @Test
    void 注册成功返回201并直接进入登录态() throws Exception {
        var session =
                sessionOf(
                        postJson(
                                        "/auth/register",
                                        Map.of("username", "fresh_player", "password", "s3cretPwd"))
                                .andExpect(status().isCreated())
                                .andExpect(jsonPath("$.username").value("fresh_player"))
                                .andExpect(jsonPath("$.id").isNumber())
                                .andExpect(jsonPath("$.realNameVerified").value(false))
                                .andExpect(jsonPath("$.realName").value(nullValue()))
                                .andExpect(jsonPath("$.idNumberTail").value(nullValue())));

        mockMvc.perform(MockMvcRequestBuilders.get("/me").cookie(cookie(session)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("fresh_player"));

        var stored =
                accountMapper.selectOne(
                        Wrappers.<AccountEntity>lambdaQuery()
                                .eq(AccountEntity::getUsername, "fresh_player"));
        assertNotNull(stored);
        assertNotEquals("s3cretPwd", stored.getPasswordHash());
        assertTrue(stored.getPasswordHash().matches("^\\$2[aby]\\$\\d\\d\\$[./A-Za-z0-9]{53}$"));
        assertNotNull(stored.getCreatedAt());
        assertNotNull(stored.getUpdatedAt());
    }

    @Test
    void 重复用户名返回409且非法用户名密码返回400() throws Exception {
        postJson("/auth/register", Map.of("username", "taken_name", "password", "s3cretPwd"))
                .andExpect(status().isCreated());

        postJson("/auth/register", Map.of("username", "taken_name", "password", "anotherPwd"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("USERNAME_TAKEN"));

        postJson("/auth/register", Map.of("username", "ab", "password", "s3cretPwd"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        postJson("/auth/register", Map.of("username", "bad-name!", "password", "s3cretPwd"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        postJson("/auth/register", Map.of("username", "short_pwd_user", "password", "short"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        postJson("/auth/register", Map.of("username", "nopwd_user"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 登录成功下发会话而错误密码返回401() throws Exception {
        postJson("/auth/register", Map.of("username", "login_player", "password", "s3cretPwd"))
                .andExpect(status().isCreated());

        var session =
                sessionOf(
                        postJson(
                                        "/auth/login",
                                        Map.of("username", "login_player", "password", "s3cretPwd"))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.username").value("login_player")));

        mockMvc.perform(MockMvcRequestBuilders.get("/me").cookie(cookie(session)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("login_player"));

        postJson("/auth/login", Map.of("username", "login_player", "password", "wrongPwd1"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("BAD_CREDENTIALS"));

        postJson("/auth/login", Map.of("username", "ghost_player", "password", "s3cretPwd"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("BAD_CREDENTIALS"));

        postJson("/auth/login", Map.of("username", "login_player"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 登出后旧会话访问受保护接口返回401() throws Exception {
        var session =
                sessionOf(
                        postJson(
                                        "/auth/register",
                                        Map.of(
                                                "username",
                                                "logout_player",
                                                "password",
                                                "s3cretPwd"))
                                .andExpect(status().isCreated()));

        postJson("/auth/logout", Map.of(), session).andExpect(status().isNoContent());

        getWithSession("/me", session)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void 未登录访问受保护接口均返回401() throws Exception {
        mockMvc.perform(MockMvcRequestBuilders.get("/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(MockMvcRequestBuilders.post("/auth/logout"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(
                        MockMvcRequestBuilders.put("/me/password")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of(
                                                        "currentPassword",
                                                        "s3cretPwd",
                                                        "newPassword",
                                                        "n3wSecretPwd"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void 改密后该账号全部会话失效且只有新密码能登录() throws Exception {
        postJson("/auth/register", Map.of("username", "multi_device", "password", "s3cretPwd"))
                .andExpect(status().isCreated());

        var first =
                sessionOf(
                        postJson(
                                        "/auth/login",
                                        Map.of("username", "multi_device", "password", "s3cretPwd"))
                                .andExpect(status().isOk()));
        var second =
                sessionOf(
                        postJson(
                                        "/auth/login",
                                        Map.of("username", "multi_device", "password", "s3cretPwd"))
                                .andExpect(status().isOk()));
        assertNotEquals(first, second);

        putJson(
                        "/me/password",
                        Map.of("currentPassword", "s3cretPwd", "newPassword", "n3wSecretPwd"),
                        first)
                .andExpect(status().isNoContent());

        getWithSession("/me", first)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        getWithSession("/me", second)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        postJson("/auth/login", Map.of("username", "multi_device", "password", "s3cretPwd"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("BAD_CREDENTIALS"));

        var renewed =
                sessionOf(
                        postJson(
                                        "/auth/login",
                                        Map.of(
                                                "username",
                                                "multi_device",
                                                "password",
                                                "n3wSecretPwd"))
                                .andExpect(status().isOk()));
        getWithSession("/me", renewed)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("multi_device"));
    }

    @Test
    void 改密时当前密码错误或新旧相同返回400() throws Exception {
        var session =
                sessionOf(
                        postJson(
                                        "/auth/register",
                                        Map.of(
                                                "username",
                                                "passwd_player",
                                                "password",
                                                "s3cretPwd"))
                                .andExpect(status().isCreated()));

        putJson(
                        "/me/password",
                        Map.of("currentPassword", "wrongPwd1", "newPassword", "n3wSecretPwd"),
                        session)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CURRENT_PASSWORD"));

        putJson(
                        "/me/password",
                        Map.of("currentPassword", "s3cretPwd", "newPassword", "s3cretPwd"),
                        session)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        putJson(
                        "/me/password",
                        Map.of("currentPassword", "s3cretPwd", "newPassword", "short"),
                        session)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        getWithSession("/me", session).andExpect(status().isOk());
    }

    @Test
    void 登录成功后轮换会话标识防止会话固定() throws Exception {
        var planted =
                sessionOf(
                        postJson(
                                        "/auth/register",
                                        Map.of(
                                                "username",
                                                "fixation_owner",
                                                "password",
                                                "s3cretPwd"))
                                .andExpect(status().isCreated()));

        postJson("/auth/register", Map.of("username", "fixation_victim", "password", "s3cretPwd"))
                .andExpect(status().isCreated());

        var rotated =
                sessionOf(
                        postJson(
                                        "/auth/login",
                                        Map.of(
                                                "username",
                                                "fixation_victim",
                                                "password",
                                                "s3cretPwd"),
                                        planted)
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.username").value("fixation_victim")));
        assertNotEquals(planted, rotated);

        getWithSession("/me", planted)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        getWithSession("/me", rotated)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("fixation_victim"));
    }

    private Cookie cookie(String session) {
        return new Cookie("SESSION", session);
    }
}
