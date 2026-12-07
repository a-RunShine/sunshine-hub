package com.sunshinefps.shared.messaging.rocketmq;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sunshinefps.shared.messaging.MessageConsumer;
import com.sunshinefps.shared.messaging.MessagePublisher;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(RocketMqProperties.class)
class RocketMqMessagingConfiguration {

    @Bean(destroyMethod = "close")
    MessagePublisher messagePublisher(RocketMqProperties properties, ObjectMapper objectMapper) {
        return new RocketMqMessagePublisher(properties, objectMapper);
    }

    @Bean
    MessageConsumer messageConsumer(RocketMqProperties properties, ObjectMapper objectMapper) {
        return new RocketMqMessageConsumer(properties, objectMapper);
    }
}
