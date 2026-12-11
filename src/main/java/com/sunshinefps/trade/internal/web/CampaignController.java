package com.sunshinefps.trade.internal.web;

import com.sunshinefps.identity.IdentityFacade;
import com.sunshinefps.shared.BizException;
import com.sunshinefps.shared.ErrorCode;
import com.sunshinefps.trade.internal.service.CampaignService;
import com.sunshinefps.trade.internal.service.ReserveService;
import com.sunshinefps.trade.internal.web.dto.CampaignDetailResponse;
import com.sunshinefps.trade.internal.web.dto.UpcomingResponse;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/campaigns")
public class CampaignController {

    private final CampaignService campaignService;

    private final ReserveService reserveService;

    private final IdentityFacade identityFacade;

    public CampaignController(
            CampaignService campaignService,
            ReserveService reserveService,
            IdentityFacade identityFacade) {
        this.campaignService = campaignService;
        this.reserveService = reserveService;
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

    @PostMapping("/{campaignId}/reserve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reserve(@PathVariable long campaignId) {
        reserveService.reserve(campaignId, requireAccount());
    }

    @DeleteMapping("/{campaignId}/reserve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@PathVariable long campaignId) {
        reserveService.cancel(campaignId, requireAccount());
    }

    private long requireAccount() {
        return identityFacade
                .currentAccountId()
                .orElseThrow(() -> new BizException(ErrorCode.UNAUTHORIZED));
    }
}
