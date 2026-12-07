package com.sunshinefps.catalog.internal.web.dto;

import com.sunshinefps.catalog.domain.SubjectKind;

public record SubjectResponse(Long id, String name, SubjectKind kind, int sortOrder) {}
