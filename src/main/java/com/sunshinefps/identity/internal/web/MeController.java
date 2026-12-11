package com.sunshinefps.identity.internal.web;

import com.sunshinefps.identity.internal.service.AccountService;
import com.sunshinefps.identity.internal.web.dto.MeResponse;
import com.sunshinefps.identity.internal.web.dto.PasswordChangeRequest;
import com.sunshinefps.identity.internal.web.dto.RealNameRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class MeController {

    private final AccountService accountService;

    public MeController(AccountService accountService) {
        this.accountService = accountService;
    }

    @GetMapping("/me")
    public MeResponse me(HttpServletRequest request) {
        return accountService.me(request);
    }

    @PutMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(
            @Valid @RequestBody PasswordChangeRequest input, HttpServletRequest request) {
        accountService.changePassword(input.currentPassword(), input.newPassword(), request);
    }

    @PutMapping("/me/real-name")
    public MeResponse submitRealName(
            @Valid @RequestBody RealNameRequest input, HttpServletRequest request) {
        return accountService.submitRealName(input.realName(), input.idNumber(), request);
    }
}
