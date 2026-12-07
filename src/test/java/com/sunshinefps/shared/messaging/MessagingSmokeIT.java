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
        Map<MessageRoute, BlockingQueue<Received>> received = new EnumMap<>(MessageRoute.class);
        for (MessageRoute route : MessageRoute.values()) {
            BlockingQueue<Received> queue = new LinkedBlockingQueue<>();
            received.put(route, queue);
            consumer.subscribe(
                    route,
                    SmokePayload.class,
                    (key, payload) -> queue.add(new Received(key, payload)));
        }

        for (MessageRoute route : MessageRoute.values()) {
            publisher.publish(route, "key-" + route.tag(), new SmokePayload(route.tag(), 1));
        }

        for (MessageRoute route : MessageRoute.values()) {
            Received message = received.get(route).poll(30, TimeUnit.SECONDS);

            assertThat(message).as("route %s", route).isNotNull();
            assertThat(message.key()).isEqualTo("key-" + route.tag());
            assertThat(message.payload()).isEqualTo(new SmokePayload(route.tag(), 1));
        }
    }

    @Test
    void scheduledMessageArrivesAfterItsDeliveryTime() throws InterruptedException {
        BlockingQueue<Received> received = new LinkedBlockingQueue<>();
        consumer.subscribe(
                MessageRoute.ORDER_TIMEOUT,
                SmokePayload.class,
                (key, payload) -> received.add(new Received(key, payload)));

        publisher.publishLater(
                MessageRoute.ORDER_TIMEOUT,
                "key-scheduled",
                new SmokePayload("scheduled", 2),
                Instant.now().plusSeconds(3));

        assertThat(received.poll(1, TimeUnit.SECONDS)).isNull();
        Received message = received.poll(60, TimeUnit.SECONDS);

        assertThat(message).isNotNull();
        assertThat(message.key()).isEqualTo("key-scheduled");
        assertThat(message.payload()).isEqualTo(new SmokePayload("scheduled", 2));
    }

    private record Received(String key, SmokePayload payload) {}

    record SmokePayload(String name, int count) {}
}
