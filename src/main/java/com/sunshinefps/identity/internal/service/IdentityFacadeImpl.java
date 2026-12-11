package com.sunshinefps.identity.internal.service;

import com.sunshinefps.identity.IdentityFacade;
import com.sunshinefps.identity.internal.persistence.AccountMapper;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Service
public class IdentityFacadeImpl implements IdentityFacade {

    private final AccountMapper accountMapper;

    public IdentityFacadeImpl(AccountMapper accountMapper) {
        this.accountMapper = accountMapper;
    }

    @Override
    public Optional<Long> currentAccountId() {
        if (!(RequestContextHolder.getRequestAttributes()
                instanceof ServletRequestAttributes attrs)) {
            return Optional.empty();
        }
        return Optional.ofNullable(
                AccountService.accountIdOf(attrs.getRequest().getSession(false)));
    }

    @Override
    public Optional<String> purchaserHash(long accountId) {
        var entity = accountMapper.selectById(accountId);
        if (entity == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(entity.getIdNumberHash());
    }
}
