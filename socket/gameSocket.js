const db = require('../db/db');
const BOT_ID = 99999;
const activeGames = {};
const TURN_TIME = 20;
const userSockets = {};

async function updateRoomStatus(roomId, status) {
    try {
        const pool = db.getPool();
        await pool.request()
            .input('roomId', db.sql.Int, roomId)
            .input('status', db.sql.NVarChar(50), status)
            .query("UPDATE GameRooms SET status = @status WHERE room_id = @roomId");
        console.log(`[DB] Room ${roomId} status updated to '${status}'.`);
    } catch (err) {
        console.error(`[DB] Error updating room ${roomId} status:`, err);
    }
}

async function recordMatch(game, winnerId) {
    // Sửa lại: Dựa vào creator_id và opponentIdHistory đã được lưu từ lúc trận bắt đầu
    if (!game || !game.creator_id || !game.opponentIdHistory) {
        console.log('[DB] Match record skipped: Not enough player data in history.');
        return;
    }

    const player1_id = game.creator_id;
    const player2_id = game.opponentIdHistory;

    let roomType = 'PVP';
    try {
        const pool = db.getPool();
        const roomResult = await pool.request().input('roomId', db.sql.Int, game.roomId).query("SELECT room_type FROM GameRooms WHERE room_id = @roomId");
        if (roomResult.recordset.length > 0) roomType = roomResult.recordset[0].room_type;
        
        await pool.request()
            .input('roomId', db.sql.Int, game.roomId)
            .input('player1Id', db.sql.Int, player1_id)
            .input('player2Id', db.sql.Int, player2_id)
            .input('winnerId', db.sql.Int, winnerId)
            .input('matchType', db.sql.NVarChar(10), roomType)
            .query(`INSERT INTO MatchHistory (room_id, player1_id, player2_id, winner_id, match_type) VALUES (@roomId, @player1Id, @player2Id, @winnerId, @matchType)`);
        console.log(`[DB] Match ${game.roomId} result recorded.`);
    } catch(err) {
        console.error('[DB] Error recording match history:', err);
    }
}

function startTurn(io, roomId, playerId) {
    const game = activeGames[roomId];
    if (!game) return;
    const strPlayerId = String(playerId);
    game.turn = strPlayerId;
    game.canShoot = true;
    game.timer = TURN_TIME;
    clearInterval(game.turnInterval);
    game.turnInterval = setInterval(() => {
        game.timer--;
        io.to(`room-${roomId}`).emit('updateTimer', { timer: game.timer });
        if (game.timer <= 0) {
            const opponentId = Object.keys(game.players).find(id => id !== strPlayerId);
            if (opponentId) startTurn(io, roomId, opponentId);
        }
    }, 1000);
    io.to(`room-${roomId}`).emit('turnChanged', { nextPlayerId: Number(playerId), timer: TURN_TIME });
}

