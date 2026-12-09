-- Apply after the original schema. New gamification timestamps are stored as UTC.
CREATE TABLE IF NOT EXISTS user_stats (
    user_id          INT PRIMARY KEY,
    xp               BIGINT UNSIGNED NOT NULL DEFAULT 0,
    streak_current   INT UNSIGNED NOT NULL DEFAULT 0,
    streak_best      INT UNSIGNED NOT NULL DEFAULT 0,
    last_active_date DATE NULL,
    daily_goal       TINYINT UNSIGNED NOT NULL DEFAULT 20,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS xp_events (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id    INT NOT NULL,
    amount     INT UNSIGNED NOT NULL,
    source     VARCHAR(20) NOT NULL,
    created_at DATETIME(3) NOT NULL,
    INDEX idx_xp_user_date (user_id, created_at),
    INDEX idx_xp_week (created_at, user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS lesson_progress (
    user_id      INT NOT NULL,
    lesson_id    VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    stars        TINYINT UNSIGNED NOT NULL,
    completed_at DATETIME(3) NOT NULL,
    PRIMARY KEY (user_id, lesson_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_achievements (
    user_id        INT NOT NULL,
    achievement_id VARCHAR(40) NOT NULL,
    unlocked_at    DATETIME(3) NOT NULL,
    PRIMARY KEY (user_id, achievement_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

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
    SELECT user_id, ASCII(target_label) AS letter_code, MIN(created_at) AS first_correct_at
    FROM practice_results
    WHERE is_correct = 1 AND OCTET_LENGTH(target_label) = 1 AND ASCII(target_label) BETWEEN 65 AND 90
    GROUP BY user_id, ASCII(target_label)
) AS first_correct_letters
GROUP BY user_id
HAVING COUNT(*) = 26
ON DUPLICATE KEY UPDATE unlocked_at = user_achievements.unlocked_at;

SET time_zone = @previous_time_zone;
