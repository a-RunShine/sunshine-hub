package com.sunshinefps.catalog.internal.service;

import com.sunshinefps.catalog.domain.ProductKind;

public record ProductSearchCriteria(
        ProductKind kind, Long categoryId, Long subjectId, String keyword, Boolean limited) {}
