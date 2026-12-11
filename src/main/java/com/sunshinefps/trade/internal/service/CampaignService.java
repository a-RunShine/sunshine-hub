package com.sunshinefps.trade.internal.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.sunshinefps.catalog.CatalogFacade;
import com.sunshinefps.shared.BizException;
import com.sunshinefps.shared.ErrorCode;
import com.sunshinefps.shared.cache.CacheProperties;
import com.sunshinefps.shared.cache.EvictRetryPayload;
import com.sunshinefps.shared.cache.LogicalExpireCache;
import com.sunshinefps.shared.messaging.MessagePublisher;
import com.sunshinefps.shared.messaging.MessageRoute;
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
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class CampaignService {

    private static final Logger log = LoggerFactory.getLogger(CampaignService.class);

    private final CampaignMapper campaignMapper;

    private final AllocationMapper allocationMapper;

    private final CatalogFacade catalogFacade;

    private final LogicalExpireCache cache;

    private final CacheProperties cacheProperties;

    private final MessagePublisher publisher;

    public CampaignService(
            CampaignMapper campaignMapper,
            AllocationMapper allocationMapper,
            CatalogFacade catalogFacade,
            LogicalExpireCache cache,
            CacheProperties cacheProperties,
            MessagePublisher publisher) {
        this.campaignMapper = campaignMapper;
        this.allocationMapper = allocationMapper;
        this.catalogFacade = catalogFacade;
        this.cache = cache;
        this.cacheProperties = cacheProperties;
        this.publisher = publisher;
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
        evictAfterCommit("campaign:detail:" + entity.getId());
        return toDetail(snapshotOf(entity), Optional.empty());
    }

    public CampaignDetailResponse detail(long campaignId, Optional<Long> accountId) {
        CampaignSnapshot snapshot =
                cache.getWithoutNullMarker(
                                "campaign:detail:" + campaignId,
                                CampaignSnapshot.class,
                                () -> loadSnapshot(campaignId),
                                cacheProperties.getCampaignDetailLogicalTtl())
                        .orElseThrow(() -> new BizException(ErrorCode.CAMPAIGN_NOT_FOUND));
        return toDetail(snapshot, accountId);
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

    private Optional<CampaignSnapshot> loadSnapshot(long campaignId) {
        CampaignEntity entity = campaignMapper.selectById(campaignId);
        if (entity == null) {
            return Optional.empty();
        }
        return Optional.of(snapshotOf(entity));
    }

    private CampaignSnapshot snapshotOf(CampaignEntity entity) {
        return new CampaignSnapshot(
                entity.getId(),
                entity.getName(),
                entity.getType(),
                entity.getProductId(),
                toOffset(entity.getStartAt()),
                entity.getEndAt() == null ? null : toOffset(entity.getEndAt()),
                toView(loadAllocation(entity.getId())),
                entity.getCampaignLimit(),
                entity.getDiscountPrice());
    }

    private void evictAfterCommit(String key) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(
                    new TransactionSynchronization() {
                        @Override
                        public void afterCommit() {
                            evictNow(key);
                        }
                    });
        } else {
            evictNow(key);
        }
    }

    private void evictNow(String key) {
        try {
            cache.evict(key);
        } catch (RuntimeException e) {
            log.warn("删除场次缓存失败，投递补偿：key={}", key, e);
            try {
                publisher.publishLater(
                        MessageRoute.EVICT_RETRY,
                        key,
                        new EvictRetryPayload(key, 1),
                        Instant.now().plusSeconds(1));
            } catch (RuntimeException publishFailure) {
                log.warn("投递删除补偿失败，等待物理过期兜底：key={}", key, publishFailure);
            }
        }
    }

    private static CampaignDetailResponse toDetail(
            CampaignSnapshot snapshot, Optional<Long> accountId) {
        LocalDateTime nowLocal = LocalDateTime.now(ZoneOffset.UTC);
        OffsetDateTime now = toOffset(nowLocal);
        CampaignStatus status =
                statusOf(
                        snapshot.startAt().toLocalDateTime(),
                        snapshot.endAt() == null ? null : snapshot.endAt().toLocalDateTime(),
                        nowLocal);
        Boolean reserved = accountId.map(id -> false).orElse(null);
        switch (snapshot.type()) {
            case FLASH -> {
                return new FlashCampaignDetailResponse(
                        snapshot.id(),
                        snapshot.name(),
                        snapshot.type(),
                        snapshot.productId(),
                        snapshot.startAt(),
                        snapshot.endAt(),
                        status,
                        now,
                        snapshot.allocation(),
                        snapshot.campaignLimit(),
                        accountId.map(id -> snapshot.campaignLimit()).orElse(null),
                        null,
                        reserved);
            }
            case NORMAL, DISCOUNT -> {
                return new SimpleCampaignDetailResponse(
                        snapshot.id(),
                        snapshot.name(),
                        snapshot.type(),
                        snapshot.productId(),
                        snapshot.startAt(),
                        snapshot.endAt(),
                        status,
                        now,
                        snapshot.discountPrice(),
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
