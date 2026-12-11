package com.sunshinefps.trade.internal.service;

import com.sunshinefps.trade.domain.CampaignType;
import com.sunshinefps.trade.internal.web.dto.AllocationView;
import java.time.OffsetDateTime;

public record CampaignSnapshot(
        Long id,
        String name,
        CampaignType type,
        Long productId,
        OffsetDateTime startAt,
        OffsetDateTime endAt,
        AllocationView allocation,
        Integer campaignLimit,
        Long discountPrice) {}
