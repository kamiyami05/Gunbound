const io = require('socket.io-client');
const BOT_NICKNAME = 'Bot_AI_1';
const BOT_ID = 99999;
const SERVER_URL = 'http://localhost:3000';
const API_BASE_URL = 'http://localhost:3000/api';

let botSocket = null;
let currentRoomId = null;
let isBotInGame = false;

async function findAndJoinRoom() {
    if (isBotInGame) return;
    try {
        const response = await fetch(`${API_BASE_URL}/bot/find-room`);
        if (!response.ok) return;
        const result = await response.json();
        if (result.success && result.room) {
            connectAndJoinSocket(result.room.room_id);
        }
    } catch (error) {
        console.error('[BOT] Error finding room:', error.message);
    }
}

function connectAndJoinSocket(roomId) {
    if (botSocket) botSocket.disconnect();
    botSocket = io(SERVER_URL);
    currentRoomId = roomId;
    isBotInGame = true;
    botSocket.on('connect', () => {
        botSocket.emit('joinGame', { roomId, playerId: BOT_ID, nickname: BOT_NICKNAME });
    });
    botSocket.on('turnChanged', (data) => {
        if (data.nextPlayerId == BOT_ID) {
            setTimeout(botAction, 2000);
        }
    });
    const endGameHandler = () => {
        isBotInGame = false;
        if (botSocket) botSocket.disconnect();
    };
    botSocket.on('roomCancelled', endGameHandler);
    botSocket.on('gameOver', endGameHandler);
    botSocket.on('disconnect', () => { isBotInGame = false; });
}

function botAction() {
    if (!botSocket || !isBotInGame) return;
    const randomAngle = Math.floor(Math.random() * 81) + 50; // 50-130 độ
    const randomPower = Math.floor(Math.random() * 51) + 40;
    botSocket.emit('controlGun', {
        roomId: currentRoomId, playerId: BOT_ID,
        direction: 'set', angle: randomAngle
    });
    setTimeout(() => {
        if (isBotInGame) {
            botSocket.emit('shoot', { roomId: currentRoomId, playerId: BOT_ID, power: randomPower });
        }
    }, 1500);
}

exports.startBot = () => {
    setInterval(findAndJoinRoom, 2000);
    findAndJoinRoom();
    console.log('--- Bot module initialized ---');
};