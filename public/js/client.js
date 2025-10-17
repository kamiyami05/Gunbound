const socket = io();
const API_BASE_URL = '/api';

// DOM Elements
let roomSection, gameScreen, roomTableBody, modePveBtn, modePvpBtn, logoutBtn, leaveMatchBtn;
let tank1, gun1, tank2, gun2, playerNicknameSpan, authLinks, logoutLink;
let player1NicknameSpan, player2NicknameSpan, player1HealthSpan, player2HealthSpan, timerSpan;
let powerBarContainer, powerBar, turnAnnouncement;

// Game State
let currentRoomId, currentPlayerId, currentNickname;
let isMyTurn = false;
let isCharging = false;
let powerValue = 0;
let chargeInterval = null;

function initDomElements() {
    roomSection = document.getElementById('room-section');
    gameScreen = document.getElementById('game-screen');
    roomTableBody = document.querySelector('#room-table tbody');
    modePveBtn = document.getElementById('mode-pve-btn');
    modePvpBtn = document.getElementById('mode-pvp-btn');
    logoutBtn = document.getElementById('logout-btn');
    leaveMatchBtn = document.getElementById('leave-match-btn');
    tank1 = document.getElementById('tank1');
    gun1 = document.getElementById('gun1');
    tank2 = document.getElementById('tank2');
    gun2 = document.getElementById('gun2');
    const player1Stats = document.querySelector('#ui-panel .player-stats:first-child');
    const player2Stats = document.querySelector('#ui-panel .player-stats:last-child');
    player1NicknameSpan = player1Stats.querySelector('.nickname');
    player2NicknameSpan = player2Stats.querySelector('.nickname');
    player1HealthSpan = player1Stats.querySelector('.health');
    player2HealthSpan = player2Stats.querySelector('.health');
    timerSpan = document.querySelector('#ui-panel .turn-info .timer');
    playerNicknameSpan = document.getElementById('player-nickname');
    authLinks = document.getElementById('auth-links');
    logoutLink = document.getElementById('logout-link');
    powerBarContainer = document.getElementById('power-bar-container');
    powerBar = document.getElementById('power-bar');
    turnAnnouncement = document.getElementById('turn-announcement');
}

function updatePowerBar() {
    if (powerBar) powerBar.style.width = `${powerValue}%`;
}

function startCharging() {
    if (!isMyTurn || isCharging) return;
    isCharging = true;
    powerValue = 0;
    if (powerBarContainer) powerBarContainer.style.display = 'block';
    updatePowerBar();
    chargeInterval = setInterval(() => {
        powerValue = Math.min(100, powerValue + 2);
        updatePowerBar();
    }, 20);
}

function fire() {
    if (!isMyTurn || !isCharging) return;
    clearInterval(chargeInterval);
    isCharging = false;
    if (powerBarContainer) powerBarContainer.style.display = 'none';
    socket.emit('shoot', {
        roomId: currentRoomId,
        playerId: currentPlayerId,
        power: powerValue
    });
    powerValue = 0;
}

document.addEventListener('keydown', (e) => {
    if (!isMyTurn || gameScreen.style.display === 'none') return;
    if (e.key === ' ') { e.preventDefault(); startCharging(); return; }
    if (isCharging) return;
    let eventType = null, direction = null;
    switch (e.key) {
        case 'ArrowLeft': eventType = 'moveTank'; direction = 'left'; break;
        case 'ArrowRight': eventType = 'moveTank'; direction = 'right'; break;
        case 'ArrowUp': eventType = 'controlGun'; direction = 'up'; break;
        case 'ArrowDown': eventType = 'controlGun'; direction = 'down'; break;
    }
    if (eventType) socket.emit(eventType, { roomId: currentRoomId, playerId: currentPlayerId, direction });
});

document.addEventListener('keyup', (e) => { if (e.key === ' ') { e.preventDefault(); fire(); } });

function checkAuthAndInit() {
    const token = localStorage.getItem('authToken');
    if (token) {
        currentPlayerId = parseInt(localStorage.getItem('playerId'));
        currentNickname = localStorage.getItem('playerNickname');
        playerNicknameSpan.textContent = currentNickname;
        authLinks.classList.add('d-none');
        logoutLink.classList.remove('d-none');
        modePveBtn.disabled = false;
        modePvpBtn.disabled = false;
    } else {
        playerNicknameSpan.textContent = '(Guest)';
        authLinks.classList.remove('d-none');
        logoutLink.classList.add('d-none');
        modePveBtn.disabled = true;
        modePvpBtn.disabled = true;
    }

    const profileLink = document.getElementById('profile-link');
    if (token) {
        profileLink.classList.remove('d-none');
    } else {
        profileLink.classList.add('d-none');
    }
    showLobby();
    loadRoomList();
    setInterval(loadRoomList, 5000);
}

async function apiCall(endpoint, method = 'GET', data = null) {
    const token = localStorage.getItem('authToken');
    const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };
    const config = { method, headers };
    if (data) config.body = JSON.stringify(data);
    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, config);
        if (response.status === 401) {
            handleLogout('Phiên làm việc đã hết hạn.');
            return null;
        }
        return response.json();
    } catch (error) {
        return { success: false, message: 'Lỗi kết nối server.' };
    }
}

