// middleware/auth.js

const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'your_secret_key_for_jwt';

exports.protect = (req, res, next) => {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        // Định dạng: Bearer <token>
        token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies.token) {
        // Hoặc lấy từ cookie
        token = req.cookies.token;
    }

    if (!token) {
        return res.status(401).json({ message: 'Không được phép truy cập. Không tìm thấy token.' });
    }

    try {
        // Xác thực token
        const decoded = jwt.verify(token, JWT_SECRET);
        req.player = decoded; // Gắn thông tin người chơi vào request
        next();
    } catch (err) {
        return res.status(401).json({ message: 'Token không hợp lệ hoặc đã hết hạn.' });
    }
};