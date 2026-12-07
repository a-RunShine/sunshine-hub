package com.sunshinefps.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.support.AbstractCatalogIT;
import java.util.Map;
import org.junit.jupiter.api.Test;

class CatalogAdminSubjectIT extends AbstractCatalogIT {

    @Test
    void 创建的游戏主体按排序值升序出现在公开列表并支持类别筛选() throws Exception {
        postJson("/admin/subjects", Map.of("name", "AWP", "kind", "FIREARM", "sortOrder", 2))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.kind").value("FIREARM"));

        postJson("/admin/subjects", Map.of("name", "暗夜爪刀", "kind", "MELEE", "sortOrder", 1))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/subjects"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("暗夜爪刀"))
                .andExpect(jsonPath("$[1].name").value("AWP"));

        mockMvc.perform(get("/subjects").param("kind", "FIREARM"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("AWP"));
    }

    @Test
    void 更新游戏主体的名称类别与排序值() throws Exception {
        long id =
                idOf(
                        postJson(
                                        "/admin/subjects",
                                        Map.of("name", "AWP", "kind", "FIREARM", "sortOrder", 2))
                                .andExpect(status().isCreated()));

        putJson("/admin/subjects/" + id, Map.of("name", "铁驭", "kind", "CHARACTER", "sortOrder", 5))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.name").value("铁驭"))
                .andExpect(jsonPath("$.kind").value("CHARACTER"))
                .andExpect(jsonPath("$.sortOrder").value(5));
    }

    @Test
    void 删除未被引用的游戏主体() throws Exception {
        long id =
                idOf(
                        postJson(
                                        "/admin/subjects",
                                        Map.of("name", "AWP", "kind", "FIREARM", "sortOrder", 1))
                                .andExpect(status().isCreated()));

        mockMvc.perform(delete("/admin/subjects/" + id)).andExpect(status().isNoContent());

        mockMvc.perform(get("/subjects"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void 更新或删除不存在的游戏主体返回404() throws Exception {
        putJson("/admin/subjects/999999", Map.of("name", "不存在", "kind", "FIREARM", "sortOrder", 1))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SUBJECT_NOT_FOUND"));

        mockMvc.perform(delete("/admin/subjects/999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SUBJECT_NOT_FOUND"));
    }
}
