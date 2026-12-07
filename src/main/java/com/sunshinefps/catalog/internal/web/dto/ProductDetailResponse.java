package com.sunshinefps.catalog.internal.web.dto;

import com.sunshinefps.catalog.domain.ProductKind;
import java.util.List;

public record ProductDetailResponse(
        Long id,
        String name,
        ProductKind kind,
        Long categoryId,
        List<Long> subjectIds,
        String description,
        String coverUrl,
        boolean limited,
        Integer totalLimit,
        Integer purchaseLimit,
        List<SkuResponse> skus) {}
