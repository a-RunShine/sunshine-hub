package com.sunshinefps.identity.internal.web.dto;

import jakarta.validation.constraints.NotBlank;

public record AddressInput(
        @NotBlank String receiver,
        @NotBlank String phone,
        @NotBlank String province,
        @NotBlank String city,
        @NotBlank String district,
        @NotBlank String detail) {}
