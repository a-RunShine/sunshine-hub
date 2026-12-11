package com.sunshinefps.shared.messaging.rocketmq;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sunshinefps.shared.messaging.MessageConsumer;
import com.sunshinefps.shared.messaging.MessageHandler;
import com.sunshinefps.shared.messaging.MessageRoute;
import com.sunshinefps.shared.messaging.MessagingException;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.BiConsumer;
import java.util.stream.Collectors;
import org.apache.rocketmq.client.consumer.DefaultMQPushConsumer;
import org.apache.rocketmq.client.consumer.listener.ConsumeConcurrentlyContext;
import org.apache.rocketmq.client.consumer.listener.ConsumeConcurrentlyStatus;
import org.apache.rocketmq.client.consumer.listener.MessageListenerConcurrently;
import org.apache.rocketmq.client.exception.MQClientException;
import org.apache.rocketmq.common.consumer.ConsumeFromWhere;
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

    private ScheduledExecutorService reconnect;

    private Set<String> subscribedTopics = Set.of();

    RocketMqMessageConsumer(RocketMqProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @Override
    public <T> void subscribe(MessageRoute route, Class<T> payloadType, MessageHandler<T> handler) {
        Objects.requireNonNull(route, "route");
        Objects.requireNonNull(payloadType, "payloadType");
        Objects.requireNonNull(handler, "handler");
        boolean newRoute = !subscriptions.containsKey(route);
        subscriptions
                .computeIfAbsent(route, ignored -> new CopyOnWriteArrayList<>())
                .add(
                        new Subscription(
                                payloadType,
                                (key, payload) -> handler.handle(key, payloadType.cast(payload))));
        synchronized (this) {
            if (!lifecycleStarted) {
                return;
            }
            if (consumer == null) {
                try {
                    startConsumer(false);
                } catch (RuntimeException e) {
                    log.error("启动消息消费者失败，稍后重试", e);
                    scheduleReconnect();
                }
            } else if (newRoute) {
                try {
                    restartConsumer(!subscribedTopics.contains(route.topic()));
                } catch (RuntimeException e) {
                    log.error("重新订阅消息失败，稍后重试", e);
                    scheduleReconnect();
                }
            }
        }
    }

    @Override
    public synchronized void start() {
        lifecycleStarted = true;
        try {
            startConsumer(false);
        } catch (RuntimeException e) {
            log.error("启动消息消费者失败，稍后重试", e);
            scheduleReconnect();
        }
    }

    @Override
    public synchronized void stop() {
        lifecycleStarted = false;
        if (reconnect != null) {
            reconnect.shutdownNow();
            reconnect = null;
        }
        if (consumer != null) {
            consumer.shutdown();
            consumer = null;
        }
        subscribedTopics = Set.of();
    }

    @Override
    public synchronized boolean isRunning() {
        return consumer != null;
    }

    private void scheduleReconnect() {
        if (reconnect != null) {
            return;
        }
        reconnect =
                Executors.newSingleThreadScheduledExecutor(
                        task -> {
                            Thread thread = new Thread(task, "rocketmq-consumer-reconnect");
                            thread.setDaemon(true);
                            return thread;
                        });
        reconnect.scheduleWithFixedDelay(this::retryStart, 10, 10, TimeUnit.SECONDS);
    }

    private synchronized void retryStart() {
        if (!lifecycleStarted || consumer != null || subscriptions.isEmpty()) {
            return;
        }
        try {
            startConsumer(false);
            log.info("消息消费者已重新连接");
            if (reconnect != null) {
                reconnect.shutdown();
                reconnect = null;
            }
        } catch (RuntimeException e) {
            log.warn("消息消费者重新连接失败，继续重试", e);
        }
    }

    private void startConsumer(boolean fromFirstOffset) {
        if (consumer != null || subscriptions.isEmpty()) {
            return;
        }
        DefaultMQPushConsumer created = new DefaultMQPushConsumer(properties.consumerGroup());
        created.setNamesrvAddr(properties.namesrvAddress());
        if (fromFirstOffset) {
            created.setConsumeFromWhere(ConsumeFromWhere.CONSUME_FROM_FIRST_OFFSET);
        }
        created.registerMessageListener((MessageListenerConcurrently) this::consume);
        Map<String, String> topics = tagsByTopic();
        try {
            for (Map.Entry<String, String> topic : topics.entrySet()) {
                created.subscribe(topic.getKey(), topic.getValue());
            }
            created.start();
        } catch (MQClientException e) {
            throw new MessagingException("启动消息消费者失败", e);
        }
        consumer = created;
        subscribedTopics = Set.copyOf(topics.keySet());
    }

    private void restartConsumer(boolean fromFirstOffset) {
        consumer.shutdown();
        consumer = null;
        startConsumer(fromFirstOffset);
    }

    private Map<String, String> tagsByTopic() {
        return subscriptions.keySet().stream()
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
