package com.sunshinefps.identity.internal.service;

import com.sunshinefps.identity.IdentityFacade;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Service
public class IdentityFacadeImpl implements IdentityFacade {

    @Override
    public Optional<Long> currentAccountId() {
        if (!(RequestContextHolder.getRequestAttributes()
                instanceof ServletRequestAttributes attrs)) {
            return Optional.empty();
        }
        return Optional.ofNullable(
                AccountService.accountIdOf(attrs.getRequest().getSession(false)));
    }
}
