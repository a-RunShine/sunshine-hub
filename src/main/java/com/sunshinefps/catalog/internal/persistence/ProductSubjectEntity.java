package com.sunshinefps.catalog.internal.persistence;

import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("t_product_subject")
public class ProductSubjectEntity {

    private Long productId;

    private Long subjectId;
}
