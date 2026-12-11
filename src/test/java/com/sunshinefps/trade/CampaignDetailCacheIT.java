package com.sunshinefps.trade;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.sunshinefps.support.AbstractSessionIT;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;

class CampaignDetailCacheIT extends AbstractSessionIT {

    @Autowired private StringRedisTemplate redis;

    @Test
    void 不同账号看到各自剩余额度且服务端时间每次现算() throws Exception {
        long productId = createProduct();
        long campaignId =
                createCampaign(campaignBody("隔离闪购", "FLASH", productId, hours(-1), null, null, 2));

        mockMvc.perform(get("/campaigns/" + campaignId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remainingCampaignLimit").value(nullValue()))
                .andExpect(jsonPath("$.reserved").value(nullValue()));

        String first = register();
        String second = register();

        getWithSession("/campaigns/" + campaignId, first)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remainingCampaignLimit").value(2))
                .andExpect(jsonPath("$.reserved").value(false));
        getWithSession("/campaigns/" + campaignId, second)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remainingCampaignLimit").value(2))
                .andExpect(jsonPath("$.reserved").value(false));

        String before = serverTime(campaignId, first);
        String after = pollServerTime(campaignId, first, before);
        assertThat(after).isNotEqualTo(before);

        String raw = redis.opsForValue().get("campaign:detail:" + campaignId);
        assertThat(raw).isNotNull();
        JsonNode data = objectMapper.readTree(raw).get("data");
        assertThat(data.get("campaignLimit").asInt()).isEqualTo(2);
        assertThat(data.get("allocation").get("total").asInt()).isZero();
        assertThat(data.has("status")).isFalse();
        assertThat(data.has("serverTime")).isFalse();
        assertThat(data.has("remainingCampaignLimit")).isFalse();
        assertThat(data.has("cooldownUntil")).isFalse();
        assertThat(data.has("reserved")).isFalse();

        getWithSession("/campaigns/" + campaignId, first)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remainingCampaignLimit").value(2))
                .andExpect(jsonPath("$.reserved").value(false));
    }

    private String serverTime(long campaignId, String session) throws Exception {
        String body =
                getWithSession("/campaigns/" + campaignId, session)
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return objectMapper.readTree(body).get("serverTime").asText();
    }

    private String pollServerTime(long campaignId, String session, String before) throws Exception {
        long deadline = System.nanoTime() + Duration.ofSeconds(5).toNanos();
        while (true) {
            String current = serverTime(campaignId, session);
            if (!current.equals(before)) {
                return current;
            }
            if (System.nanoTime() > deadline) {
                throw new AssertionError("服务端时间多次请求始终不变：" + before);
            }
            Thread.sleep(20);
        }
    }

    private String register() throws Exception {
        String username = "cache_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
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
                                                        "缓存虚拟" + suffix,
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
        body.put("name", "缓存商品" + suffix);
        body.put("kind", "VIRTUAL");
        body.put("categoryId", categoryId);
        body.put("subjectIds", List.of());
        body.put("description", "场次缓存测试用商品");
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
