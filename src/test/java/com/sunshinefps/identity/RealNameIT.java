package com.sunshinefps.identity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.sunshinefps.identity.internal.persistence.AccountEntity;
import com.sunshinefps.identity.internal.persistence.AccountMapper;
import com.sunshinefps.support.AbstractSessionIT;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

class RealNameIT extends AbstractSessionIT {

    @Autowired private AccountMapper accountMapper;

    @Autowired private DataSource dataSource;

    @Test
    void 提交成功并在me中可见() throws Exception {
        var session = register("rn_ok_user");

        putJson(
                        "/me/real-name",
                        Map.of("realName", "张三", "idNumber", "110105199001011234"),
                        session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.realNameVerified").value(true))
                .andExpect(jsonPath("$.realName").value("张三"))
                .andExpect(jsonPath("$.idNumberTail").value("1234"));

        getWithSession("/me", session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.realNameVerified").value(true))
                .andExpect(jsonPath("$.realName").value("张三"))
                .andExpect(jsonPath("$.idNumberTail").value("1234"));
    }

    @Test
    void 重复提交返回409相同值也不允许覆盖() throws Exception {
        var session = register("rn_dup_user");

        putJson(
                        "/me/real-name",
                        Map.of("realName", "张三", "idNumber", "110105199001011234"),
                        session)
                .andExpect(status().isOk());

        putJson(
                        "/me/real-name",
                        Map.of("realName", "张三", "idNumber", "110105199001011234"),
                        session)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REAL_NAME_ALREADY_SET"));

        putJson(
                        "/me/real-name",
                        Map.of("realName", "李四", "idNumber", "110105199002022345"),
                        session)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REAL_NAME_ALREADY_SET"));
    }

    @Test
    void 非法姓名与证件号返回400() throws Exception {
        var session = register("rn_bad_user");

        putJson("/me/real-name", Map.of("realName", "", "idNumber", "110105199001011234"), session)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        putJson("/me/real-name", Map.of("realName", "张三", "idNumber", "12345"), session)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        putJson(
                        "/me/real-name",
                        Map.of("realName", "张三", "idNumber", "11010519900101123A"),
                        session)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        putJson("/me/real-name", Map.of("realName", "张三"), session)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        putJson(
                        "/me/real-name",
                        Map.of("realName", "张".repeat(33), "idNumber", "110105199001011234"),
                        session)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        getWithSession("/me", session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.realNameVerified").value(false));
    }

    @Test
    void 未登录提交实名返回401() throws Exception {
        mockMvc.perform(
                        MockMvcRequestBuilders.put("/me/real-name")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of(
                                                        "realName",
                                                        "张三",
                                                        "idNumber",
                                                        "110105199001011234"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void 同一证件号跨账号指纹相同且库里没有原文() throws Exception {
        var first = register("rn_same_a");
        var second = register("rn_same_b");
        String idNumber = "110105199001011234";

        putJson("/me/real-name", Map.of("realName", "张三", "idNumber", idNumber), first)
                .andExpect(status().isOk());
        putJson("/me/real-name", Map.of("realName", "张三", "idNumber", idNumber), second)
                .andExpect(status().isOk());

        var storedFirst = accountOf("rn_same_a");
        var storedSecond = accountOf("rn_same_b");
        assertNotNull(storedFirst.getIdNumberHash());
        assertEquals(storedFirst.getIdNumberHash(), storedSecond.getIdNumberHash());
        assertNotEquals(idNumber, storedFirst.getIdNumberHash());
        assertEquals("1234", storedFirst.getIdNumberTail());
        assertNotNull(storedFirst.getRealNameVerifiedAt());
    }

    @Test
    void 不同证件号指纹不同且小写尾字母与大写归一() throws Exception {
        var first = register("rn_diff_a");
        var second = register("rn_diff_b");
        var third = register("rn_diff_c");

        putJson("/me/real-name", Map.of("realName", "张三", "idNumber", "110105199001011234"), first)
                .andExpect(status().isOk());
        putJson("/me/real-name", Map.of("realName", "李四", "idNumber", "110105199001011235"), second)
                .andExpect(status().isOk());
        putJson("/me/real-name", Map.of("realName", "王五", "idNumber", "11010519900101123x"), third)
                .andExpect(status().isOk());

        assertNotEquals(
                accountOf("rn_diff_a").getIdNumberHash(), accountOf("rn_diff_b").getIdNumberHash());

        var lower = accountOf("rn_diff_c");
        assertTrue(lower.getIdNumberHash().matches("^[0-9a-f]{64}$"));
        assertEquals("123X", lower.getIdNumberTail());
    }

    @Test
    void 账号表里只有哈希与后四位列没有原文列() throws Exception {
        try (var connection = dataSource.getConnection();
                var columns =
                        connection
                                .getMetaData()
                                .getColumns(connection.getCatalog(), null, "t_account", null)) {
            var names = new TreeSet<String>();
            while (columns.next()) {
                names.add(columns.getString("COLUMN_NAME").toLowerCase());
            }
            assertEquals(
                    Set.of(
                            "id",
                            "username",
                            "password_hash",
                            "real_name",
                            "id_number_hash",
                            "id_number_tail",
                            "real_name_verified_at",
                            "created_at",
                            "updated_at"),
                    names);
        }
    }

    private String register(String username) throws Exception {
        return sessionOf(
                postJson("/auth/register", Map.of("username", username, "password", "s3cretPwd"))
                        .andExpect(status().isCreated()));
    }

    private AccountEntity accountOf(String username) {
        return accountMapper.selectOne(
                Wrappers.<AccountEntity>lambdaQuery().eq(AccountEntity::getUsername, username));
    }
}
