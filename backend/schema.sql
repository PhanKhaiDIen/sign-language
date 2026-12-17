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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS training_samples (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    label      VARCHAR(50) NOT NULL,
    features   JSON NOT NULL,            -- mảng 126 số
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_training_label (label)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS practice_results (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    user_id         INT NOT NULL,
    target_label    VARCHAR(50) NOT NULL,
    predicted_label VARCHAR(50) NOT NULL,
    is_correct      TINYINT(1) NOT NULL,
    distance        DOUBLE NULL,
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_practice_user (user_id, created_at),
    INDEX idx_practice_user_label (user_id, is_correct, target_label),
    CONSTRAINT chk_practice_is_correct CHECK (is_correct IN (0, 1)),
    CONSTRAINT chk_practice_distance CHECK (distance IS NULL OR (distance >= 0 AND distance <= 1000)),
    CONSTRAINT fk_practice_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Apply after the original schema. New gamification timestamps are stored as UTC.
CREATE TABLE IF NOT EXISTS user_stats (
    user_id          INT PRIMARY KEY,
    xp               BIGINT UNSIGNED NOT NULL DEFAULT 0,
    streak_current   INT UNSIGNED NOT NULL DEFAULT 0,
    streak_best      INT UNSIGNED NOT NULL DEFAULT 0,
    last_active_date DATE NULL,
    daily_goal       TINYINT UNSIGNED NOT NULL DEFAULT 20,
    CONSTRAINT chk_user_stats_daily_goal CHECK (daily_goal IN (20, 50, 100)),
    CONSTRAINT chk_user_stats_streak CHECK (streak_best >= streak_current),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS xp_events (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id    INT NOT NULL,
    amount     INT UNSIGNED NOT NULL,
    source     VARCHAR(20) NOT NULL,
    created_at DATETIME(3) NOT NULL,
    INDEX idx_xp_user_date (user_id, created_at, amount),
    INDEX idx_xp_week (created_at, user_id, amount),
    CONSTRAINT chk_xp_events_amount CHECK (amount > 0),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lesson_progress (
    user_id      INT NOT NULL,
    lesson_id    VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    stars        TINYINT UNSIGNED NOT NULL,
    completed_at DATETIME(3) NOT NULL,
    PRIMARY KEY (user_id, lesson_id),
    CONSTRAINT chk_lesson_progress_stars CHECK (stars <= 3),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_achievements (
    user_id        INT NOT NULL,
    achievement_id VARCHAR(40) NOT NULL,
    unlocked_at    DATETIME(3) NOT NULL,
    PRIMARY KEY (user_id, achievement_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
