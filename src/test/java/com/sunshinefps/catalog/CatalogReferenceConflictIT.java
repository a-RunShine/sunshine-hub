package com.sunshinefps.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.support.AbstractCatalogIT;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class CatalogReferenceConflictIT extends AbstractCatalogIT {

    @Test
    void 删除仍被商品引用的分类返回409() throws Exception {
        long category = createCategory("武器皮肤", "VIRTUAL", 1);
        createProduct(category, List.of());

        mockMvc.perform(delete("/admin/categories/" + category))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CATEGORY_IN_USE"));
    }

    @Test
    void 修改仍被商品引用的分类形态返回409_同形态更新允许() throws Exception {
        long category = createCategory("武器皮肤", "VIRTUAL", 1);
        createProduct(category, List.of());

        putJson(
                        "/admin/categories/" + category,
                        Map.of("name", "近战武器", "kind", "VIRTUAL", "sortOrder", 2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("近战武器"));

        putJson(
                        "/admin/categories/" + category,
                        Map.of("name", "近战武器", "kind", "PHYSICAL", "sortOrder", 2))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CATEGORY_IN_USE"));
    }

    @Test
    void 删除仍被商品引用的主体返回409_更新允许() throws Exception {
        long category = createCategory("武器皮肤", "VIRTUAL", 1);
        long subject = createSubject("AWP", "FIREARM", 1);
        createProduct(category, List.of(subject));

        putJson(
                        "/admin/subjects/" + subject,
                        Map.of("name", "AWP | 二西莫夫", "kind", "FIREARM", "sortOrder", 2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("AWP | 二西莫夫"));

        mockMvc.perform(delete("/admin/subjects/" + subject))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SUBJECT_IN_USE"));
    }

    private void createProduct(long category, List<Long> subjectIds) throws Exception {
        postJson(
                        "/admin/products",
                        productBody("AWP | 二西莫夫", "VIRTUAL", category, subjectIds, "涂装"))
                .andExpect(status().isCreated());
    }
}
