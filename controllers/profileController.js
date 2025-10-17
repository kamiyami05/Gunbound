const db = require('../db/db');

exports.getProfile = async (req, res) => {
    try {
        const pool = db.getPool();
        const result = await pool.request()
            .input('playerId', db.sql.Int, req.player.id)
            .query('SELECT nickname, full_name, phone_number FROM Players WHERE id = @playerId');
        
        if (result.recordset.length > 0) {
            res.json({ success: true, profile: result.recordset[0] });
        } else {
            res.status(404).json({ success: false, message: 'Không tìm thấy người chơi.' });
        }
    } catch (err) {
        console.error('Lỗi khi lấy thông tin cá nhân:', err);
        res.status(500).json({ success: false, message: 'Lỗi server.' });
    }
};

exports.updateProfile = async (req, res) => {
    const { fullName, phoneNumber } = req.body;
    try {
        const pool = db.getPool();
        await pool.request()
            .input('playerId', db.sql.Int, req.player.id)
            .input('fullName', db.sql.NVarChar(100), fullName || null)
            .input('phoneNumber', db.sql.VarChar(15), phoneNumber || null)
            .query('UPDATE Players SET full_name = @fullName, phone_number = @phoneNumber WHERE id = @playerId');
        
        res.json({ success: true, message: 'Cập nhật thông tin thành công!' });
    } catch (err) {
        console.error('Lỗi khi cập nhật thông tin:', err);
        res.status(500).json({ success: false, message: 'Lỗi server khi cập nhật.' });
    }
};

exports.getMatchHistory = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = 10;
        const offset = (page - 1) * limit;

        const pool = db.getPool();
        const result = await pool.request()
            .input('playerId', db.sql.Int, req.player.id)
            .input('offset', db.sql.Int, offset)
            .input('limit', db.sql.Int, limit)
            .query(`
                SELECT 
                    mh.match_type,
                    COALESCE(mh.ended_at, GETDATE()) AS ended_at,
                    CASE 
                        WHEN mh.winner_id = @playerId THEN N'Thắng'
                        WHEN mh.winner_id IS NULL OR mh.winner_id = 0 THEN N'Hòa/Hủy'
                        ELSE N'Thua'
                    END AS outcome,
                    CASE
                        WHEN mh.player1_id = @playerId THEN COALESCE(p2.nickname, N'Bot AI')
                        ELSE COALESCE(p1.nickname, N'Bot AI')
                    END AS opponent_nickname
                FROM MatchHistory mh
                LEFT JOIN Players p1 ON mh.player1_id = p1.id
                LEFT JOIN Players p2 ON mh.player2_id = p2.id
                WHERE mh.player1_id = @playerId OR mh.player2_id = @playerId
                ORDER BY mh.ended_at DESC
                OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;

                -- Đếm tổng số bản ghi để tính tổng số trang
                SELECT COUNT(*) AS totalRecords
                FROM MatchHistory
                WHERE player1_id = @playerId OR player2_id = @playerId;
            `);

        const history = result.recordsets[0];
        const totalRecords = result.recordsets[1][0].totalRecords;
        const totalPages = Math.ceil(totalRecords / limit);

        res.json({
            success: true,
            history,
            pagination: {
                currentPage: page,
                totalPages,
                totalRecords
            }
        });
    } catch (err) {
        console.error('Lỗi khi lấy lịch sử đấu:', err);
        res.status(500).json({ success: false, message: 'Lỗi server khi lấy lịch sử đấu.' });
    }
};