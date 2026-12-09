const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { describeDbError } = pool;

function validCredentials(email, password) {
    return typeof email === 'string' && [...email].length <= 255
        && /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u.test(email)
        && typeof password === 'string' && password.length > 0
        && Buffer.byteLength(password, 'utf8') <= 72;
}

const register = async (req, res) => {
    const { username, email, password } = req.body ?? {};
    if (typeof username !== 'string' || !username.trim() || [...username].length > 100
        || !validCredentials(email, password)) {
        return res.status(400).json({ message: 'Username, email hoặc mật khẩu không hợp lệ (tối đa 72 byte)' });
    }
    if (password.length < 6) {
        return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự' });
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
    const { email, password } = req.body ?? {};
    if (!validCredentials(email, password)) {
        return res.status(400).json({ message: 'Email hoặc mật khẩu không hợp lệ (tối đa 72 byte)' });
    }

    try {
        const [[user]] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
        if (!user || !(await bcrypt.compare(password, user.password_hash))) {
            return res.status(401).json({ message: 'Email hoặc password không đúng' });
        }

        const token = jwt.sign(
            { userId: user.id, username: user.username, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );
        return res.json({
            message: 'Đăng nhập thành công',
            token,
            user: { id: user.id, username: user.username, email: user.email, role: user.role }
        });
    } catch (err) {
        console.error('[login]', describeDbError(err));
        return res.status(500).json({ message: 'Lỗi server' });
    }
};

module.exports = { register, login };
