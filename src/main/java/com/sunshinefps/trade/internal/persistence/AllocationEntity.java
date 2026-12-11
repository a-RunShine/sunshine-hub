package com.sunshinefps.trade.internal.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDateTime;
import lombok.Data;

@Data
@TableName("t_allocation")
public class AllocationEntity {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long campaignId;

    private Integer total;

    private Integer available;

    private Integer occupied;

    private Integer pendingRepool;

    private Integer sold;

    private Integer version;

    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;
}
