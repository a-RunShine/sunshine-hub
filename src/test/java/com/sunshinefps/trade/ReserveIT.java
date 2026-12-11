package com.sunshinefps.trade;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.support.AbstractSessionIT;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

class ReserveIT extends AbstractSessionIT {

    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void 预约成功且重复预约幂等() throws Exception {
        long campaignId = flashCampaign(hours(1), null);
        String session = register();

        postReserve(campaignId, session).andExpect(status().isNoContent());
        postReserve(campaignId, session).andExpect(status().isNoContent());

        assertEquals(1, countReserves(campaignId));
        assertNull(purchaserHashOf(campaignId, accountIdOf(session)));

        getWithSession("/campaigns/" + campaignId, session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reserved").value(true));
    }

    @Test
    void 取消预约后标记清除且重复取消幂等() throws Exception {
        long campaignId = flashCampaign(hours(1), null);
        String session = register();
        postReserve(campaignId, session).andExpect(status().isNoContent());

        deleteReserve(campaignId, session).andExpect(status().isNoContent());
        assertEquals(0, countReserves(campaignId));

        getWithSession("/campaigns/" + campaignId, session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reserved").value(false));

        deleteReserve(campaignId, session).andExpect(status().isNoContent());
    }

    @Test
    void 账号之间互不影响() throws Exception {
        long campaignId = flashCampaign(hours(1), null);
        String first = register();
        String second = register();

        postReserve(campaignId, first).andExpect(status().isNoContent());

        getWithSession("/campaigns/" + campaignId, second)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reserved").value(false));

        postReserve(campaignId, second).andExpect(status().isNoContent());
        deleteReserve(campaignId, first).andExpect(status().isNoContent());

        getWithSession("/campaigns/" + campaignId, first)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reserved").value(false));
        getWithSession("/campaigns/" + campaignId, second)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reserved").value(true));
    }

    @Test
    void 匿名预约与取消返回未登录() throws Exception {
        long campaignId = flashCampaign(hours(1), null);

        mockMvc.perform(MockMvcRequestBuilders.post("/campaigns/" + campaignId + "/reserve"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(MockMvcRequestBuilders.delete("/campaigns/" + campaignId + "/reserve"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void 非闪购场预约返回参数不合法() throws Exception {
        long campaignId = normalCampaign();
        String session = register();

        postReserve(campaignId, session)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 已开售场次预约返回参数不合法() throws Exception {
        long campaignId = flashCampaign(hours(-1), hours(1));
        String session = register();

        postReserve(campaignId, session)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 不存在的场次预约返回404() throws Exception {
        String session = register();

        postReserve(999999999L, session)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CAMPAIGN_NOT_FOUND"));
    }

    @Test
    void 取消不存在场次的预约幂等成功() throws Exception {
        String session = register();

        deleteReserve(999999999L, session).andExpect(status().isNoContent());
    }

    @Test
    void 实名账号预约写入购买人哈希() throws Exception {
        String session = register();
        String idNumber = "110105199001011234";
        putJson("/me/real-name", Map.of("realName", "张三", "idNumber", idNumber), session)
                .andExpect(status().isOk());

        long campaignId = flashCampaign(hours(1), null);
        postReserve(campaignId, session).andExpect(status().isNoContent());

        assertEquals(sha256Hex(idNumber), purchaserHashOf(campaignId, accountIdOf(session)));
    }

    private int countReserves(long campaignId) {
        Integer count =
                jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM t_reserve WHERE campaign_id = ?",
                        Integer.class,
                        campaignId);
        return count == null ? 0 : count;
    }

    private String purchaserHashOf(long campaignId, long accountId) {
        return jdbcTemplate.queryForObject(
                "SELECT purchaser_hash FROM t_reserve WHERE campaign_id = ? AND account_id = ?",
                String.class,
                campaignId,
                accountId);
    }

    private long accountIdOf(String session) throws Exception {
        return objectMapper
                .readTree(
                        getWithSession("/me", session)
                                .andExpect(status().isOk())
                                .andReturn()
                                .getResponse()
                                .getContentAsString())
                .get("id")
                .asLong();
    }

    private static String sha256Hex(String value) throws Exception {
        return HexFormat.of()
                .formatHex(
                        MessageDigest.getInstance("SHA-256")
                                .digest(value.getBytes(StandardCharsets.UTF_8)));
    }

    private ResultActions postReserve(long campaignId, String session) throws Exception {
        return mockMvc.perform(
                MockMvcRequestBuilders.post("/campaigns/" + campaignId + "/reserve")
                        .cookie(new Cookie("SESSION", session)));
    }

    private ResultActions deleteReserve(long campaignId, String session) throws Exception {
        return mockMvc.perform(
                MockMvcRequestBuilders.delete("/campaigns/" + campaignId + "/reserve")
                        .cookie(new Cookie("SESSION", session)));
    }

    private String register() throws Exception {
        String username = "buyer_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        return sessionOf(
                postJson("/auth/register", Map.of("username", username, "password", "s3cretPwd"))
                        .andExpect(status().isCreated()));
    }

    private long flashCampaign(OffsetDateTime startAt, OffsetDateTime endAt) throws Exception {
        return createCampaign(campaignBody("预约闪购", "FLASH", createProduct(), startAt, endAt));
    }

    private long normalCampaign() throws Exception {
        return createCampaign(campaignBody("预约普通场", "NORMAL", createProduct(), hours(1), null));
    }

    private long createProduct() throws Exception {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        long categoryId =
                objectMapper
                        .readTree(
                                postJson(
                                                "/admin/categories",
                                                Map.of(
                                                        "name",
                                                        "虚拟分类" + suffix,
                                                        "kind",
                                                        "VIRTUAL",
                                                        "sortOrder",
                                                        1))
                                        .andExpect(status().isCreated())
                                        .andReturn()
                                        .getResponse()
                                        .getContentAsString())
                        .get("id")
                        .asLong();
        Map<String, Object> body = new HashMap<>();
        body.put("name", "测试商品" + suffix);
        body.put("kind", "VIRTUAL");
        body.put("categoryId", categoryId);
        body.put("subjectIds", List.of());
        body.put("description", "预约测试用商品");
        body.put("coverUrl", "https://example.com/cover-" + suffix + ".png");
        return objectMapper
                .readTree(
                        postJson("/admin/products", body)
                                .andExpect(status().isCreated())
                                .andReturn()
                                .getResponse()
                                .getContentAsString())
                .get("id")
                .asLong();
    }

    private long createCampaign(Map<String, Object> body) throws Exception {
        return objectMapper
                .readTree(
                        postJson("/admin/campaigns", body)
                                .andExpect(status().isCreated())
                                .andReturn()
                                .getResponse()
                                .getContentAsString())
                .get("id")
                .asLong();
    }

    private Map<String, Object> campaignBody(
            String name,
            String type,
            long productId,
            OffsetDateTime startAt,
            OffsetDateTime endAt) {
        Map<String, Object> body = new HashMap<>();
        body.put("name", name + "_" + UUID.randomUUID().toString().substring(0, 6));
        body.put("type", type);
        body.put("productId", productId);
        if (startAt != null) {
            body.put("startAt", startAt.toString());
        }
        if (endAt != null) {
            body.put("endAt", endAt.toString());
        }
        return body;
    }

    private static OffsetDateTime hours(int delta) {
        return OffsetDateTime.now().withNano(0).plusHours(delta);
    }
}
