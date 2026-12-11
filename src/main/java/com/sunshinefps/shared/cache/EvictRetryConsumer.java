package com.sunshinefps.shared.cache;

import com.sunshinefps.shared.messaging.MessageConsumer;
import com.sunshinefps.shared.messaging.MessagePublisher;
import com.sunshinefps.shared.messaging.MessageRoute;
import jakarta.annotation.PostConstruct;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class EvictRetryConsumer {

    static final int MAX_ATTEMPT = 5;

    private static final Logger log = LoggerFactory.getLogger(EvictRetryConsumer.class);

    private final MessageConsumer consumer;

    private final MessagePublisher publisher;

    private final LogicalExpireCache cache;

    public EvictRetryConsumer(
            MessageConsumer consumer, MessagePublisher publisher, LogicalExpireCache cache) {
        this.consumer = consumer;
        this.publisher = publisher;
        this.cache = cache;
    }

    @PostConstruct
    void subscribe() {
        consumer.subscribe(MessageRoute.EVICT_RETRY, EvictRetryPayload.class, this::onMessage);
    }

    void onMessage(String key, EvictRetryPayload payload) {
        if (payload == null || payload.key() == null) {
            return;
        }
        try {
            cache.evict(payload.key());
            return;
        } catch (RuntimeException e) {
            log.warn("删除缓存失败，准备补偿重试：key={} attempt={}", payload.key(), payload.attempt(), e);
        }
        if (payload.attempt() >= MAX_ATTEMPT) {
            log.warn("删除补偿已达最大次数，放弃：key={}", payload.key());
            return;
        }
        int next = payload.attempt() + 1;
        try {
            publisher.publishLater(
                    MessageRoute.EVICT_RETRY,
                    payload.key(),
                    new EvictRetryPayload(payload.key(), next),
                    Instant.now().plusSeconds(1L << (next - 1)));
        } catch (RuntimeException e) {
            log.warn("投递删除补偿失败，等待物理过期兜底：key={} next={}", payload.key(), next, e);
        }
    }
}
