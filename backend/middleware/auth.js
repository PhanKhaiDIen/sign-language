const pool = require('../config/db');
const { verifyJwt } = require('../config/auth');

// Xác thực JWT: header "Authorization: Bearer <token>"
const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader?.match(/^Bearer ([^\s]+)$/i)?.[1];

    if (!token) {
        return res.status(401).json({ message: 'Không có token, truy cập bị từ chối' });
    }

    try {
        req.user = verifyJwt(token);
        next();
    } catch {
        return res.status(401).json({ message: 'Token không hợp lệ hoặc đã hết hạn' });
    }
};

// Kiểm tra tài khoản còn tồn tại trong DB (dùng cho endpoint tốn tài nguyên như AI Coach)
const requireActiveUser = async (req, res, next) => {
    try {
        const [rows] = await pool.query('SELECT id FROM users WHERE id = ?', [req.user?.userId]);
        if (rows.length === 0) {
            return res.status(401).json({ message: 'Tài khoản không tồn tại' });
        }
        next();
    } catch (err) {
        console.error('[auth]', pool.describeDbError(err));
        return res.status(500).json({ message: 'Lỗi server' });
    }
};

// Chỉ cho admin đi tiếp. Đọc role từ DB (không tin role trong token),
// để user bị hạ quyền mất quyền ngay chứ không phải đợi token hết hạn.
const requireAdmin = async (req, res, next) => {
    try {
        const [rows] = await pool.query('SELECT role FROM users WHERE id = ?', [req.user?.userId]);
        if (rows.length === 0 || rows[0].role !== 'admin') {
            return res.status(403).json({ message: 'Chỉ admin mới được thực hiện thao tác này' });
        }
        next();
    } catch (err) {
        console.error('[auth]', pool.describeDbError(err));
        return res.status(500).json({ message: 'Lỗi server' });
    }
};

module.exports = { verifyToken, requireActiveUser, requireAdmin };
