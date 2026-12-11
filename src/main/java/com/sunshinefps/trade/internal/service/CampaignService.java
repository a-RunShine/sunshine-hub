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
import com.sunshinefps.trade.domain.UnitStatus;
import com.sunshinefps.trade.internal.persistence.AllocationEntity;
import com.sunshinefps.trade.internal.persistence.AllocationMapper;
import com.sunshinefps.trade.internal.persistence.CampaignEntity;
import com.sunshinefps.trade.internal.persistence.CampaignMapper;
import com.sunshinefps.trade.internal.persistence.UnitEntity;
import com.sunshinefps.trade.internal.persistence.UnitMapper;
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
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.RedisOperations;
import org.springframework.data.redis.core.SessionCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class CampaignService {

    private static final Logger log = LoggerFactory.getLogger(CampaignService.class);

    private final CampaignMapper campaignMapper;

    private final AllocationMapper allocationMapper;

    private final UnitMapper unitMapper;

    private final ReserveService reserveService;

    private final StringRedisTemplate stringRedisTemplate;

    private final CatalogFacade catalogFacade;

    private final LogicalExpireCache cache;

    private final CacheProperties cacheProperties;

    private final MessagePublisher publisher;

    public CampaignService(
            CampaignMapper campaignMapper,
            AllocationMapper allocationMapper,
            UnitMapper unitMapper,
            ReserveService reserveService,
            StringRedisTemplate stringRedisTemplate,
            CatalogFacade catalogFacade,
            LogicalExpireCache cache,
            CacheProperties cacheProperties,
            MessagePublisher publisher) {
        this.campaignMapper = campaignMapper;
        this.allocationMapper = allocationMapper;
        this.unitMapper = unitMapper;
        this.reserveService = reserveService;
        this.stringRedisTemplate = stringRedisTemplate;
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

    @Transactional
    public AllocationView setAllocation(long campaignId, int total) {
        CampaignEntity campaign = requireFlash(campaignId);
        if (total > 9999) {
            throw new BizException(ErrorCode.BAD_REQUEST, "配额超过编号上限");
        }
        var limit = catalogFacade.limitOf(campaign.getProductId());
        if (limit.isEmpty() || limit.get().totalLimit() == null) {
            throw new BizException(ErrorCode.BAD_REQUEST, "限时抢购的商品必须有配额上限");
        }
        if (total > limit.get().totalLimit()) {
            throw new BizException(ErrorCode.QUOTA_EXCEEDED);
        }
        long unitCount = countUnits(campaignId);
        if (unitCount > 0 && unitCount != total) {
            throw new BizException(ErrorCode.BAD_REQUEST, "活动已初始化，配额不能再改");
        }
        if (unitCount == 0 && countProductUnits(campaign.getProductId()) > 0) {
            throw new BizException(ErrorCode.BAD_REQUEST, "该商品已有编号池，不能再为另一场初始化");
        }
        AllocationEntity current = loadAllocation(campaignId);
        if (current == null) {
            var created = new AllocationEntity();
            created.setCampaignId(campaignId);
            created.setTotal(total);
            created.setAvailable(total);
            created.setOccupied(0);
            created.setPendingRepool(0);
            created.setSold(0);
            created.setVersion(0);
            allocationMapper.insert(created);
            if (unitCount == 0) {
                initUnitPool(campaignId, campaign.getProductId(), total);
            }
            evictAfterCommit("campaign:detail:" + campaignId);
            return toView(created);
        }
        if (current.getTotal() != null && current.getTotal() == total && unitCount == total) {
            return toView(current);
        }
        if (current.getOccupied() != 0
                || current.getPendingRepool() != 0
                || current.getSold() != 0) {
            throw new BizException(ErrorCode.BAD_REQUEST, "配额已有流转，活动开始后不能再改");
        }
        var next = new AllocationEntity();
        next.setTotal(total);
        next.setAvailable(total);
        next.setOccupied(0);
        next.setPendingRepool(0);
        next.setSold(0);
        next.setVersion(current.getVersion() + 1);
        int rows =
                allocationMapper.update(
                        next,
                        Wrappers.<AllocationEntity>lambdaUpdate()
                                .eq(AllocationEntity::getCampaignId, campaignId)
                                .eq(AllocationEntity::getVersion, current.getVersion()));
        if (rows == 0) {
            throw new BizException(ErrorCode.INTERNAL_ERROR, "配额并发修改，请重试");
        }
        if (unitCount == 0) {
            initUnitPool(campaignId, campaign.getProductId(), total);
        }
        evictAfterCommit("campaign:detail:" + campaignId);
        return toView(next);
    }

    public AllocationView stats(long campaignId) {
        requireFlash(campaignId);
        return toView(loadAllocation(campaignId));
    }

    public int repool(long campaignId) {
        requireFlash(campaignId);
        for (int attempt = 0; attempt < 3; attempt++) {
            AllocationEntity current = loadAllocation(campaignId);
            int pending = current == null ? 0 : zeroOf(current.getPendingRepool());
            if (pending == 0) {
                return 0;
            }
            var next = new AllocationEntity();
            next.setAvailable(zeroOf(current.getAvailable()) + pending);
            next.setPendingRepool(0);
            next.setVersion(current.getVersion() + 1);
            int rows =
                    allocationMapper.update(
                            next,
                            Wrappers.<AllocationEntity>lambdaUpdate()
                                    .eq(AllocationEntity::getCampaignId, campaignId)
                                    .eq(AllocationEntity::getVersion, current.getVersion()));
            if (rows == 1) {
                evictNow("campaign:detail:" + campaignId);
                return pending;
            }
        }
        throw new BizException(ErrorCode.INTERNAL_ERROR, "回流并发冲突，请重试");
    }

    private CampaignEntity requireFlash(long campaignId) {
        CampaignEntity campaign = campaignMapper.selectById(campaignId);
        if (campaign == null) {
            throw new BizException(ErrorCode.CAMPAIGN_NOT_FOUND);
        }
        if (campaign.getType() != CampaignType.FLASH) {
            throw new BizException(ErrorCode.BAD_REQUEST, "只有闪购场需要配额");
        }
        return campaign;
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

    private long countUnits(long campaignId) {
        return unitMapper.selectCount(
                Wrappers.<UnitEntity>lambdaQuery().eq(UnitEntity::getCampaignId, campaignId));
    }

    private long countProductUnits(long productId) {
        return unitMapper.selectCount(
                Wrappers.<UnitEntity>lambdaQuery().eq(UnitEntity::getProductId, productId));
    }

    private void initUnitPool(long campaignId, long productId, int total) {
        List<UnitEntity> units = new ArrayList<>(total);
        for (int i = 1; i <= total; i++) {
            var unit = new UnitEntity();
            unit.setProductId(productId);
            unit.setCollectibleNumber(String.format("%04d", i));
            unit.setStatus(UnitStatus.AVAILABLE);
            unit.setCampaignId(campaignId);
            unit.setVersion(0);
            units.add(unit);
        }
        for (var unit : units) {
            unitMapper.insert(unit);
        }
        String stockKey = "alloc:stock:" + campaignId;
        String poolKey = "alloc:pool:" + campaignId;
        List<String> members =
                units.stream()
                        .map(unit -> unit.getId() + ":" + unit.getCollectibleNumber())
                        .toList();
        stringRedisTemplate.execute(
                new SessionCallback<List<Object>>() {
                    @Override
                    @SuppressWarnings({"rawtypes", "unchecked"})
                    public List<Object> execute(RedisOperations operations) {
                        operations.multi();
                        operations.opsForValue().set(stockKey, String.valueOf(total));
                        operations.opsForList().rightPushAll(poolKey, members);
                        return operations.exec();
                    }
                });
        String stock = stringRedisTemplate.opsForValue().get(stockKey);
        Long poolSize = stringRedisTemplate.opsForList().size(poolKey);
        if (!String.valueOf(total).equals(stock) || poolSize == null || poolSize != total) {
            stringRedisTemplate.delete(List.of(stockKey, poolKey));
            throw new BizException(ErrorCode.UNIT_POOL_INCONSISTENT);
        }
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

    private CampaignDetailResponse toDetail(CampaignSnapshot snapshot, Optional<Long> accountId) {
        LocalDateTime nowLocal = LocalDateTime.now(ZoneOffset.UTC);
        OffsetDateTime now = toOffset(nowLocal);
        CampaignStatus status =
                statusOf(
                        snapshot.startAt().toLocalDateTime(),
                        snapshot.endAt() == null ? null : snapshot.endAt().toLocalDateTime(),
                        nowLocal);
        Boolean reserved = accountId.map(id -> readReserved(snapshot.id(), id)).orElse(null);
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

    private boolean readReserved(long campaignId, long accountId) {
        try {
            return reserveService.exists(campaignId, accountId);
        } catch (Exception e) {
            log.warn("读取预约状态失败，按未预约处理：campaign={} account={}", campaignId, accountId, e);
            return false;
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
