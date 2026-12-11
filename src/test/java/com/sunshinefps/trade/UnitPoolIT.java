package com.sunshinefps.trade;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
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
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

class UnitPoolIT extends AbstractSessionIT {

    @Autowired private JdbcTemplate jdbcTemplate;

    @Autowired private StringRedisTemplate stringRedisTemplate;

    @Test
    void 配额写入后编号池与配额缓存同步建立() throws Exception {
        long campaignId = flashCampaign(100);

        String payload =
                putAllocation(campaignId, 5)
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.total").value(5))
                        .andExpect(jsonPath("$.available").value(5))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertConserved(payload);

        assertEquals(5, countUnits(campaignId));
        assertEquals(List.of("0001", "0002", "0003", "0004", "0005"), numbersOf(campaignId));
        assertEquals(List.of("AVAILABLE"), statusesOf(campaignId));

        assertEquals("5", stringRedisTemplate.opsForValue().get(stockKey(campaignId)));
        List<String> pool = stringRedisTemplate.opsForList().range(poolKey(campaignId), 0, -1);
        assertEquals(5, pool.size());
        List<Long> unitIds = idsOf(campaignId);
        for (int i = 0; i < 5; i++) {
            String[] parts = pool.get(i).split(":");
            assertEquals(2, parts.length);
            assertEquals(String.valueOf(unitIds.get(i)), parts[0]);
            assertEquals(String.format("%04d", i + 1), parts[1]);
        }
    }

    @Test
    void 同配额重复设置不重建编号池() throws Exception {
        long campaignId = flashCampaign(100);
        putAllocation(campaignId, 5).andExpect(status().isOk());

        List<String> before = stringRedisTemplate.opsForList().range(poolKey(campaignId), 0, -1);

        putAllocation(campaignId, 5)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(5));

        assertEquals(5, countUnits(campaignId));
        assertEquals(before, stringRedisTemplate.opsForList().range(poolKey(campaignId), 0, -1));
        assertEquals("5", stringRedisTemplate.opsForValue().get(stockKey(campaignId)));
    }

    @Test
    void 初始化后改配额被拒绝且编号池保持原样() throws Exception {
        long campaignId = flashCampaign(100);
        putAllocation(campaignId, 5).andExpect(status().isOk());

        putAllocation(campaignId, 6)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        assertEquals(5, countUnits(campaignId));
        assertEquals(List.of("0001", "0002", "0003", "0004", "0005"), numbersOf(campaignId));
        assertEquals("5", stringRedisTemplate.opsForValue().get(stockKey(campaignId)));
        assertEquals(Long.valueOf(5), stringRedisTemplate.opsForList().size(poolKey(campaignId)));
    }

    @Test
    void 配额为零被参数校验挡住() throws Exception {
        long campaignId = flashCampaign(100);

        putAllocation(campaignId, 0)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        assertEquals(0, countUnits(campaignId));
    }

    @Test
    void 超过四位编号上限被拒绝且不建池() throws Exception {
        long campaignId = flashCampaign(20000);

        putAllocation(campaignId, 10000)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        assertEquals(0, countUnits(campaignId));
        assertNull(stringRedisTemplate.opsForValue().get(stockKey(campaignId)));
        assertTrue(
                stringRedisTemplate.opsForList().size(poolKey(campaignId)) == null
                        || stringRedisTemplate.opsForList().size(poolKey(campaignId)) == 0);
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

    private int countUnits(long campaignId) {
        Integer count =
                jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM t_unit WHERE campaign_id = ?",
                        Integer.class,
                        campaignId);
        return count == null ? 0 : count;
    }

    private List<String> numbersOf(long campaignId) {
        return jdbcTemplate.queryForList(
                "SELECT collectible_number FROM t_unit WHERE campaign_id = ?"
                        + " ORDER BY collectible_number",
                String.class,
                campaignId);
    }

    private List<String> statusesOf(long campaignId) {
        return jdbcTemplate.queryForList(
                "SELECT DISTINCT status FROM t_unit WHERE campaign_id = ?",
                String.class,
                campaignId);
    }

    private List<Long> idsOf(long campaignId) {
        return jdbcTemplate.queryForList(
                "SELECT id FROM t_unit WHERE campaign_id = ? ORDER BY collectible_number",
                Long.class,
                campaignId);
    }

    private static String stockKey(long campaignId) {
        return "alloc:stock:" + campaignId;
    }

    private static String poolKey(long campaignId) {
        return "alloc:pool:" + campaignId;
    }

    @Test
    void 同一商品第二场抢购拒绝重复生成编号池() throws Exception {
        long productId = createProduct(100);
        long first = createCampaign("第一场", "FLASH", productId);
        putAllocation(first, 5).andExpect(status().isOk());

        long second = createCampaign("第二场", "FLASH", productId);
        putAllocation(second, 5)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        assertEquals(5, countUnits(first));
        assertEquals(0, countUnits(second));
    }

    private ResultActions putAllocation(long campaignId, int total) throws Exception {
        return mockMvc.perform(
                put("/admin/campaigns/" + campaignId + "/allocation")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("total", total))));
    }

    private long flashCampaign(int totalLimit) throws Exception {
        return createCampaign("编号池闪购", "FLASH", createProduct(totalLimit));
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
        body.put("description", "编号池测试用商品");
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
