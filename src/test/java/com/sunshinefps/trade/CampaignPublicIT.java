package com.sunshinefps.trade;

import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.sunshinefps.support.AbstractSessionIT;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CampaignPublicIT extends AbstractSessionIT {

    @Test
    void 未开售场次状态为待开售且含服务端时间() throws Exception {
        long productId = createProduct();
        long campaignId =
                createCampaign(
                        campaignBody("待开售闪购", "FLASH", productId, hours(1), null, null, null));

        mockMvc.perform(get("/campaigns/" + campaignId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UPCOMING"))
                .andExpect(jsonPath("$.serverTime").exists())
                .andExpect(jsonPath("$.allocation.available").value(0))
                .andExpect(jsonPath("$.campaignLimit").value(1))
                .andExpect(jsonPath("$.remainingCampaignLimit").value(nullValue()))
                .andExpect(jsonPath("$.cooldownUntil").value(nullValue()))
                .andExpect(jsonPath("$.reserved").value(nullValue()));
    }

    @Test
    void 进行中与已结束状态只由时间决定() throws Exception {
        long productId = createProduct();
        long ongoingId =
                createCampaign(
                        campaignBody("进行中场", "NORMAL", productId, hours(-1), hours(1), null, null));
        long ongoingNoEndId =
                createCampaign(
                        campaignBody("无结束时间场", "NORMAL", productId, hours(-1), null, null, null));
        long endedId =
                createCampaign(
                        campaignBody(
                                "已结束场", "NORMAL", productId, hours(-2), hours(-1), null, null));

        mockMvc.perform(get("/campaigns/" + ongoingId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ONGOING"))
                .andExpect(jsonPath("$.serverTime").exists());

        mockMvc.perform(get("/campaigns/" + ongoingNoEndId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ONGOING"));

        mockMvc.perform(get("/campaigns/" + endedId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ENDED"));
    }

    @Test
    void 不存在的场次返回404() throws Exception {
        mockMvc.perform(get("/campaigns/999999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CAMPAIGN_NOT_FOUND"));
    }

    @Test
    void 购买人字段匿名与登录口径不同() throws Exception {
        long productId = createProduct();
        long flashId =
                createCampaign(campaignBody("口径闪购", "FLASH", productId, hours(1), null, null, 2));
        long normalId =
                createCampaign(
                        campaignBody("口径普通场", "NORMAL", productId, hours(1), null, null, null));

        mockMvc.perform(get("/campaigns/" + flashId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remainingCampaignLimit").value(nullValue()))
                .andExpect(jsonPath("$.reserved").value(nullValue()));

        mockMvc.perform(get("/campaigns/" + normalId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reserved").value(nullValue()));

        String session = register();

        getWithSession("/campaigns/" + flashId, session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remainingCampaignLimit").value(2))
                .andExpect(jsonPath("$.cooldownUntil").value(nullValue()))
                .andExpect(jsonPath("$.reserved").value(false));

        getWithSession("/campaigns/" + normalId, session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.discountPrice").value(nullValue()))
                .andExpect(jsonPath("$.reserved").value(false));
    }

    @Test
    void 折扣场详情返回折扣价且无配额结构() throws Exception {
        long productId = createProduct();
        long campaignId =
                createCampaign(
                        campaignBody("折扣详情", "DISCOUNT", productId, hours(1), null, 2999L, null));

        mockMvc.perform(get("/campaigns/" + campaignId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("DISCOUNT"))
                .andExpect(jsonPath("$.discountPrice").value(2999))
                .andExpect(jsonPath("$.allocation").doesNotExist());
    }

    @Test
    void 即将开售只含未开售场次且按开售时间升序() throws Exception {
        String prefix = "排序" + UUID.randomUUID().toString().replace("-", "").substring(0, 6);
        long productId = createProduct();
        createCampaign(
                campaignBody(prefix + "进行中", "NORMAL", productId, hours(-1), null, null, null));
        createCampaign(
                campaignBody(
                        prefix + "已结束", "NORMAL", productId, hours(-2), hours(-1), null, null));
        createCampaign(campaignBody(prefix + "晚场", "FLASH", productId, hours(3), null, null, null));
        createCampaign(campaignBody(prefix + "早场", "FLASH", productId, hours(1), null, null, null));
        createCampaign(campaignBody(prefix + "中场", "FLASH", productId, hours(2), null, null, null));

        String payload =
                mockMvc.perform(get("/campaigns/upcoming"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.serverTime").exists())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        List<String> names = namesWithPrefix(objectMapper.readTree(payload).get("items"), prefix);

        assertEquals(3, names.size());
        assertTrue(names.get(0).startsWith(prefix + "早场"));
        assertTrue(names.get(1).startsWith(prefix + "中场"));
        assertTrue(names.get(2).startsWith(prefix + "晚场"));

        JsonNode items = objectMapper.readTree(payload).get("items");
        for (JsonNode item : items) {
            if (item.get("name").asText().startsWith(prefix)) {
                assertEquals(productId, item.get("productId").asLong());
            }
        }
    }

    private List<String> namesWithPrefix(JsonNode items, String prefix) {
        List<String> names = new ArrayList<>();
        for (JsonNode item : items) {
            String name = item.get("name").asText();
            if (name.startsWith(prefix)) {
                names.add(name);
            }
        }
        return names;
    }

    private String register() throws Exception {
        String username = "buyer_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        return sessionOf(
                postJson("/auth/register", Map.of("username", username, "password", "s3cretPwd"))
                        .andExpect(status().isCreated()));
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
        body.put("description", "场次测试用商品");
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
            OffsetDateTime endAt,
            Long discountPrice,
            Integer campaignLimit) {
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
        if (discountPrice != null) {
            body.put("discountPrice", discountPrice);
        }
        if (campaignLimit != null) {
            body.put("campaignLimit", campaignLimit);
        }
        return body;
    }

    private static OffsetDateTime hours(int delta) {
        return OffsetDateTime.now().withNano(0).plusHours(delta);
    }
}
