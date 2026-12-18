const WebSocket = require('ws');
const port = process.env.PORT || 8080;
const wss = new WebSocket.Server({ port });

// Map of roomId -> { host: ws, viewer: ws }
const rooms = new Map();

wss.on('connection', (ws) => {
  let currentRoom = null;
  let currentRole = null;

  ws.on('message', (raw) => {
    const msg = JSON.parse(raw);

    if (msg.type === 'join') {
      currentRoom = msg.room;
      currentRole = msg.role; // 'host' or 'viewer'
      if (!rooms.has(currentRoom)) rooms.set(currentRoom, {});
      rooms.get(currentRoom)[currentRole] = ws;
      console.log(`[${currentRoom}] ${currentRole} joined`);
      return;
    }

    // Relay offer, answer, and ice-candidate to the opposite peer
    const room = rooms.get(currentRoom);
    if (!room) return;
    const target = currentRole === 'host' ? room.viewer : room.host;
    if (target && target.readyState === WebSocket.OPEN) {
      target.send(JSON.stringify(msg));
    }
  });

  ws.on('close', () => {
    if (currentRoom && rooms.has(currentRoom)) {
      const room = rooms.get(currentRoom);
      if (room[currentRole] === ws) delete room[currentRole];
      if (!room.host && !room.viewer) rooms.delete(currentRoom);
    }
  });
});

console.log(`Signaling server running on port ${port}`);