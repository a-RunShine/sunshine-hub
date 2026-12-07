package com.sunshinefps.catalog.internal.web.dto;

import java.util.Map;

public record SkuResponse(Long id, String name, Map<String, String> attrs, long price, int stock) {}
