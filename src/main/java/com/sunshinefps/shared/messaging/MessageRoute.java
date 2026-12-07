package com.sunshinefps.shared.messaging;

import java.util.Arrays;
import java.util.Optional;

public enum MessageRoute {
    FLASH_CREATED("sunshine-order", "flash-created"),
    ORDER_TIMEOUT("sunshine-order", "order-timeout"),
    REPOOL_RELEASE("sunshine-order", "repool-release"),
    RESERVE_REMIND("sunshine-order", "reserve-remind"),
    EVICT_RETRY("sunshine-cache", "evict-retry");

    private final String topic;

    private final String tag;

    MessageRoute(String topic, String tag) {
        this.topic = topic;
        this.tag = tag;
    }

    public String topic() {
        return topic;
    }

    public String tag() {
        return tag;
    }

    public static Optional<MessageRoute> from(String topic, String tag) {
        return Arrays.stream(values())
                .filter(route -> route.topic.equals(topic) && route.tag.equals(tag))
                .findFirst();
    }
}
