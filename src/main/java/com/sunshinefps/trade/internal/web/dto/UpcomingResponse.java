package com.sunshinefps.trade.internal.web.dto;

import java.time.OffsetDateTime;
import java.util.List;

public record UpcomingResponse(OffsetDateTime serverTime, List<CampaignSummaryResponse> items) {}
