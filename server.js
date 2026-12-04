const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Store connected peers: deviceId → WebSocket
const peers = new Map();

app.use(express.json());

// Health check
app.get('/', (req, res) => {
    res.json({ status: 'VPN Relay running', peers: peers.size });
});

// STUN-like endpoint — returns caller's public IP
app.get('/myip', (req, res) => {
    const ip = req.headers['x-forwarded-for']?.split(',')[0].trim()
        || req.socket.remoteAddress;
    res.json({ ip });
});

// WebSocket relay
wss.on('connection', (ws, req) => {
    const url = new URL(req.url, 'http://localhost');
    const deviceId = url.searchParams.get('deviceId');
    const role = url.searchParams.get('role'); // "host" or "client"

    if (!deviceId) {
        ws.close(1008, 'Missing deviceId');
        return;
    }

    console.log(`[${role}] connected: ${deviceId}`);
    peers.set(`${deviceId}_${role}`, ws);

    ws.on('message', (data) => {
        // Relay to the other side
        const otherRole = role === 'host' ? 'client' : 'host';
        const otherWs = peers.get(`${deviceId}_${otherRole}`);

        if (otherWs && otherWs.readyState === WebSocket.OPEN) {
            otherWs.send(data);
        }
    });

    ws.on('close', () => {
        console.log(`[${role}] disconnected: ${deviceId}`);
        peers.delete(`${deviceId}_${role}`);
    });

    ws.on('error', (err) => {
        console.error(`[${role}] error: ${err.message}`);
        peers.delete(`${deviceId}_${role}`);
    });

    // Send confirmation
    ws.send(JSON.stringify({ type: 'connected', role, deviceId }));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`VPN Relay server running on port ${PORT}`);
});