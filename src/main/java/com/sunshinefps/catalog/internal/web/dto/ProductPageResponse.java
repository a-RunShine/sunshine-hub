package com.sunshinefps.catalog.internal.web.dto;

import java.util.List;

public record ProductPageResponse(
        List<ProductSummaryResponse> items, int page, int size, long total) {}
