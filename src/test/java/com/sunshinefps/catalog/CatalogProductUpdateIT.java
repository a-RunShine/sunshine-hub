package com.sunshinefps.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.support.AbstractCatalogIT;
import java.util.List;
import org.junit.jupiter.api.Test;

class CatalogProductUpdateIT extends AbstractCatalogIT {

    @Test
    void 更新商品整体替换名称分类与主体归属() throws Exception {
        long weapons = createCategory("武器皮肤", "VIRTUAL", 1);
        long characters = createCategory("角色皮肤", "VIRTUAL", 2);
        long awp = createSubject("AWP", "FIREARM", 1);
        long pilot = createSubject("铁驭", "CHARACTER", 2);
        long productId =
                idOf(
                        postJson(
                                        "/admin/products",
                                        productBody("旧名字", "VIRTUAL", weapons, List.of(awp), "旧描述"))
                                .andExpect(status().isCreated()));

        putJson(
                        "/admin/products/" + productId,
                        productBody(
                                "新名字", "VIRTUAL", characters, List.of(pilot, awp, pilot), "新描述"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value((int) productId))
                .andExpect(jsonPath("$.name").value("新名字"))
                .andExpect(jsonPath("$.categoryId").value((int) characters))
                .andExpect(jsonPath("$.description").value("新描述"))
                .andExpect(jsonPath("$.subjectIds.length()").value(2))
                .andExpect(jsonPath("$.subjectIds[0]").value((int) awp))
                .andExpect(jsonPath("$.subjectIds[1]").value((int) pilot));

        mockMvc.perform(get("/products/" + productId))
                .andExpect(jsonPath("$.name").value("新名字"))
                .andExpect(jsonPath("$.subjectIds.length()").value(2));
    }

    @Test
    void 更新商品时形态与分类不一致返回400() throws Exception {
        long weapons = createCategory("武器皮肤", "VIRTUAL", 1);
        long figures = createCategory("手办", "PHYSICAL", 2);
        long productId =
                idOf(
                        postJson(
                                        "/admin/products",
                                        productBody(
                                                "AWP | 二西莫夫", "VIRTUAL", weapons, List.of(), "涂装"))
                                .andExpect(status().isCreated()));

        putJson(
                        "/admin/products/" + productId,
                        productBody("AWP | 二西莫夫", "VIRTUAL", figures, List.of(), "涂装"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CATEGORY_KIND_MISMATCH"));
    }

    @Test
    void 更新不存在的商品返回404() throws Exception {
        long weapons = createCategory("武器皮肤", "VIRTUAL", 1);

        putJson("/admin/products/999999", productBody("不存在", "VIRTUAL", weapons, List.of(), "不存在"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PRODUCT_NOT_FOUND"));
    }

    @Test
    void 更新商品引用不存在的主体返回404() throws Exception {
        long weapons = createCategory("武器皮肤", "VIRTUAL", 1);
        long productId =
                idOf(
                        postJson(
                                        "/admin/products",
                                        productBody(
                                                "AWP | 二西莫夫", "VIRTUAL", weapons, List.of(), "涂装"))
                                .andExpect(status().isCreated()));

        putJson(
                        "/admin/products/" + productId,
                        productBody("AWP | 二西莫夫", "VIRTUAL", weapons, List.of(999999L), "涂装"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SUBJECT_NOT_FOUND"));
    }
}
