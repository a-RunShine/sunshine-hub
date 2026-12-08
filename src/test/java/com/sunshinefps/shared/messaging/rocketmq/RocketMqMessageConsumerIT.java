package com.sunshinefps.shared.messaging.rocketmq;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sunshinefps.shared.messaging.MessagePublisher;
import com.sunshinefps.shared.messaging.MessageRoute;
import com.sunshinefps.support.AbstractInfrastructureIT;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class RocketMqMessageConsumerIT extends AbstractInfrastructureIT {

    @Autowired private RocketMqProperties properties;

    @Autowired private MessagePublisher publisher;

    @Autowired private ObjectMapper objectMapper;

    @Test
    void messageOnUnregisteredRouteWaitsForItsHandler() throws InterruptedException {
        String run = UUID.randomUUID().toString();
        String evictKey = run + ":evict";
        BlockingQueue<Received> flash = new LinkedBlockingQueue<>();
        BlockingQueue<Received> evict = new LinkedBlockingQueue<>();

        RocketMqMessageConsumer consumer = newConsumer(run);
        ensureTopicExists(MessageRoute.FLASH_CREATED, run);
        consumer.subscribe(
                MessageRoute.FLASH_CREATED,
                SmokePayload.class,
                (key, payload) -> enqueue(flash, run, key, payload));
        consumer.start();

        try {
            publisher.publish(MessageRoute.EVICT_RETRY, evictKey, new SmokePayload("evict", 1));
            assertThat(evict.poll(3, TimeUnit.SECONDS)).as("未注册 handler 的 route 不应被拉取").isNull();

            consumer.subscribe(
                    MessageRoute.EVICT_RETRY,
                    SmokePayload.class,
                    (key, payload) -> enqueue(evict, run, key, payload));

            Received earlier = evict.poll(30, TimeUnit.SECONDS);
            assertThat(earlier).isNotNull();
            assertThat(earlier.key()).isEqualTo(evictKey);
            assertThat(earlier.payload()).isEqualTo(new SmokePayload("evict", 1));

            Received later =
                    publishUntilReceived(
                            publisher,
                            MessageRoute.EVICT_RETRY,
                            run + ":evict-2",
                            new SmokePayload("evict", 2),
                            evict,
                            Duration.ofSeconds(30));
            assertThat(later).isNotNull();
            assertThat(later.payload()).isEqualTo(new SmokePayload("evict", 2));

            Received flashMessage =
                    publishUntilReceived(
                            publisher,
                            MessageRoute.FLASH_CREATED,
                            run + ":flash",
                            new SmokePayload("flash", 1),
                            flash,
                            Duration.ofSeconds(60));

            assertThat(flashMessage).isNotNull();
            assertThat(flashMessage.key()).isEqualTo(run + ":flash");
        } finally {
            consumer.stop();
        }
    }

    @Test
    void routeRegisteredAfterStartReceivesNewMessages() throws InterruptedException {
        String run = UUID.randomUUID().toString();
        String key = run + ":remind";
        BlockingQueue<Received> received = new LinkedBlockingQueue<>();

        RocketMqMessageConsumer consumer = newConsumer(run);
        ensureTopicExists(MessageRoute.FLASH_CREATED, run);
        consumer.subscribe(
                MessageRoute.FLASH_CREATED, SmokePayload.class, (messageKey, body) -> {});
        consumer.start();

        try {
            consumer.subscribe(
                    MessageRoute.RESERVE_REMIND,
                    SmokePayload.class,
                    (messageKey, body) -> enqueue(received, run, messageKey, body));

            Received message =
                    publishUntilReceived(
                            publisher,
                            MessageRoute.RESERVE_REMIND,
                            key,
                            new SmokePayload("remind", 1),
                            received,
                            Duration.ofSeconds(30));

            assertThat(message).isNotNull();
            assertThat(message.key()).isEqualTo(key);
            assertThat(message.payload()).isEqualTo(new SmokePayload("remind", 1));
        } finally {
            consumer.stop();
        }
    }

    private static Received publishUntilReceived(
            MessagePublisher publisher,
            MessageRoute route,
            String key,
            SmokePayload payload,
            BlockingQueue<Received> queue,
            Duration timeout)
            throws InterruptedException {
        Received message = null;
        long deadline = System.nanoTime() + timeout.toNanos();
        while (message == null && System.nanoTime() < deadline) {
            publisher.publish(route, key, payload);
            message = queue.poll(1, TimeUnit.SECONDS);
        }
        return message;
    }

    private void ensureTopicExists(MessageRoute route, String run) {
        publisher.publish(route, "warmup-" + run, new SmokePayload("warmup", 0));
    }

    private RocketMqMessageConsumer newConsumer(String run) {
        return new RocketMqMessageConsumer(
                new RocketMqProperties(
                        properties.namesrvAddress(), properties.producerGroup(), "it-" + run),
                objectMapper);
    }

    private static void enqueue(
            BlockingQueue<Received> queue, String run, String key, SmokePayload payload) {
        if (key != null && key.startsWith(run)) {
            queue.add(new Received(key, payload));
        }
    }

    private record Received(String key, SmokePayload payload) {}

    record SmokePayload(String name, int count) {}
}
