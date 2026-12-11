package com.sunshinefps.identity.internal.web;

import com.sunshinefps.identity.internal.service.AccountService;
import com.sunshinefps.identity.internal.service.AddressService;
import com.sunshinefps.identity.internal.web.dto.AddressInput;
import com.sunshinefps.identity.internal.web.dto.AddressListResponse;
import com.sunshinefps.identity.internal.web.dto.AddressResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/addresses")
public class AddressController {

    private final AccountService accountService;

    private final AddressService addressService;

    public AddressController(AccountService accountService, AddressService addressService) {
        this.accountService = accountService;
        this.addressService = addressService;
    }

    @GetMapping
    public AddressListResponse list(HttpServletRequest request) {
        return addressService.list(accountService.requireAccountId(request));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AddressResponse create(
            @Valid @RequestBody AddressInput input, HttpServletRequest request) {
        return addressService.create(accountService.requireAccountId(request), input);
    }

    @PutMapping("/{id}")
    public AddressResponse update(
            @PathVariable long id,
            @Valid @RequestBody AddressInput input,
            HttpServletRequest request) {
        return addressService.update(accountService.requireAccountId(request), id, input);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long id, HttpServletRequest request) {
        addressService.delete(accountService.requireAccountId(request), id);
    }

    @PutMapping("/{id}/default")
    public AddressResponse setDefault(@PathVariable long id, HttpServletRequest request) {
        return addressService.setDefault(accountService.requireAccountId(request), id);
    }
}
