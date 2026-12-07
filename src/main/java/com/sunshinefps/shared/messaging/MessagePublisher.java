package com.sunshinefps.shared.messaging;

import java.time.Instant;

public interface MessagePublisher {

    void publish(MessageRoute route, String key, Object payload);

    void publishLater(MessageRoute route, String key, Object payload, Instant deliverAt);
}
