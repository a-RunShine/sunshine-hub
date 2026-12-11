package com.sunshinefps.shared.cache;

import static org.assertj.core.api.Assertions.assertThat;

import com.sunshinefps.shared.messaging.MessagePublisher;
import com.sunshinefps.shared.messaging.MessageRoute;
import com.sunshinefps.support.AbstractInfrastructureIT;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;

class EvictRetryIT extends AbstractInfrastructureIT {

    @Autowired private MessagePublisher publisher;

    @Autowired private StringRedisTemplate redis;

    @Test
    void 删除补偿消息能清掉残留缓存键() throws Exception {
        String key = "evict-it:" + UUID.randomUUID();
        redis.opsForValue().set(key, "stale", Duration.ofMinutes(5));

        publisher.publish(MessageRoute.EVICT_RETRY, key, new EvictRetryPayload(key, 1));

        long deadline = System.nanoTime() + Duration.ofSeconds(30).toNanos();
        while (redis.opsForValue().get(key) != null && System.nanoTime() < deadline) {
            Thread.sleep(200);
        }
        assertThat(redis.opsForValue().get(key)).isNull();
    }
}
