package com.sunshinefps.shared.cache;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.Executor;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

@Component
public class LogicalExpireCache {

    static final String NULL_MARKER = "__NULL__";

    private static final Duration PHYSICAL_TTL = Duration.ofMinutes(30);

    private static final Duration NULL_TTL = Duration.ofSeconds(60);

    private static final Duration REBUILD_LOCK_TTL = Duration.ofSeconds(10);

    private static final Logger log = LoggerFactory.getLogger(LogicalExpireCache.class);

    private final StringRedisTemplate redis;

    private final ObjectMapper objectMapper;

    private final Executor rebuildExecutor;

    public LogicalExpireCache(
            StringRedisTemplate redis,
            ObjectMapper objectMapper,
            @Qualifier("cacheRebuildExecutor") Executor rebuildExecutor) {
        this.redis = redis;
        this.objectMapper = objectMapper;
        this.rebuildExecutor = rebuildExecutor;
    }

    public <T> Optional<T> get(
            String key, Class<T> type, Supplier<Optional<T>> loader, Duration logicalTtl) {
        return get(key, type, loader, logicalTtl, true);
    }

    public <T> Optional<T> getWithoutNullMarker(
            String key, Class<T> type, Supplier<Optional<T>> loader, Duration logicalTtl) {
        return get(key, type, loader, logicalTtl, false);
    }

    public void evict(String key) {
        redis.delete(key);
    }

    private <T> Optional<T> get(
            String key,
            Class<T> type,
            Supplier<Optional<T>> loader,
            Duration logicalTtl,
            boolean cacheNegative) {
        Objects.requireNonNull(logicalTtl, "logicalTtl");
        String raw;
        try {
            raw = redis.opsForValue().get(key);
        } catch (RuntimeException e) {
            log.warn("缓存不可用，直接回源：key={}", key, e);
            return loader.get();
        }
        if (raw == null) {
            Optional<T> loaded = loader.get();
            writeFresh(key, loaded, logicalTtl, cacheNegative);
            return loaded;
        }
        if (NULL_MARKER.equals(raw)) {
            return Optional.empty();
        }
        Entry<T> entry = decode(key, raw, type);
        if (entry == null || entry.data() == null) {
            Optional<T> loaded = loader.get();
            writeFresh(key, loaded, logicalTtl, cacheNegative);
            return loaded;
        }
        if (Instant.now().isBefore(Instant.ofEpochMilli(entry.expireAt()))) {
            return Optional.of(entry.data());
        }
        rebuildAsync(key, type, loader, logicalTtl, cacheNegative);
        return Optional.of(entry.data());
    }

    private <T> void rebuildAsync(
            String key,
            Class<T> type,
            Supplier<Optional<T>> loader,
            Duration logicalTtl,
            boolean cacheNegative) {
        String lockKey = key + ":lock";
        boolean locked;
        try {
            locked =
                    Boolean.TRUE.equals(
                            redis.opsForValue().setIfAbsent(lockKey, "1", REBUILD_LOCK_TTL));
        } catch (RuntimeException e) {
            log.warn("抢重建锁失败，返回旧值：key={}", key, e);
            return;
        }
        if (!locked) {
            return;
        }
        try {
            rebuildExecutor.execute(
                    () -> {
                        try {
                            writeFresh(key, loader.get(), logicalTtl, cacheNegative);
                        } catch (RuntimeException e) {
                            log.warn("异步重建失败，下次过期再试：key={}", key, e);
                        } finally {
                            try {
                                redis.delete(lockKey);
                            } catch (RuntimeException e) {
                                log.warn("释放重建锁失败：key={}", key, e);
                            }
                        }
                    });
        } catch (RuntimeException e) {
            log.warn("提交重建任务失败，释放锁：key={}", key, e);
            try {
                redis.delete(lockKey);
            } catch (RuntimeException deleteFailure) {
                log.warn("释放重建锁失败：key={}", key, deleteFailure);
            }
        }
    }

    private <T> void writeFresh(
            String key, Optional<T> loaded, Duration logicalTtl, boolean cacheNegative) {
        try {
            if (loaded.isPresent()) {
                Entry<T> entry =
                        new Entry<>(Instant.now().plus(logicalTtl).toEpochMilli(), loaded.get());
                redis.opsForValue().set(key, objectMapper.writeValueAsString(entry), PHYSICAL_TTL);
            } else if (cacheNegative) {
                redis.opsForValue().set(key, NULL_MARKER, NULL_TTL);
            }
        } catch (RuntimeException e) {
            log.warn("写缓存失败，下次回源：key={}", key, e);
        } catch (JsonProcessingException e) {
            log.warn("缓存序列化失败，下次回源：key={}", key, e);
        }
    }

    private <T> Entry<T> decode(String key, String raw, Class<T> type) {
        try {
            return objectMapper.readValue(
                    raw, objectMapper.getTypeFactory().constructParametricType(Entry.class, type));
        } catch (Exception e) {
            log.warn("缓存反序列化失败，回源重建：key={}", key, e);
            return null;
        }
    }

    public record Entry<T>(long expireAt, T data) {}
}
