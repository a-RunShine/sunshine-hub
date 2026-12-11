package com.sunshinefps.trade.internal.web.dto;

import com.sunshinefps.trade.domain.CampaignType;
import java.time.OffsetDateTime;

public record CampaignSummaryResponse(
        Long id,
        String name,
        CampaignType type,
        Long productId,
        String productName,
        OffsetDateTime startAt,
        String coverUrl) {}
