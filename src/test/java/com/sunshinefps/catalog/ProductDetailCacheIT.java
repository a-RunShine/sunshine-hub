package com.sunshinefps.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.catalog.internal.persistence.ProductEntity;
import com.sunshinefps.catalog.internal.persistence.ProductMapper;
import com.sunshinefps.support.AbstractSessionIT;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

class ProductDetailCacheIT extends AbstractSessionIT {

    @Autowired private StringRedisTemplate redis;

    @Autowired private ProductMapper productMapper;

    @DynamicPropertySource
    static void cacheTtl(DynamicPropertyRegistry registry) {
        registry.add("sunshine.cache.product-detail-logical-ttl", () -> "1s");
    }

    @Test
    void 缓存命中后绕库改库仍返回旧值直到管理端更新() throws Exception {
        long categoryId = createCategory();
        long productId = createProduct(categoryId, "旧名字");

        mockMvc.perform(get("/products/" + productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("旧名字"));
        assertThat(redis.opsForValue().get("product:detail:" + productId))
                .isNotNull()
                .isNotEqualTo("__NULL__");

        ProductEntity entity = productMapper.selectById(productId);
        entity.setName("库里新名");
        productMapper.updateById(entity);

        mockMvc.perform(get("/products/" + productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("旧名字"));

        putProduct(categoryId, productId, "管理端新名").andExpect(status().isOk());

        mockMvc.perform(get("/products/" + productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("管理端新名"));
    }

    @Test
    void 逻辑过期返回旧值并异步重建() throws Exception {
        long categoryId = createCategory();
        long productId = createProduct(categoryId, "过期前");

        mockMvc.perform(get("/products/" + productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("过期前"));

        ProductEntity entity = productMapper.selectById(productId);
        entity.setName("过期后");
        productMapper.updateById(entity);

        Thread.sleep(1300);

        mockMvc.perform(get("/products/" + productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("过期前"));

        pollName(productId, "过期后");
    }

    @Test
    void 空值标记连续两次404且写60秒标记() throws Exception {
        mockMvc.perform(get("/products/987654321"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PRODUCT_NOT_FOUND"));
        mockMvc.perform(get("/products/987654321"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PRODUCT_NOT_FOUND"));

        assertThat(redis.opsForValue().get("product:detail:987654321")).isEqualTo("__NULL__");
        Long ttl = redis.getExpire("product:detail:987654321", TimeUnit.SECONDS);
        assertThat(ttl).isPositive().isLessThanOrEqualTo(60);
    }

    private void pollName(long productId, String expected) throws Exception {
        long deadline = System.nanoTime() + Duration.ofSeconds(15).toNanos();
        while (true) {
            String body =
                    mockMvc.perform(get("/products/" + productId))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            if (expected.equals(objectMapper.readTree(body).get("name").asText())) {
                return;
            }
            if (System.nanoTime() > deadline) {
                throw new AssertionError("轮询 15 秒仍未重建出新值：" + expected);
            }
            Thread.sleep(200);
        }
    }

    private long createCategory() throws Exception {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String body =
                postJson(
                                "/admin/categories",
                                Map.of("name", "缓存分类" + suffix, "kind", "VIRTUAL", "sortOrder", 1))
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return objectMapper.readTree(body).get("id").asLong();
    }

    private long createProduct(long categoryId, String name) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("name", name);
        body.put("kind", "VIRTUAL");
        body.put("categoryId", categoryId);
        body.put("subjectIds", List.of());
        body.put("description", "缓存测试用商品");
        body.put("coverUrl", "https://example.com/cover.png");
        String payload =
                postJson("/admin/products", body)
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return objectMapper.readTree(payload).get("id").asLong();
    }

    private org.springframework.test.web.servlet.ResultActions putProduct(
            long categoryId, long productId, String name) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("name", name);
        body.put("kind", "VIRTUAL");
        body.put("categoryId", categoryId);
        body.put("subjectIds", List.of());
        body.put("description", "缓存测试用商品");
        body.put("coverUrl", "https://example.com/cover.png");
        return mockMvc.perform(
                put("/admin/products/" + productId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)));
    }
}
