package com.example.contentlab.service;

import com.example.contentlab.dto.ContentResponse;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.beans.factory.annotation.Autowired;
import com.example.contentlab.dto.WebtoonResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.Locale;
import java.util.Set;
import java.util.Arrays;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import java.util.function.Supplier;

@Service
public class CatalogCache {
    private static final Logger LOGGER = LoggerFactory.getLogger(CatalogCache.class);
    private static final String PREFIX = "contentlab:catalog:v1:";
    private static final String WEBTOON_GENERATION_KEY = PREFIX + "webtoon:generation";
    private static final TypeReference<List<ContentResponse>> LIST_TYPE = new TypeReference<>() {};
    private static final TypeReference<ContentResponse> DETAIL_TYPE = new TypeReference<>() {};
    private static final TypeReference<List<WebtoonResponse>> WEBTOON_LIST_TYPE = new TypeReference<>() {};

    private final ContentService catalog;
    private final StringRedisTemplate redis;
    private final JsonMapper json = JsonMapper.builder().build();
    private final boolean enabled;
    private final Duration listTtl;
    private final Duration detailTtl;
    private final Duration similarTtl;

    public CatalogCache(ContentService catalog, StringRedisTemplate redis,
            @Value("${contentlab.cache.enabled:false}") boolean enabled,
            @Value("${contentlab.cache.list-ttl:60s}") Duration listTtl,
            @Value("${contentlab.cache.detail-ttl:300s}") Duration detailTtl,
            @Value("${contentlab.cache.similar-ttl:120s}") Duration similarTtl) {
        this.catalog = catalog;
        this.redis = redis;
        this.enabled = enabled;
        this.listTtl = listTtl;
        this.detailTtl = detailTtl;
        this.similarTtl = similarTtl;
    }

    private record SearchPage(List<ContentResponse> content, long total) {}
    private static final TypeReference<SearchPage> SEARCH_TYPE = new TypeReference<>() {};
    private final ConcurrentHashMap<String, CompletableFuture<?>> pending = new ConcurrentHashMap<>();
    private Set<String> keywords = Set.of();

    @Value("${contentlab.cache.search-keywords:}")
    void configureKeywords(String configured) {
        keywords = Arrays.stream(configured.split(",")).map(String::trim)
                .map(word -> word.toLowerCase(Locale.ROOT))
                .filter(word -> !word.isBlank() && word.length() <= 64)
                .distinct().limit(16).collect(Collectors.toUnmodifiableSet());
    }

    public Page<ContentResponse> search(String keyword, String type, String ott, String sort, int page, int size) {
        String word = keyword == null || keyword.isBlank() ? "" : keyword.trim().toLowerCase(Locale.ROOT);
        Supplier<Page<ContentResponse>> query = () -> catalog.searchContents(keyword, type, ott, sort, page, size);
        if (!isEnabled(listTtl) || page != 0 || size != 20 || !"popularity".equals(sort)
                || (type != null && !type.isBlank()) || (ott != null && !ott.isBlank())
                || (!word.isEmpty() && !keywords.contains(word))
                || (word.isEmpty() && keyword != null && !keyword.isBlank())) {
            logOutcome("search:", isEnabled(listTtl) ? "bypass" : "disabled");
            return query.get();
        }
        SearchPage result = load("search:all:all:popularity:0:20:" + word, listTtl, SEARCH_TYPE, () -> {
            var fresh = query.get();
            return new SearchPage(fresh.getContent(), fresh.getTotalElements());
        });
        var order = Sort.by("popularity").descending().and(Sort.by("id", "type"));
        return new PageImpl<>(result.content(), PageRequest.of(0, 20, order), result.total());
    }

    public List<ContentResponse> list(String type) {
        if (type == null || type.isBlank()) {
            return load("list:all", listTtl, LIST_TYPE, catalog::getContents);
        }
        return load("list:type:" + type, listTtl, LIST_TYPE, () -> catalog.getContentsByType(type));
    }

    public ContentResponse detail(String type, Long id) {
        return load("detail:" + type + ":" + id, detailTtl, DETAIL_TYPE,
                () -> catalog.getContentDetail(type, id));
    }

    public List<ContentResponse> similar(String type, Long id) {
        return load("similar:" + type + ":" + id, similarTtl, LIST_TYPE,
                () -> catalog.getSimilarContents(type, id));
    }

