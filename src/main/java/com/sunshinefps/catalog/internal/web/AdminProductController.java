package com.sunshinefps.catalog.internal.web;

import com.sunshinefps.catalog.internal.service.ProductService;
import com.sunshinefps.catalog.internal.web.dto.ProductDetailResponse;
import com.sunshinefps.catalog.internal.web.dto.ProductInput;
import com.sunshinefps.catalog.internal.web.dto.SkuInput;
import com.sunshinefps.catalog.internal.web.dto.SkuResponse;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/admin/products")
public class AdminProductController {

    private final ProductService productService;

    public AdminProductController(ProductService productService) {
        this.productService = productService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProductDetailResponse create(@Valid @RequestBody ProductInput input) {
        return productService.create(input);
    }

    @PutMapping("/{productId}")
    public ProductDetailResponse update(
            @PathVariable Long productId, @Valid @RequestBody ProductInput input) {
        return productService.update(productId, input);
    }

    @PostMapping("/{productId}/skus")
    @ResponseStatus(HttpStatus.CREATED)
    public List<SkuResponse> appendSkus(
            @PathVariable Long productId, @Valid @RequestBody List<SkuInput> inputs) {
        return productService.appendSkus(productId, inputs);
    }
}
