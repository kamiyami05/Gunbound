document.addEventListener('DOMContentLoaded', () => {
    const nicknameEl = document.getElementById('nickname');
    const fullNameEl = document.getElementById('fullName');
    const phoneNumberEl = document.getElementById('phoneNumber');
    const editBtn = document.getElementById('edit-btn');
    const saveBtn = document.getElementById('save-btn');
    const profileForm = document.getElementById('profile-form');
    const historyTableBody = document.querySelector('#history-table tbody');
    const profileMessage = document.getElementById('profile-message');
    const paginationEl = document.getElementById('pagination');
    const token = localStorage.getItem('authToken');
    let currentPage = 1;

    if (!token) {
        window.location.href = '/auth/login';
        return;
    }

    const apiCall = async (endpoint, method = 'GET', data = null) => {
        try {
            const headers = { 
                'Content-Type': 'application/json', 
                'Authorization': `Bearer ${token}` 
            };
            const config = { method, headers };
            if (data) config.body = JSON.stringify(data);
            const response = await fetch(`/api${endpoint}`, config);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            return await response.json();
        } catch (err) {
            console.error(`Lỗi khi gọi API ${endpoint}:`, err);
            throw err;
        }
    };

    const showTableLoading = () => {
        if (historyTableBody) {
            historyTableBody.innerHTML = '<tr><td colspan="4" class="text-center">Đang tải...</td></tr>';
        }
    };

    const fetchProfile = async () => {
        try {
            const data = await apiCall('/profile');
            if (data.success) {
                nicknameEl.value = data.profile.nickname || '';
                fullNameEl.value = data.profile.full_name || '';
                phoneNumberEl.value = data.profile.phone_number || '';
            } else {
                profileMessage.textContent = data.message || 'Không thể tải thông tin cá nhân.';
                profileMessage.classList.add('text-danger');
            }
        } catch (err) {
            profileMessage.textContent = 'Lỗi khi tải thông tin cá nhân.';
            profileMessage.classList.add('text-danger');
        }
    };

    const fetchMatchHistory = async (page = 1) => {
        try {
            showTableLoading();
            const data = await apiCall(`/profile/history?page=${page}`);
            if (data.success && historyTableBody) {
                historyTableBody.innerHTML = '';
                if (data.history.length === 0) {
                    historyTableBody.innerHTML = '<tr><td colspan="4" class="text-center">Chưa có lịch sử đấu.</td></tr>';
                    renderPagination(1, 1);
                    return;
                }
                data.history.forEach(match => {
                    const row = document.createElement('tr');
                    const outcomeClass = match.outcome === 'Thắng' ? 'text-success' : 
                                        (match.outcome === 'Thua' ? 'text-danger' : 'text-muted');
                    row.innerHTML = `
                        <td>${match.opponent_nickname || 'Không rõ'}</td>
                        <td><span class="badge ${match.match_type === 'PVP' ? 'bg-primary' : 'bg-info'}">${match.match_type}</span></td>
                        <td class="fw-bold ${outcomeClass}">${match.outcome}</td>
                        <td>${match.ended_at ? new Date(match.ended_at).toLocaleString('vi-VN') : 'N/A'}</td>
                    `;
                    historyTableBody.appendChild(row);
                });
                renderPagination(data.pagination.currentPage, data.pagination.totalPages);
            } else {
                historyTableBody.innerHTML = `<tr><td colspan="4" class="text-center">Không thể tải lịch sử đấu: ${data.message}</td></tr>`;
                renderPagination(1, 1);
            }
        } catch (err) {
            historyTableBody.innerHTML = `<tr><td colspan="4" class="text-center">Lỗi khi tải lịch sử đấu: ${err.message}</td></tr>`;
            renderPagination(1, 1);
        }
    };

    const renderPagination = (currentPage, totalPages) => {
        if (!paginationEl) return;
        paginationEl.innerHTML = '';
        const prevBtn = document.createElement('button');
        prevBtn.className = `btn btn-outline-primary me-2 ${currentPage === 1 ? 'disabled' : ''}`;
        prevBtn.textContent = 'Trước';
        prevBtn.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                fetchMatchHistory(currentPage);
            }
        });

        const nextBtn = document.createElement('button');
        nextBtn.className = `btn btn-outline-primary ${currentPage === totalPages ? 'disabled' : ''}`;
        nextBtn.textContent = 'Tiếp';
        nextBtn.addEventListener('click', () => {
            if (currentPage < totalPages) {
                currentPage++;
                fetchMatchHistory(currentPage);
            }
        });

        const pageInfo = document.createElement('span');
        pageInfo.className = 'mx-2';
        pageInfo.textContent = `Trang ${currentPage} / ${totalPages}`;

        paginationEl.appendChild(prevBtn);
        paginationEl.appendChild(pageInfo);
        paginationEl.appendChild(nextBtn);
    };

    editBtn.addEventListener('click', () => {
        fullNameEl.readOnly = false;
        phoneNumberEl.readOnly = false;
        fullNameEl.focus();
        editBtn.classList.add('d-none');
        saveBtn.classList.remove('d-none');
        profileMessage.textContent = '';
    });

    profileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        profileMessage.textContent = '';
        try {
            const result = await apiCall('/profile/update', 'POST', {
                fullName: fullNameEl.value,
                phoneNumber: phoneNumberEl.value
            });
            profileMessage.textContent = result.message;
            profileMessage.classList.toggle('text-success', result.success);
            profileMessage.classList.toggle('text-danger', !result.success);
            if (result.success) {
                fullNameEl.readOnly = true;
                phoneNumberEl.readOnly = true;
                editBtn.classList.remove('d-none');
                saveBtn.classList.add('d-none');
            }
        } catch (err) {
            profileMessage.textContent = 'Lỗi khi cập nhật thông tin.';
            profileMessage.classList.add('text-danger');
        }
    });

    fetchProfile();
    fetchMatchHistory(currentPage);
});