package com.sunshinefps.shared.messaging;

import static org.assertj.core.api.Assertions.assertThat;

import com.sunshinefps.support.AbstractInfrastructureIT;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;

class MessagingSmokeIT extends AbstractInfrastructureIT {

    @Autowired private MessagePublisher publisher;

    @Autowired private MessageConsumer consumer;

    @Autowired private StringRedisTemplate redis;

    @Test
    void redisContainerRoundTripsValues() {
        String key = "smoke:" + UUID.randomUUID();
        redis.opsForValue().set(key, "ok", Duration.ofMinutes(1));

        assertThat(redis.opsForValue().get(key)).isEqualTo("ok");
        assertThat(redis.getExpire(key)).isPositive();
    }

    @Test
    void everyRoutePublishesAndConsumes() throws InterruptedException {
        String run = UUID.randomUUID().toString();
        Map<MessageRoute, String> keys = new EnumMap<>(MessageRoute.class);
        Map<MessageRoute, BlockingQueue<Received>> received = new EnumMap<>(MessageRoute.class);

        for (MessageRoute route : MessageRoute.values()) {
            String key = run + ":" + route.tag();
            BlockingQueue<Received> queue = new LinkedBlockingQueue<>();
            keys.put(route, key);
            received.put(route, queue);
            consumer.subscribe(
                    route,
                    SmokePayload.class,
                    (messageKey, payload) -> enqueue(queue, key, messageKey, payload));
        }

        for (MessageRoute route : MessageRoute.values()) {
            publisher.publish(route, keys.get(route), new SmokePayload(route.tag(), 1));
        }

        for (MessageRoute route : MessageRoute.values()) {
            Received message = received.get(route).poll(30, TimeUnit.SECONDS);

            assertThat(message).as("route %s", route).isNotNull();
            assertThat(message.key()).isEqualTo(keys.get(route));
            assertThat(message.payload()).isEqualTo(new SmokePayload(route.tag(), 1));
        }
    }

    @Test
    void scheduledMessageArrivesAfterItsDeliveryTime() throws InterruptedException {
        String key = UUID.randomUUID() + ":scheduled";
        BlockingQueue<Received> received = new LinkedBlockingQueue<>();
        consumer.subscribe(
                MessageRoute.ORDER_TIMEOUT,
                SmokePayload.class,
                (messageKey, payload) -> enqueue(received, key, messageKey, payload));

        publisher.publishLater(
                MessageRoute.ORDER_TIMEOUT,
                key,
                new SmokePayload("scheduled", 2),
                Instant.now().plusSeconds(3));

        assertThat(received.poll(1, TimeUnit.SECONDS)).isNull();
        Received message = received.poll(60, TimeUnit.SECONDS);

        assertThat(message).isNotNull();
        assertThat(message.key()).isEqualTo(key);
        assertThat(message.payload()).isEqualTo(new SmokePayload("scheduled", 2));
    }

    private static void enqueue(
            BlockingQueue<Received> queue, String expectedKey, String key, SmokePayload payload) {
        if (expectedKey.equals(key)) {
            queue.add(new Received(key, payload));
        }
    }

    private record Received(String key, SmokePayload payload) {}

    record SmokePayload(String name, int count) {}
}
