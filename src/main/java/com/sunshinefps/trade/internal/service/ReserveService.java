package com.sunshinefps.trade.internal.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.sunshinefps.identity.IdentityFacade;
import com.sunshinefps.shared.BizException;
import com.sunshinefps.shared.ErrorCode;
import com.sunshinefps.trade.domain.CampaignType;
import com.sunshinefps.trade.internal.persistence.CampaignEntity;
import com.sunshinefps.trade.internal.persistence.CampaignMapper;
import com.sunshinefps.trade.internal.persistence.ReserveEntity;
import com.sunshinefps.trade.internal.persistence.ReserveMapper;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReserveService {

    private final CampaignMapper campaignMapper;

    private final ReserveMapper reserveMapper;

    private final IdentityFacade identityFacade;

    public ReserveService(
            CampaignMapper campaignMapper,
            ReserveMapper reserveMapper,
            IdentityFacade identityFacade) {
        this.campaignMapper = campaignMapper;
        this.reserveMapper = reserveMapper;
        this.identityFacade = identityFacade;
    }

    @Transactional
    public void reserve(long campaignId, long accountId) {
        CampaignEntity campaign = campaignMapper.selectById(campaignId);
        if (campaign == null) {
            throw new BizException(ErrorCode.CAMPAIGN_NOT_FOUND);
        }
        if (campaign.getType() != CampaignType.FLASH) {
            throw new BizException(ErrorCode.BAD_REQUEST, "只有闪购场支持预约");
        }
        if (!LocalDateTime.now(ZoneOffset.UTC).isBefore(campaign.getStartAt())) {
            throw new BizException(ErrorCode.BAD_REQUEST, "场次已开售或已结束，不支持预约");
        }
        if (exists(campaignId, accountId)) {
            return;
        }
        var entity = new ReserveEntity();
        entity.setCampaignId(campaignId);
        entity.setAccountId(accountId);
        entity.setPurchaserHash(identityFacade.purchaserHash(accountId).orElse(null));
        try {
            reserveMapper.insert(entity);
        } catch (DuplicateKeyException e) {
            // 并发重复预约与已预约同义，按幂等成功处理。
        }
    }

    @Transactional
    public void cancel(long campaignId, long accountId) {
        reserveMapper.delete(
                Wrappers.<ReserveEntity>lambdaQuery()
                        .eq(ReserveEntity::getCampaignId, campaignId)
                        .eq(ReserveEntity::getAccountId, accountId));
    }

    public boolean exists(long campaignId, long accountId) {
        return reserveMapper.selectCount(
                        Wrappers.<ReserveEntity>lambdaQuery()
                                .eq(ReserveEntity::getCampaignId, campaignId)
                                .eq(ReserveEntity::getAccountId, accountId))
                > 0;
    }
}
