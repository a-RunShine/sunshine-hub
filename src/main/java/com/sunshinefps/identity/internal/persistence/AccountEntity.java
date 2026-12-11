package com.sunshinefps.identity.internal.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDateTime;
import lombok.Data;

@Data
@TableName("t_account")
public class AccountEntity {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String username;

    private String passwordHash;

    private String realName;

    private String idNumberHash;

    private String idNumberTail;

    private LocalDateTime realNameVerifiedAt;

    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;
}
