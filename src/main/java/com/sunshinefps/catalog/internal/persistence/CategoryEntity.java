package com.sunshinefps.catalog.internal.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.sunshinefps.catalog.domain.ProductKind;
import lombok.Data;

@Data
@TableName("t_category")
public class CategoryEntity {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String name;

    private ProductKind kind;

    private Integer sortOrder;
}
