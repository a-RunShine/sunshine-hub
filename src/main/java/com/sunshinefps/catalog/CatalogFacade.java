package com.sunshinefps.catalog;

import com.sunshinefps.catalog.api.ProductCard;
import com.sunshinefps.catalog.api.ProductLimit;
import java.util.Optional;

public interface CatalogFacade {

    Optional<ProductCard> card(long productId);

    Optional<ProductLimit> limitOf(long productId);
}
