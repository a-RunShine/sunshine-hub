package com.sunshinefps.identity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.sunshinefps.identity.internal.persistence.AddressEntity;
import com.sunshinefps.identity.internal.persistence.AddressMapper;
import com.sunshinefps.support.AbstractSessionIT;
import jakarta.servlet.http.Cookie;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

class AddressIT extends AbstractSessionIT {

    @Autowired private AddressMapper addressMapper;

    @Test
    void 首条地址自动默认第二条不是默认() throws Exception {
        var session = register("addr_first_default");

        postJson("/addresses", addressBody("张三"), session)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.isDefault").value(true));

        postJson("/addresses", addressBody("李四"), session)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.isDefault").value(false));

        getWithSession("/addresses", session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].receiver").value("张三"))
                .andExpect(jsonPath("$.items[0].isDefault").value(true));
    }

    @Test
    void 设为默认后原默认取消且全账号只有一条默认() throws Exception {
        var session = register("addr_switch_default");
        long first = createAddress(session, addressBody("张三"));
        long second = createAddress(session, addressBody("李四"));

        putJson("/addresses/" + second + "/default", Map.of(), session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(second))
                .andExpect(jsonPath("$.isDefault").value(true));

        getWithSession("/addresses", session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(second))
                .andExpect(jsonPath("$.items[0].isDefault").value(true))
                .andExpect(jsonPath("$.items[1].id").value(first))
                .andExpect(jsonPath("$.items[1].isDefault").value(false));

        long accountId = accountIdOf(session);
        assertEquals(
                1,
                addressMapper.selectCount(
                        Wrappers.<AddressEntity>lambdaQuery()
                                .eq(AddressEntity::getAccountId, accountId)
                                .eq(AddressEntity::getIsDefault, true)));
    }

    @Test
    void 删除默认地址后最早剩余地址被提升() throws Exception {
        var session = register("addr_promote");
        long first = createAddress(session, addressBody("张三"));
        long second = createAddress(session, addressBody("李四"));
        long third = createAddress(session, addressBody("王五"));

        putJson("/addresses/" + third + "/default", Map.of(), session).andExpect(status().isOk());

        deleteAddress(session, third).andExpect(status().isNoContent());

        getWithSession("/addresses", session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].id").value(first))
                .andExpect(jsonPath("$.items[0].isDefault").value(true))
                .andExpect(jsonPath("$.items[1].id").value(second))
                .andExpect(jsonPath("$.items[1].isDefault").value(false));
    }

    @Test
    void 删除非默认地址不影响默认归属() throws Exception {
        var session = register("addr_delete_plain");
        long first = createAddress(session, addressBody("张三"));
        long second = createAddress(session, addressBody("李四"));

        deleteAddress(session, second).andExpect(status().isNoContent());

        getWithSession("/addresses", session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(first))
                .andExpect(jsonPath("$.items[0].isDefault").value(true));
    }

    @Test
    void 跨账号编辑删除设默认都返回404且列表相互隔离() throws Exception {
        var owner = register("addr_owner");
        var stranger = register("addr_stranger");
        long id = createAddress(owner, addressBody("张三"));

        getWithSession("/addresses", stranger)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0));

        putJson("/addresses/" + id, addressBody("李四"), stranger)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ADDRESS_NOT_FOUND"));

        deleteAddress(stranger, id)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ADDRESS_NOT_FOUND"));

        putJson("/addresses/" + id + "/default", Map.of(), stranger)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ADDRESS_NOT_FOUND"));

        putJson("/addresses/999999", addressBody("李四"), owner)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ADDRESS_NOT_FOUND"));

        getWithSession("/addresses", owner)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].receiver").value("张三"));
    }

    @Test
    void 第十一条地址返回400() throws Exception {
        var session = register("addr_limit_user");
        for (int i = 0; i < 10; i++) {
            createAddress(session, addressBody("收件人" + i));
        }

        postJson("/addresses", addressBody("第十一人"), session)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("ADDRESS_LIMIT_EXCEEDED"));
    }

    @Test
    void 未登录时地址接口都返回401() throws Exception {
        mockMvc.perform(MockMvcRequestBuilders.get("/addresses"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(
                        MockMvcRequestBuilders.post("/addresses")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(addressBody("张三"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(
                        MockMvcRequestBuilders.put("/addresses/1")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(addressBody("张三"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(MockMvcRequestBuilders.delete("/addresses/1"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(MockMvcRequestBuilders.put("/addresses/1/default"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void 列表按默认优先创建时间排序() throws Exception {
        var session = register("addr_order_user");
        long first = createAddress(session, addressBody("老大"));
        long second = createAddress(session, addressBody("老二"));
        long third = createAddress(session, addressBody("老三"));

        putJson("/addresses/" + second + "/default", Map.of(), session).andExpect(status().isOk());

        getWithSession("/addresses", session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(3))
                .andExpect(jsonPath("$.items[0].id").value(second))
                .andExpect(jsonPath("$.items[1].id").value(first))
                .andExpect(jsonPath("$.items[2].id").value(third));
    }

    @Test
    void 编辑只改六个字段不改默认归属() throws Exception {
        var session = register("addr_edit_user");
        long first = createAddress(session, addressBody("张三"));
        long second = createAddress(session, addressBody("李四"));
        putJson("/addresses/" + second + "/default", Map.of(), session).andExpect(status().isOk());

        var edited = new HashMap<>(addressBody("赵六"));
        edited.put("detail", "新地址999号");
        putJson("/addresses/" + first, edited, session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.receiver").value("赵六"))
                .andExpect(jsonPath("$.detail").value("新地址999号"))
                .andExpect(jsonPath("$.isDefault").value(false));

        getWithSession("/addresses", session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(second))
                .andExpect(jsonPath("$.items[0].isDefault").value(true));
    }

    private String register(String username) throws Exception {
        return sessionOf(
                postJson("/auth/register", Map.of("username", username, "password", "s3cretPwd"))
                        .andExpect(status().isCreated()));
    }

    private Map<String, String> addressBody(String receiver) {
        return Map.of(
                "receiver", receiver,
                "phone", "13800138000",
                "province", "广东省",
                "city", "深圳市",
                "district", "南山区",
                "detail", "科技园1号");
    }

    private long createAddress(String session, Map<String, String> body) throws Exception {
        var result =
                postJson("/addresses", body, session).andExpect(status().isCreated()).andReturn();
        Object id =
                objectMapper
                        .readValue(result.getResponse().getContentAsString(), Map.class)
                        .get("id");
        return ((Number) id).longValue();
    }

    private org.springframework.test.web.servlet.ResultActions deleteAddress(
            String session, long id) throws Exception {
        return mockMvc.perform(
                MockMvcRequestBuilders.delete("/addresses/" + id)
                        .cookie(new Cookie("SESSION", session)));
    }

    private long accountIdOf(String session) throws Exception {
        var content =
                getWithSession("/me", session)
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return ((Number) objectMapper.readValue(content, Map.class).get("id")).longValue();
    }
}
