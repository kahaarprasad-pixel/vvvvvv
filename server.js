const express = require('express');
const { WebSocketServer } = require('ws');
const app = express();

app.get('/myip', (req, res) => {
    res.json({ ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress });
});

const server = app.listen(process.env.PORT || 3000);
const wss = new WebSocketServer({ server });

const peers = {};

wss.on('connection', (ws, req) => {
    const url = new URL(req.url, 'http://localhost');
    const deviceId = url.searchParams.get('deviceId');
    const role = url.searchParams.get('role'); // 'host' or 'client'

    if (!deviceId || !role) { ws.close(); return; }

    if (!peers[deviceId]) peers[deviceId] = {};
    peers[deviceId][role] = ws;

    console.log(`Connected: ${role} for ${deviceId}`);

    ws.on('message', (data) => {
        const other = role === 'host' 
            ? peers[deviceId]?.client 
            : peers[deviceId]?.host;
        if (other && other.readyState === 1) {
            other.send(data);
        }
    });

    ws.on('close', () => {
        if (peers[deviceId]) delete peers[deviceId][role];
        console.log(`Disconnected: ${role} for ${deviceId}`);
    });
});

console.log('Relay server running');