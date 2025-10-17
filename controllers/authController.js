// controllers/authController.js

const db = require('../db/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

// Hash key bí mật (NÊN LƯU TRONG .env)
const JWT_SECRET = process.env.JWT_SECRET || 'your_secret_key_for_jwt';

/**
 * Xử lý yêu cầu Đăng Ký Tài Khoản
 */
exports.register = async (req, res) => {
    const { nickname, password, name, phone } = req.body;

    if (!nickname || !password) {
        return res.status(400).json({ success: false, message: "Nickname và mật khẩu là bắt buộc." });
    }

    try {
        // 1. Hash mật khẩu trước khi lưu
        const hashedPassword = await bcrypt.hash(password, 10);
        const pool = db.getPool();

        // 2. Thực hiện query INSERT
        await pool.request()
            .input('nickname', db.sql.NVarChar(50), nickname)
            .input('password', db.sql.NVarChar(255), hashedPassword)
            .input('full_name', db.sql.NVarChar(100), name)
            .input('phone_number', db.sql.VarChar(15), phone)
            .query(`
                INSERT INTO Players (nickname, password, full_name, phone_number)
                VALUES (@nickname, @password, @full_name, @phone_number)
            `);

        res.status(201).json({ success: true, message: "Đăng ký tài khoản thành công! Tự động chuyển đến trang đăng nhập..." });
    } catch (err) {
        // SQL Error 2627 là lỗi Unique constraint (nickname đã tồn tại)
        if (err.number === 2627) {
            return res.status(409).json({ success: false, message: "Nickname này đã được sử dụng." });
        }
        console.error('Registration Error:', err);
        res.status(500).json({ success: false, message: "Lỗi Server khi đăng ký." });
    }
};

/**
 * Xử lý yêu cầu Đăng Nhập
 */
exports.login = async (req, res) => {
    const { nickname, password } = req.body;

    if (!nickname || !password) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập đầy đủ Nickname và Mật khẩu." });
    }

    try {
        const pool = db.getPool();
        
        // 1. Tìm người chơi theo nickname
        const result = await pool.request()
            .input('nickname', db.sql.NVarChar(50), nickname)
            .query('SELECT id, nickname, password FROM Players WHERE nickname = @nickname');

        const player = result.recordset[0];

        if (!player) {
            return res.status(401).json({ success: false, message: "Nickname hoặc mật khẩu không đúng." });
        }

        // 2. So sánh mật khẩu băm (hashed password)
        const isMatch = await bcrypt.compare(password, player.password);

        if (!isMatch) {
            return res.status(401).json({ success: false, message: "Nickname hoặc mật khẩu không đúng." });
        }

        // 3. Tạo JSON Web Token (JWT) để giữ trạng thái đăng nhập
        const token = jwt.sign(
            { id: player.id, nickname: player.nickname },
            JWT_SECRET,
            { expiresIn: '1h' } // Token hết hạn sau 1 giờ
        );

        // 4. Trả về token cho client
        res.json({ 
            success: true, 
            message: "Đăng nhập thành công! Tự động chuyển đến trang game...",
            token: token,
            player: { id: player.id, nickname: player.nickname } 
        });

    } catch (err) {
        console.error('Login Error:', err);
        res.status(500).json({ success: false, message: "Lỗi Server khi đăng nhập." });
    }
};