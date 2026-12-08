package com.sunshinefps.shared.messaging.rocketmq;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties("sunshine.messaging.rocketmq")
public record RocketMqProperties(
        @NotBlank String namesrvAddress,
        @NotBlank String producerGroup,
        @NotBlank String consumerGroup) {}
