import React from 'react';
import { LogOut, RotateCcw, Skull, Trophy, Users } from 'lucide-react';
import { NetworkPlayerState, RoomStateSnapshot } from '../shared/multiplayerTypes';

interface MatchEndModalProps {
  room: RoomStateSnapshot;
  localPlayerId: string | null;
  busy?: boolean;
  errorMessage?: string | null;
  onRematch: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function rankPlayersForStats(
  players: NetworkPlayerState[],
  winnerPlayerId: string | null,
): NetworkPlayerState[] {
  return [...players].sort((a, b) => {
    const aWon = a.id === winnerPlayerId || (a.alive && !a.isGhost);
    const bWon = b.id === winnerPlayerId || (b.alive && !b.isGhost);
    if (aWon !== bWon) return aWon ? -1 : 1;
    // Later elimination ranks higher
    const aOrder = a.eliminationOrder ?? 0;
    const bOrder = b.eliminationOrder ?? 0;
    if (aOrder !== bOrder) return bOrder - aOrder;
    return b.survivalTimeSec - a.survivalTimeSec;
  });
}

export const MatchEndModal: React.FC<MatchEndModalProps> = ({
  room,
  localPlayerId,
  busy = false,
  errorMessage = null,
  onRematch,
  onReturnToLobby,
  onLeaveRoom,
}) => {
  const isHost = room.hostId === localPlayerId;
  const localPlayer = room.players.find((p) => p.id === localPlayerId) ?? null;
  const localPlayerWon = Boolean(
    room.winner === 'survivor' &&
      localPlayerId &&
      (room.winnerPlayerId === localPlayerId ||
        (localPlayer && localPlayer.alive && !localPlayer.isGhost)),
  );
  const canRematch = room.players.length >= 2;
  const rankedPlayers = rankPlayersForStats(room.players, room.winnerPlayerId);
  const eliminatedCount = room.players.filter((p) => !p.alive || p.isGhost).length;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-[#050807]/92">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={localPlayerWon ? 'Victory Screen' : 'Defeat Screen'}
        data-testid="match-end-modal"
        data-outcome={localPlayerWon ? 'victory' : 'defeat'}
        className={`ward-modal-reveal w-full max-w-2xl max-h-[92vh] overflow-y-auto modal-scroll bg-[#111614] border p-4 sm:p-7 ${
          localPlayerWon
            ? 'border-[#6d7a5e] border-t-4 border-t-[#c9bd80]'
            : 'border-[#5a3b34] border-t-4 border-t-[#b85a44]'
        }`}
      >
        {/* Distinct Victory vs Defeat Header */}
        <div className="border-b border-[#2b352f] pb-4 mb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-document text-xs uppercase tracking-[0.18em] text-[#95a093]">
                Ward 09 · Last Survivor Wins
              </span>
              <span
                data-testid="match-end-mode-badge"
                className={`px-2 py-0.5 border font-mono-tech text-[10px] uppercase tracking-[0.14em] ${
                  room.isCustomMatch
                    ? 'bg-[#15222a] border-[#7d9cb0] text-[#cde2ee]'
                    : room.matchMode === 'hard'
                      ? 'bg-[#261513] border-[#c86c5c] text-[#e59d8f]'
                      : room.matchMode === 'easy'
                        ? 'bg-[#142119] border-[#7fa889] text-[#a7cfb0]'
                        : 'bg-[#211e13] border-[#c9bc7b] text-[#e0d49a]'
                }`}
              >
                {room.difficultyRules?.badgeLabel ?? 'MODE 02 · MEDIUM'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#8d968a]">
              <span>Room {room.roomCode}</span>
              {room.layoutSummary && (
                <>
                  <span className="text-[#3f4b44]" aria-hidden="true">|</span>
                  <span className="text-[#ded297]">{room.layoutSummary.seedCode}</span>
                  <span className="hidden sm:inline text-[#a4b2a8]">
                    · {room.layoutSummary.topologyLabel}
                  </span>
                </>
              )}
            </div>
          </div>

          <h2
            data-testid="match-outcome-heading"
            className={`flex items-center gap-3 font-display text-3xl sm:text-5xl tracking-[0.1em] uppercase mt-1.5 ${
              localPlayerWon ? 'text-[#ded297]' : 'text-[#d97e68]'
            }`}
          >
            {localPlayerWon ? (
              <Trophy className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" aria-hidden="true" />
            ) : (
              <Skull className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" aria-hidden="true" />
            )}
            <span>{localPlayerWon ? 'Victory — Last Survivor' : 'Defeat — Eliminated'}</span>
          </h2>

          {room.winner === 'survivor' && room.winnerPlayerName && (
            <div
              data-testid="match-winner-banner"
              className="mt-2 font-mono-tech text-xs sm:text-sm text-[#e2decb]"
            >
              Winner:{' '}
              <span className="text-[#ded297] font-semibold">
                {room.winnerPlayerName}
                {room.winnerPlayerId === localPlayerId ? ' (You)' : ''}
              </span>
            </div>
          )}

          {room.endReason && (
            <p className="mt-1.5 font-document text-sm text-[#b9b6a7] leading-relaxed">
              {room.endReason}
            </p>
          )}

          {room.isCustomMatch && room.difficultyRules && (
            <div className="mt-2.5 px-2.5 py-1.5 bg-[#0d1418] border border-[#3d5664] font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#a6c2d1]">
              Custom Rules: {room.difficultyRules.patientCount} Patients ·{' '}
              {room.difficultyRules.enemySpeedMultiplier.toFixed(2)}x Speed ·{' '}
              {Math.round(room.difficultyRules.batteryDurationMultiplier * 100)}% Battery ·{' '}
              {room.difficultyRules.environmentalFrequency} Environment
            </div>
          )}
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 px-3.5 py-2 bg-[#241513] border border-[#7c4335] font-mono-tech text-xs text-[#e3a392]"
          >
            {errorMessage}
          </div>
        )}

        {/* Match Summary Telemetry */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5 text-center">
          <div className="bg-[#0b100e] border border-[#28322c] py-2.5 px-2">
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
              Match Time
            </div>
            <div className="font-mono-tech text-lg text-[#dcd7c4] tabular-nums mt-0.5">
              {formatDuration(room.elapsedSec)}
            </div>
          </div>
          <div className="bg-[#0b100e] border border-[#28322c] py-2.5 px-2">
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
              Patients
            </div>
            <div className="font-mono-tech text-lg text-[#d4c481] tabular-nums mt-0.5">
              {room.patientCount}
            </div>
          </div>
          <div className="bg-[#0b100e] border border-[#28322c] py-2.5 px-2">
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
              Blackouts
            </div>
            <div className="font-mono-tech text-lg text-[#c79d7c] tabular-nums mt-0.5">
              {room.blackoutCount}
            </div>
          </div>
          <div className="bg-[#0b100e] border border-[#28322c] py-2.5 px-2">
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
              Eliminated
            </div>
            <div className="font-mono-tech text-lg text-[#d9846c] tabular-nums mt-0.5">
              {eliminatedCount}/{room.players.length}
            </div>
          </div>
        </div>

        {/* Ranked Match Statistics Table */}
        <div className="bg-[#0b100e] border border-[#2a342e] p-3.5 mb-6 overflow-x-auto">
          <div className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#8d968a] mb-2.5">
            Match Statistics &amp; Survival Ranking
          </div>
          <table className="w-full text-left border-collapse" data-testid="match-stats-table">
            <thead>
              <tr className="border-b border-[#222c26] font-mono-tech text-[10px] uppercase tracking-wider text-[#848e82]">
                <th className="py-1.5 pr-2">#</th>
                <th className="py-1.5 pr-3">Survivor</th>
                <th className="py-1.5 pr-3">Status</th>
                <th className="py-1.5 pr-3 text-right">Survived</th>
                <th className="py-1.5 pr-3 text-right hidden sm:table-cell">Hides</th>
                <th className="py-1.5 text-right hidden sm:table-cell">Doors / Items</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a221e] font-mono-tech text-xs">
              {rankedPlayers.map((pl, idx) => {
                const isWinner =
                  room.winner === 'survivor' &&
                  (pl.id === room.winnerPlayerId || (pl.alive && !pl.isGhost));
                return (
                  <tr
                    key={pl.id}
                    className={`ward-row-reveal ${isWinner ? 'bg-[#17211b]/65' : ''}`}
                    style={{ animationDelay: `${Math.min(idx * 65, 390)}ms` }}
                  >
                    <td className="py-2 pr-2 text-[#8a9488] tabular-nums">{idx + 1}</td>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 shrink-0"
                          style={{ backgroundColor: pl.accentHex }}
                          aria-hidden="true"
                        />
                        <span className="text-[#e2decb] truncate max-w-[140px]">
                          {pl.name}
                          {pl.id === localPlayerId ? ' (You)' : ''}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`uppercase tracking-wider ${
                          isWinner ? 'text-[#ded297] font-semibold' : 'text-[#c97663]'
                        }`}
                      >
                        {isWinner ? 'Winner' : 'Eliminated'}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-right text-[#d6d2c1] tabular-nums">
                      {formatDuration(pl.survivalTimeSec)}
                    </td>
                    <td className="py-2 pr-3 text-right text-[#9da699] tabular-nums hidden sm:table-cell">
                      {pl.hidesUsed}
                    </td>
                    <td className="py-2 text-right text-[#9da699] tabular-nums hidden sm:table-cell">
                      {pl.doorsInteracted} / {pl.pickupsCollected}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Actions: Host Rematch + Return to Lobby + Leave */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {isHost ? (
            <>
              <button
                type="button"
                disabled={busy || !canRematch}
                data-testid="rematch-btn"
                onClick={onRematch}
                className="flex-1 min-w-[160px] min-h-[46px] px-5 inline-flex items-center justify-center gap-2 bg-[#3e5246] hover:bg-[#4c6556] disabled:opacity-45 text-[#ece8d9] font-display text-xl tracking-[0.12em] uppercase border border-[#728a7b] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>{busy ? 'Starting...' : 'Rematch'}</span>
              </button>
              <button
                type="button"
                data-testid="return-lobby-btn"
                onClick={onReturnToLobby}
                className="min-h-[46px] px-4 inline-flex items-center gap-1.5 bg-[#1e2723] hover:bg-[#28352f] text-[#dcd7c4] font-display text-base tracking-[0.12em] uppercase border border-[#425248] cursor-pointer"
              >
                <Users className="w-4 h-4" aria-hidden="true" />
                <span>Lobby</span>
              </button>
            </>
          ) : (
            <div className="flex-1 font-mono-tech text-xs text-[#9aa397]">
              Waiting for Host...
            </div>
          )}

          <button
            type="button"
            data-testid="match-end-leave-btn"
            onClick={onLeaveRoom}
            className="min-h-[46px] px-4 inline-flex items-center gap-1.5 bg-[#241614] hover:bg-[#321e1b] text-[#dfa394] font-display text-base tracking-[0.12em] uppercase border border-[#5d372e] cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Leave</span>
          </button>
        </div>
      </div>
    </div>
  );
};