function handleLogout() {
    localStorage.clear();
    window.location.href = '/auth/login';
}

async function loadRoomList() {
    try {
        const response = await fetch(`${API_BASE_URL}/rooms`);
        const result = await response.json();
        if (result.success) {
            roomTableBody.innerHTML = '';
            result.rooms.forEach(room => {
                const row = roomTableBody.insertRow();
                const isMyRoom = room.creator_nickname === currentNickname;
                let actionButton = 'Đang chơi';
                if (room.status === 'Chờ') {
                    if (isMyRoom) {
                        actionButton = 'Đang chờ...';
                    } else {
                        actionButton = `<button class="btn btn-sm btn-primary join-btn" data-room-id="${room.room_id}">Tham gia</button>`;
                    }
                }
                row.innerHTML = `
                    <td>${room.room_name}</td>
                    <td>${room.creator_nickname}</td>
                    <td><span class="badge ${room.status === 'Chờ' ? 'bg-success' : 'bg-warning'}">${room.status}</span></td>
                    <td>${actionButton}</td>
                `;
            });
            document.querySelectorAll('.join-btn').forEach(btn => btn.addEventListener('click', handleJoinRoom));
        }
    } catch (error) { console.error('Error loading rooms:', error); }
}

async function handlePveMode() {
    const result = await apiCall('/rooms', 'POST', { roomName: `${currentNickname} vs Bot`, roomType: 'PVE' });
    if (result && result.success) startClientGame(result.roomId);
    else if (result) alert(`Lỗi: ${result.message}`);
}

async function handlePvpMode() {
    const roomName = prompt("Nhập tên phòng:", `${currentNickname}'s Room`);
    if (roomName) {
        const result = await apiCall('/rooms', 'POST', { roomName, roomType: 'PVP' });
        if (result && result.success) {
            startClientGame(result.roomId);
        } else if (result) {
            alert(`Lỗi: ${result.message}`);
        }
    }
}

async function handleJoinRoom(e) {
    const roomId = e.target.dataset.roomId;
    const result = await apiCall(`/rooms/${roomId}/join`, 'POST');
    if (result && result.success) startClientGame(result.roomId);
    else if (result) alert(`Lỗi: ${result.message}`);
}

function setupLobbyHandlers() {
    modePveBtn.addEventListener('click', handlePveMode);
    modePvpBtn.addEventListener('click', handlePvpMode);
    logoutBtn.addEventListener('click', handleLogout);
    leaveMatchBtn.addEventListener('click', () => {
        if (confirm('Bạn có chắc muốn thoát trận?')) {
            socket.emit('leaveMatch', { roomId: currentRoomId });
        }
    });
}

function showLobby() {
    roomSection.style.display = 'block';
    gameScreen.style.display = 'none';
}

function startClientGame(roomId) {
    currentRoomId = roomId;
    roomSection.style.display = 'none';
    gameScreen.style.display = 'block';
    socket.emit('joinGame', {
        roomId: currentRoomId,
        playerId: currentPlayerId,
        nickname: currentNickname
    });
}


socket.on('gameStarted', (gameState) => {
    const p1 = gameState.players[gameState.creator_id];
    const p2Id = Object.keys(gameState.players).find(id => Number(id) !== Number(gameState.creator_id));
    const p2 = p2Id ? gameState.players[p2Id] : null;

    tank1.style.display = 'block';
    tank1.dataset.playerId = p1.id;
    player1NicknameSpan.textContent = `P1: ${p1.nickname}`;
    player1HealthSpan.textContent = `HP: ${p1.health}`;
    tank1.style.left = `${p1.positionX}px`;
    gun1.style.transform = `rotate(${90 - p1.gunAngle}deg)`;

    if (p2) {
        tank2.style.display = 'block';
        tank2.dataset.playerId = p2.id;
        player2NicknameSpan.textContent = `P2: ${p2.nickname}`;
        player2HealthSpan.textContent = `HP: ${p2.health}`;
        tank2.style.left = `${p2.positionX}px`;
        gun2.style.transform = `scaleX(-1) rotate(${p2.gunAngle - 90}deg)`;
    } else {
        tank2.style.display = 'none';
        player2NicknameSpan.textContent = 'P2: (Đang chờ...)';
    }
});

socket.on('gunControlled', (data) => {
    const gun = (data.playerId == tank1.dataset.playerId) ? gun1 : gun2;
    const angle = data.gunAngle;
    if (gun.id === 'gun2') {
        const cssAngle = angle - 90;
        gun.style.transform = `scaleX(-1) rotate(${cssAngle}deg)`;
    } else {
        const cssAngle = 90 - angle;
        gun.style.transform = `rotate(${cssAngle}deg)`;
    }
});

