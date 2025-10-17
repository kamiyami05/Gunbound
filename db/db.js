const sql = require('mssql');
require('dotenv').config();

const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_SERVER, 
    database: process.env.DB_NAME,
    port: parseInt(process.env.DB_PORT),
    options: {
        encrypt: true,
        trustServerCertificate: true
    }
};

const pool = new sql.ConnectionPool(config);
let isConnected = false;

const connect = async () => {
    try {
        if (!isConnected) {
            await pool.connect();
            isConnected = true;
            console.log('MSSQL connected.');
        }
        return pool;
    } catch (err) {
        console.error('Database Connection Failed:', err);
        isConnected = false;
        throw err;
    }
};

module.exports = {
    sql,
    connect,
    getPool: () => pool
};