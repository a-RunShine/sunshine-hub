package com.sunshinefps.catalog;

import com.sunshinefps.catalog.api.ProductCard;
import java.util.Optional;

public interface CatalogFacade {

    Optional<ProductCard> card(long productId);
}
