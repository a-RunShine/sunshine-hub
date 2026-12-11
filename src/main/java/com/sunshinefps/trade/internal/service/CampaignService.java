package com.sunshinefps.trade.internal.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.sunshinefps.catalog.CatalogFacade;
import com.sunshinefps.shared.BizException;
import com.sunshinefps.shared.ErrorCode;
import com.sunshinefps.trade.domain.CampaignStatus;
import com.sunshinefps.trade.domain.CampaignType;
import com.sunshinefps.trade.internal.persistence.AllocationEntity;
import com.sunshinefps.trade.internal.persistence.AllocationMapper;
import com.sunshinefps.trade.internal.persistence.CampaignEntity;
import com.sunshinefps.trade.internal.persistence.CampaignMapper;
import com.sunshinefps.trade.internal.web.dto.AllocationView;
import com.sunshinefps.trade.internal.web.dto.CampaignDetailResponse;
import com.sunshinefps.trade.internal.web.dto.CampaignInput;
import com.sunshinefps.trade.internal.web.dto.CampaignSummaryResponse;
import com.sunshinefps.trade.internal.web.dto.FlashCampaignDetailResponse;
import com.sunshinefps.trade.internal.web.dto.SimpleCampaignDetailResponse;
import com.sunshinefps.trade.internal.web.dto.UpcomingResponse;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CampaignService {

    private final CampaignMapper campaignMapper;

    private final AllocationMapper allocationMapper;

    private final CatalogFacade catalogFacade;

    public CampaignService(
            CampaignMapper campaignMapper,
            AllocationMapper allocationMapper,
            CatalogFacade catalogFacade) {
        this.campaignMapper = campaignMapper;
        this.allocationMapper = allocationMapper;
        this.catalogFacade = catalogFacade;
    }

    @Transactional
    public CampaignDetailResponse create(CampaignInput input) {
        if (catalogFacade.card(input.productId()).isEmpty()) {
            throw new BizException(ErrorCode.BAD_REQUEST, "商品不存在");
        }
        if (input.endAt() != null && !input.endAt().isAfter(input.startAt())) {
            throw new BizException(ErrorCode.BAD_REQUEST, "结束时间必须晚于开始时间");
        }
        var entity = new CampaignEntity();
        entity.setName(input.name());
        entity.setType(input.type());
        entity.setProductId(input.productId());
        entity.setStartAt(toUtcLocal(input.startAt()));
        entity.setEndAt(input.endAt() == null ? null : toUtcLocal(input.endAt()));
        switch (input.type()) {
            case FLASH -> {
                int limit = input.campaignLimit() == null ? 1 : input.campaignLimit();
                if (limit < 1) {
                    throw new BizException(ErrorCode.BAD_REQUEST, "本场额度必须大于等于 1");
                }
                entity.setCampaignLimit(limit);
                entity.setDiscountPrice(null);
            }
            case NORMAL -> {
                entity.setCampaignLimit(null);
                entity.setDiscountPrice(null);
            }
            case DISCOUNT -> {
                entity.setCampaignLimit(null);
                if (input.discountPrice() == null || input.discountPrice() <= 0) {
                    throw new BizException(ErrorCode.BAD_REQUEST, "折扣价必须大于 0");
                }
                entity.setDiscountPrice(input.discountPrice());
            }
            default -> throw new BizException(ErrorCode.BAD_REQUEST, "场次类型不支持");
        }
        campaignMapper.insert(entity);
        if (entity.getType() == CampaignType.FLASH) {
            var allocation = new AllocationEntity();
            allocation.setCampaignId(entity.getId());
            allocation.setTotal(0);
            allocation.setAvailable(0);
            allocation.setOccupied(0);
            allocation.setPendingRepool(0);
            allocation.setSold(0);
            allocation.setVersion(0);
            allocationMapper.insert(allocation);
        }
        return toDetail(entity, loadAllocation(entity.getId()), Optional.empty());
    }

    public CampaignDetailResponse detail(long campaignId, Optional<Long> accountId) {
        CampaignEntity entity = campaignMapper.selectById(campaignId);
        if (entity == null) {
            throw new BizException(ErrorCode.CAMPAIGN_NOT_FOUND);
        }
        return toDetail(entity, loadAllocation(entity.getId()), accountId);
    }

    public UpcomingResponse upcoming() {
        LocalDateTime nowLocal = LocalDateTime.now(ZoneOffset.UTC);
        OffsetDateTime now = toOffset(nowLocal);
        var entities =
                campaignMapper.selectList(
                        Wrappers.<CampaignEntity>lambdaQuery()
                                .gt(CampaignEntity::getStartAt, nowLocal)
                                .orderByAsc(CampaignEntity::getStartAt)
                                .orderByAsc(CampaignEntity::getId));
        var items =
                entities.stream()
                        .map(
                                entity -> {
                                    var card = catalogFacade.card(entity.getProductId());
                                    return new CampaignSummaryResponse(
                                            entity.getId(),
                                            entity.getName(),
                                            entity.getType(),
                                            entity.getProductId(),
                                            card.map(c -> c.name()).orElse(""),
                                            toOffset(entity.getStartAt()),
                                            card.map(c -> c.coverUrl()).orElse(""));
                                })
                        .toList();
        return new UpcomingResponse(now, items);
    }

    private AllocationEntity loadAllocation(long campaignId) {
        return allocationMapper.selectOne(
                Wrappers.<AllocationEntity>lambdaQuery()
                        .eq(AllocationEntity::getCampaignId, campaignId));
    }

    private static CampaignDetailResponse toDetail(
            CampaignEntity entity, AllocationEntity allocation, Optional<Long> accountId) {
        LocalDateTime nowLocal = LocalDateTime.now(ZoneOffset.UTC);
        OffsetDateTime now = toOffset(nowLocal);
        CampaignStatus status = statusOf(entity.getStartAt(), entity.getEndAt(), nowLocal);
        OffsetDateTime startAt = toOffset(entity.getStartAt());
        OffsetDateTime endAt = entity.getEndAt() == null ? null : toOffset(entity.getEndAt());
        Boolean reserved = accountId.map(id -> false).orElse(null);
        switch (entity.getType()) {
            case FLASH -> {
                return new FlashCampaignDetailResponse(
                        entity.getId(),
                        entity.getName(),
                        entity.getType(),
                        entity.getProductId(),
                        startAt,
                        endAt,
                        status,
                        now,
                        toView(allocation),
                        entity.getCampaignLimit(),
                        accountId.map(id -> entity.getCampaignLimit()).orElse(null),
                        null,
                        reserved);
            }
            case NORMAL, DISCOUNT -> {
                return new SimpleCampaignDetailResponse(
                        entity.getId(),
                        entity.getName(),
                        entity.getType(),
                        entity.getProductId(),
                        startAt,
                        endAt,
                        status,
                        now,
                        entity.getDiscountPrice(),
                        reserved);
            }
            default -> throw new IllegalStateException("未知的场次类型");
        }
    }

    private static AllocationView toView(AllocationEntity allocation) {
        if (allocation == null) {
            return new AllocationView(0, 0, 0, 0, 0);
        }
        return new AllocationView(
                zeroOf(allocation.getTotal()),
                zeroOf(allocation.getAvailable()),
                zeroOf(allocation.getOccupied()),
                zeroOf(allocation.getPendingRepool()),
                zeroOf(allocation.getSold()));
    }

    private static int zeroOf(Integer value) {
        return value == null ? 0 : value;
    }

    private static CampaignStatus statusOf(
            LocalDateTime startAt, LocalDateTime endAt, LocalDateTime now) {
        if (now.isBefore(startAt)) {
            return CampaignStatus.UPCOMING;
        }
        if (endAt != null && !now.isBefore(endAt)) {
            return CampaignStatus.ENDED;
        }
        return CampaignStatus.ONGOING;
    }

    private static OffsetDateTime toOffset(LocalDateTime value) {
        return OffsetDateTime.of(value, ZoneOffset.UTC);
    }

    private static LocalDateTime toUtcLocal(OffsetDateTime value) {
        return LocalDateTime.ofInstant(value.toInstant(), ZoneOffset.UTC);
    }
}
