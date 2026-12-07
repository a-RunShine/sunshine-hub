CREATE TABLE t_category (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    kind VARCHAR(16) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE t_subject (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    kind VARCHAR(16) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE t_product (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    kind VARCHAR(16) NOT NULL,
    category_id BIGINT NOT NULL,
    description TEXT NOT NULL,
    cover_url VARCHAR(500) NOT NULL,
    total_limit INT NULL,
    purchase_limit INT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_product_category FOREIGN KEY (category_id) REFERENCES t_category (id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE t_sku (
    id BIGINT NOT NULL AUTO_INCREMENT,
    product_id BIGINT NOT NULL,
    name VARCHAR(100) NOT NULL,
    attrs JSON NULL,
    price BIGINT NOT NULL,
    stock INT NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_sku_product FOREIGN KEY (product_id) REFERENCES t_product (id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE t_product_subject (
    product_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    PRIMARY KEY (product_id, subject_id),
    CONSTRAINT fk_product_subject_product FOREIGN KEY (product_id) REFERENCES t_product (id),
    CONSTRAINT fk_product_subject_subject FOREIGN KEY (subject_id) REFERENCES t_subject (id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

INSERT INTO t_category (name, kind, sort_order)
VALUES ('武器皮肤', 'VIRTUAL', 1),
       ('角色皮肤', 'VIRTUAL', 2),
       ('徽章', 'PHYSICAL', 3),
       ('手办', 'PHYSICAL', 4),
       ('服饰', 'PHYSICAL', 5);
