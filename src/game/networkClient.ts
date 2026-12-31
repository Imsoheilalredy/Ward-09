import { io, Socket } from 'socket.io-client';
import { CustomMatchConfig, MatchModeId } from '../shared/difficulty';
import {
  ClientInteractPayload,
  ClientPlayerUpdatePayload,
  ClientSoundPayload,
  LanInfoResponse,
  LobbyConfigPayload,
  PlayerEliminatedEvent,
  RoomStateSnapshot,
} from '../shared/multiplayerTypes';

export interface NetworkCallbacks {
  onRoomState: (snapshot: RoomStateSnapshot) => void;
  onRoomTick: (snapshot: RoomStateSnapshot) => void;
  onMatchStarted: (snapshot: RoomStateSnapshot) => void;
  onPlayerEliminated: (ev: PlayerEliminatedEvent) => void;
  onToast: (message: string) => void;
  onConnectionChange: (connected: boolean) => void;
}

/**
 * Clean Socket.IO LAN multiplayer client wrapper.
 * Connects to the same host IP & port that serves WARD 09 over Wi-Fi.
 */
export class NetworkClient {
  private socket: Socket | null = null;
  private callbacks: NetworkCallbacks;
  private connected = false;

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(): void {
    if (this.socket) return;
    this.socket = io(window.location.origin, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 600,
    });

    this.socket.on('connect', () => {
      this.connected = true;
      this.callbacks.onConnectionChange(true);
    });

    this.socket.on('disconnect', () => {
      this.connected = false;
      this.callbacks.onConnectionChange(false);
    });

    this.socket.on('room:state', (snapshot: RoomStateSnapshot) => {
      this.callbacks.onRoomState(snapshot);
    });

    this.socket.on('room:tick', (snapshot: RoomStateSnapshot) => {
      this.callbacks.onRoomTick(snapshot);
    });

    this.socket.on('match:started', (snapshot: RoomStateSnapshot) => {
      this.callbacks.onMatchStarted(snapshot);
    });

    this.socket.on('player:eliminated', (ev: PlayerEliminatedEvent) => {
      this.callbacks.onPlayerEliminated(ev);
    });

    this.socket.on('world:toast', (payload: { message?: string }) => {
      if (payload?.message) {
        this.callbacks.onToast(payload.message);
      }
    });
  }

  public getSocketId(): string | null {
    return this.socket?.id ?? null;
  }

  public isConnected(): boolean {
    return this.connected && Boolean(this.socket?.connected);
  }

  public async fetchLanInfo(): Promise<LanInfoResponse> {
    try {
      const res = await fetch('/api/lan-info');
      if (!res.ok) throw new Error('Failed');
      return (await res.json()) as LanInfoResponse;
    } catch {
      return { port: 3000, urls: [window.location.origin] };
    }
  }

  public createRoom(
    playerName: string,
    maxPlayers = 8,
    patientCount?: number,
    matchMode: MatchModeId = 'medium',
    customConfig?: Partial<CustomMatchConfig>,
  ): Promise<{ ok: boolean; roomCode?: string; snapshot?: RoomStateSnapshot; error?: string }> {
    this.connect();
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Unable to initialize socket.' });
        return;
      }
      const send = () => {
        this.socket!.emit(
          'room:create',
          { playerName, maxPlayers, patientCount, matchMode, customConfig },
          (res: { ok: boolean; roomCode?: string; snapshot?: RoomStateSnapshot; error?: string }) => {
            resolve(res ?? { ok: false, error: 'No response from host server.' });
          },
        );
      };
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        this.socket?.off('connect', onConnect);
        resolve({
          ok: false,
          error:
            'No LAN host server detected. Multiplayer requires running the Node server on local Wi-Fi — Solo Survival works 100% offline here.',
        });
      }, 4000);
      const onConnect = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        send();
      };
      if (this.socket.connected) {
        settled = true;
        window.clearTimeout(timer);
        send();
      } else {
        this.socket.once('connect', onConnect);
      }
    });
  }

  public joinRoom(
    roomCode: string,
    playerName: string,
  ): Promise<{ ok: boolean; roomCode?: string; snapshot?: RoomStateSnapshot; error?: string }> {
    this.connect();
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Unable to initialize socket.' });
        return;
      }
      const send = () => {
        this.socket!.emit(
          'room:join',
          { roomCode, playerName },
          (res: { ok: boolean; roomCode?: string; snapshot?: RoomStateSnapshot; error?: string }) => {
            resolve(res ?? { ok: false, error: 'No response from host server.' });
          },
        );
      };
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        this.socket?.off('connect', onConnect);
        resolve({
          ok: false,
          error:
            'No LAN host server detected. Multiplayer requires running the Node server on local Wi-Fi — Solo Survival works 100% offline here.',
        });
      }, 4000);
      const onConnect = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        send();
      };
      if (this.socket.connected) {
        settled = true;
        window.clearTimeout(timer);
        send();
      } else {
        this.socket.once('connect', onConnect);
      }
    });
  }

  public leaveRoom(): void {
    this.socket?.emit('room:leave');
  }

  public setReady(ready: boolean): void {
    this.socket?.emit('lobby:ready', { ready });
  }

  public configureRoom(opts: LobbyConfigPayload): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve({ ok: false, error: 'Not connected.' });
        return;
      }
      this.socket.emit('lobby:config', opts, (res?: { ok: boolean; error?: string }) => {
        resolve(res ?? { ok: true });
      });
    });
  }

  public startMatch(): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Not connected.' });
        return;
      }
      this.socket.emit('match:start', (res: { ok: boolean; error?: string }) => {
        resolve(res ?? { ok: false, error: 'Start failed.' });
      });
    });
  }

  public rematch(): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Not connected.' });
        return;
      }
      this.socket.emit('match:rematch', (res: { ok: boolean; error?: string }) => {
        resolve(res ?? { ok: false, error: 'Rematch failed.' });
      });
    });
  }

  public returnToLobby(): void {
    this.socket?.emit('match:return_lobby');
  }

  public sendPlayerUpdate(payload: ClientPlayerUpdatePayload): void {
    if (!this.socket?.connected) return;
    this.socket.emit('player:update', payload);
  }

  public sendInteraction(
    payload: ClientInteractPayload,
  ): Promise<{ ok: boolean; message?: string }> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve({ ok: false });
        return;
      }
      this.socket.emit(
        'world:interact',
        payload,
        (res: { ok: boolean; message?: string }) => {
          resolve(res ?? { ok: false });
        },
      );
    });
  }

  public emitSound(payload: ClientSoundPayload): void {
    if (!this.socket?.connected) return;
    this.socket.emit('sound:emit', payload);
  }

  public dispose(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.connected = false;
  }
}
