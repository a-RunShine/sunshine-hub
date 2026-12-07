package com.sunshinefps.catalog.internal.web;

import com.sunshinefps.catalog.domain.ProductKind;
import com.sunshinefps.catalog.domain.SubjectKind;
import com.sunshinefps.catalog.internal.service.CategoryService;
import com.sunshinefps.catalog.internal.service.ProductSearchCriteria;
import com.sunshinefps.catalog.internal.service.ProductService;
import com.sunshinefps.catalog.internal.service.SubjectService;
import com.sunshinefps.catalog.internal.web.dto.CategoryResponse;
import com.sunshinefps.catalog.internal.web.dto.ProductDetailResponse;
import com.sunshinefps.catalog.internal.web.dto.ProductPageResponse;
import com.sunshinefps.catalog.internal.web.dto.SubjectResponse;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class CatalogController {

    private final CategoryService categoryService;

    private final SubjectService subjectService;

    private final ProductService productService;

    public CatalogController(
            CategoryService categoryService,
            SubjectService subjectService,
            ProductService productService) {
        this.categoryService = categoryService;
        this.subjectService = subjectService;
        this.productService = productService;
    }

    @GetMapping("/categories")
    public List<CategoryResponse> categories(@RequestParam(required = false) ProductKind kind) {
        return categoryService.list(kind);
    }

    @GetMapping("/subjects")
    public List<SubjectResponse> subjects(@RequestParam(required = false) SubjectKind kind) {
        return subjectService.list(kind);
    }

    @GetMapping("/products")
    public ProductPageResponse products(
            @RequestParam(required = false) ProductKind kind,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) Long subjectId,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Boolean limited,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size) {
        var criteria = new ProductSearchCriteria(kind, categoryId, subjectId, keyword, limited);
        return productService.search(criteria, page, size);
    }

    @GetMapping("/products/{productId}")
    public ProductDetailResponse product(@PathVariable Long productId) {
        return productService.detail(productId);
    }
}
