package com.sunshinefps.trade;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.sunshinefps.support.AbstractSessionIT;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

class CampaignAllocationIT extends AbstractSessionIT {

    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void 闪购场设置配额成功且四元组守恒() throws Exception {
        long campaignId = flashCampaign(100);

        String payload =
                putAllocation(campaignId, 80)
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.total").value(80))
                        .andExpect(jsonPath("$.available").value(80))
                        .andExpect(jsonPath("$.occupied").value(0))
                        .andExpect(jsonPath("$.pendingRepool").value(0))
                        .andExpect(jsonPath("$.sold").value(0))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();

        assertConserved(payload);
    }

    @Test
    void 超过商品限量返回配额超限() throws Exception {
        long campaignId = flashCampaign(100);

        putAllocation(campaignId, 101)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("QUOTA_EXCEEDED"));
    }

    @Test
    void 配额为零返回参数不合法() throws Exception {
        long campaignId = flashCampaign(100);

        putAllocation(campaignId, 0)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 非闪购场配额统计回流都返回参数不合法() throws Exception {
        long campaignId = normalCampaign();

        putAllocation(campaignId, 10)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        mockMvc.perform(get("/admin/campaigns/" + campaignId + "/stats"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        postJson("/admin/campaigns/" + campaignId + "/repool", Map.of())
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 不存在的场次配额统计回流都返回404() throws Exception {
        putAllocation(999999999L, 10)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CAMPAIGN_NOT_FOUND"));

        mockMvc.perform(get("/admin/campaigns/999999999/stats"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CAMPAIGN_NOT_FOUND"));

        postJson("/admin/campaigns/999999999/repool", Map.of())
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CAMPAIGN_NOT_FOUND"));
    }

    @Test
    void 不限量商品的闪购场设置配额返回参数不合法() throws Exception {
        long productId = createProduct(null);
        long campaignId = createCampaign("不限量闪购", "FLASH", productId);

        putAllocation(campaignId, 10)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 同配额重复设置幂等且初始化后改配额拒绝() throws Exception {
        long campaignId = flashCampaign(100);
        putAllocation(campaignId, 80).andExpect(status().isOk());

        putAllocation(campaignId, 80)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(80))
                .andExpect(jsonPath("$.available").value(80));

        putAllocation(campaignId, 70)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        jdbcTemplate.update(
                "UPDATE t_allocation SET occupied = 1 WHERE campaign_id = ?", campaignId);

        putAllocation(campaignId, 60)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 统计接口返回当前四元组() throws Exception {
        long campaignId = flashCampaign(100);
        putAllocation(campaignId, 80).andExpect(status().isOk());

        String payload =
                mockMvc.perform(get("/admin/campaigns/" + campaignId + "/stats"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.total").value(80))
                        .andExpect(jsonPath("$.available").value(80))
                        .andExpect(jsonPath("$.occupied").value(0))
                        .andExpect(jsonPath("$.pendingRepool").value(0))
                        .andExpect(jsonPath("$.sold").value(0))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();

        assertConserved(payload);
    }

    @Test
    void 手动回流释放待回流并守恒() throws Exception {
        long campaignId = flashCampaign(100);
        putAllocation(campaignId, 80).andExpect(status().isOk());
        jdbcTemplate.update(
                "UPDATE t_allocation SET available = available - 3, pending_repool = 3"
                        + " WHERE campaign_id = ?",
                campaignId);

        postJson("/admin/campaigns/" + campaignId + "/repool", Map.of())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.released").value(3));

        String payload =
                mockMvc.perform(get("/admin/campaigns/" + campaignId + "/stats"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.available").value(80))
                        .andExpect(jsonPath("$.pendingRepool").value(0))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertConserved(payload);

        postJson("/admin/campaigns/" + campaignId + "/repool", Map.of())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.released").value(0));
    }

    private void assertConserved(String payload) throws Exception {
        JsonNode node = objectMapper.readTree(payload);
        assertEquals(
                node.get("total").asInt(),
                node.get("available").asInt()
                        + node.get("occupied").asInt()
                        + node.get("pendingRepool").asInt()
                        + node.get("sold").asInt());
    }

    private ResultActions putAllocation(long campaignId, int total) throws Exception {
        return mockMvc.perform(
                put("/admin/campaigns/" + campaignId + "/allocation")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("total", total))));
    }

    private long flashCampaign(int totalLimit) throws Exception {
        return createCampaign("闪购配额", "FLASH", createProduct(totalLimit));
    }

    private long normalCampaign() throws Exception {
        return createCampaign("普通售卖", "NORMAL", createProduct(null));
    }

    private long createProduct(Integer totalLimit) throws Exception {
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
        body.put("description", "配额测试用商品");
        body.put("coverUrl", "https://example.com/cover-" + suffix + ".png");
        if (totalLimit != null) {
            body.put("totalLimit", totalLimit);
        }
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

    private long createCampaign(String name, String type, long productId) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("name", name + "_" + UUID.randomUUID().toString().substring(0, 6));
        body.put("type", type);
        body.put("productId", productId);
        body.put("startAt", OffsetDateTime.now().withNano(0).plusHours(1).toString());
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
}