socket.on('turnChanged', (data) => {
    isCharging = false;
    clearInterval(chargeInterval);
    if (powerBarContainer) powerBarContainer.style.display = 'none';
    isMyTurn = (currentPlayerId === Number(data.nextPlayerId));
    if (turnAnnouncement) {
        turnAnnouncement.classList.remove('show');
        turnAnnouncement.textContent = isMyTurn ? 'ĐẾN LƯỢT BẠN!' : 'Lượt của đối thủ';
        setTimeout(() => turnAnnouncement.classList.add('show'), 100);
        setTimeout(() => turnAnnouncement.classList.remove('show'), 2000);
    }
});

socket.on('projectileFired', (data) => {
    const { shooterId, gunAngle, vx, vy, g } = data;
    const arena = document.getElementById('arena');
    if (!arena) return;

    const shooterTank = (shooterId == tank1.dataset.playerId) ? tank1 : tank2;
    
    const angleRad = gunAngle * (Math.PI / 180);
    const gunLength = 30;
    const pivotX = shooterTank.offsetLeft + shooterTank.offsetWidth / 2;
    const pivotY = shooterTank.offsetTop + 10;
    
    let currentX = pivotX + gunLength * Math.cos(angleRad);
    let currentY = pivotY - gunLength * Math.sin(angleRad);
    
    let currentVx = vx;
    let currentVy = vy;

    const bullet = document.createElement('div');
    bullet.className = 'bullet';
    arena.appendChild(bullet);

    let lastTime = performance.now();

    function frame(currentTime) {
        const deltaTime = (currentTime - lastTime) / 1000;
        
        // Cập nhật vị trí dựa trên vật lý
        currentX += currentVx * deltaTime;
        currentY += currentVy * deltaTime;
        currentVy += g * deltaTime;

        bullet.style.left = `${currentX - 4}px`;
        bullet.style.top = `${currentY - 4}px`;
        
        lastTime = currentTime;

        // Dừng animation khi đạn bay ra ngoài hoặc chạm đất
        if (currentY < arena.offsetHeight - 50 && currentX > 0 && currentX < arena.offsetWidth) {
            requestAnimationFrame(frame);
        } else {
            bullet.remove();
            const explosion = document.createElement('div');
            explosion.className = 'explosion';
            explosion.style.left = `${currentX - 40}px`;
            explosion.style.bottom = '30px';
            arena.appendChild(explosion);
            setTimeout(() => explosion.remove(), 400);
        }
    }
    requestAnimationFrame(frame);
});

function createExplosion(xPosition) {
    const explosion = document.createElement('div');
    explosion.className = 'explosion';
    explosion.style.left = `${xPosition - 40}px`;
    explosion.style.bottom = '30px';
    arena.appendChild(explosion);
    setTimeout(() => explosion.remove(), 400);
}

socket.on('damageTaken', (data) => {
    let healthSpan, tankElement;
    if (Number(data.targetId) === Number(tank1.dataset.playerId)) {
        healthSpan = player1HealthSpan;
        tankElement = tank1;
    } else if (Number(data.targetId) === Number(tank2.dataset.playerId)) {
        healthSpan = player2HealthSpan;
        tankElement = tank2;
    }
    if (healthSpan && tankElement) {
        healthSpan.textContent = `HP: ${data.health}`;
        const damageText = document.createElement('div');
        damageText.className = 'damage-text';
        damageText.textContent = `-${data.damage}`;
        damageText.style.left = `${tankElement.offsetLeft + 15}px`;
        damageText.style.top = `${tankElement.offsetTop - 20}px`;
        arena.appendChild(damageText);
        setTimeout(() => damageText.remove(), 1000);
    }
});

socket.on('tankMoved', (data) => {
    const tank = (data.playerId == tank1.dataset.playerId) ? tank1 : tank2;
    tank.style.left = `${data.positionX}px`;
});

socket.on('updateTimer', (data) => { timerSpan.textContent = `${data.timer}s`; });

socket.on('gameOver', (data) => {
    isMyTurn = false;
    setTimeout(() => {
        const winner = (data.winnerId == currentPlayerId) ? 'Bạn' : 'Đối thủ';
        alert(`GAME OVER! ${winner} đã chiến thắng!`);
        window.location.reload();
    }, 1500);
});

socket.on('roomCancelled', (data) => {
    isMyTurn = false;
    alert(data.message);
    window.location.reload();
});

socket.on('playerLeft', (data) => {
    isMyTurn = false;
    alert(data.message);
    const opponentNicknameSpan = (tank1.dataset.playerId != currentPlayerId) ? player1NicknameSpan : player2NicknameSpan;
    const opponentHealthSpan = (tank1.dataset.playerId != currentPlayerId) ? player1HealthSpan : player2HealthSpan;
    opponentNicknameSpan.textContent = 'Đối thủ: (Đã thoát)';
    opponentHealthSpan.textContent = 'HP: --';
});

socket.on('forceLogout', (data) => {
    alert(data.message);
    handleLogout();
});

document.addEventListener('DOMContentLoaded', () => {
    initDomElements();
    checkAuthAndInit();
    setupLobbyHandlers();
    socket.on('connect', () => {
        if (currentPlayerId) {
            socket.emit('registerSocket', { userId: currentPlayerId });
        }
    });
});