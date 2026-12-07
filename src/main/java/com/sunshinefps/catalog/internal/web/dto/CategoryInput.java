package com.sunshinefps.catalog.internal.web.dto;

import com.sunshinefps.catalog.domain.ProductKind;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record CategoryInput(
        @NotBlank String name, @NotNull ProductKind kind, @NotNull Integer sortOrder) {}
