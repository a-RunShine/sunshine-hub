package com.sunshinefps.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.support.AbstractCatalogIT;
import org.junit.jupiter.api.Test;

class CatalogCategoriesIT extends AbstractCatalogIT {

    @Test
    void 空库时分类列表返回空数组() throws Exception {
        mockMvc.perform(get("/categories"))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));
    }
}
