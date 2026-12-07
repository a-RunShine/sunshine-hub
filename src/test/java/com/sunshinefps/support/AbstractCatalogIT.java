package com.sunshinefps.support;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = "spring.session.store-type=none")
@AutoConfigureMockMvc
@Import(MySqlTestConfig.class)
@Transactional
public abstract class AbstractCatalogIT {

    @Autowired protected MockMvc mockMvc;

    @Autowired protected ObjectMapper objectMapper;

    protected ResultActions postJson(String path, Object body) throws Exception {
        return mockMvc.perform(
                MockMvcRequestBuilders.post(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)));
    }

    protected ResultActions putJson(String path, Object body) throws Exception {
        return mockMvc.perform(
                MockMvcRequestBuilders.put(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)));
    }

    protected long idOf(ResultActions actions) throws Exception {
        return objectMapper
                .readTree(actions.andReturn().getResponse().getContentAsString())
                .get("id")
                .asLong();
    }

    protected long createCategory(String name, String kind, int sortOrder) throws Exception {
        return idOf(
                postJson(
                                "/admin/categories",
                                Map.of("name", name, "kind", kind, "sortOrder", sortOrder))
                        .andExpect(status().isCreated()));
    }

    protected long createSubject(String name, String kind, int sortOrder) throws Exception {
        return idOf(
                postJson(
                                "/admin/subjects",
                                Map.of("name", name, "kind", kind, "sortOrder", sortOrder))
                        .andExpect(status().isCreated()));
    }

    protected Map<String, Object> productBody(
            String name, String kind, long categoryId, List<Long> subjectIds, String description) {
        Map<String, Object> body = new HashMap<>();
        body.put("name", name);
        body.put("kind", kind);
        body.put("categoryId", categoryId);
        body.put("subjectIds", subjectIds);
        body.put("description", description);
        body.put("coverUrl", "https://example.com/cover.png");
        return body;
    }
}
