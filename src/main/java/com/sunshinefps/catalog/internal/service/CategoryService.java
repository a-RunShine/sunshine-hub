package com.sunshinefps.catalog.internal.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.sunshinefps.catalog.domain.ProductKind;
import com.sunshinefps.catalog.internal.persistence.CategoryEntity;
import com.sunshinefps.catalog.internal.persistence.CategoryMapper;
import com.sunshinefps.catalog.internal.persistence.ProductEntity;
import com.sunshinefps.catalog.internal.persistence.ProductMapper;
import com.sunshinefps.catalog.internal.web.dto.CategoryInput;
import com.sunshinefps.catalog.internal.web.dto.CategoryResponse;
import com.sunshinefps.shared.BizException;
import com.sunshinefps.shared.ErrorCode;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CategoryService {

    private final CategoryMapper categoryMapper;

    private final ProductMapper productMapper;

    public CategoryService(CategoryMapper categoryMapper, ProductMapper productMapper) {
        this.categoryMapper = categoryMapper;
        this.productMapper = productMapper;
    }

    public List<CategoryResponse> list(ProductKind kind) {
        var query =
                Wrappers.<CategoryEntity>lambdaQuery()
                        .eq(kind != null, CategoryEntity::getKind, kind)
                        .orderByAsc(CategoryEntity::getSortOrder)
                        .orderByAsc(CategoryEntity::getId);
        return categoryMapper.selectList(query).stream().map(CategoryService::toResponse).toList();
    }

    @Transactional
    public CategoryResponse create(CategoryInput input) {
        var entity = new CategoryEntity();
        entity.setName(input.name());
        entity.setKind(input.kind());
        entity.setSortOrder(input.sortOrder());
        categoryMapper.insert(entity);
        return toResponse(entity);
    }

    @Transactional
    public CategoryResponse update(Long id, CategoryInput input) {
        var entity = require(id);
        if (entity.getKind() != input.kind() && isReferenced(id)) {
            throw new BizException(ErrorCode.CATEGORY_IN_USE);
        }
        entity.setName(input.name());
        entity.setKind(input.kind());
        entity.setSortOrder(input.sortOrder());
        categoryMapper.updateById(entity);
        return toResponse(entity);
    }

    @Transactional
    public void delete(Long id) {
        require(id);
        if (isReferenced(id)) {
            throw new BizException(ErrorCode.CATEGORY_IN_USE);
        }
        categoryMapper.deleteById(id);
    }

    private boolean isReferenced(Long categoryId) {
        return productMapper.selectCount(
                        Wrappers.<ProductEntity>lambdaQuery()
                                .eq(ProductEntity::getCategoryId, categoryId))
                > 0;
    }

    private CategoryEntity require(Long id) {
        var entity = categoryMapper.selectById(id);
        if (entity == null) {
            throw new BizException(ErrorCode.CATEGORY_NOT_FOUND);
        }
        return entity;
    }

    private static CategoryResponse toResponse(CategoryEntity entity) {
        return new CategoryResponse(
                entity.getId(), entity.getName(), entity.getKind(), entity.getSortOrder());
    }
}
