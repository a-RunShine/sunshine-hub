package com.sunshinefps.catalog.internal.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sunshinefps.catalog.domain.ProductKind;
import com.sunshinefps.catalog.internal.persistence.CategoryEntity;
import com.sunshinefps.catalog.internal.persistence.CategoryMapper;
import com.sunshinefps.catalog.internal.persistence.ProductEntity;
import com.sunshinefps.catalog.internal.persistence.ProductMapper;
import com.sunshinefps.catalog.internal.persistence.ProductSubjectEntity;
import com.sunshinefps.catalog.internal.persistence.ProductSubjectMapper;
import com.sunshinefps.catalog.internal.persistence.SkuEntity;
import com.sunshinefps.catalog.internal.persistence.SkuMapper;
import com.sunshinefps.catalog.internal.persistence.SubjectEntity;
import com.sunshinefps.catalog.internal.persistence.SubjectMapper;
import com.sunshinefps.catalog.internal.web.dto.ProductDetailResponse;
import com.sunshinefps.catalog.internal.web.dto.ProductInput;
import com.sunshinefps.catalog.internal.web.dto.ProductPageResponse;
import com.sunshinefps.catalog.internal.web.dto.ProductSummaryResponse;
import com.sunshinefps.catalog.internal.web.dto.SkuInput;
import com.sunshinefps.catalog.internal.web.dto.SkuResponse;
import com.sunshinefps.shared.BizException;
import com.sunshinefps.shared.ErrorCode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProductService {

    private final ProductMapper productMapper;

    private final CategoryMapper categoryMapper;

    private final SubjectMapper subjectMapper;

    private final SkuMapper skuMapper;

    private final ProductSubjectMapper productSubjectMapper;

    private final ObjectMapper objectMapper;

    public ProductService(
            ProductMapper productMapper,
            CategoryMapper categoryMapper,
            SubjectMapper subjectMapper,
            SkuMapper skuMapper,
            ProductSubjectMapper productSubjectMapper,
            ObjectMapper objectMapper) {
        this.productMapper = productMapper;
        this.categoryMapper = categoryMapper;
        this.subjectMapper = subjectMapper;
        this.skuMapper = skuMapper;
        this.productSubjectMapper = productSubjectMapper;
        this.objectMapper = objectMapper;
    }

    public ProductPageResponse search(
            ProductKind kind,
            Long categoryId,
            Long subjectId,
            String keyword,
            Boolean limited,
            int page,
            int size) {
        if (page < 1) {
            throw new BizException(ErrorCode.BAD_REQUEST, "page 必须大于等于 1");
        }
        if (size < 1 || size > 50) {
            throw new BizException(ErrorCode.BAD_REQUEST, "size 必须在 1 到 50 之间");
        }
        long total =
                productMapper.selectCount(
                        buildQuery(kind, categoryId, subjectId, keyword, limited));
        var products =
                productMapper.selectList(
                        buildQuery(kind, categoryId, subjectId, keyword, limited)
                                .orderByAsc(ProductEntity::getId)
                                .last("LIMIT " + size + " OFFSET " + ((long) (page - 1) * size)));
        var productIds = products.stream().map(ProductEntity::getId).toList();
        var subjectIdsByProduct = subjectIdsByProduct(productIds);
        var minPrices = minPricesByProduct(productIds);
        var items =
                products.stream()
                        .map(
                                product ->
                                        new ProductSummaryResponse(
                                                product.getId(),
                                                product.getName(),
                                                product.getKind(),
                                                product.getCategoryId(),
                                                subjectIdsByProduct.getOrDefault(
                                                        product.getId(), List.of()),
                                                product.getCoverUrl(),
                                                minPrices.getOrDefault(product.getId(), 0L),
                                                product.getTotalLimit() != null))
                        .toList();
        return new ProductPageResponse(items, page, size, total);
    }

    private static LambdaQueryWrapper<ProductEntity> buildQuery(
            ProductKind kind, Long categoryId, Long subjectId, String keyword, Boolean limited) {
        var query = Wrappers.<ProductEntity>lambdaQuery();
        query.eq(kind != null, ProductEntity::getKind, kind);
        query.eq(categoryId != null, ProductEntity::getCategoryId, categoryId);
        if (limited != null) {
            if (limited) {
                query.isNotNull(ProductEntity::getTotalLimit);
            } else {
                query.isNull(ProductEntity::getTotalLimit);
            }
        }
        String normalizedKeyword = keyword == null ? "" : keyword.strip();
        if (!normalizedKeyword.isEmpty()) {
            String lower = normalizedKeyword.toLowerCase(Locale.ROOT);
            query.apply(
                    "(LOWER(name) LIKE CONCAT('%', {0}, '%')"
                            + " OR LOWER(COALESCE(description, '')) LIKE CONCAT('%', {0}, '%'))",
                    lower);
        }
        if (subjectId != null) {
            query.exists(
                    "SELECT 1 FROM t_product_subject ps"
                            + " WHERE ps.product_id = t_product.id AND ps.subject_id = {0}",
                    subjectId);
        }
        return query;
    }

    public ProductDetailResponse detail(Long productId) {
        return toDetail(requireProduct(productId));
    }

    @Transactional
    public ProductDetailResponse create(ProductInput input) {
        CategoryEntity category = requireCategory(input.categoryId());
        if (category.getKind() != input.kind()) {
            throw new BizException(ErrorCode.CATEGORY_KIND_MISMATCH);
        }
        List<Long> subjectIds = normalizeSubjectIds(input.subjectIds());
        validateSubjects(subjectIds);

        var entity = new ProductEntity();
        apply(entity, input);
        productMapper.insert(entity);
        linkSubjects(entity.getId(), subjectIds);
        return toDetail(entity);
    }

    @Transactional
    public ProductDetailResponse update(Long productId, ProductInput input) {
        ProductEntity entity = requireProduct(productId);
        CategoryEntity category = requireCategory(input.categoryId());
        if (category.getKind() != input.kind()) {
            throw new BizException(ErrorCode.CATEGORY_KIND_MISMATCH);
        }
        List<Long> subjectIds = normalizeSubjectIds(input.subjectIds());
        validateSubjects(subjectIds);

        apply(entity, input);
        productMapper.updateById(entity);
        productSubjectMapper.delete(
                Wrappers.<ProductSubjectEntity>lambdaQuery()
                        .eq(ProductSubjectEntity::getProductId, productId));
        linkSubjects(productId, subjectIds);
        return toDetail(entity);
    }

    @Transactional
    public List<SkuResponse> appendSkus(Long productId, List<SkuInput> inputs) {
        requireProduct(productId);
        if (inputs == null) {
            throw new BizException(ErrorCode.BAD_REQUEST, "规格列表不能为空");
        }
        var responses = new ArrayList<SkuResponse>(inputs.size());
        for (SkuInput input : inputs) {
            validateSkuInput(input);
            var entity = new SkuEntity();
            entity.setProductId(productId);
            entity.setName(input.name());
            entity.setAttrs(writeAttrs(input.attrs()));
            entity.setPrice(input.price());
            entity.setStock(input.stock());
            skuMapper.insert(entity);
            responses.add(toSkuResponse(entity));
        }
        return responses;
    }

    private ProductDetailResponse toDetail(ProductEntity entity) {
        List<Long> subjectIds =
                subjectIdsByProduct(List.of(entity.getId()))
                        .getOrDefault(entity.getId(), List.of());
        List<SkuResponse> skus =
                skuMapper
                        .selectList(
                                Wrappers.<SkuEntity>lambdaQuery()
                                        .eq(SkuEntity::getProductId, entity.getId())
                                        .orderByAsc(SkuEntity::getId))
                        .stream()
                        .map(this::toSkuResponse)
                        .toList();
        return new ProductDetailResponse(
                entity.getId(),
                entity.getName(),
                entity.getKind(),
                entity.getCategoryId(),
                subjectIds,
                entity.getDescription(),
                entity.getCoverUrl(),
                entity.getTotalLimit() != null,
                entity.getTotalLimit(),
                entity.getPurchaseLimit(),
                skus);
    }

    private SkuResponse toSkuResponse(SkuEntity entity) {
        return new SkuResponse(
                entity.getId(),
                entity.getName(),
                parseAttrs(entity.getAttrs()),
                entity.getPrice(),
                entity.getStock());
    }

    private static void validateSkuInput(SkuInput input) {
        if (input == null
                || input.name() == null
                || input.name().isBlank()
                || input.price() == null
                || input.stock() == null) {
            throw new BizException(ErrorCode.BAD_REQUEST, "规格参数不合法");
        }
    }

    private String writeAttrs(Map<String, String> attrs) {
        if (attrs == null || attrs.isEmpty()) {
            return "{}";
        }
        try {
            return objectMapper.writeValueAsString(attrs);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("规格属性无法序列化为 JSON", e);
        }
    }

    private Map<String, String> parseAttrs(String attrs) {
        if (attrs == null || attrs.isBlank()) {
            return Map.of();
        }
        try {
            return objectMapper.readValue(attrs, new TypeReference<Map<String, String>>() {});
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("规格属性不是合法的 JSON 对象", e);
        }
    }

    private Map<Long, List<Long>> subjectIdsByProduct(List<Long> productIds) {
        if (productIds.isEmpty()) {
            return Map.of();
        }
        return productSubjectMapper
                .selectList(
                        Wrappers.<ProductSubjectEntity>lambdaQuery()
                                .in(ProductSubjectEntity::getProductId, productIds)
                                .orderByAsc(ProductSubjectEntity::getSubjectId))
                .stream()
                .collect(
                        Collectors.groupingBy(
                                ProductSubjectEntity::getProductId,
                                Collectors.mapping(
                                        ProductSubjectEntity::getSubjectId, Collectors.toList())));
    }

    private Map<Long, Long> minPricesByProduct(List<Long> productIds) {
        if (productIds.isEmpty()) {
            return Map.of();
        }
        return skuMapper
                .selectList(
                        Wrappers.<SkuEntity>lambdaQuery().in(SkuEntity::getProductId, productIds))
                .stream()
                .collect(Collectors.toMap(SkuEntity::getProductId, SkuEntity::getPrice, Math::min));
    }

    private static List<Long> normalizeSubjectIds(List<Long> subjectIds) {
        if (subjectIds == null) {
            return List.of();
        }
        return subjectIds.stream().filter(Objects::nonNull).distinct().sorted().toList();
    }

    private void validateSubjects(List<Long> subjectIds) {
        if (subjectIds.isEmpty()) {
            return;
        }
        long found =
                subjectMapper.selectCount(
                        Wrappers.<SubjectEntity>lambdaQuery().in(SubjectEntity::getId, subjectIds));
        if (found != subjectIds.size()) {
            throw new BizException(ErrorCode.SUBJECT_NOT_FOUND);
        }
    }

    private void linkSubjects(Long productId, List<Long> subjectIds) {
        for (Long subjectId : subjectIds) {
            var link = new ProductSubjectEntity();
            link.setProductId(productId);
            link.setSubjectId(subjectId);
            productSubjectMapper.insert(link);
        }
    }

    private static void apply(ProductEntity entity, ProductInput input) {
        entity.setName(input.name());
        entity.setKind(input.kind());
        entity.setCategoryId(input.categoryId());
        entity.setDescription(input.description());
        entity.setCoverUrl(input.coverUrl());
        entity.setTotalLimit(input.totalLimit());
        entity.setPurchaseLimit(input.purchaseLimit());
    }

    private CategoryEntity requireCategory(Long categoryId) {
        CategoryEntity category = categoryMapper.selectById(categoryId);
        if (category == null) {
            throw new BizException(ErrorCode.CATEGORY_NOT_FOUND);
        }
        return category;
    }

    private ProductEntity requireProduct(Long productId) {
        ProductEntity product = productMapper.selectById(productId);
        if (product == null) {
            throw new BizException(ErrorCode.PRODUCT_NOT_FOUND);
        }
        return product;
    }
}
