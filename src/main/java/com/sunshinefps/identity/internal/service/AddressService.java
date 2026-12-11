package com.sunshinefps.identity.internal.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.sunshinefps.identity.internal.persistence.AddressEntity;
import com.sunshinefps.identity.internal.persistence.AddressMapper;
import com.sunshinefps.identity.internal.web.dto.AddressInput;
import com.sunshinefps.identity.internal.web.dto.AddressListResponse;
import com.sunshinefps.identity.internal.web.dto.AddressResponse;
import com.sunshinefps.shared.BizException;
import com.sunshinefps.shared.ErrorCode;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AddressService {

    static final int MAX_ADDRESSES = 10;

    private final AddressMapper addressMapper;

    public AddressService(AddressMapper addressMapper) {
        this.addressMapper = addressMapper;
    }

    public AddressListResponse list(long accountId) {
        List<AddressResponse> items =
                addressMapper
                        .selectList(
                                Wrappers.<AddressEntity>lambdaQuery()
                                        .eq(AddressEntity::getAccountId, accountId)
                                        .orderByDesc(AddressEntity::getIsDefault)
                                        .orderByAsc(AddressEntity::getCreatedAt)
                                        .orderByAsc(AddressEntity::getId))
                        .stream()
                        .map(AddressService::toResponse)
                        .toList();
        return new AddressListResponse(items);
    }

    @Transactional
    public AddressResponse create(long accountId, AddressInput input) {
        long count =
                addressMapper.selectCount(
                        Wrappers.<AddressEntity>lambdaQuery()
                                .eq(AddressEntity::getAccountId, accountId));
        if (count >= MAX_ADDRESSES) {
            throw new BizException(ErrorCode.ADDRESS_LIMIT_EXCEEDED);
        }
        var entity = new AddressEntity();
        entity.setAccountId(accountId);
        applyInput(entity, input);
        entity.setIsDefault(count == 0);
        entity.setCreatedAt(LocalDateTime.now(ZoneOffset.UTC));
        entity.setUpdatedAt(entity.getCreatedAt());
        addressMapper.insert(entity);
        return toResponse(entity);
    }

    @Transactional
    public AddressResponse update(long accountId, long id, AddressInput input) {
        var entity = requireOwned(accountId, id);
        applyInput(entity, input);
        entity.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        addressMapper.updateById(entity);
        return toResponse(entity);
    }

    @Transactional
    public void delete(long accountId, long id) {
        var entity = requireOwned(accountId, id);
        addressMapper.deleteById(id);
        if (!Boolean.TRUE.equals(entity.getIsDefault())) {
            return;
        }
        var next =
                addressMapper.selectOne(
                        Wrappers.<AddressEntity>lambdaQuery()
                                .eq(AddressEntity::getAccountId, accountId)
                                .orderByAsc(AddressEntity::getCreatedAt)
                                .orderByAsc(AddressEntity::getId)
                                .last("limit 1"));
        if (next != null) {
            next.setIsDefault(true);
            next.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
            addressMapper.updateById(next);
        }
    }

    @Transactional
    public AddressResponse setDefault(long accountId, long id) {
        var entity = requireOwned(accountId, id);
        addressMapper.update(
                null,
                Wrappers.<AddressEntity>lambdaUpdate()
                        .eq(AddressEntity::getAccountId, accountId)
                        .set(AddressEntity::getIsDefault, false));
        entity.setIsDefault(true);
        entity.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        addressMapper.updateById(entity);
        return toResponse(entity);
    }

    private AddressEntity requireOwned(long accountId, long id) {
        var entity = addressMapper.selectById(id);
        if (entity == null || !entity.getAccountId().equals(accountId)) {
            throw new BizException(ErrorCode.ADDRESS_NOT_FOUND);
        }
        return entity;
    }

    private static void applyInput(AddressEntity entity, AddressInput input) {
        entity.setReceiver(input.receiver());
        entity.setPhone(input.phone());
        entity.setProvince(input.province());
        entity.setCity(input.city());
        entity.setDistrict(input.district());
        entity.setDetail(input.detail());
    }

    private static AddressResponse toResponse(AddressEntity entity) {
        return new AddressResponse(
                entity.getId(),
                entity.getReceiver(),
                entity.getPhone(),
                entity.getProvince(),
                entity.getCity(),
                entity.getDistrict(),
                entity.getDetail(),
                Boolean.TRUE.equals(entity.getIsDefault()));
    }
}
