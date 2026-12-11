package com.sunshinefps.identity;

import java.util.Optional;

public interface IdentityFacade {

    Optional<Long> currentAccountId();
}
