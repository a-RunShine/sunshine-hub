package com.sunshinefps.trade.internal.web.dto;

import com.sunshinefps.trade.domain.CampaignStatus;
import com.sunshinefps.trade.domain.CampaignType;
import java.time.OffsetDateTime;

public record FlashCampaignDetailResponse(
        Long id,
        String name,
        CampaignType type,
        Long productId,
        OffsetDateTime startAt,
        OffsetDateTime endAt,
        CampaignStatus status,
        OffsetDateTime serverTime,
        AllocationView allocation,
        int campaignLimit,
        Integer remainingCampaignLimit,
        OffsetDateTime cooldownUntil,
        Boolean reserved)
        implements CampaignDetailResponse {}
