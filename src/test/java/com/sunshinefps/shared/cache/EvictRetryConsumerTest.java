package com.sunshinefps.shared.cache;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sunshinefps.shared.messaging.MessageConsumer;
import com.sunshinefps.shared.messaging.MessageHandler;
import com.sunshinefps.shared.messaging.MessagePublisher;
import com.sunshinefps.shared.messaging.MessageRoute;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class EvictRetryConsumerTest {

    private List<Published> published;

    private MessagePublisher publisher;

    private MessageConsumer consumer;

    private LogicalExpireCache failingCache;

    private LogicalExpireCache recordingCache;

    private List<String> deleted;

    @BeforeEach
    void setUp() {
        published = new CopyOnWriteArrayList<>();
        publisher =
                new MessagePublisher() {
                    @Override
                    public void publish(MessageRoute route, String key, Object payload) {}

                    @Override
                    public void publishLater(
                            MessageRoute route, String key, Object payload, Instant deliverAt) {
                        published.add(new Published(route, key, payload, deliverAt));
                    }
                };
        consumer =
                new MessageConsumer() {
                    @Override
                    public <T> void subscribe(
                            MessageRoute route, Class<T> payloadType, MessageHandler<T> handler) {}
                };
        failingCache =
                new LogicalExpireCache(null, new ObjectMapper(), Runnable::run) {
                    @Override
                    public void evict(String key) {
                        throw new RuntimeException("boom");
                    }
                };
        deleted = new CopyOnWriteArrayList<>();
        recordingCache =
                new LogicalExpireCache(null, new ObjectMapper(), Runnable::run) {
                    @Override
                    public void evict(String key) {
                        deleted.add(key);
                    }
                };
    }

    @Test
    void 删除成功不重投() {
        new EvictRetryConsumer(consumer, publisher, recordingCache)
                .onMessage("k", new EvictRetryPayload("k", 1));

        assertThat(deleted).containsExactly("k");
        assertThat(published).isEmpty();
    }

    @Test
    void 失败后按指数退避重投() {
        EvictRetryConsumer target = new EvictRetryConsumer(consumer, publisher, failingCache);

        target.onMessage("k", new EvictRetryPayload("k", 1));

        assertThat(published).hasSize(1);
        Published first = published.get(0);
        assertThat(first.route()).isEqualTo(MessageRoute.EVICT_RETRY);
        assertThat(first.key()).isEqualTo("k");
        assertThat(first.payload()).isEqualTo(new EvictRetryPayload("k", 2));
        long firstDelay = Duration.between(Instant.now(), first.deliverAt()).toSeconds();
        assertThat(firstDelay).isBetween(0L, 3L);

        published.clear();
        target.onMessage("k", new EvictRetryPayload("k", 2));

        assertThat(published).hasSize(1);
        Published second = published.get(0);
        assertThat(second.payload()).isEqualTo(new EvictRetryPayload("k", 3));
        long secondDelay = Duration.between(Instant.now(), second.deliverAt()).toSeconds();
        assertThat(secondDelay).isBetween(1L, 5L);
        assertThat(secondDelay).isGreaterThan(firstDelay);
    }

    @Test
    void 第五次失败后放弃() {
        new EvictRetryConsumer(consumer, publisher, failingCache)
                .onMessage("k", new EvictRetryPayload("k", 5));

        assertThat(published).isEmpty();
    }

    @Test
    void 空消息直接丢弃不抛() {
        new EvictRetryConsumer(consumer, publisher, failingCache).onMessage("k", null);
        new EvictRetryConsumer(consumer, publisher, failingCache)
                .onMessage("k", new EvictRetryPayload(null, 1));

        assertThat(published).isEmpty();
    }

    private record Published(MessageRoute route, String key, Object payload, Instant deliverAt) {}
}
