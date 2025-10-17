const db = require('../db/db');

exports.listRooms = async (req, res) => {
    try {
        const pool = db.getPool();
                const result = await pool.request().query(`
            SELECT 
                gr.room_id, 
                gr.room_name, 
                gr.status, 
                p1.nickname AS creator_nickname,
                p2.nickname AS player2_nickname
            FROM GameRooms gr
            INNER JOIN Players p1 ON gr.creator_id = p1.id
            LEFT JOIN Players p2 ON gr.player2_id = p2.id
            WHERE gr.status IN (N'Chờ', N'Đang chơi')
            ORDER BY gr.created_at DESC;
        `);

        res.json({ success: true, rooms: result.recordset });
    } catch (err) {
        console.error('List Rooms Error:', err);
        res.status(500).json({ success: false, message: 'Lỗi Server khi tải danh sách vòng chiến.' });
    }
};

exports.createRoom = async (req, res) => {
    const creatorId = req.player.id; 
    const roomName = req.body.roomName || `${req.player.nickname}'s Room`; // Tên phòng mặc định

    try {
        const pool = db.getPool();
        
        const result = await pool.request()
            .input('creatorId', db.sql.Int, creatorId)
            .input('roomName', db.sql.NVarChar(100), roomName)
            .input('status', db.sql.NVarChar(50), 'Chờ')
            .query(`
                INSERT INTO GameRooms (room_name, creator_id, status)
                OUTPUT INSERTED.room_id
                VALUES (@roomName, @creatorId, @status)
            `);

        const roomId = result.recordset[0].room_id;

        res.status(201).json({ 
            success: true, 
            message: 'Tạo vòng chiến thành công!', 
            roomId: roomId,
            roomName: roomName
        });
    } catch (err) {
        console.error('Create Room Error:', err);
        res.status(500).json({ success: false, message: 'Lỗi Server khi tạo vòng chiến.' });
    }
};

exports.joinRoom = async (req, res) => {
    const playerId = req.player.id;
    const { roomId } = req.params;

    try {
        const pool = db.getPool();

        const roomResult = await pool.request()
            .input('roomId', db.sql.Int, roomId)
            .query('SELECT creator_id, player2_id, status FROM GameRooms WHERE room_id = @roomId');

        const room = roomResult.recordset[0];

        if (!room) {
            return res.status(404).json({ success: false, message: 'Vòng chiến không tồn tại.' });
        }
        if (room.status !== 'Chờ') {
            return res.status(400).json({ success: false, message: 'Vòng chiến đã bắt đầu hoặc đã bị hủy.' });
        }
        if (room.player2_id !== null) {
            return res.status(400).json({ success: false, message: 'Vòng chiến đã đầy.' });
        }

        if (Number(room.creator_id) === Number(playerId)) {
            console.warn(`[DEBUG] Join rejected: creator_id=${room.creator_id} (type: ${typeof room.creator_id}), playerId=${playerId} (type: ${typeof playerId})`);
            return res.status(400).json({ success: false, message: 'Bạn không thể tham gia phòng của chính mình.' });
        }

        await pool.request()
            .input('playerId', db.sql.Int, playerId)
            .input('roomId', db.sql.Int, roomId)
            .query(`UPDATE GameRooms SET player2_id = @playerId, status = N'Đang chơi' WHERE room_id = @roomId`);

        res.json({ success: true, message: 'Tham gia thành công!', roomId: roomId });
    } catch (err) {
        console.error('Join Room Error:', err);
        res.status(500).json({ success: false, message: 'Lỗi Server khi tham gia vòng chiến.' });
    }
}; 

exports.listRooms = async (req, res) => {
    try {
        const pool = db.getPool();
        
        // Truy vấn này chỉ lấy các phòng PVP đang Chờ hoặc Đang chơi
        const result = await pool.request().query(`
            SELECT 
                gr.room_id, gr.room_name, gr.status, p1.nickname AS creator_nickname
            FROM GameRooms gr
            INNER JOIN Players p1 ON gr.creator_id = p1.id
            WHERE gr.room_type = 'PVP' AND gr.status IN (N'Chờ', N'Đang chơi')
            ORDER BY gr.created_at DESC;
        `);

        res.json({ success: true, rooms: result.recordset });
    } catch (err) {
        console.error('List Rooms Error:', err);
        res.status(500).json({ success: false, message: 'Lỗi Server khi tải danh sách phòng.' });
    }
};

exports.createRoom = async (req, res) => {
    const creatorId = req.player.id;
    const { roomName, roomType } = req.body; // Lấy thêm roomType từ client

    if (!roomType) {
        return res.status(400).json({ success: false, message: 'Thiếu thông tin loại phòng.' });
    }

    try {
        const pool = db.getPool();

        const checkResult = await pool.request()
            .input('creatorId', db.sql.Int, creatorId)
            .query(`SELECT COUNT(*) as activeRoomCount FROM GameRooms WHERE creator_id = @creatorId AND status IN (N'Chờ', N'Đang chơi')`);
        
        if (checkResult.recordset[0].activeRoomCount > 0) {
            return res.status(409).json({ success: false, message: 'Bạn đã có một phòng đang hoạt động.' });
        }

        const result = await pool.request()
            .input('creatorId', db.sql.Int, creatorId)
            .input('roomName', db.sql.NVarChar(100), roomName || `${req.player.nickname}'s Room`)
            .input('status', db.sql.NVarChar(50), 'Chờ')
            .input('roomType', db.sql.NVarChar(10), roomType) // Thêm roomType vào query
            .query(`
                INSERT INTO GameRooms (room_name, creator_id, status, room_type)
                OUTPUT INSERTED.room_id
                VALUES (@roomName, @creatorId, @status, @roomType)
            `);

        const roomId = result.recordset[0].room_id;

        res.status(201).json({ success: true, message: 'Tạo phòng thành công!', roomId });
    } catch (err) {
        console.error('Create Room Error:', err);
        res.status(500).json({ success: false, message: 'Lỗi Server khi tạo phòng.' });
    }
};

exports.findBotRoom = async (req, res) => {
    try {
        const pool = db.getPool();
        const result = await pool.request().query(`
            SELECT TOP 1 room_id, room_name
            FROM GameRooms
            WHERE status = N'Chờ' AND room_type = 'PVE'
            ORDER BY created_at ASC;
        `);
        if (result.recordset.length > 0) {
            res.json({ success: true, room: result.recordset[0] });
        } else {
            res.json({ success: false, message: 'Không có phòng PVE nào đang chờ.' });
        }
    } catch (err) {
        res.status(500).json({ success: false, message: 'Lỗi Server.' });
    }
};