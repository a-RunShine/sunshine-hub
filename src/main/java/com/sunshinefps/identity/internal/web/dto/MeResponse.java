package com.sunshinefps.identity.internal.web.dto;

public record MeResponse(
        Long id, String username, boolean realNameVerified, String realName, String idNumberTail) {}
