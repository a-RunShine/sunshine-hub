package com.sunshinefps.trade.internal.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.sunshinefps.trade.domain.CampaignType;
import java.time.LocalDateTime;
import lombok.Data;

@Data
@TableName("t_campaign")
public class CampaignEntity {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String name;

    private CampaignType type;

    private Long productId;

    private LocalDateTime startAt;

    private LocalDateTime endAt;

    private Long discountPrice;

    private Integer campaignLimit;

    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;
}
