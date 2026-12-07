package com.sunshinefps.support;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest(properties = "spring.session.store-type=none")
@Import({MySqlTestConfig.class, RedisTestConfig.class})
public abstract class AbstractInfrastructureIT {

    @DynamicPropertySource
    static void rocketMq(DynamicPropertyRegistry registry) {
        registry.add(
                "sunshine.messaging.rocketmq.namesrv-address",
                RocketMqTestContainers::namesrvAddress);
    }
}
