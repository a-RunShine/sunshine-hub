package com.sunshinefps.trade.internal.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.sunshinefps.trade.domain.UnitStatus;
import java.time.LocalDateTime;
import lombok.Data;

@Data
@TableName("t_unit")
public class UnitEntity {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long productId;

    private String collectibleNumber;

    private UnitStatus status;

    private String ownerPurchaserHash;

    private Long campaignId;

    private Long orderId;

    private Integer version;

    private LocalDateTime createdAt;
}
