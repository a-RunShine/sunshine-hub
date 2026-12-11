package com.sunshinefps.trade.internal.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDateTime;
import lombok.Data;

@Data
@TableName("t_reserve")
public class ReserveEntity {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long campaignId;

    private Long accountId;

    private String purchaserHash;

    private LocalDateTime createdAt;
}
