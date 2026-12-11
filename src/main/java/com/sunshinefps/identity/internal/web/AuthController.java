package com.sunshinefps.identity.internal.web;

import com.sunshinefps.identity.internal.service.AccountService;
import com.sunshinefps.identity.internal.web.dto.LoginRequest;
import com.sunshinefps.identity.internal.web.dto.MeResponse;
import com.sunshinefps.identity.internal.web.dto.RegisterRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AccountService accountService;

    public AuthController(AccountService accountService) {
        this.accountService = accountService;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public MeResponse register(
            @Valid @RequestBody RegisterRequest input, HttpServletRequest request) {
        return accountService.register(input.username(), input.password(), request);
    }

    @PostMapping("/login")
    public MeResponse login(@Valid @RequestBody LoginRequest input, HttpServletRequest request) {
        return accountService.login(input.username(), input.password(), request);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest request) {
        accountService.logout(request);
    }
}
