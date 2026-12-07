package com.sunshinefps.catalog.internal.web.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.Map;

public record SkuInput(
        @NotBlank String name,
        @NotNull Long price,
        @NotNull @Min(0) Integer stock,
        Map<String, String> attrs) {}
