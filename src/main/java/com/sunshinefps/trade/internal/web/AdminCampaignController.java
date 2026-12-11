package com.sunshinefps.trade.internal.web;

import com.sunshinefps.trade.internal.service.CampaignService;
import com.sunshinefps.trade.internal.web.dto.AllocationInput;
import com.sunshinefps.trade.internal.web.dto.AllocationView;
import com.sunshinefps.trade.internal.web.dto.CampaignDetailResponse;
import com.sunshinefps.trade.internal.web.dto.CampaignInput;
import com.sunshinefps.trade.internal.web.dto.RepoolResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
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

    @PutMapping("/{campaignId}/allocation")
    public AllocationView setAllocation(
            @PathVariable long campaignId, @Valid @RequestBody AllocationInput input) {
        return campaignService.setAllocation(campaignId, input.total());
    }

    @GetMapping("/{campaignId}/stats")
    public AllocationView stats(@PathVariable long campaignId) {
        return campaignService.stats(campaignId);
    }

    @PostMapping("/{campaignId}/repool")
    public RepoolResponse repool(@PathVariable long campaignId) {
        return new RepoolResponse(campaignService.repool(campaignId));
    }
}
