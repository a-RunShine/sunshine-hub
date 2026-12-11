package com.sunshinefps.catalog.internal.service;

import com.sunshinefps.catalog.CatalogFacade;
import com.sunshinefps.catalog.api.ProductCard;
import com.sunshinefps.catalog.api.ProductLimit;
import com.sunshinefps.catalog.internal.persistence.ProductEntity;
import com.sunshinefps.catalog.internal.persistence.ProductMapper;
import java.util.Optional;
import org.springframework.stereotype.Service;

@Service
public class CatalogFacadeImpl implements CatalogFacade {

    private final ProductMapper productMapper;

    public CatalogFacadeImpl(ProductMapper productMapper) {
        this.productMapper = productMapper;
    }

    @Override
    public Optional<ProductCard> card(long productId) {
        ProductEntity entity = productMapper.selectById(productId);
        if (entity == null) {
            return Optional.empty();
        }
        return Optional.of(new ProductCard(entity.getId(), entity.getName(), entity.getCoverUrl()));
    }

    @Override
    public Optional<ProductLimit> limitOf(long productId) {
        ProductEntity entity = productMapper.selectById(productId);
        if (entity == null) {
            return Optional.empty();
        }
        return Optional.of(new ProductLimit(entity.getTotalLimit()));
    }
}
