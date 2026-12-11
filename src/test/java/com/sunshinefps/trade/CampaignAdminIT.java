package com.sunshinefps.trade;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.support.AbstractSessionIT;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CampaignAdminIT extends AbstractSessionIT {

    @Test
    void 闪购场默认每人限购一件且配额全零() throws Exception {
        long productId = createProduct();

        postJson(
                        "/admin/campaigns",
                        campaignBody("闪购默认限额", "FLASH", productId, hours(1), null, null, null))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("FLASH"))
                .andExpect(jsonPath("$.productId").value(productId))
                .andExpect(jsonPath("$.status").value("UPCOMING"))
                .andExpect(jsonPath("$.serverTime").exists())
                .andExpect(jsonPath("$.campaignLimit").value(1))
                .andExpect(jsonPath("$.allocation.total").value(0))
                .andExpect(jsonPath("$.allocation.available").value(0))
                .andExpect(jsonPath("$.allocation.occupied").value(0))
                .andExpect(jsonPath("$.allocation.pendingRepool").value(0))
                .andExpect(jsonPath("$.allocation.sold").value(0))
                .andExpect(jsonPath("$.remainingCampaignLimit").value(nullValue()))
                .andExpect(jsonPath("$.cooldownUntil").value(nullValue()))
                .andExpect(jsonPath("$.reserved").value(nullValue()));
    }

    @Test
    void 闪购场显式限购两件创建成功() throws Exception {
        long productId = createProduct();

        postJson(
                        "/admin/campaigns",
                        campaignBody("闪购限额两件", "FLASH", productId, hours(1), null, null, 2))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("FLASH"))
                .andExpect(jsonPath("$.campaignLimit").value(2))
                .andExpect(jsonPath("$.allocation.total").value(0));
    }

    @Test
    void 普通场忽略限额与折扣价且无配额结构() throws Exception {
        long productId = createProduct();

        postJson(
                        "/admin/campaigns",
                        campaignBody("普通售卖", "NORMAL", productId, hours(1), null, 999L, 5))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("NORMAL"))
                .andExpect(jsonPath("$.discountPrice").value(nullValue()))
                .andExpect(jsonPath("$.allocation").doesNotExist())
                .andExpect(jsonPath("$.reserved").value(nullValue()));
    }

    @Test
    void 折扣场返回折扣价() throws Exception {
        long productId = createProduct();

        postJson(
                        "/admin/campaigns",
                        campaignBody("限时折扣", "DISCOUNT", productId, hours(1), null, 1999L, null))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("DISCOUNT"))
                .andExpect(jsonPath("$.discountPrice").value(1999))
                .andExpect(jsonPath("$.allocation").doesNotExist());
    }

    @Test
    void 商品不存在返回400() throws Exception {
        postJson(
                        "/admin/campaigns",
                        campaignBody("幽灵商品场", "FLASH", 999999999L, hours(1), null, null, null))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 结束时间不晚于开始时间返回400() throws Exception {
        long productId = createProduct();

        postJson(
                        "/admin/campaigns",
                        campaignBody("时间倒挂", "FLASH", productId, hours(2), hours(1), null, null))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        postJson(
                        "/admin/campaigns",
                        campaignBody("时间相等", "FLASH", productId, hours(2), hours(2), null, null))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 折扣场缺折扣价或折扣价非正返回400() throws Exception {
        long productId = createProduct();

        postJson(
                        "/admin/campaigns",
                        campaignBody("缺折扣价", "DISCOUNT", productId, hours(1), null, null, null))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        postJson(
                        "/admin/campaigns",
                        campaignBody("折扣价为零", "DISCOUNT", productId, hours(1), null, 0L, null))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        postJson(
                        "/admin/campaigns",
                        campaignBody("折扣价为负", "DISCOUNT", productId, hours(1), null, -100L, null))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 闪购场限额非法返回400() throws Exception {
        long productId = createProduct();

        postJson(
                        "/admin/campaigns",
                        campaignBody("限额为零", "FLASH", productId, hours(1), null, null, 0))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        postJson(
                        "/admin/campaigns",
                        campaignBody("限额为负", "FLASH", productId, hours(1), null, null, -1))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 名称与时间格式非法返回400() throws Exception {
        long productId = createProduct();

        Map<String, Object> blankName =
                campaignBody("占位", "FLASH", productId, hours(1), null, null, null);
        blankName.put("name", "   ");
        postJson("/admin/campaigns", blankName)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        Map<String, Object> longName =
                campaignBody("x".repeat(101), "FLASH", productId, hours(1), null, null, null);
        postJson("/admin/campaigns", longName)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        Map<String, Object> missingStart =
                campaignBody("缺开始时间", "FLASH", productId, null, null, null, null);
        postJson("/admin/campaigns", missingStart)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        Map<String, Object> unknownType =
                campaignBody("未知类型", "FLASH", productId, hours(1), null, null, null);
        unknownType.put("type", "UNKNOWN");
        postJson("/admin/campaigns", unknownType)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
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
