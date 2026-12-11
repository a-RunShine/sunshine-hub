package com.sunshinefps.trade.internal.web;

import com.sunshinefps.identity.IdentityFacade;
import com.sunshinefps.trade.internal.service.CampaignService;
import com.sunshinefps.trade.internal.web.dto.CampaignDetailResponse;
import com.sunshinefps.trade.internal.web.dto.UpcomingResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/campaigns")
public class CampaignController {

    private final CampaignService campaignService;

    private final IdentityFacade identityFacade;

    public CampaignController(CampaignService campaignService, IdentityFacade identityFacade) {
        this.campaignService = campaignService;
        this.identityFacade = identityFacade;
    }

    @GetMapping("/upcoming")
    public UpcomingResponse upcoming() {
        return campaignService.upcoming();
    }

    @GetMapping("/{campaignId}")
    public CampaignDetailResponse detail(@PathVariable long campaignId) {
        return campaignService.detail(campaignId, identityFacade.currentAccountId());
    }
}
