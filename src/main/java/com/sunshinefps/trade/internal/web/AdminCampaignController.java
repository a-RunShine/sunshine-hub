package com.sunshinefps.trade.internal.web;

import com.sunshinefps.trade.internal.service.CampaignService;
import com.sunshinefps.trade.internal.web.dto.CampaignDetailResponse;
import com.sunshinefps.trade.internal.web.dto.CampaignInput;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/admin/campaigns")
public class AdminCampaignController {

    private final CampaignService campaignService;

    public AdminCampaignController(CampaignService campaignService) {
        this.campaignService = campaignService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CampaignDetailResponse create(@Valid @RequestBody CampaignInput input) {
        return campaignService.create(input);
    }
}
