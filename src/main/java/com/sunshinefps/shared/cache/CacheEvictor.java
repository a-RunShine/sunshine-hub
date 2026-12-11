package com.sunshinefps.shared.cache;

import com.sunshinefps.shared.messaging.MessagePublisher;
import com.sunshinefps.shared.messaging.MessageRoute;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Component
public class CacheEvictor {

    private static final Logger log = LoggerFactory.getLogger(CacheEvictor.class);

    private final LogicalExpireCache cache;

    private final MessagePublisher publisher;

    public CacheEvictor(LogicalExpireCache cache, MessagePublisher publisher) {
        this.cache = cache;
        this.publisher = publisher;
    }

    public void evictAfterCommit(String key) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(
                    new TransactionSynchronization() {
                        @Override
                        public void afterCommit() {
                            evictNow(key);
                        }
                    });
        } else {
            evictNow(key);
        }
    }

    public void evictNow(String key) {
        try {
            cache.evict(key);
        } catch (RuntimeException e) {
            log.warn("删除缓存失败，投递补偿：key={}", key, e);
            try {
                publisher.publishLater(
                        MessageRoute.EVICT_RETRY,
                        key,
                        new EvictRetryPayload(key, 1),
                        Instant.now().plusSeconds(1));
            } catch (RuntimeException publishFailure) {
                log.warn("投递删除补偿失败，等待物理过期兜底：key={}", key, publishFailure);
            }
        }
    }
}
