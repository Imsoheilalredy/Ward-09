import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Dices,
  LogIn,
  LogOut,
  Play,
  Plus,
} from 'lucide-react';
import {
  CustomMatchConfig,
  DEFAULT_CUSTOM_MATCH_CONFIG,
  ENVIRONMENTAL_FREQUENCY_LABELS,
  MatchModeId,
  resolveDifficultyRules,
} from '../shared/difficulty';
import {
  LanInfoResponse,
  LobbyConfigPayload,
  RoomStateSnapshot,
} from '../shared/multiplayerTypes';
import { DifficultySelector } from './DifficultySelector';

interface LobbyModalProps {
  room: RoomStateSnapshot | null;
  localPlayerId: string | null;
  lanInfo: LanInfoResponse;
  errorMessage: string | null;
  busy: boolean;
  onCreateRoom: (
    playerName: string,
    maxPlayers: number,
    matchMode: MatchModeId,
    customConfig: CustomMatchConfig,
  ) => void;
  onJoinRoom: (roomCode: string, playerName: string) => void;
  onToggleReady: (ready: boolean) => void;
  onConfigureRoom: (opts: LobbyConfigPayload) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onCloseToTitle: () => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  room,
  localPlayerId,
  lanInfo,
  errorMessage,
  busy,
  onCreateRoom,
  onJoinRoom,
  onToggleReady,
  onConfigureRoom,
  onStartMatch,
  onLeaveRoom,
  onCloseToTitle,
}) => {
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('ward09_player_name') || 'Survivor';
    } catch {
      return 'Survivor';
    }
  });
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [maxPlayersChoice, setMaxPlayersChoice] = useState<number>(8);
  const [setupMatchMode, setSetupMatchMode] = useState<MatchModeId>('medium');
  const [setupCustomConfig, setSetupCustomConfig] = useState<CustomMatchConfig>({
    ...DEFAULT_CUSTOM_MATCH_CONFIG,
  });
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const persistName = (name: string) => {
    setPlayerName(name);
    try {
      localStorage.setItem('ward09_player_name', name);
    } catch {
      // ignore storage errors
    }
  };

  const handleCopy = (text: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
      setCopiedUrl(text);
      window.setTimeout(() => setCopiedUrl(null), 1800);
    }
  };

  const primaryLanUrl = lanInfo.urls[0] ?? window.location.origin;

  // === VIEW A: SETUP (CREATE OR JOIN LAN ROOM) ===
  if (!room) {
    const previewRules = resolveDifficultyRules(setupMatchMode, setupCustomConfig);

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5 bg-[#050807]/90">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="LAN Multiplayer Setup"
          data-testid="lan-setup-modal"
          className="ward-modal-reveal w-full max-w-4xl max-h-[92vh] overflow-y-auto modal-scroll bg-[#111614] border border-[#3d4c43] p-4 sm:p-6"
        >
          <div className="flex items-baseline justify-between gap-4 border-b border-[#2a342e] pb-3 mb-4">
            <div>
              <div className="font-document text-xs tracking-[0.16em] uppercase text-[#8f998d]">
                Local Wi-Fi · Last Survivor Wins
              </div>
              <h2 className="font-display text-2xl sm:text-3xl tracking-[0.1em] uppercase text-[#e2decb] mt-0.5">
                Ward 09 LAN Lobby
              </h2>
            </div>
            <button
              type="button"
              onClick={onCloseToTitle}
              aria-label="Back to title"
              title="Back to title"
              className="min-h-[42px] px-3.5 py-1.5 inline-flex items-center gap-1.5 bg-[#19201d] hover:bg-[#232d28] border border-[#36443c] font-mono-tech text-xs uppercase text-[#b8bfb4] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>
          </div>

          {/* Player Identification & Quick Join Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-5">
            <div className="md:col-span-6 bg-[#0c110f] border border-[#2c3831] p-3.5">
              <label
                htmlFor="ward09-player-name"
                className="block font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#98a296] mb-1.5"
              >
                Player Name
              </label>
              <input
                id="ward09-player-name"
                data-testid="player-name-input"
                type="text"
                maxLength={18}
                value={playerName}
                onChange={(e) => persistName(e.target.value)}
                placeholder="Enter callsign"
                className="w-full min-h-[42px] px-3.5 py-2 bg-[#090d0c] border border-[#38473e] focus:border-[#c9bd80] focus:outline-none text-[#e4e0cd] font-mono-tech text-sm"
              />
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#95a093]">
                  Max Players (2–8)
                </span>
                <div className="flex items-center gap-1">
                  {[2, 4, 5, 6, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMaxPlayersChoice(n)}
                      className={`min-w-[32px] min-h-[30px] font-mono-tech text-xs border cursor-pointer ${
                        maxPlayersChoice === n
                          ? 'bg-[#3b5044] border-[#c9bd80] text-[#ede9d8]'
                          : 'bg-[#141a18] border-[#2d3832] text-[#9aa397] hover:bg-[#1c2521]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* JOIN EXISTING ROOM */}
            <div className="md:col-span-6 bg-[#0c110f] border border-[#2c3831] p-3.5 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="ward09-room-code"
                    className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#95a093]"
                  >
                    Join Existing LAN Room
                  </label>
                  <span className="font-mono-tech text-[10px] text-[#7f8a7e]">
                    Host Sets Difficulty
                  </span>
                </div>
                <div className="flex items-stretch gap-2">
                  <input
                    id="ward09-room-code"
                    data-testid="room-code-input"
                    type="text"
                    maxLength={6}
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    placeholder="CODE"
                    className="flex-1 min-w-0 min-h-[42px] px-3 py-2 bg-[#090d0c] border border-[#38473e] focus:border-[#c9bd80] focus:outline-none text-[#e4e0cd] font-mono-tech text-base tracking-[0.24em] uppercase"
                  />
                  <button
                    type="button"
                    disabled={busy || roomCodeInput.trim().length < 4}
                    data-testid="join-room-btn"
                    onClick={() => onJoinRoom(roomCodeInput.trim(), playerName)}
                    className="min-h-[42px] px-4 inline-flex items-center gap-1.5 bg-[#222c27] hover:bg-[#2c3a33] disabled:opacity-45 text-[#e2decb] font-display text-base tracking-[0.12em] uppercase border border-[#4c5e53] cursor-pointer shrink-0"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>{busy ? 'Joining...' : 'Join'}</span>
                  </button>
                </div>
              </div>
              <p className="font-document text-[11px] text-[#8d968b] leading-snug">
                Enter the 4-character room code shown on the host&apos;s screen over the same Wi-Fi network.
              </p>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              data-testid="lobby-error"
              className="mb-4 px-3.5 py-2.5 bg-[#241513] border border-[#7c4335] font-mono-tech text-xs text-[#e3a392]"
            >
              {errorMessage}
            </div>
          )}

          {/* Dedicated Host Difficulty & Optional Custom Match Selector */}
          <div className="mb-5 bg-[#0b100e] border border-[#2b3730] p-3.5 sm:p-4">
            <DifficultySelector
              selectedMode={setupMatchMode}
              customConfig={setupCustomConfig}
              isHost={true}
              compact
              onSelectMode={(mode) => setSetupMatchMode(mode)}
              onUpdateCustomConfig={(patch) => {
                setSetupMatchMode('custom');
                setSetupCustomConfig((prev) => ({ ...prev, ...patch }));
              }}
            />

            <div className="mt-4 pt-3.5 border-t border-[#212b25] flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono-tech text-[11px] text-[#9da79b]">
                Selected:{' '}
                <span
                  className={
                    previewRules.isCustom ? 'text-[#9ec3d9] font-semibold' : 'text-[#ded297] font-semibold'
                  }
                >
                  {previewRules.badgeLabel}
                </span>{' '}
                · {previewRules.patientCount}{' '}
                {previewRules.patientCount === 1 ? 'Patient' : 'Patients'} ·{' '}
                {Math.round(previewRules.batteryDurationMultiplier * 100)}% Battery
              </div>
              <button
                type="button"
                disabled={busy}
                data-testid="create-room-btn"
                onClick={() =>
                  onCreateRoom(playerName, maxPlayersChoice, setupMatchMode, setupCustomConfig)
                }
                className="min-h-[46px] px-6 inline-flex items-center gap-2 bg-[#3b5044] hover:bg-[#496254] disabled:opacity-50 text-[#ece8d9] font-display text-lg tracking-[0.12em] uppercase border border-[#657d6e] cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{busy ? 'Creating...' : 'Create Room'}</span>
              </button>
            </div>
          </div>

          {/* Host LAN IP Address Footer */}
          <div className="bg-[#0a0e0d] border border-[#27312b] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#838d82]">
                Local Wi-Fi Server Address (Port {lanInfo.port})
              </div>
              <div className="font-mono-tech text-xs sm:text-sm text-[#cfc082] mt-0.5 break-all">
                {primaryLanUrl}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(primaryLanUrl)}
              className="min-h-[38px] px-3 py-1 inline-flex items-center gap-1.5 bg-[#17201c] hover:bg-[#222e28] border border-[#38473e] font-mono-tech text-[11px] uppercase text-[#cfd4c8] cursor-pointer"
            >
              {copiedUrl === primaryLanUrl ? (
                <Check className="w-3.5 h-3.5 text-[#9ac4a4]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedUrl === primaryLanUrl ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // === VIEW B: ACTIVE ROOM LOBBY ===
  const me = room.players.find((p) => p.id === localPlayerId);
  const isHost = room.hostId === localPlayerId;
  const hasMinPlayers = room.players.length >= 2;
  const allReady = room.players.length > 0 && room.players.every((p) => p.ready);
  const canStart = hasMinPlayers && allReady;
  const rules = room.difficultyRules;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-[#050807]/90">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Active Multiplayer Room Lobby"
        data-testid="active-lobby-modal"
        className="ward-modal-reveal w-full max-w-4xl max-h-[94vh] overflow-y-auto modal-scroll bg-[#111614] border border-[#3d4c43] p-4 sm:p-5"
      >
        {/* Header with Room Code & Synchronized Active Mode Badge */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a342e] pb-3 mb-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] tracking-[0.16em] uppercase text-[#8f998d]">
              <span>
                LAN Room · {room.players.length}/{room.maxPlayers} Connected
              </span>
              <span className="text-[#445249]" aria-hidden="true">|</span>
              <span
                data-testid="lobby-active-mode-badge"
                className={`px-2 py-0.5 border text-[10px] tracking-[0.14em] ${
                  room.isCustomMatch
                    ? 'bg-[#15222a] border-[#7d9cb0] text-[#cde2ee]'
                    : room.matchMode === 'hard'
                      ? 'bg-[#261513] border-[#c86c5c] text-[#e59d8f]'
                      : room.matchMode === 'easy'
                        ? 'bg-[#142119] border-[#7fa889] text-[#a7cfb0]'
                        : 'bg-[#211e13] border-[#c9bc7b] text-[#e0d49a]'
                }`}
              >
                {rules.badgeLabel}
              </span>
            </div>
            <div className="flex items-baseline gap-3 mt-0.5">
              <span className="font-display text-lg uppercase tracking-[0.1em] text-[#a5aea2]">
                Code
              </span>
              <span
                data-testid="lobby-room-code"
                className="font-mono-tech text-2xl sm:text-3xl font-semibold tracking-[0.22em] text-[#d6c785] tabular-nums"
              >
                {room.roomCode}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(primaryLanUrl)}
              title="Copy local Wi-Fi URL"
              className="min-h-[38px] px-3 py-1 inline-flex items-center gap-1.5 bg-[#17201c] hover:bg-[#222f29] border border-[#3a4940] font-mono-tech text-xs text-[#cfd4c8] cursor-pointer"
            >
              {copiedUrl ? (
                <Check className="w-3.5 h-3.5 text-[#9ac4a4]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedUrl ? 'Copied' : primaryLanUrl.replace(/^https?:\/\//, '')}</span>
            </button>
            <button
              type="button"
              data-testid="leave-room-btn"
              onClick={onLeaveRoom}
              aria-label="Leave room"
              title="Leave room"
              className="min-h-[38px] px-3 py-1 inline-flex items-center gap-1.5 bg-[#241614] hover:bg-[#321e1b] border border-[#61382f] font-mono-tech text-xs uppercase text-[#dfa394] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Leave</span>
            </button>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            data-testid="lobby-error"
            className="mb-3 px-3.5 py-2 bg-[#241513] border border-[#7c4335] font-mono-tech text-xs text-[#e3a392]"
          >
            {errorMessage}
          </div>
        )}

        {/* Synchronized Difficulty & Custom Match Panel (Host Editable, Guest Read-Only) */}
        <div className="bg-[#0b100e] border border-[#2b3730] p-3 sm:p-3.5 mb-3.5">
          <DifficultySelector
            selectedMode={room.matchMode}
            customConfig={room.customConfig}
            isHost={isHost}
            compact
            onSelectMode={(mode) => {
              if (!isHost) return;
              onConfigureRoom({ matchMode: mode });
            }}
            onUpdateCustomConfig={(patch) => {
              if (!isHost) return;
              onConfigureRoom({ matchMode: 'custom', customConfig: patch });
            }}
          />
        </div>

        {/* Roster & Active Rules Summary */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5 mb-4">
          {/* Player Roster (3 cols) */}
          <div className="md:col-span-3 bg-[#0c110f] border border-[#2c3831] p-3.5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-lg tracking-[0.1em] uppercase text-[#dcd7c4]">
                Survivors ({room.players.length}/{room.maxPlayers})
              </h3>
              <span className="font-mono-tech text-[11px] text-[#8c958a]">
                Simultaneous Spawn
              </span>
            </div>

            <ul className="divide-y divide-[#1f2823]" data-testid="lobby-player-list">
              {room.players.map((pl) => (
                <li
                  key={pl.id}
                  className="py-1.5 flex items-center justify-between gap-2 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 shrink-0"
                      style={{ backgroundColor: pl.accentHex }}
                      aria-hidden="true"
                    />
                    <span className="font-mono-tech text-[#e2decb] truncate">
                      {pl.name}
                      {pl.id === localPlayerId ? ' (You)' : ''}
                    </span>
                    {pl.isHost && (
                      <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#c9bd80]">
                        HOST
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-mono-tech text-xs uppercase tracking-wider shrink-0 ${
                      pl.ready ? 'text-[#8fb596]' : 'text-[#8e8575]'
                    }`}
                  >
                    {pl.ready ? 'Ready' : 'Waiting'}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Synchronized Rules & Capacity (2 cols) */}
          <div className="md:col-span-2 bg-[#0c110f] border border-[#2c3831] p-3.5 flex flex-col justify-between gap-2.5">
            <div className="space-y-2.5">
              <h3 className="font-display text-lg tracking-[0.1em] uppercase text-[#dcd7c4]">
                Match Rules
              </h3>

              <div
                data-testid="lobby-rules-summary"
                className="space-y-1 font-mono-tech text-[11px] border-b border-[#1f2823] pb-2.5"
              >
                <div className="flex justify-between gap-2">
                  <span className="text-[#889387] uppercase">The Patient</span>
                  <span className="text-[#dedac7] tabular-nums">
                    {rules.patientCount} {rules.patientCount === 1 ? 'Instance' : 'Instances'} (
                    {rules.enemySpeedMultiplier.toFixed(2)}x)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#889387] uppercase">Flashlight</span>
                  <span className="text-[#dedac7] tabular-nums">
                    {Math.round(rules.batteryDurationMultiplier * 100)}% Duration
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#889387] uppercase">Disruptions</span>
                  <span className="text-[#dedac7] uppercase">
                    {ENVIRONMENTAL_FREQUENCY_LABELS[rules.environmentalFrequency]}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#889387] uppercase">Hiding</span>
                  <span className="text-[#dedac7] capitalize">{rules.hidingForgiveness}</span>
                </div>
                {room.layoutSummary && (
                  <div className="pt-1.5 mt-1.5 border-t border-[#1b241f] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#889387] uppercase">Map Seed</span>
                      <div className="flex items-center gap-1.5">
                        <span
                          data-testid="lobby-map-seed"
                          className="text-[#ded297] tabular-nums"
                        >
                          {room.layoutSummary.seedCode}
                        </span>
                        {isHost && (
                          <button
                            type="button"
                            data-testid="roll-seed-btn"
                            title="Roll a new synchronized hospital layout seed"
                            aria-label="Roll new hospital map seed"
                            onClick={() => {
                              const nextSeed =
                                (Math.floor(Math.random() * 899999) + 100000) >>> 0;
                              onConfigureRoom({ mapSeed: nextSeed });
                            }}
                            className="px-1.5 py-0.5 inline-flex items-center gap-1 bg-[#18221d] hover:bg-[#223029] border border-[#3a4a41] text-[10px] uppercase text-[#cfd6ca] cursor-pointer"
                          >
                            <Dices className="w-3 h-3" aria-hidden="true" />
                            <span>Roll</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#889387] uppercase">Wing Layout</span>
                      <span
                        data-testid="lobby-layout-topology"
                        className="text-[#c5d4cb] truncate max-w-[170px] text-right"
                        title={room.layoutSummary.topologyLabel}
                      >
                        {room.layoutSummary.topologyLabel}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <div className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#95a093] mb-1">
                  Room Capacity
                </div>
                {isHost ? (
                  <div className="grid grid-cols-5 gap-1">
                    {[2, 4, 5, 6, 8].map((cap) => (
                      <button
                        key={cap}
                        type="button"
                        disabled={cap < room.players.length}
                        onClick={() => onConfigureRoom({ maxPlayers: cap })}
                        className={`min-h-[30px] font-mono-tech text-xs border cursor-pointer disabled:opacity-35 ${
                          room.maxPlayers === cap
                            ? 'bg-[#3b5044] border-[#c9bd80] text-[#ede9d8]'
                            : 'bg-[#141a18] border-[#2d3832] text-[#9aa397]'
                        }`}
                      >
                        {cap}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="font-mono-tech text-xs text-[#d6d2c1]">
                    Up to {room.maxPlayers} Survivors · Identical Ruleset
                  </div>
                )}
              </div>
            </div>

            <div className="text-[11px] font-document text-[#949d91] leading-snug">
              Last Survivor Wins. Eliminated players enter Ghost Spectator Mode with no respawns.
            </div>
          </div>
        </div>

        {/* Ready & Start Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            data-testid="ready-toggle-btn"
            onClick={() => onToggleReady(!(me?.ready ?? false))}
            className={`min-h-[44px] px-5 py-2 inline-flex items-center gap-2 font-display text-lg tracking-[0.12em] uppercase border cursor-pointer ${
              me?.ready
                ? 'bg-[#2a3b31] border-[#88a891] text-[#e8e5d5]'
                : 'bg-[#1a221f] hover:bg-[#232f2a] border-[#48594f] text-[#d6d2c0]'
            }`}
          >
            <Check className={`w-4 h-4 ${me?.ready ? 'text-[#9ac4a4]' : 'opacity-45'}`} aria-hidden="true" />
            <span>{me?.ready ? 'Ready' : 'Mark Ready'}</span>
          </button>

          {isHost ? (
            <div className="flex flex-col items-end gap-1">
              <button
                type="button"
                disabled={!canStart || busy}
                data-testid="start-match-btn"
                onClick={onStartMatch}
                className="min-h-[44px] px-6 py-2 inline-flex items-center gap-2 bg-[#3e5246] hover:bg-[#4d6657] disabled:opacity-45 text-[#ece8d9] font-display text-xl tracking-[0.14em] uppercase border border-[#6e8577] cursor-pointer"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Start Match</span>
              </button>
              {!hasMinPlayers ? (
                <span
                  data-testid="min-players-notice"
                  className="font-mono-tech text-[11px] text-[#c79476]"
                >
                  Minimum 2 players required to start
                </span>
              ) : !allReady ? (
                <span className="font-mono-tech text-[11px] text-[#95a093]">
                  Waiting for all players to mark Ready
                </span>
              ) : null}
            </div>
          ) : (
            <span className="font-mono-tech text-xs text-[#9aa397]">
              Waiting for Host to start match...
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
