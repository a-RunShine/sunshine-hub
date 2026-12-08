package com.sunshinefps.shared.messaging.rocketmq;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sunshinefps.shared.messaging.MessagePublisher;
import com.sunshinefps.shared.messaging.MessageRoute;
import com.sunshinefps.shared.messaging.MessagingException;
import java.time.Instant;
import org.apache.rocketmq.client.exception.MQClientException;
import org.apache.rocketmq.client.producer.DefaultMQProducer;
import org.apache.rocketmq.common.message.Message;

final class RocketMqMessagePublisher implements MessagePublisher, AutoCloseable {

    private final RocketMqProperties properties;

    private final ObjectMapper objectMapper;

    private DefaultMQProducer producer;

    RocketMqMessagePublisher(RocketMqProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @Override
    public void publish(MessageRoute route, String key, Object payload) {
        send(route, key, payload, null);
    }

    @Override
    public void publishLater(MessageRoute route, String key, Object payload, Instant deliverAt) {
        send(route, key, payload, deliverAt);
    }

    private void send(MessageRoute route, String key, Object payload, Instant deliverAt) {
        try {
            Message message =
                    new Message(
                            route.topic(), route.tag(), objectMapper.writeValueAsBytes(payload));
            message.setKeys(key);
            if (deliverAt != null && deliverAt.isAfter(Instant.now())) {
                message.setDeliverTimeMs(deliverAt.toEpochMilli());
            }
            producer().send(message);
        } catch (Exception e) {
            throw new MessagingException("发送消息失败：" + route.topic() + "/" + route.tag(), e);
        }
    }

    private synchronized DefaultMQProducer producer() throws MQClientException {
        if (producer == null) {
            DefaultMQProducer created = new DefaultMQProducer(properties.producerGroup());
            created.setNamesrvAddr(properties.namesrvAddress());
            created.start();
            producer = created;
        }
        return producer;
    }

    @Override
    public synchronized void close() {
        if (producer != null) {
            producer.shutdown();
            producer = null;
        }
    }
}
