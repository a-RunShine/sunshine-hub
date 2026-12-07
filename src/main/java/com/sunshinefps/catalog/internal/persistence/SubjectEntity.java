package com.sunshinefps.catalog.internal.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.sunshinefps.catalog.domain.SubjectKind;
import lombok.Data;

@Data
@TableName("t_subject")
public class SubjectEntity {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String name;

    private SubjectKind kind;

    private Integer sortOrder;
}
