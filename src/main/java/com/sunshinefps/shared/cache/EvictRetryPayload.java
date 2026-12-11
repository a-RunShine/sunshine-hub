package com.sunshinefps.shared.cache;

public record EvictRetryPayload(String key, int attempt) {}
