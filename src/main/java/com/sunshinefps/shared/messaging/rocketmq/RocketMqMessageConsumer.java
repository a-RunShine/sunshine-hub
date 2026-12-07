package com.sunshinefps.shared.messaging.rocketmq;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sunshinefps.shared.messaging.MessageConsumer;
import com.sunshinefps.shared.messaging.MessageHandler;
import com.sunshinefps.shared.messaging.MessageRoute;
import com.sunshinefps.shared.messaging.MessagingException;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.BiConsumer;
import java.util.stream.Collectors;
import org.apache.rocketmq.client.consumer.DefaultMQPushConsumer;
import org.apache.rocketmq.client.consumer.listener.ConsumeConcurrentlyContext;
import org.apache.rocketmq.client.consumer.listener.ConsumeConcurrentlyStatus;
import org.apache.rocketmq.client.consumer.listener.MessageListenerConcurrently;
import org.apache.rocketmq.client.exception.MQClientException;
import org.apache.rocketmq.common.message.MessageExt;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.SmartLifecycle;

final class RocketMqMessageConsumer implements MessageConsumer, SmartLifecycle {

    private static final Logger log = LoggerFactory.getLogger(RocketMqMessageConsumer.class);

    private final RocketMqProperties properties;

    private final ObjectMapper objectMapper;

    private final Map<MessageRoute, List<Subscription>> subscriptions = new ConcurrentHashMap<>();

    private DefaultMQPushConsumer consumer;

    private boolean lifecycleStarted;

    RocketMqMessageConsumer(RocketMqProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @Override
    public <T> void subscribe(MessageRoute route, Class<T> payloadType, MessageHandler<T> handler) {
        Objects.requireNonNull(route, "route");
        Objects.requireNonNull(payloadType, "payloadType");
        Objects.requireNonNull(handler, "handler");
        subscriptions
                .computeIfAbsent(route, ignored -> new CopyOnWriteArrayList<>())
                .add(
                        new Subscription(
                                payloadType,
                                (key, payload) -> handler.handle(key, payloadType.cast(payload))));
        synchronized (this) {
            if (lifecycleStarted) {
                startConsumer();
            }
        }
    }

    @Override
    public synchronized void start() {
        lifecycleStarted = true;
        startConsumer();
    }

    @Override
    public synchronized void stop() {
        lifecycleStarted = false;
        if (consumer != null) {
            consumer.shutdown();
            consumer = null;
        }
    }

    private void startConsumer() {
        if (consumer != null || subscriptions.isEmpty()) {
            return;
        }
        DefaultMQPushConsumer created = new DefaultMQPushConsumer(properties.consumerGroup());
        created.setNamesrvAddr(properties.namesrvAddress());
        created.registerMessageListener((MessageListenerConcurrently) this::consume);
        try {
            for (Map.Entry<String, String> topic : tagsByTopic().entrySet()) {
                created.subscribe(topic.getKey(), topic.getValue());
            }
            created.start();
        } catch (MQClientException e) {
            throw new MessagingException("启动消息消费者失败", e);
        }
        consumer = created;
    }

    @Override
    public synchronized boolean isRunning() {
        return consumer != null;
    }

    private Map<String, String> tagsByTopic() {
        return Arrays.stream(MessageRoute.values())
                .collect(
                        Collectors.groupingBy(
                                MessageRoute::topic,
                                Collectors.mapping(MessageRoute::tag, Collectors.joining(" || "))));
    }

    private ConsumeConcurrentlyStatus consume(
            List<MessageExt> messages, ConsumeConcurrentlyContext context) {
        for (MessageExt message : messages) {
            Optional<MessageRoute> route = MessageRoute.from(message.getTopic(), message.getTags());
            if (route.isEmpty()) {
                log.warn("忽略未知消息路由：{}/{}", message.getTopic(), message.getTags());
                continue;
            }
            List<Subscription> handlers = subscriptions.get(route.get());
            if (handlers == null) {
                continue;
            }
            try {
                for (Subscription handler : handlers) {
                    Object payload =
                            objectMapper.readValue(message.getBody(), handler.payloadType());
                    handler.handler().accept(message.getKeys(), payload);
                }
            } catch (Exception e) {
                log.error(
                        "处理消息失败：{}/{} key={}",
                        message.getTopic(),
                        message.getTags(),
                        message.getKeys(),
                        e);
                return ConsumeConcurrentlyStatus.RECONSUME_LATER;
            }
        }
        return ConsumeConcurrentlyStatus.CONSUME_SUCCESS;
    }

    private record Subscription(Class<?> payloadType, BiConsumer<String, Object> handler) {}
}
