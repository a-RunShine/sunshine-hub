package com.sunshinefps.support;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

@SpringBootTest(properties = "spring.session.redis.namespace=sunshine:session:test")
@AutoConfigureMockMvc
@Import({MySqlTestConfig.class, RedisTestConfig.class})
public abstract class AbstractSessionIT {

    @Autowired protected MockMvc mockMvc;

    @Autowired protected ObjectMapper objectMapper;

    protected ResultActions postJson(String path, Object body) throws Exception {
        return mockMvc.perform(
                MockMvcRequestBuilders.post(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)));
    }

    protected ResultActions postJson(String path, Object body, String session) throws Exception {
        return mockMvc.perform(
                MockMvcRequestBuilders.post(path)
                        .cookie(new Cookie("SESSION", session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)));
    }

    protected ResultActions putJson(String path, Object body, String session) throws Exception {
        return mockMvc.perform(
                MockMvcRequestBuilders.put(path)
                        .cookie(new Cookie("SESSION", session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)));
    }

    protected ResultActions getWithSession(String path, String session) throws Exception {
        return mockMvc.perform(
                MockMvcRequestBuilders.get(path).cookie(new Cookie("SESSION", session)));
    }

    protected String sessionOf(ResultActions actions) throws Exception {
        var cookie = actions.andReturn().getResponse().getCookie("SESSION");
        assertNotNull(cookie, "响应里没有 SESSION cookie");
        return cookie.getValue();
    }
}
