package com.sunshinefps.trade.internal.web.dto;

import com.sunshinefps.trade.domain.CampaignType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;

public record CampaignInput(
        @NotBlank @Size(max = 100) String name,
        @NotNull CampaignType type,
        @NotNull Long productId,
        @NotNull OffsetDateTime startAt,
        OffsetDateTime endAt,
        Long discountPrice,
        Integer campaignLimit) {}
