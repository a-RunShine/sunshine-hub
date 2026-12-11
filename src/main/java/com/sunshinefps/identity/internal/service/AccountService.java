package com.sunshinefps.identity.internal.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.sunshinefps.identity.internal.persistence.AccountEntity;
import com.sunshinefps.identity.internal.persistence.AccountMapper;
import com.sunshinefps.identity.internal.web.dto.MeResponse;
import com.sunshinefps.shared.BizException;
import com.sunshinefps.shared.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountService {

    public static final String ACCOUNT_ID_ATTRIBUTE = "ACCOUNT_ID";

    private final AccountMapper accountMapper;

    private final FindByIndexNameSessionRepository<? extends Session> sessionRepository;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    public AccountService(
            AccountMapper accountMapper,
            FindByIndexNameSessionRepository<? extends Session> sessionRepository) {
        this.accountMapper = accountMapper;
        this.sessionRepository = sessionRepository;
    }

    @Transactional
    public MeResponse register(String username, String password, HttpServletRequest request) {
        if (accountMapper.selectCount(
                        Wrappers.<AccountEntity>lambdaQuery()
                                .eq(AccountEntity::getUsername, username))
                > 0) {
            throw new BizException(ErrorCode.USERNAME_TAKEN);
        }
        var entity = new AccountEntity();
        entity.setUsername(username);
        entity.setPasswordHash(passwordEncoder.encode(password));
        try {
            accountMapper.insert(entity);
        } catch (DuplicateKeyException e) {
            throw new BizException(ErrorCode.USERNAME_TAKEN);
        }
        bindSession(request, entity.getId());
        return toMe(entity);
    }

    public MeResponse login(String username, String password, HttpServletRequest request) {
        var entity =
                accountMapper.selectOne(
                        Wrappers.<AccountEntity>lambdaQuery()
                                .eq(AccountEntity::getUsername, username));
        if (entity == null || !passwordEncoder.matches(password, entity.getPasswordHash())) {
            throw new BizException(ErrorCode.BAD_CREDENTIALS);
        }
        bindSession(request, entity.getId());
        return toMe(entity);
    }

    public void logout(HttpServletRequest request) {
        var session = request.getSession(false);
        if (accountIdOf(session) == null) {
            throw new BizException(ErrorCode.UNAUTHORIZED);
        }
        session.invalidate();
    }

    public MeResponse me(HttpServletRequest request) {
        return toMe(requireAccount(request.getSession(false)));
    }

    public long requireAccountId(HttpServletRequest request) {
        return requireAccount(request.getSession(false)).getId();
    }

    @Transactional
    public MeResponse submitRealName(String realName, String idNumber, HttpServletRequest request) {
        var entity = requireAccount(request.getSession(false));
        if (entity.getIdNumberHash() != null) {
            throw new BizException(ErrorCode.REAL_NAME_ALREADY_SET);
        }
        String normalized = normalizeIdNumber(idNumber);
        entity.setRealName(realName.trim());
        entity.setIdNumberHash(sha256Hex(normalized));
        entity.setIdNumberTail(normalized.substring(normalized.length() - 4));
        entity.setRealNameVerifiedAt(LocalDateTime.now(ZoneOffset.UTC));
        accountMapper.updateById(entity);
        return toMe(entity);
    }

    @Transactional
    public void changePassword(
            String currentPassword, String newPassword, HttpServletRequest request) {
        var entity = requireAccount(request.getSession(false));
        if (!passwordEncoder.matches(currentPassword, entity.getPasswordHash())) {
            throw new BizException(ErrorCode.INVALID_CURRENT_PASSWORD);
        }
        if (passwordEncoder.matches(newPassword, entity.getPasswordHash())) {
            throw new BizException(ErrorCode.BAD_REQUEST);
        }
        entity.setPasswordHash(passwordEncoder.encode(newPassword));
        accountMapper.updateById(entity);
        deleteAllSessions(entity.getId());
    }

    public static Long accountIdOf(HttpSession session) {
        if (session == null) {
            return null;
        }
        Object value = session.getAttribute(ACCOUNT_ID_ATTRIBUTE);
        return value instanceof Long id ? id : null;
    }

    private AccountEntity requireAccount(HttpSession session) {
        Long accountId = accountIdOf(session);
        if (accountId == null) {
            throw new BizException(ErrorCode.UNAUTHORIZED);
        }
        var entity = accountMapper.selectById(accountId);
        if (entity == null) {
            throw new BizException(ErrorCode.UNAUTHORIZED);
        }
        return entity;
    }

    private void bindSession(HttpServletRequest request, Long accountId) {
        request.getSession(true);
        request.changeSessionId();
        var session = request.getSession(false);
        session.setAttribute(ACCOUNT_ID_ATTRIBUTE, accountId);
        session.setAttribute(
                FindByIndexNameSessionRepository.PRINCIPAL_NAME_INDEX_NAME, principalOf(accountId));
    }

    private void deleteAllSessions(Long accountId) {
        var sessions = sessionRepository.findByPrincipalName(principalOf(accountId));
        for (var sessionId : sessions.keySet()) {
            sessionRepository.deleteById(sessionId);
        }
    }

    private static String principalOf(Long accountId) {
        return String.valueOf(accountId);
    }

    private static MeResponse toMe(AccountEntity entity) {
        return new MeResponse(
                entity.getId(),
                entity.getUsername(),
                entity.getIdNumberHash() != null,
                entity.getRealName(),
                entity.getIdNumberTail());
    }

    static String normalizeIdNumber(String raw) {
        String compact = raw.replaceAll("\\s+", "");
        if (compact.endsWith("x")) {
            return compact.substring(0, compact.length() - 1) + "X";
        }
        return compact;
    }

    static String sha256Hex(String input) {
        try {
            byte[] bytes =
                    MessageDigest.getInstance("SHA-256")
                            .digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(bytes);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
