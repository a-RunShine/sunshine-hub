ALTER TABLE t_account
    ADD COLUMN real_name VARCHAR(32) NULL,
    ADD COLUMN id_number_hash CHAR(64) NULL,
    ADD COLUMN id_number_tail CHAR(4) NULL,
    ADD COLUMN real_name_verified_at DATETIME NULL;

CREATE TABLE t_address (
    id BIGINT NOT NULL AUTO_INCREMENT,
    account_id BIGINT NOT NULL,
    receiver VARCHAR(64) NOT NULL,
    phone VARCHAR(32) NOT NULL,
    province VARCHAR(64) NOT NULL,
    city VARCHAR(64) NOT NULL,
    district VARCHAR(64) NOT NULL,
    detail VARCHAR(256) NOT NULL,
    is_default TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_address_account (account_id),
    CONSTRAINT fk_address_account FOREIGN KEY (account_id) REFERENCES t_account (id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;
