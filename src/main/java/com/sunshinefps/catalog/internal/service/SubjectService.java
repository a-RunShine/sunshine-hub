package com.sunshinefps.catalog.internal.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.sunshinefps.catalog.domain.SubjectKind;
import com.sunshinefps.catalog.internal.persistence.ProductSubjectEntity;
import com.sunshinefps.catalog.internal.persistence.ProductSubjectMapper;
import com.sunshinefps.catalog.internal.persistence.SubjectEntity;
import com.sunshinefps.catalog.internal.persistence.SubjectMapper;
import com.sunshinefps.catalog.internal.web.dto.SubjectInput;
import com.sunshinefps.catalog.internal.web.dto.SubjectResponse;
import com.sunshinefps.shared.BizException;
import com.sunshinefps.shared.ErrorCode;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SubjectService {

    private final SubjectMapper subjectMapper;

    private final ProductSubjectMapper productSubjectMapper;

    public SubjectService(SubjectMapper subjectMapper, ProductSubjectMapper productSubjectMapper) {
        this.subjectMapper = subjectMapper;
        this.productSubjectMapper = productSubjectMapper;
    }

    public List<SubjectResponse> list(SubjectKind kind) {
        var query =
                Wrappers.<SubjectEntity>lambdaQuery()
                        .eq(kind != null, SubjectEntity::getKind, kind)
                        .orderByAsc(SubjectEntity::getSortOrder)
                        .orderByAsc(SubjectEntity::getId);
        return subjectMapper.selectList(query).stream().map(SubjectService::toResponse).toList();
    }

    @Transactional
    public SubjectResponse create(SubjectInput input) {
        var entity = new SubjectEntity();
        entity.setName(input.name());
        entity.setKind(input.kind());
        entity.setSortOrder(input.sortOrder());
        subjectMapper.insert(entity);
        return toResponse(entity);
    }

    @Transactional
    public SubjectResponse update(Long id, SubjectInput input) {
        var entity = require(id);
        entity.setName(input.name());
        entity.setKind(input.kind());
        entity.setSortOrder(input.sortOrder());
        subjectMapper.updateById(entity);
        return toResponse(entity);
    }

    @Transactional
    public void delete(Long id) {
        require(id);
        boolean referenced =
                productSubjectMapper.selectCount(
                                Wrappers.<ProductSubjectEntity>lambdaQuery()
                                        .eq(ProductSubjectEntity::getSubjectId, id))
                        > 0;
        if (referenced) {
            throw new BizException(ErrorCode.SUBJECT_IN_USE);
        }
        subjectMapper.deleteById(id);
    }

    private SubjectEntity require(Long id) {
        var entity = subjectMapper.selectById(id);
        if (entity == null) {
            throw new BizException(ErrorCode.SUBJECT_NOT_FOUND);
        }
        return entity;
    }

    private static SubjectResponse toResponse(SubjectEntity entity) {
        return new SubjectResponse(
                entity.getId(), entity.getName(), entity.getKind(), entity.getSortOrder());
    }
}
