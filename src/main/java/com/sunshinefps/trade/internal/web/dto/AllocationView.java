package com.sunshinefps.trade.internal.web.dto;

public record AllocationView(int total, int available, int occupied, int pendingRepool, int sold) {}
