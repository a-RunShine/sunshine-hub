package com.sunshinefps.catalog.internal.web.dto;

import com.sunshinefps.catalog.domain.SubjectKind;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record SubjectInput(
        @NotBlank String name, @NotNull SubjectKind kind, @NotNull Integer sortOrder) {}
