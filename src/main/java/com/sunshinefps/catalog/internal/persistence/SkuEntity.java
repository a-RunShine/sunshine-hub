package com.sunshinefps.catalog.internal.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("t_sku")
public class SkuEntity {

    @TableId(type = IdType.AUTO)
    private Long id;

    private Long productId;

    private String name;

    private String attrs;

    private Long price;

    private Integer stock;
}
