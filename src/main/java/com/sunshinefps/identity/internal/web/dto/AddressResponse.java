package com.sunshinefps.identity.internal.web.dto;

public record AddressResponse(
        Long id,
        String receiver,
        String phone,
        String province,
        String city,
        String district,
        String detail,
        boolean isDefault) {}
