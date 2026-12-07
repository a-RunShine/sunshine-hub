package com.sunshinefps.catalog.internal.web.dto;

import com.sunshinefps.catalog.domain.ProductKind;
import java.util.List;

public record ProductSummaryResponse(
        Long id,
        String name,
        ProductKind kind,
        Long categoryId,
        List<Long> subjectIds,
        String coverUrl,
        long minPrice,
        boolean limited) {}