exports.initialize = (io) => {
    io.on('connection', (socket) => {

        socket.on('registerSocket', (data) => {
            const { userId } = data;
            if (!userId) return;
            const oldSocketId = userSockets[userId];
            if (oldSocketId && oldSocketId !== socket.id) {
                io.to(oldSocketId).emit('forceLogout', { message: 'Tài khoản đã được đăng nhập từ nơi khác.' });
            }
            userSockets[userId] = socket.id;
            socket.userId = userId;
        });

        socket.on('joinGame', async (data) => {
            const { roomId, playerId, nickname } = data;
            if (!roomId || !playerId) return;
            socket.join(`room-${roomId}`);
            socket.roomId = roomId;
            socket.playerId = playerId;
            const strPlayerId = String(playerId);
            if (!activeGames[roomId]) {
                activeGames[roomId] = {
                    roomId, players: {}, creator_id: playerId,
                    turn: null, turnInterval: null, opponentIdHistory: null
                };
            }
            const game = activeGames[roomId];
            const isCreatorJoining = (Number(game.creator_id) === Number(playerId));
            if (Object.keys(game.players).length === 1 && !isCreatorJoining && !game.players[String(game.creator_id)]) {
                socket.emit('roomCancelled', { message: 'Phòng không hợp lệ.' });
                delete activeGames[roomId];
                await updateRoomStatus(roomId, 'Hủy');
                return;
            }
            if (!game.players[strPlayerId]) {
                game.players[strPlayerId] = {
                    id: playerId, nickname, health: 100,
                    positionX: isCreatorJoining ? 150 : 750,
                    gunAngle: isCreatorJoining ? 60 : 120
                };
            }
            const playerIds = Object.keys(game.players);
            if (playerIds.length === 2) {
                // Lưu lại ID của đối thủ để dùng khi ghi lịch sử, phòng trường hợp có người thoát
                const opponentId = playerIds.find(id => Number(id) !== Number(game.creator_id));
                game.opponentIdHistory = opponentId;
            }
            io.to(`room-${roomId}`).emit('gameStarted', game);
            if (playerIds.length === 2 && !game.turn) {
                startTurn(io, roomId, game.creator_id);
            }
        });

        socket.on('moveTank', (data) => {
            const { roomId, playerId, direction } = data;
            const game = activeGames[roomId];
            const strPlayerId = String(playerId);
            if (game && game.players[strPlayerId] && game.turn === strPlayerId) {
                const player = game.players[strPlayerId];
                const opponentId = Object.keys(game.players).find(id => id !== strPlayerId);
                const opponent = opponentId ? game.players[opponentId] : null;
                const moveStep = 8;
                let newX = player.positionX + (direction === 'left' ? -moveStep : moveStep);
                const tankWidth = 60;
                let canMove = true;
                if (opponent) {
                    const playerLeft = newX, playerRight = newX + tankWidth;
                    const opponentLeft = opponent.positionX, opponentRight = opponent.positionX + tankWidth;
                    if (playerLeft < opponentRight && playerRight > opponentLeft) canMove = false;
                }
                if (canMove) player.positionX = Math.max(50, Math.min(850, newX));
                io.to(`room-${roomId}`).emit('tankMoved', { playerId, positionX: player.positionX });
            }
        });

        socket.on('controlGun', (data) => {
            const { roomId, playerId, direction, angle } = data;
            const game = activeGames[roomId];
            const strPlayerId = String(playerId);
            if (game && game.players[strPlayerId] && game.turn === strPlayerId) {
                let newAngle = game.players[strPlayerId].gunAngle;
                if (direction === 'set' && Number(playerId) === BOT_ID) {
                    newAngle = angle;
                } else {
                    newAngle += (direction === 'up' ? -2 : 2);
                }
                newAngle = Math.max(0, Math.min(180, newAngle));
                game.players[strPlayerId].gunAngle = newAngle;
                io.to(`room-${roomId}`).emit('gunControlled', { playerId, gunAngle: newAngle });
            }
        });

        socket.on('shoot', async (data) => {
            const { roomId, playerId, power } = data;
            const game = activeGames[roomId];
            const strPlayerId = String(playerId);
            if (!game || game.turn !== strPlayerId || !game.canShoot || typeof power === 'undefined') return;
            game.canShoot = false;
            
            const opponentId = Object.keys(game.players).find(id => id !== strPlayerId);
            const shooter = game.players[strPlayerId];
            
            const degToRad = (d) => d * Math.PI / 180;
            const angleRad = degToRad(shooter.gunAngle);
            const minVelocity = 400, maxVelocity = 1100;
            const v = minVelocity + (maxVelocity - minVelocity) * (power / 100);
            const g = 980;
            const vx = v * Math.cos(angleRad);
            const vy = -v * Math.sin(angleRad);

            io.to(`room-${roomId}`).emit('projectileFired', { shooterId: Number(playerId), gunAngle: shooter.gunAngle,vx, vy, g });
            
            if (!opponentId) {
                startTurn(io, roomId, strPlayerId);
                return;
            }
            
            const target = game.players[opponentId];
            let simX = shooter.positionX + 30;
            let simY = 380;
            const dt = 0.016;
            let simVy = vy;
            let flightTime = 0;
            let isHit = false;

            for (let t = 0; t < 5; t += dt) {
                simX += vx * dt;
                simY += simVy * dt;
                simVy += g * dt;
                const tankWidth = 60, tankHeight = 50;
                const targetLeft = target.positionX, targetRight = target.positionX + tankWidth;
                const targetTop = 400 - tankHeight, targetBottom = 400;

                if (simX >= targetLeft && simX <= targetRight && simY >= targetTop && simY <= targetBottom) {
                    isHit = true;
                    flightTime = t;
                    break;
                }
                if (simY > 400) {
                    flightTime = t;
                    break;
                }
            }
            
            const animationDuration = Math.max(300, flightTime * 1000);

            setTimeout(async () => {
                if (isHit) {
                    const damage = 20;
                    target.health = Math.max(0, target.health - damage);
                    io.to(`room-${roomId}`).emit('damageTaken', {
                        targetId: Number(opponentId), health: target.health, damage
                    });

                    if (target.health <= 0) {
                        io.to(`room-${roomId}`).emit('gameOver', { winnerId: shooter.id });
                        clearInterval(game.turnInterval);
                        await recordMatch(game, shooter.id);
                        delete activeGames[roomId];
                        await updateRoomStatus(roomId, 'Kết thúc');
                        return;
                    }
                }
                startTurn(io, roomId, opponentId);
            }, animationDuration);
        });

        socket.on('leaveMatch', async (data) => {
            const { roomId } = data;
            const game = activeGames[roomId];
            if (game) {
                const remainingPlayerId = Object.keys(game.players).find(id => Number(id) !== socket.playerId);
                io.to(`room-${roomId}`).emit('roomCancelled', { message: 'Một người chơi đã thoát.' });
                clearInterval(game.turnInterval);
                await recordMatch(game, remainingPlayerId);
                delete activeGames[roomId];
                await updateRoomStatus(roomId, 'Hủy');
            }
        });
        
        socket.on('disconnect', async () => {
            if (socket.userId && userSockets[socket.userId] === socket.id) {
                delete userSockets[socket.userId];
            }
            const { roomId, playerId } = socket;
            if (!roomId) return;
            const game = activeGames[roomId];
            if (game) {
                const remainingPlayerId = Object.keys(game.players).find(id => Number(id) !== playerId);
                delete game.players[String(playerId)];
                if (Object.keys(game.players).length === 0) {
                    clearInterval(game.turnInterval);
                    delete activeGames[roomId];
                    await recordMatch(game, null);
                    await updateRoomStatus(roomId, 'Hủy');
                } else {
                    clearInterval(game.turnInterval);
                    game.turn = null;
                    io.to(`room-${roomId}`).emit('playerLeft', { message: 'Đối thủ đã mất kết nối.' });
                    await recordMatch(game, remainingPlayerId);
                }
            }
        });
    });
};