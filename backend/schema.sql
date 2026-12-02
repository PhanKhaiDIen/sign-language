-- Schema suy ra từ code trong backend/controllers. Chạy 1 lần trên DB mới:
--   mysql -u <user> -p <db_name> < schema.sql
-- Sau đó cấp quyền admin:  UPDATE users SET role = 'admin' WHERE email = '<email của bạn>';

CREATE TABLE IF NOT EXISTS users (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    username      VARCHAR(100) NOT NULL,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role          ENUM('user', 'admin') NOT NULL DEFAULT 'user',
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS signs (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    label       VARCHAR(50) NOT NULL UNIQUE,
    category    VARCHAR(50) NOT NULL,
    description TEXT NULL
);

CREATE TABLE IF NOT EXISTS training_samples (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    label      VARCHAR(50) NOT NULL,
    features   JSON NOT NULL,            -- mảng 126 số
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_training_label (label)
);

CREATE TABLE IF NOT EXISTS practice_results (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    user_id         INT NOT NULL,
    target_label    VARCHAR(50) NOT NULL,
    predicted_label VARCHAR(50) NOT NULL,
    is_correct      TINYINT(1) NOT NULL,
    distance        DOUBLE NULL,
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_practice_user (user_id, created_at),
    CONSTRAINT fk_practice_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
