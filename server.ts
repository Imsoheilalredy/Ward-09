import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { RoomRegistry } from './src/server/gameRoom';
import { CustomMatchConfig, MatchModeId } from './src/shared/difficulty';
import {
  ClientInteractPayload,
  ClientPlayerUpdatePayload,
  ClientSoundPayload,
  LobbyConfigPayload,
} from './src/shared/multiplayerTypes';

const PORT = Number(process.env.PORT) || 3000;
const TICK_RATE_HZ = 20;
const TICK_MS = 1000 / TICK_RATE_HZ;

function getLocalLanUrls(port: number): string[] {
  const urls: string[] = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    const entries = ifaces[name];
    if (!entries) continue;
    for (const addr of entries) {
      if (addr.family === 'IPv4' && !addr.internal) {
        urls.push(`http://${addr.address}:${port}`);
      }
    }
  }
  if (urls.length === 0) {
    urls.push(`http://localhost:${port}`);
  }
  return urls;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: true,
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  const registry = new RoomRegistry();

  // LAN connection helper endpoint for players joining over local Wi-Fi
  app.get('/api/lan-info', (_req, res) => {
    res.json({
      port: PORT,
      urls: getLocalLanUrls(PORT),
    });
  });

  // === SOCKET.IO REAL-TIME AUTHORITATIVE MULTIPLAYER ===
  io.on('connection', (socket) => {
    socket.on(
      'room:create',
      (
        payload: {
          playerName?: string;
          maxPlayers?: number;
          patientCount?: number;
          matchMode?: MatchModeId;
          customConfig?: Partial<CustomMatchConfig>;
        },
        ack?: (res: { ok: boolean; roomCode?: string; snapshot?: ReturnType<typeof registry.createRoom> extends infer R ? R extends { getSnapshot(): infer S } ? S : never : never; error?: string }) => void,
      ) => {
        const room = registry.createRoom(
          socket.id,
          payload?.playerName ?? 'Survivor',
          payload?.maxPlayers ?? 8,
          payload?.patientCount,
          payload?.matchMode ?? 'medium',
          payload?.customConfig,
        );
        socket.join(room.roomCode);
        const snapshot = room.getSnapshot();
        ack?.({ ok: true, roomCode: room.roomCode, snapshot });
        io.to(room.roomCode).emit('room:state', snapshot);
      },
    );

    socket.on(
      'room:join',
      (
        payload: { roomCode?: string; playerName?: string },
        ack?: (res: { ok: boolean; roomCode?: string; snapshot?: unknown; error?: string }) => void,
      ) => {
        const res = registry.joinRoom(
          socket.id,
          payload?.roomCode ?? '',
          payload?.playerName ?? 'Survivor',
        );
        if (!res.ok || !res.room) {
          ack?.({ ok: false, error: res.error ?? 'Could not join room.' });
          return;
        }
        socket.join(res.room.roomCode);
        const snapshot = res.room.getSnapshot();
        ack?.({ ok: true, roomCode: res.room.roomCode, snapshot });
        io.to(res.room.roomCode).emit('room:state', snapshot);
      },
    );

    socket.on('room:leave', () => {
      const { room } = registry.leaveRoom(socket.id);
      if (room) {
        socket.leave(room.roomCode);
        io.to(room.roomCode).emit('room:state', room.getSnapshot());
      }
    });

    socket.on('lobby:ready', (payload: { ready?: boolean }) => {
      const room = registry.getRoomForSocket(socket.id);
      if (!room) return;
      if (room.setPlayerReady(socket.id, Boolean(payload?.ready))) {
        io.to(room.roomCode).emit('room:state', room.getSnapshot());
      }
    });

    socket.on(
      'lobby:config',
      (
        payload: LobbyConfigPayload,
        ack?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        const room = registry.getRoomForSocket(socket.id);
        if (!room) {
          ack?.({ ok: false, error: 'Not inside a room.' });
          return;
        }
        const ok = room.configureRoom(socket.id, payload ?? {});
        if (!ok) {
          ack?.({
            ok: false,
            error: 'Only the host can change match difficulty or room settings.',
          });
          return;
        }
        io.to(room.roomCode).emit('room:state', room.getSnapshot());
        ack?.({ ok: true });
      },
    );

    socket.on('match:start', (arg1?: unknown, arg2?: unknown) => {
      const ack =
        typeof arg1 === 'function'
          ? (arg1 as (res: { ok: boolean; error?: string }) => void)
          : typeof arg2 === 'function'
            ? (arg2 as (res: { ok: boolean; error?: string }) => void)
            : undefined;
      const room = registry.getRoomForSocket(socket.id);
      if (!room) {
        ack?.({ ok: false, error: 'Not inside a room.' });
        return;
      }
      const res = room.startMatch(socket.id);
      if (!res.ok) {
        ack?.(res);
        return;
      }
      const snapshot = room.getSnapshot();
      io.to(room.roomCode).emit('match:started', snapshot);
      io.to(room.roomCode).emit('room:state', snapshot);
      ack?.({ ok: true });
    });

    socket.on('match:rematch', (arg1?: unknown, arg2?: unknown) => {
      const ack =
        typeof arg1 === 'function'
          ? (arg1 as (res: { ok: boolean; error?: string }) => void)
          : typeof arg2 === 'function'
            ? (arg2 as (res: { ok: boolean; error?: string }) => void)
            : undefined;
      const room = registry.getRoomForSocket(socket.id);
      if (!room) {
        ack?.({ ok: false, error: 'Not inside a room.' });
        return;
      }
      const res = room.startRematch(socket.id);
      if (!res.ok) {
        ack?.(res);
        return;
      }
      const snapshot = room.getSnapshot();
      io.to(room.roomCode).emit('match:started', snapshot);
      io.to(room.roomCode).emit('room:state', snapshot);
      ack?.({ ok: true });
    });

    socket.on('match:return_lobby', () => {
      const room = registry.getRoomForSocket(socket.id);
      if (!room) return;
      if (room.returnToLobby(socket.id)) {
        io.to(room.roomCode).emit('room:state', room.getSnapshot());
      }
    });

    socket.on('player:update', (payload: ClientPlayerUpdatePayload) => {
      const room = registry.getRoomForSocket(socket.id);
      if (!room || !payload) return;
      room.applyPlayerUpdate(socket.id, payload);
    });

    socket.on(
      'world:interact',
      (
        payload: ClientInteractPayload,
        ack?: (res: { ok: boolean; message?: string }) => void,
      ) => {
        const room = registry.getRoomForSocket(socket.id);
        if (!room || !payload) {
          ack?.({ ok: false });
          return;
        }
        const res = room.handleInteraction(socket.id, payload);
        if (res.sound) {
          room.emitSound(socket.id, res.sound);
        }
        if (res.ok) {
          const snapshot = room.getSnapshot();
          io.to(room.roomCode).emit('room:state', snapshot);
          if (res.message) {
            io.to(room.roomCode).emit('world:toast', { message: res.message });
          }
        }
        ack?.({ ok: res.ok, message: res.message });
      },
    );

    socket.on('sound:emit', (payload: ClientSoundPayload) => {
      const room = registry.getRoomForSocket(socket.id);
      if (!room || !payload) return;
      room.emitSound(socket.id, payload);
    });

    socket.on('disconnect', () => {
      const { room, removedName, newHostName } = registry.leaveRoom(socket.id);
      if (room) {
        io.to(room.roomCode).emit('room:state', room.getSnapshot());
        if (removedName) {
          const hostNote = newHostName ? ` · ${newHostName} is now Host` : '';
          io.to(room.roomCode).emit('world:toast', {
            message: `${removedName} disconnected${hostNote}`,
          });
        }
      }
    });
  });

  // Authoritative 20Hz Server Simulation Loop for all active matches & countdowns
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    const dt = Math.min((now - lastTick) / 1000, 0.1);
    lastTick = now;

    for (const room of registry.rooms.values()) {
      if (room.status !== 'playing' && room.status !== 'countdown') continue;
      const events = room.tick(dt);
      const snapshot = room.getSnapshot();

      for (const elim of events.eliminations) {
        io.to(room.roomCode).emit('player:eliminated', elim);
      }
      if (events.toast) {
        io.to(room.roomCode).emit('world:toast', { message: events.toast });
      }
      io.to(room.roomCode).emit('room:tick', snapshot);
      if (events.matchEnded) {
        io.to(room.roomCode).emit('room:state', snapshot);
      }
    }
  }, TICK_MS);

  // Mount Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    const urls = getLocalLanUrls(PORT);
    console.log(`WARD 09 Server running on port ${PORT}`);
    console.log(`LAN URLs: ${urls.join(', ')}`);
  });
}

startServer();
