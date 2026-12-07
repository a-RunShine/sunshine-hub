package com.sunshinefps.catalog.internal.web.dto;

import com.sunshinefps.catalog.domain.ProductKind;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record ProductInput(
        @NotBlank @Size(max = 100) String name,
        @NotNull ProductKind kind,
        @NotNull Long categoryId,
        List<Long> subjectIds,
        @NotBlank String description,
        @NotBlank String coverUrl,
        Integer totalLimit,
        Integer purchaseLimit) {}
