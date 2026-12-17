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

-- Carry forward practice badges. XP begins with v2 events.
SET @previous_time_zone = @@session.time_zone;
SET time_zone = '+00:00';

INSERT INTO user_achievements (user_id, achievement_id, unlocked_at)
SELECT user_id, 'first_sign', MIN(created_at)
FROM practice_results
WHERE is_correct = 1
GROUP BY user_id
ON DUPLICATE KEY UPDATE unlocked_at = user_achievements.unlocked_at;

INSERT INTO user_achievements (user_id, achievement_id, unlocked_at)
SELECT user_id, 'alphabet_complete', MAX(first_correct_at)
FROM (
    SELECT user_id, UPPER(target_label) AS letter, MIN(created_at) AS first_correct_at
    FROM practice_results
    WHERE is_correct = 1
      AND OCTET_LENGTH(target_label) = 1
      AND ASCII(UPPER(target_label)) BETWEEN 65 AND 90
      AND UPPER(target_label) NOT IN ('J', 'Z')
    GROUP BY user_id, UPPER(target_label)
) AS first_correct_letters
GROUP BY user_id
HAVING COUNT(*) >= 24
ON DUPLICATE KEY UPDATE unlocked_at = user_achievements.unlocked_at;

SET time_zone = @previous_time_zone;
