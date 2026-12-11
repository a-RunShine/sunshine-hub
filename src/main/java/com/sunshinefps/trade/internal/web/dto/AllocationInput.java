package com.sunshinefps.trade.internal.web.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record AllocationInput(@NotNull @Min(1) Integer total) {}
