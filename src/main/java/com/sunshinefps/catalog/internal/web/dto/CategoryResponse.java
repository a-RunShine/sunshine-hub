package com.sunshinefps.catalog.internal.web.dto;

import com.sunshinefps.catalog.domain.ProductKind;

public record CategoryResponse(Long id, String name, ProductKind kind, int sortOrder) {}
