package com.sunshinefps.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.support.AbstractCatalogIT;
import java.util.List;
import org.junit.jupiter.api.Test;

class CatalogProductWriteIT extends AbstractCatalogIT {

    @Test
    void 创建商品保存多个主体并按id升序去重() throws Exception {
        long categoryId = createCategory("武器皮肤", "VIRTUAL", 1);
        long awp = createSubject("AWP", "FIREARM", 1);
        long pilot = createSubject("铁驭", "CHARACTER", 2);

        long productId =
                idOf(
                        postJson(
                                        "/admin/products",
                                        productBody(
                                                "AWP | 二西莫夫",
                                                "VIRTUAL",
                                                categoryId,
                                                List.of(pilot, awp, pilot),
                                                "AWP 涂装"))
                                .andExpect(status().isCreated())
                                .andExpect(jsonPath("$.kind").value("VIRTUAL"))
                                .andExpect(jsonPath("$.categoryId").value(categoryId))
                                .andExpect(jsonPath("$.subjectIds.length()").value(2))
                                .andExpect(jsonPath("$.subjectIds[0]").value((int) awp))
                                .andExpect(jsonPath("$.subjectIds[1]").value((int) pilot))
                                .andExpect(jsonPath("$.limited").value(false))
                                .andExpect(jsonPath("$.skus.length()").value(0)));

        mockMvc.perform(get("/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value((int) productId))
                .andExpect(jsonPath("$.items[0].minPrice").value(0))
                .andExpect(jsonPath("$.items[0].subjectIds.length()").value(2));

        mockMvc.perform(get("/products/" + productId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("AWP | 二西莫夫"))
                .andExpect(jsonPath("$.description").value("AWP 涂装"))
                .andExpect(jsonPath("$.subjectIds.length()").value(2));
    }

    @Test
    void 商品形态与分类形态不一致返回400() throws Exception {
        long physicalCategory = createCategory("手办", "PHYSICAL", 1);

        postJson(
                        "/admin/products",
                        productBody("实体手办", "VIRTUAL", physicalCategory, List.of(), "手办"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CATEGORY_KIND_MISMATCH"));
    }

    @Test
    void 商品引用的主体不存在返回404() throws Exception {
        long categoryId = createCategory("武器皮肤", "VIRTUAL", 1);

        postJson(
                        "/admin/products",
                        productBody(
                                "AWP | 二西莫夫", "VIRTUAL", categoryId, List.of(999999L), "AWP 涂装"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SUBJECT_NOT_FOUND"));
    }

    @Test
    void 商品引用的分类不存在返回404() throws Exception {
        postJson("/admin/products", productBody("野生物品", "VIRTUAL", 999999, List.of(), "不存在"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CATEGORY_NOT_FOUND"));
    }

    @Test
    void 商品详情不存在返回404() throws Exception {
        mockMvc.perform(get("/products/999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PRODUCT_NOT_FOUND"));
    }
}
