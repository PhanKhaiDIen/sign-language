const bcrypt = require('bcrypt');
const pool = require('../config/db');
const { signToken } = require('../config/auth');
const { describeDbError } = pool;

const CONTROL_CHARS_RE = /[\x00-\x1F\x7F]/;
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u;
// Hash cost-10 dựng sẵn để cân bằng thời gian phản hồi khi email không tồn tại (chống dò tài khoản theo thời gian).
const DUMMY_PASSWORD_HASH = '$2b$10$E15oPm1thRv8eiA/.bJwgOiuxn99TcGZyni5U4nw/9h7Y4RfDZQ/G';

function normalizeEmail(raw) {
    if (typeof raw !== 'string') return null;
    const email = raw.trim().toLowerCase();
    if (!email || [...email].length > 255 || CONTROL_CHARS_RE.test(email) || !EMAIL_RE.test(email)) {
        return null;
    }
    return email;
}

function normalizeUsername(raw) {
    if (typeof raw !== 'string') return null;
    const username = raw.trim();
    if (!username || [...username].length > 100 || CONTROL_CHARS_RE.test(username)) {
        return null;
    }
    return username;
}

function isValidPassword(password) {
    return (
        typeof password === 'string'
        && password.length > 0
        && password.trim().length > 0
        && Buffer.byteLength(password, 'utf8') <= 72
    );
}

const register = async (req, res) => {
    const { username: rawUsername, email: rawEmail, password } = req.body ?? {};
    const username = normalizeUsername(rawUsername);
    const email = normalizeEmail(rawEmail);

    if (!username || !email || !isValidPassword(password)) {
        return res.status(400).json({ message: 'Username, email hoặc mật khẩu không hợp lệ (tối đa 72 byte)' });
    }
    if (password.length < 8) {
        return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 8 ký tự' });
    }

    try {
        const passwordHash = await bcrypt.hash(password, 10);
        const [result] = await pool.query(
            'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
            [username, email, passwordHash]
        );
        return res.status(201).json({ message: 'Đăng ký thành công', userId: result.insertId });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Email đã được sử dụng' });
        }
        console.error('[register]', describeDbError(err));
        return res.status(500).json({ message: 'Lỗi server' });
    }
};

const login = async (req, res) => {
    const { email: rawEmail, password } = req.body ?? {};
    const email = normalizeEmail(rawEmail);

    if (!email || !isValidPassword(password)) {
        return res.status(400).json({ message: 'Email hoặc mật khẩu không hợp lệ (tối đa 72 byte)' });
    }

    try {
        const [[user]] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
        const passwordOk = await bcrypt.compare(password, user ? user.password_hash : DUMMY_PASSWORD_HASH);
        if (!user || !passwordOk) {
            return res.status(401).json({ message: 'Email hoặc password không đúng' });
        }

        const token = signToken({ userId: user.id, username: user.username, role: user.role });
        return res.json({
            message: 'Đăng nhập thành công',
            token,
            user: { id: user.id, username: user.username, email: user.email, role: user.role },
        });
    } catch (err) {
        console.error('[login]', describeDbError(err));
        return res.status(500).json({ message: 'Lỗi server' });
    }
};

module.exports = { register, login, normalizeEmail, normalizeUsername, isValidPassword };
