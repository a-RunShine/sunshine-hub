package com.sunshinefps.shared.cache;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

class LogicalExpireCacheTest {

    private Map<String, String> store;

    private Map<String, Duration> timeouts;

    private LogicalExpireCache cache;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        store = new ConcurrentHashMap<>();
        timeouts = new ConcurrentHashMap<>();
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> ops = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(ops);
        when(ops.get(anyString())).thenAnswer(invocation -> store.get(invocation.getArgument(0)));
        doAnswer(
                        invocation -> {
                            store.put(invocation.getArgument(0), invocation.getArgument(1));
                            timeouts.put(invocation.getArgument(0), invocation.getArgument(2));
                            return null;
                        })
                .when(ops)
                .set(anyString(), anyString(), any(Duration.class));
        when(ops.setIfAbsent(anyString(), anyString(), any(Duration.class)))
                .thenAnswer(
                        invocation ->
                                store.putIfAbsent(
                                                invocation.getArgument(0),
                                                invocation.getArgument(1))
                                        == null);
        when(redis.delete(anyString()))
                .thenAnswer(invocation -> store.remove(invocation.getArgument(0)) != null);
        ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();
        cache = new LogicalExpireCache(redis, objectMapper, Runnable::run);
    }

    @Test
    void 命中缓存后不再回源() {
        AtomicInteger loads = new AtomicInteger();
        Supplier<Optional<String>> loader = () -> Optional.of("v" + loads.incrementAndGet());

        assertThat(cache.get("k", String.class, loader, Duration.ofMinutes(5))).contains("v1");
        assertThat(cache.get("k", String.class, loader, Duration.ofMinutes(5))).contains("v1");

        assertThat(loads.get()).isEqualTo(1);
    }

    @Test
    void 逻辑过期返回旧值并同步重建出新值() {
        Supplier<Optional<String>> loader = () -> Optional.of("old");
        cache.get("k", String.class, loader, Duration.ofMillis(50));

        sleep(150);

        Supplier<Optional<String>> reloader = () -> Optional.of("new");
        assertThat(cache.get("k", String.class, reloader, Duration.ofMillis(50))).contains("old");
        assertThat(cache.get("k", String.class, reloader, Duration.ofMillis(50))).contains("new");
    }

    @Test
    void 并发过期只重建一次() throws Exception {
        cache.get("k", String.class, () -> Optional.of("old"), Duration.ofMillis(50));
        sleep(120);

        AtomicInteger loads = new AtomicInteger();
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(20);
        try {
            var futures =
                    java.util.stream.IntStream.range(0, 20)
                            .mapToObj(
                                    ignored ->
                                            pool.submit(
                                                    () -> {
                                                        start.await();
                                                        return cache.get(
                                                                "k",
                                                                String.class,
                                                                () -> {
                                                                    loads.incrementAndGet();
                                                                    sleep(200);
                                                                    return Optional.of("new");
                                                                },
                                                                Duration.ofMinutes(5));
                                                    }))
                            .toList();
            start.countDown();
            for (Future<Optional<String>> future : futures) {
                assertThat(future.get(10, TimeUnit.SECONDS)).contains("old");
            }
            assertThat(loads.get()).isEqualTo(1);
            assertThat(cache.get("k", String.class, () -> Optional.of("x"), Duration.ofMinutes(5)))
                    .contains("new");
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void 空值标记不再回源() {
        AtomicInteger loads = new AtomicInteger();
        Supplier<Optional<String>> loader =
                () -> {
                    loads.incrementAndGet();
                    return Optional.empty();
                };

        assertThat(cache.get("k", String.class, loader, Duration.ofMinutes(5))).isEmpty();
        assertThat(cache.get("k", String.class, loader, Duration.ofMinutes(5))).isEmpty();

        assertThat(loads.get()).isEqualTo(1);
        assertThat(store.get("k")).isEqualTo("__NULL__");
        assertThat(timeouts.get("k")).isLessThanOrEqualTo(Duration.ofSeconds(60));
    }

    @Test
    void 场次缺失不写空值标记() {
        assertThat(
                        cache.getWithoutNullMarker(
                                "k", String.class, Optional::empty, Duration.ofMinutes(5)))
                .isEmpty();

        assertThat(store).doesNotContainKey("k");
    }

    @Test
    void 缓存不可用时直接回源() {
        StringRedisTemplate broken = mock(StringRedisTemplate.class);
        ValueOperations<String, String> ops = mock(ValueOperations.class);
        when(broken.opsForValue()).thenReturn(ops);
        when(ops.get(anyString())).thenThrow(new RuntimeException("down"));
        LogicalExpireCache degraded =
                new LogicalExpireCache(broken, new ObjectMapper(), Runnable::run);

        assertThat(degraded.get("k", String.class, () -> Optional.of("v"), Duration.ofMinutes(5)))
                .contains("v");
    }

    private static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }
}
