package com.sunshinefps.identity.internal.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RealNameRequest(
        @NotBlank @Size(max = 32) String realName,
        @NotBlank @Pattern(regexp = "^\\d{17}[\\dXx]$") String idNumber) {}
