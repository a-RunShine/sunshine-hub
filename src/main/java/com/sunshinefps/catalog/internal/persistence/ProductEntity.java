package com.sunshinefps.catalog.internal.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.sunshinefps.catalog.domain.ProductKind;
import lombok.Data;

@Data
@TableName("t_product")
public class ProductEntity {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String name;

    private ProductKind kind;

    private Long categoryId;

    private String description;

    private String coverUrl;

    private Integer totalLimit;

    private Integer purchaseLimit;
}
