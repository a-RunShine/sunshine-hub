package com.sunshinefps.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.support.AbstractCatalogIT;
import org.junit.jupiter.api.Test;

class CatalogCategoriesIT extends AbstractCatalogIT {

    @Test
    void 初始分类按ADR顺序返回并支持形态筛选() throws Exception {
        mockMvc.perform(get("/categories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(5))
                .andExpect(jsonPath("$[0].name").value("武器皮肤"))
                .andExpect(jsonPath("$[0].kind").value("VIRTUAL"))
                .andExpect(jsonPath("$[0].sortOrder").value(1))
                .andExpect(jsonPath("$[1].name").value("角色皮肤"))
                .andExpect(jsonPath("$[1].kind").value("VIRTUAL"))
                .andExpect(jsonPath("$[1].sortOrder").value(2))
                .andExpect(jsonPath("$[2].name").value("徽章"))
                .andExpect(jsonPath("$[2].kind").value("PHYSICAL"))
                .andExpect(jsonPath("$[2].sortOrder").value(3))
                .andExpect(jsonPath("$[3].name").value("手办"))
                .andExpect(jsonPath("$[3].kind").value("PHYSICAL"))
                .andExpect(jsonPath("$[3].sortOrder").value(4))
                .andExpect(jsonPath("$[4].name").value("服饰"))
                .andExpect(jsonPath("$[4].kind").value("PHYSICAL"))
                .andExpect(jsonPath("$[4].sortOrder").value(5));

        mockMvc.perform(get("/categories").param("kind", "VIRTUAL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("武器皮肤"))
                .andExpect(jsonPath("$[1].name").value("角色皮肤"));

        mockMvc.perform(get("/categories").param("kind", "PHYSICAL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].name").value("徽章"))
                .andExpect(jsonPath("$[1].name").value("手办"))
                .andExpect(jsonPath("$[2].name").value("服饰"));
    }
}
