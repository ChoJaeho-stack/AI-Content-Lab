package com.example.contentlab.service;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CatalogMetricsTests {
    @Test
    void fallbackCountsOnlyTheOperationAndOutcome() {
        var redis = mock(StringRedisTemplate.class);
        var service = mock(ContentService.class);
        var ttl = Duration.ofMinutes(1);
        var cache = new CatalogCache(service, redis, true, ttl, ttl, ttl);
        var metrics = new SimpleMeterRegistry();
        try {
            cache.observeWith(metrics);
            when(redis.opsForValue()).thenThrow(new RedisConnectionFailureException("offline"));
            when(service.getSimilarContents("tv", 123456L)).thenReturn(List.of());
            assertTrue(cache.similar("tv", 123456L).isEmpty());
            verify(service).getSimilarContents("tv", 123456L);
            var counter = metrics.get("contentlab.cache.events")
                    .tags("operation", "similar", "outcome", "unavailable").counter();
            assertEquals(1, counter.count());
            assertEquals(2, counter.getId().getTags().size());
            assertFalse(metrics.getMeters().toString().contains("123456"));
        } finally {
            metrics.close();
        }
    }
}
