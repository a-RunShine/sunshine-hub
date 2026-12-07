package com.sunshinefps.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.support.AbstractCatalogIT;
import java.util.Map;
import org.junit.jupiter.api.Test;

class CatalogAdminCategoryIT extends AbstractCatalogIT {

    @Test
    void 创建的分类按排序值升序出现在公开列表并支持形态筛选() throws Exception {
        postJson("/admin/categories", Map.of("name", "测试虚拟分类", "kind", "VIRTUAL", "sortOrder", 100))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.kind").value("VIRTUAL"));

        postJson(
                        "/admin/categories",
                        Map.of("name", "测试实体分类", "kind", "PHYSICAL", "sortOrder", 101))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/categories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(7))
                .andExpect(jsonPath("$[5].name").value("测试虚拟分类"))
                .andExpect(jsonPath("$[6].name").value("测试实体分类"));

        mockMvc.perform(get("/categories").param("kind", "VIRTUAL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[2].name").value("测试虚拟分类"));
    }

    @Test
    void 更新分类的名称形态与排序值() throws Exception {
        long id =
                idOf(
                        postJson(
                                        "/admin/categories",
                                        Map.of("name", "测试分类", "kind", "VIRTUAL", "sortOrder", 100))
                                .andExpect(status().isCreated()));

        putJson(
                        "/admin/categories/" + id,
                        Map.of("name", "近战武器", "kind", "PHYSICAL", "sortOrder", 101))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.name").value("近战武器"))
                .andExpect(jsonPath("$.kind").value("PHYSICAL"))
                .andExpect(jsonPath("$.sortOrder").value(101));
    }

    @Test
    void 删除未被引用的分类() throws Exception {
        long id =
                idOf(
                        postJson(
                                        "/admin/categories",
                                        Map.of(
                                                "name",
                                                "测试分类",
                                                "kind",
                                                "PHYSICAL",
                                                "sortOrder",
                                                100))
                                .andExpect(status().isCreated()));

        mockMvc.perform(delete("/admin/categories/" + id)).andExpect(status().isNoContent());

        mockMvc.perform(get("/categories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(5));
    }

    @Test
    void 更新或删除不存在的分类返回404() throws Exception {
        putJson(
                        "/admin/categories/999999",
                        Map.of("name", "不存在", "kind", "VIRTUAL", "sortOrder", 1))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CATEGORY_NOT_FOUND"));

        mockMvc.perform(delete("/admin/categories/999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CATEGORY_NOT_FOUND"));
    }
}
