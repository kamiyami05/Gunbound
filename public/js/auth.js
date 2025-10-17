// public/js/auth.js

document.addEventListener('DOMContentLoaded', () => {
    const registerForm = document.getElementById('register-form');
    const loginForm = document.getElementById('login-form');
    const messageArea = document.getElementById('message-area');
    
    // API Base URL (Giả định server chạy tại localhost:3000)
    const API_BASE_URL = '/api'; 

    /**
     * Hàm hiển thị thông báo
     */
    function showMessage(message, isSuccess = true) {
        if (!messageArea) return;
        messageArea.textContent = message;
        messageArea.style.color = isSuccess ? 'green' : 'red';
    }
    
    /**
     * Hàm kiểm tra trạng thái đăng nhập và chuyển hướng đến trang game chính (/)
     */
    function checkLoginAndRedirect() {
        const token = localStorage.getItem('authToken');
        // Chỉ chuyển hướng nếu token tồn tại và chúng ta không ở trang chính (/)
        if (token && window.location.pathname !== '/') {
            window.location.href = '/'; 
            return true;
        }
        return false;
    }

    // Kiểm tra ngay khi tải trang (chỉ áp dụng cho trang login/register)
    if (loginForm || registerForm) {
        checkLoginAndRedirect();
    }


    /**
     * Xử lý Đăng Ký
     */
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = new FormData(registerForm);
            const data = Object.fromEntries(formData.entries());

            showMessage('Đang xử lý...', true);

            try {
                const response = await fetch(`${API_BASE_URL}/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });

                const result = await response.json();

                if (result.success) {
                    showMessage(result.message, true);
                    registerForm.reset();
                    // Chuyển hướng đến trang đăng nhập sau 1.5 giây
                    setTimeout(() => {
                        window.location.href = '/auth/login'; 
                    }, 1500);
                } else {
                    showMessage(result.message, false);
                }
            } catch (error) {
                console.error('Registration failed:', error);
                showMessage('Lỗi kết nối Server. Vui lòng kiểm tra console.', false);
            }
        });
    }

    /**
     * Xử lý Đăng Nhập
     */
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = new FormData(loginForm);
            const data = Object.fromEntries(formData.entries());

            showMessage('Đang đăng nhập...', true);

            try {
                const response = await fetch(`${API_BASE_URL}/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });

                const result = await response.json();

                if (result.success) {
                    // Lưu token và thông tin người chơi
                    localStorage.setItem('authToken', result.token);
                    localStorage.setItem('playerNickname', result.player.nickname);
                    localStorage.setItem('playerId', result.player.id);
                    
                    showMessage(result.message, true);
                    // Chuyển hướng đến trang chính/phòng game
                    setTimeout(() => {
                        window.location.href = '/'; 
                    }, 1500);
                } else {
                    showMessage(result.message, false);
                }
            } catch (error) {
                console.error('Login failed:', error);
                showMessage('Lỗi kết nối Server. Vui lòng kiểm tra console.', false);
            }
        });
    }
});