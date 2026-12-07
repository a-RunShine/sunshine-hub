package com.sunshinefps.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.support.AbstractCatalogIT;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class CatalogSkuIT extends AbstractCatalogIT {

    @Test
    void 追加规格后商品详情与最低价更新() throws Exception {
        long category = createCategory("武器皮肤", "VIRTUAL", 1);
        long productId =
                idOf(
                        postJson(
                                        "/admin/products",
                                        productBody(
                                                "AWP | 二西莫夫", "VIRTUAL", category, List.of(), "涂装"))
                                .andExpect(status().isCreated()));

        postJson(
                        "/admin/products/" + productId + "/skus",
                        List.of(
                                Map.of("name", "默认", "price", 9900, "stock", 10, "attrs", Map.of()),
                                Map.of(
                                        "name",
                                        "黑色 L 码",
                                        "price",
                                        12900,
                                        "stock",
                                        5,
                                        "attrs",
                                        Map.of("颜色", "黑色"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("默认"))
                .andExpect(jsonPath("$[0].price").value(9900))
                .andExpect(jsonPath("$[0].stock").value(10))
                .andExpect(jsonPath("$[0].attrs").isMap())
                .andExpect(jsonPath("$[1].name").value("黑色 L 码"))
                .andExpect(jsonPath("$[1].attrs.颜色").value("黑色"));

        mockMvc.perform(get("/products/" + productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.skus.length()").value(2))
                .andExpect(jsonPath("$.skus[1].attrs.颜色").value("黑色"));

        mockMvc.perform(get("/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].minPrice").value(9900));
    }

    @Test
    void 规格缺少必填字段返回400() throws Exception {
        long category = createCategory("武器皮肤", "VIRTUAL", 1);
        long productId =
                idOf(
                        postJson(
                                        "/admin/products",
                                        productBody(
                                                "AWP | 二西莫夫", "VIRTUAL", category, List.of(), "涂装"))
                                .andExpect(status().isCreated()));

        postJson(
                        "/admin/products/" + productId + "/skus",
                        List.of(Map.of("name", "默认", "stock", 10)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 规格库存为负数返回400() throws Exception {
        long category = createCategory("武器皮肤", "VIRTUAL", 1);
        long productId =
                idOf(
                        postJson(
                                        "/admin/products",
                                        productBody(
                                                "AWP | 二西莫夫", "VIRTUAL", category, List.of(), "涂装"))
                                .andExpect(status().isCreated()));

        postJson(
                        "/admin/products/" + productId + "/skus",
                        List.of(Map.of("name", "默认", "price", 9900, "stock", -1)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 为不存在的商品追加规格返回404() throws Exception {
        postJson(
                        "/admin/products/999999/skus",
                        List.of(Map.of("name", "默认", "price", 9900, "stock", 10)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PRODUCT_NOT_FOUND"));
    }
}