    List<WebtoonResponse> webtoonList(String filters, Duration ttl, Supplier<List<WebtoonResponse>> fetch) {
        if (!isEnabled(ttl)) {
            return fetch.get();
        }
        String generation;
        try {
            var values = redis.opsForValue();
            generation = values.get(WEBTOON_GENERATION_KEY);
            if (generation == null) {
                String candidate = UUID.randomUUID().toString();
                generation = Boolean.TRUE.equals(values.setIfAbsent(WEBTOON_GENERATION_KEY, candidate))
                        ? candidate : values.get(WEBTOON_GENERATION_KEY);
            }
        } catch (DataAccessException ignored) {
            logOutcome("webtoon:", "unavailable");
            return fetch.get();
        }
        if (generation == null) {
            return fetch.get();
        }
        return load("webtoon:list:" + generation + ":" + filters, ttl, WEBTOON_LIST_TYPE, fetch);
    }

    private boolean isEnabled(Duration ttl) {
        return enabled && !ttl.isZero() && !ttl.isNegative();
    }

    private <T> T load(String key, Duration ttl, TypeReference<T> valueType, Supplier<T> fetch) {
        if (!isEnabled(ttl)) {
            logOutcome(key, "disabled");
            return fetch.get();
        }
        if (!key.startsWith("similar:") && !key.startsWith("search:")) {
            return readThrough(key, ttl, valueType, fetch);
        }
        // 같은 키의 요청만 진행 중인 Redis 조회와 DB 재생성을 공유한다.
        var leader = new CompletableFuture<T>();
        var active = pending.putIfAbsent(key, leader);
        if (active != null) {
            logOutcome(key, "merged");
            try {
                // 키 접두사별 반환 타입이 고정되어 있다.
                @SuppressWarnings("unchecked")
                T result = (T) active.join();
                return result;
            } catch (CompletionException error) {
                if (error.getCause() instanceof RuntimeException cause) {
                    throw cause;
                }
                throw error;
            }
        }
        try {
            T result = readThrough(key, ttl, valueType, fetch);
            leader.complete(result);
            return result;
        } catch (RuntimeException | Error error) {
            leader.completeExceptionally(error);
            throw error;
        } finally {
            pending.remove(key, leader);
        }
    }

    private <T> T readThrough(String key, Duration ttl, TypeReference<T> valueType, Supplier<T> fetch) {
        String redisKey = PREFIX + key;
        try {
            String stored = redis.opsForValue().get(redisKey);
            if (stored != null) {
                try {
                    T value = json.readValue(stored, valueType);
                    if (value != null) {
                        logOutcome(key, "hit");
                        return value;
                    }
                } catch (JacksonException ignored) {
                    // Replace invalid JSON with a fresh value from the catalog.
                }
            }
        } catch (DataAccessException ignored) {
            logOutcome(key, "unavailable");
            return fetch.get();
        }

        logOutcome(key, "miss");
        T value = fetch.get();
        if (value != null) {
            try {
                redis.opsForValue().set(redisKey, json.writeValueAsString(value), ttl);
            } catch (DataAccessException | JacksonException ignored) {
                // Keep serving the catalog when the cache write fails.
                logOutcome(key, "write-failed");
            }
        }
        return value;
    }

    private MeterRegistry metrics;

    @Autowired(required = false)
    void observeWith(MeterRegistry registry) {
        this.metrics = registry;
        // Establish a zero baseline before the first outage or expiry.
        for (String operation : List.of("list", "search", "similar", "detail", "webtoon")) {
            for (String outcome : List.of("hit", "miss", "merged", "unavailable", "write-failed")) {
                registry.counter("contentlab.cache.events", "operation", operation, "outcome", outcome);
            }
        }
    }

    private void logOutcome(String key, String outcome) {
        // Only internal operation names and outcomes. Never export the full cache key.
        String operation = key.substring(0, key.indexOf(':'));
        if (metrics != null) {
            metrics.counter("contentlab.cache.events", "operation", operation, "outcome", outcome).increment();
        }
        if (LOGGER.isDebugEnabled()) {
            LOGGER.debug("Catalog cache operation={} outcome={}", operation, outcome);
        }
    }
}
