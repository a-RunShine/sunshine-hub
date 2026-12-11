CREATE TABLE t_unit (
    id BIGINT NOT NULL AUTO_INCREMENT,
    product_id BIGINT NOT NULL,
    collectible_number VARCHAR(4) NOT NULL,
    status VARCHAR(16) NOT NULL,
    owner_purchaser_hash CHAR(64) NULL,
    campaign_id BIGINT NULL,
    order_id BIGINT NULL,
    version INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_unit_product_number (product_id, collectible_number),
    KEY idx_unit_campaign (campaign_id),
    KEY idx_unit_owner (owner_purchaser_hash)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE t_reserve (
    id BIGINT NOT NULL AUTO_INCREMENT,
    campaign_id BIGINT NOT NULL,
    account_id BIGINT NOT NULL,
    purchaser_hash CHAR(64) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_reserve_campaign_account (campaign_id, account_id),
    CONSTRAINT fk_reserve_campaign FOREIGN KEY (campaign_id) REFERENCES t_campaign (id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;
