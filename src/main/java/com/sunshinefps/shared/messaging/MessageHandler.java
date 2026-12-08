package com.sunshinefps.shared.messaging;

@FunctionalInterface
public interface MessageHandler<T> {

    void handle(String key, T payload);
}
