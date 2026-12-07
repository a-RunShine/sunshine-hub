package com.sunshinefps.catalog;

import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sunshinefps.support.AbstractCatalogIT;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class CatalogProductSearchIT extends AbstractCatalogIT {

    private long weapons;

    private long badges;

    private long awp;

    private long pilot;

    private long akRedline;

    private long awpAsiimov;

    private long pilotFigure;

    private long teamJersey;

    @BeforeEach
    void seed() throws Exception {
        weapons = createCategory("武器皮肤", "VIRTUAL", 1);
        badges = createCategory("徽章", "PHYSICAL", 2);
        awp = createSubject("AWP", "FIREARM", 1);
        pilot = createSubject("铁驭", "CHARACTER", 2);

        akRedline = createProduct("AK-47 | 红线", "VIRTUAL", weapons, List.of(awp), "红色涂装", null);
        awpAsiimov =
                createProduct(
                        "AWP | 二西莫夫", "VIRTUAL", weapons, List.of(awp, pilot), "Premium 涂装", 100);
        pilotFigure = createProduct("铁驭手办", "PHYSICAL", badges, List.of(pilot), "实体手办", null);
        teamJersey = createProduct("通用队服", "PHYSICAL", badges, List.of(), "无主体", null);
    }

    @Test
    void 多条件按AND组合筛选() throws Exception {
        mockMvc.perform(get("/products").param("kind", "VIRTUAL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id", contains((int) akRedline, (int) awpAsiimov)));

        mockMvc.perform(get("/products").param("categoryId", String.valueOf(weapons)))
                .andExpect(jsonPath("$.items[*].id", contains((int) akRedline, (int) awpAsiimov)));

        mockMvc.perform(get("/products").param("subjectId", String.valueOf(awp)))
                .andExpect(jsonPath("$.items[*].id", contains((int) akRedline, (int) awpAsiimov)));

        mockMvc.perform(get("/products").param("subjectId", String.valueOf(pilot)))
                .andExpect(
                        jsonPath("$.items[*].id", contains((int) awpAsiimov, (int) pilotFigure)));

        mockMvc.perform(get("/products").param("limited", "true"))
                .andExpect(jsonPath("$.items[*].id", contains((int) awpAsiimov)));

        mockMvc.perform(get("/products").param("limited", "false"))
                .andExpect(
                        jsonPath(
                                "$.items[*].id",
                                contains((int) akRedline, (int) pilotFigure, (int) teamJersey)));

        mockMvc.perform(
                        get("/products")
                                .param("kind", "PHYSICAL")
                                .param("subjectId", String.valueOf(pilot))
                                .param("keyword", "铁驭"))
                .andExpect(jsonPath("$.items[*].id", contains((int) pilotFigure)));

        mockMvc.perform(
                        get("/products")
                                .param("kind", "VIRTUAL")
                                .param("subjectId", String.valueOf(awp))
                                .param("limited", "false"))
                .andExpect(jsonPath("$.items[*].id", contains((int) akRedline)));
    }

    @Test
    void 关键词去空格后大小写不敏感匹配名称或描述() throws Exception {
        mockMvc.perform(get("/products").param("keyword", "  ak-47  "))
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[*].id", contains((int) akRedline)));

        mockMvc.perform(get("/products").param("keyword", "  PREMIUM  "))
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[*].id", contains((int) awpAsiimov)));

        mockMvc.perform(get("/products").param("keyword", "武器"))
                .andExpect(jsonPath("$.total").value(0));

        mockMvc.perform(get("/products").param("keyword", "   "))
                .andExpect(jsonPath("$.total").value(4));
    }

    @Test
    void 分页返回当前页与总数() throws Exception {
        mockMvc.perform(get("/products").param("page", "1").param("size", "2"))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.size").value(2))
                .andExpect(jsonPath("$.total").value(4))
                .andExpect(jsonPath("$.items[*].id", contains((int) akRedline, (int) awpAsiimov)));

        mockMvc.perform(get("/products").param("page", "2").param("size", "2"))
                .andExpect(jsonPath("$.total").value(4))
                .andExpect(
                        jsonPath("$.items[*].id", contains((int) pilotFigure, (int) teamJersey)));

        mockMvc.perform(get("/products").param("page", "3").param("size", "2"))
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void 分页参数与枚举值非法返回400() throws Exception {
        mockMvc.perform(get("/products").param("page", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        mockMvc.perform(get("/products").param("size", "51"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        mockMvc.perform(get("/products").param("kind", "NOT_A_KIND"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        mockMvc.perform(get("/products").param("page", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    private long createProduct(
            String name,
            String kind,
            long categoryId,
            List<Long> subjectIds,
            String description,
            Integer totalLimit)
            throws Exception {
        Map<String, Object> body = productBody(name, kind, categoryId, subjectIds, description);
        if (totalLimit != null) {
            body.put("totalLimit", totalLimit);
        }
        return idOf(postJson("/admin/products", body).andExpect(status().isCreated()));
    }
}
