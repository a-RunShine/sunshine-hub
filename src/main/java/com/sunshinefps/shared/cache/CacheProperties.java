package com.sunshinefps.shared.cache;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "sunshine.cache")
public class CacheProperties {

    private Duration productDetailLogicalTtl = Duration.ofMinutes(5);

    private Duration campaignDetailLogicalTtl = Duration.ofSeconds(10);

    public Duration getProductDetailLogicalTtl() {
        return productDetailLogicalTtl;
    }

    public void setProductDetailLogicalTtl(Duration productDetailLogicalTtl) {
        this.productDetailLogicalTtl = productDetailLogicalTtl;
    }

    public Duration getCampaignDetailLogicalTtl() {
        return campaignDetailLogicalTtl;
    }

    public void setCampaignDetailLogicalTtl(Duration campaignDetailLogicalTtl) {
        this.campaignDetailLogicalTtl = campaignDetailLogicalTtl;
    }
}
