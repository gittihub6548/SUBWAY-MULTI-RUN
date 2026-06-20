import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, Users, Shield, Zap, Target, Star, FileText, ArrowLeft, RefreshCw, Cpu, Flame, Skull } from 'lucide-react';
import { RoomState, Player } from '../types.js';

interface GameUIProps {
  room: RoomState;
  myPlayerId: string;
  onStartGame: () => void;
  onRetriggerAI: () => void;
  onLeaveRoom: () => void;
}

const skinEmojiMap: Record<string, string> = {
  ninja: '🥷',
  cyber: '👾',
  robo: '🤖',
  hacker: '⚡',
  glitch: '🌀'
};

const skinColorMap: Record<string, string> = {
  ninja: '#10e010',
  cyber: '#ee0ae2',
  robo: '#00ddff',
  hacker: '#ffff11',
  glitch: '#ff5500'
};

export default function GameUI({
  room,
  myPlayerId,
  onStartGame,
  onRetriggerAI,
  onLeaveRoom
}: GameUIProps) {
  const me = room.players[myPlayerId];
  const playersList = Object.values(room.players);
  const lobbyFull = playersList.length >= room.maxPlayers;

  // Render the pre-game lobby room selector
  if (room.status === 'lobby') {
    return (
      <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm flex flex-col justify-between p-6 overflow-y-auto text-white select-none">
        
        {/* Header toolbar */}
        <div className="flex items-center justify-between border border-slate-800 bg-slate-900/40 px-6 py-4 rounded-2xl max-w-4xl mx-auto w-full backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button 
              onClick={onLeaveRoom}
              className="p-2.5 border border-slate-700/80 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="text-left">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-400 leading-none">Arena Room Code</span>
              <h2 className="text-xl font-black font-sans tracking-tight leading-tight mt-0.5">LOBBY CODE: <span className="font-mono text-yellow-400">{room.id}</span></h2>
            </div>
          </div>

          <div className="text-right">
            <div className="text-xs text-slate-350 font-bold uppercase tracking-wider">
              Mode: <b className="text-indigo-400 uppercase">{room.gameMode === 'survival' ? 'Survival Run' : '60s Score Race'}</b>
            </div>
            <div className="text-[10px] text-slate-450 font-mono mt-0.5">
              Current: <b className="text-white">{playersList.length}/{room.maxPlayers} players</b>
            </div>
          </div>
        </div>

        {/* Central visual panel containing connected list of competitors */}
        <div className="max-w-4xl mx-auto w-full grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch my-6 flex-1">
          
          {/* LEFT: Players display slots */}
          <div className="md:col-span-7 bg-slate-900/40 border border-slate-800 p-5 rounded-2xl flex flex-col space-y-4">
            <h3 className="text-xs font-black uppercase tracking-[0.15em] text-indigo-400 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-500" /> Connected Surfers
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 overflow-y-auto max-h-[280px] pr-1">
              {playersList.map((p) => (
                <div 
                  key={p.id} 
                  className={`p-3.5 rounded-xl border flex items-center gap-3 transition ${
                    p.id === myPlayerId 
                    ? 'bg-indigo-500/10 border-indigo-500/50 shadow-md' 
                    : 'bg-black/30 border-slate-850 hover:border-slate-800'
                  }`}
                >
                  <span className="w-9 h-9 rounded-full flex items-center justify-center text-lg select-none shadow-md font-black" style={{ backgroundColor: skinColorMap[p.skin] || '#6366f1' }}>
                    {skinEmojiMap[p.skin] || '🏃'}
                  </span>
                  <div className="truncate flex-1 text-left">
                    <div className="font-bold text-sm text-slate-200 truncate pr-2">
                      {p.username} {p.id === myPlayerId && <span className="text-[9px] bg-indigo-500 text-white font-mono rounded px-1.5 py-0.2 ml-1">Me</span>}
                    </div>
                    <div className="text-[10px] font-mono uppercase text-slate-400 font-semibold">{p.skin} active</div>
                  </div>
                </div>
              ))}

              {/* Pad with empty slot indicators */}
              {Array.from({ length: Math.max(0, room.maxPlayers - playersList.length) }).map((_, i) => (
                <div key={i} className="p-3.5 border border-slate-800/40 border-dashed rounded-xl flex items-center justify-center text-slate-650">
                  <span className="text-[10px] uppercase font-mono tracking-widest text-slate-600">Empty Slot</span>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: Selected style settings generated dynamically with Gemini */}
          <div className="md:col-span-5 bg-slate-900/40 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <h3 className="text-xs font-black uppercase tracking-[0.15em] text-indigo-400 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-indigo-500 animate-pulse" /> AI Director Theme
              </h3>

              <div className="p-4 bg-black/40 border border-slate-800 rounded-xl space-y-3 text-left">
                <div>
                  <span className="text-[9px] font-sans text-indigo-400 uppercase font-black tracking-widest">{room.aiTheme.obstacleType} type</span>
                  <h4 className="text-base font-black font-sans text-white uppercase mt-0.5" style={{ color: room.aiTheme.railColor }}>
                    {room.aiTheme.name}
                  </h4>
                </div>
                
                <p className="text-[11px] text-slate-350 leading-relaxed italic">
                  "{room.aiTheme.description}"
                </p>

                <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-500 border-t border-slate-800/50 pt-2.5">
                  <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: room.aiTheme.skyColor }} /> Sky Color</div>
                  <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: room.aiTheme.groundColor }} /> Track base</div>
                </div>
              </div>
            </div>

            <div>
              <button
                onClick={onStartGame}
                className="w-full py-4 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 font-black text-xs tracking-[0.2em] font-sans uppercase rounded-xl transition duration-150 shadow-[0_0_20px_rgba(99,102,241,0.2)]"
              >
                🎮 Start Game Match
              </button>
              <div className="text-center text-[10px] font-mono text-slate-500 mt-2">
                Anyone can press start to launch!
              </div>
            </div>
          </div>

        </div>

        {/* Footer info banner */}
        <footer className="text-center font-mono text-[9px] text-slate-500 max-w-4xl mx-auto w-full">
          Active track length generated is 10,000m &middot; Multipliers and magnetic shields are enabled.
        </footer>
      </div>
    );
  }

  // Countdown overlay screen
  if (room.status === 'countdown') {
    return (
      <div className="absolute inset-0 bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center text-white z-50">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', damping: 10 }}
          className="text-center space-y-6"
        >
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-indigo-500/15 border border-indigo-500/30 rounded-full text-indigo-400 text-[10px] font-mono tracking-widest uppercase mb-1">
            <Flame className="w-3.5 h-3.5 text-orange-400 animate-bounce" /> Get Ready!
          </div>
          <h2 className="text-[120px] md:text-[180px] font-sans font-black italic tracking-tighter leading-none bg-gradient-to-r from-yellow-400 to-orange-600 bg-clip-text text-transparent">
            {room.duration}
          </h2>
          <div className="text-sm font-mono tracking-widest text-slate-400 uppercase select-none">
            RACE OVER HORIZON LAUNCHING
          </div>
        </motion.div>
      </div>
    );
  }

  // Active game HUD extra overlay (e.g. state timer bar)
  if (room.status === 'playing') {
    const powerUpsLabel: Record<string, string> = {
      'magnet': '🧲 COIN MAGNET ACTIVE',
      'multiplier': '⚡ SCORE XP MULTIPLIER (2X)',
      'shield': '🛡️ DEFENSE CRASH BARRIER SHIELD',
      'boots': '🦘 SUPER LEAPING BOOTS ACTIVE'
    };
    
    return (
      <div className="absolute inset-0 pointer-events-none select-none text-white flex flex-col justify-between p-6">
        {/* Top center clock countdown */}
        <div className="mx-auto bg-slate-950/95 border border-slate-800 px-6 py-2.5 rounded-2xl backdrop-blur-md shadow-xl pointer-events-auto flex items-center gap-2">
          <span className="text-slate-450 font-mono text-xs uppercase font-black tracking-widest">Timer</span>
          <span className={`font-mono text-lg font-black ${room.duration < 15 ? 'text-rose-500 animate-pulse' : 'text-white'}`}>
            {room.duration}s
          </span>
        </div>

        {/* Bottom active power-up bars overlay and visual cursor controls */}
        <div className="max-w-xl mx-auto w-full bg-slate-900/90 border border-slate-800 p-4 rounded-2xl pointer-events-auto backdrop-blur-md self-end mb-4 shadow-xl flex flex-col sm:flex-row items-center gap-4">
          
          <div className="flex-1 w-full text-left">
            {me && me.activePowerUp ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono font-bold text-slate-200">
                  <span className="flex items-center gap-1.5 shrink-0 select-none animate-pulse text-indigo-400">
                    <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" /> 
                    {powerUpsLabel[me.activePowerUp]}
                  </span>
                  <span>{me.powerUpTimeLeft}s</span>
                </div>
                <div className="w-full bg-black/40 h-2 rounded-full overflow-hidden">
                  <div 
                    className="bg-indigo-500 h-full transition-all duration-1000" 
                    style={{ width: `${(me.powerUpTimeLeft / 10) * 100}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="text-slate-400 font-sans text-xs flex flex-col justify-center h-full">
                <span className="font-bold text-slate-300">Surf Maneuvers Pad</span>
                <span className="text-[10.5px] text-slate-400 font-mono mt-0.5 leading-snug">
                  Use on-screen keypads or Keyboard (Arrow Keys) to dodge trains! Up Arrow = Jump, Down Arrow = Slide. Left & Right = Lane. Click on screen to focus.
                </span>
              </div>
            )}
          </div>

          {/* Core interactive buttons */}
          <div className="flex items-center gap-2.5 shrink-0 select-none border-t sm:border-t-0 sm:border-l border-slate-800/80 pt-3 sm:pt-0 sm:pl-4">
            <button 
              onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))}
              className="w-11 h-11 bg-slate-950/90 hover:bg-slate-850 active:bg-indigo-650 active:scale-90 text-white font-black text-sm rounded-xl flex items-center justify-center transition shadow-md border border-slate-800"
              title="Move Left (Left Arrow)"
            >
              ◀
            </button>
            <div className="flex flex-col gap-1.5">
              <button 
                onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))}
                className="w-14 h-9 bg-slate-950/90 hover:bg-indigo-600 active:scale-95 text-indigo-400 hover:text-white font-mono font-black text-[9px] rounded-lg flex items-center justify-center transition shadow-sm border border-slate-800"
                title="Jump (Up Arrow or Space)"
              >
                ▲ JUMP
              </button>
              <button 
                onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))}
                className="w-14 h-9 bg-slate-950/90 hover:bg-indigo-600 active:scale-95 text-indigo-400 hover:text-white font-mono font-black text-[9px] rounded-lg flex items-center justify-center transition shadow-sm border border-slate-800"
                title="Slide (Down Arrow)"
              >
                ▼ SLIDE
              </button>
            </div>
            <button 
              onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))}
              className="w-11 h-11 bg-slate-950/90 hover:bg-slate-850 active:bg-indigo-650 active:scale-90 text-white font-black text-sm rounded-xl flex items-center justify-center transition shadow-md border border-slate-800"
              title="Move Right (Right Arrow)"
            >
              ▶
            </button>
          </div>
        </div>

        {/* Show a red splash death overlay briefly if we crashed */}
        {me && me.isDead && (
          <div className="absolute inset-0 bg-red-950/40 p-4 flex flex-col items-center justify-center pointer-events-auto backdrop-blur-[2px]">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-slate-900 border border-red-500/80 p-6 rounded-2xl max-w-sm text-center shadow-xl space-y-3"
            >
              <Skull className="w-12 h-12 text-rose-500 mx-auto animate-pulse" />
              <div className="text-rose-500 font-black uppercase text-xs tracking-widest">You Crashed!</div>
              <p className="text-white text-sm font-sans font-bold leading-tight">{me.deathReason}</p>
              <div className="text-[10px] text-slate-400 font-mono">Spectator mode active. Waiting for others...</div>
            </motion.div>
          </div>
        )}
      </div>
    );
  }

  // TAB 4: Game Over dashboard listing winners and AI Commentators
  if (room.status === 'gameover') {
    const leaderboard = playersList.sort((a, b) => b.score - a.score);
    const winner = leaderboard[0];

    return (
      <div className="absolute inset-0 bg-slate-950 flex flex-col justify-between p-6 overflow-y-auto text-white select-none">
        <div className="max-w-4xl mx-auto w-full my-auto space-y-6">
          
          {/* Winner cup banner */}
          <motion.div 
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="text-center bg-slate-900/60 border border-slate-800 p-6 rounded-2xl backdrop-blur-md"
          >
            <Trophy className="w-14 h-14 text-amber-400 mx-auto mb-2 animate-bounce" />
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest font-bold">Arena Champion</span>
            <h2 className="text-3xl font-black font-sans uppercase tracking-tight mt-1 bg-gradient-to-r from-amber-400 via-amber-200 to-yellow-500 bg-clip-text text-transparent">
              {winner ? winner.username : 'No Surfers'} Wins!
            </h2>
            <div className="text-xs font-mono text-slate-500 mt-1">Final high score: {winner ? winner.score : 0}</div>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
            
            {/* LEFT: Leaderboard ranking */}
            <div className="md:col-span-5 bg-slate-900/40 border border-slate-800 p-5 rounded-2xl space-y-3">
              <h3 className="text-xs font-black uppercase tracking-[0.15em] text-indigo-400 flex items-center gap-1.5 text-left">
                <Target className="w-4 h-4 text-indigo-500" /> Leaderboard Rankings
              </h3>

              <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                {leaderboard.map((p, idx) => (
                  <div 
                    key={p.id} 
                    className={`p-2.5 rounded-xl flex items-center justify-between text-xs border ${
                      p.id === room.winnerId 
                      ? 'bg-amber-400/5 border-amber-400/30' 
                      : 'bg-black/30 border-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center font-mono font-bold text-[10px] ${
                        idx === 0 ? 'bg-amber-400 text-slate-900' : 'bg-slate-800 text-slate-300'
                      }`}>
                        #{idx + 1}
                      </span>
                      <span className="font-sans font-bold text-slate-200 truncate">{p.username}</span>
                    </div>

                    <div className="text-right font-mono text-[11px] font-bold">
                      <div className="text-white">{p.score} pts</div>
                      <div className="text-[9px] text-slate-550">{p.coins} coins</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* RIGHT: Gemini AI radio commentary recap */}
            <div className="md:col-span-7 bg-slate-900/40 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-[0.15em] text-indigo-400 flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-indigo-500 animate-pulse" /> Retro AI Commentator
                  </h3>
                  
                  {/* Regeneration button */}
                  <button 
                    onClick={onRetriggerAI}
                    disabled={room.commentaryLoading}
                    className="p-1 px-2.5 bg-slate-800 border border-slate-700 rounded-full text-[10px] font-mono text-indigo-400 font-bold hover:bg-slate-705 disabled:opacity-50 transition"
                  >
                    <RefreshCw className={`w-3 h-3 inline-block mr-1 ${room.commentaryLoading ? 'animate-spin' : ''}`} /> Regenerate Recap
                  </button>
                </div>

                <div className="p-4 bg-black/40 border border-slate-800 rounded-xl min-h-[120px] flex items-center justify-center text-center">
                  <AnimatePresence mode="wait">
                    {room.commentaryLoading ? (
                      <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="space-y-2"
                      >
                        <div className="h-2 w-24 bg-indigo-500 rounded animate-pulse mx-auto" />
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-mono">Generative commentary compiling...</div>
                      </motion.div>
                    ) : (
                      <motion.p 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="text-xs md:text-sm text-slate-300 leading-relaxed font-sans italic text-left"
                      >
                        "{room.commentary || 'Generating arena run commentary from our sports booth...'}"
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* End room footer controls */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={onStartGame}
                  className="py-3 bg-black/40 hover:bg-slate-850 border border-slate-750 font-mono font-bold text-xs uppercase rounded-xl transition"
                >
                  🔄 Remix Rematch
                </button>
                <button
                  onClick={onLeaveRoom}
                  className="py-3 bg-indigo-600 hover:bg-indigo-500 font-sans font-bold text-xs uppercase rounded-xl transition"
                >
                  🚪 Leave Arena
                </button>
              </div>
            </div>

          </div>

        </div>
      </div>
    );
  }

  return null;
}
