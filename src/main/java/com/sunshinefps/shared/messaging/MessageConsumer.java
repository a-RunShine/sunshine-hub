package com.sunshinefps.shared.messaging;

public interface MessageConsumer {

    <T> void subscribe(MessageRoute route, Class<T> payloadType, MessageHandler<T> handler);
}
