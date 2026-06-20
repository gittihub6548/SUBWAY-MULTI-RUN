import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Sparkles, Users, Compass, Key, Play, RefreshCw, Layers, ShieldAlert, Cpu, Trophy, LogIn, LogOut } from 'lucide-react';
import AuthModal from './AuthModal.jsx';
import LeaderboardModal from './LeaderboardModal.jsx';

interface LobbySummary {
  id: string;
  playerCount: number;
  maxPlayers: number;
  gameMode: string;
  isPrivate: boolean;
  status: string;
}

interface MainMenuProps {
  onJoinRoom: (params: {
    username: string;
    skin: string;
    roomId: string;
    isPrivate: boolean;
    maxPlayers: number;
    gameMode: 'survival' | 'race';
    aiPromptOverride?: string;
  }) => void;
  currentUser: any;
  userProfile: any;
}

const SKINS = [
  { id: 'ninja', name: 'Cyber Ninja', color: '#10e010', description: 'Agile runner in an emerald nano-suit' },
  { id: 'cyber', name: 'Synth Runner', color: '#ee0ae2', description: 'Overclocked twilight laser aesthetics' },
  { id: 'robo', name: 'Robo-Surfer', color: '#00ddff', description: 'Futuristic polished titanium casing' },
  { id: 'hacker', name: 'Hyper Hacker', color: '#ffff11', description: 'Volt yellow terminal projection casing' },
  { id: 'glitch', name: 'Glitch Master', color: '#ff5500', description: 'Unstable speed capsule radiating energy' }
];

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

export default function MainMenu({ onJoinRoom, currentUser, userProfile }: MainMenuProps) {
  const [username, setUsername] = useState(() => {
    return localStorage.getItem('subway_multiplayer_username') || `Surfer_${Math.floor(100 + Math.random() * 900)}`;
  });
  const [selectedSkin, setSelectedSkin] = useState('ninja');
  
  // Tab Selection
  const [activeTab, setActiveTab] = useState<'public' | 'private' | 'create'>('public');

  // Lobbies fetch list
  const [lobbies, setLobbies] = useState<LobbySummary[]>([]);
  const [loadingLobbies, setLoadingLobbies] = useState(false);

  // Private Code
  const [privateCode, setPrivateCode] = useState('');

  // Creation params
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [gameMode, setGameMode] = useState<'survival' | 'race'>('survival');
  const [aiPrompt, setAiPrompt] = useState('');

  // Authentication & Leaderboard Dialog State
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);

  // Fetch server rooms list
  const fetchLobbies = async () => {
    setLoadingLobbies(true);
    try {
      const res = await fetch('/api/lobbies');
      const data = await res.json();
      if (data && data.lobbies) {
        setLobbies(data.lobbies);
      }
    } catch (err) {
      console.error("Error loading lobbies:", err);
    } finally {
      setLoadingLobbies(false);
    }
  };

  useEffect(() => {
    fetchLobbies();
    const interval = setInterval(fetchLobbies, 4000);
    return () => clearInterval(interval);
  }, []);

  // Synchronize authenticated user profile fields
  useEffect(() => {
    if (userProfile) {
      if (userProfile.username) {
        setUsername(userProfile.username);
        localStorage.setItem('subway_multiplayer_username', userProfile.username);
      }
      if (userProfile.skin) {
        setSelectedSkin(userProfile.skin);
      }
    }
  }, [userProfile]);

  const handleSelectSkin = async (skinId: string) => {
    setSelectedSkin(skinId);
    if (currentUser) {
      try {
        const { doc, updateDoc } = await import('firebase/firestore');
        const { db } = await import('../lib/firebase.js');
        await updateDoc(doc(db, 'users', currentUser.uid), {
          skin: skinId,
          updatedAt: new Date()
        });
      } catch (err) {
        console.error("Could not write skin customization choice to Firestore:", err);
      }
    }
  };

  const handleJoinPublic = (roomId: string, mode: 'survival' | 'race') => {
    if (!username.trim()) return;
    localStorage.setItem('subway_multiplayer_username', username);
    onJoinRoom({
      username,
      skin: selectedSkin,
      roomId,
      isPrivate: false,
      maxPlayers: 4,
      gameMode: mode
    });
  };

  const handleJoinPrivate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !privateCode.trim()) return;
    const cleanCode = privateCode.trim().toUpperCase();
    if (cleanCode.length !== 6) return;
    
    localStorage.setItem('subway_multiplayer_username', username);
    onJoinRoom({
      username,
      skin: selectedSkin,
      roomId: cleanCode,
      isPrivate: true,
      maxPlayers: 4,
      gameMode: 'survival'
    });
  };

  const handleCreateRoom = (e: React.FormEvent, makePrivate: boolean) => {
    e.preventDefault();
    if (!username.trim()) return;
    
    // Generate hex/numeric 6-digit room code
    let code = `PUB_${Math.floor(10 + Math.random() * 89)}`;
    if (makePrivate) {
      code = Math.floor(100000 + Math.random() * 900000).toString();
    }
    
    localStorage.setItem('subway_multiplayer_username', username);
    onJoinRoom({
      username,
      skin: selectedSkin,
      roomId: code,
      isPrivate: makePrivate,
      maxPlayers,
      gameMode,
      aiPromptOverride: aiPrompt.trim() || undefined
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white font-sans flex flex-col justify-between overflow-hidden select-none selection:bg-indigo-500 selection:text-white">
      {/* Top Navigation Bar */}
      <div className="h-16 px-6 md:px-8 flex items-center justify-between bg-slate-900/50 border-b border-slate-800 backdrop-blur-md shrink-0">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-yellow-400 to-orange-600 flex items-center justify-center font-black text-xl italic shadow-md">S</div>
          <span className="text-xl font-black tracking-tighter uppercase italic text-white">Subway Multi-Run</span>
        </div>
        
        <div className="flex items-center space-x-4 md:space-x-6">
          {/* Standings list launcher */}
          <button
            onClick={() => setLeaderboardOpen(true)}
            className="flex items-center gap-2 bg-indigo-600/10 hover:bg-indigo-600 border border-indigo-500/25 hover:border-indigo-500 px-3 py-1.5 rounded-xl text-xs font-black uppercase text-indigo-400 hover:text-white transition cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-yellow-400" /> Standings
          </button>

          {currentUser ? (
            <>
              {/* Score / XP info */}
              <div className="flex items-center space-x-2 bg-slate-800/80 px-3 py-1.5 rounded-full border border-slate-700">
                <span className="text-yellow-400">🏆</span>
                <span className="font-mono font-bold text-xs uppercase text-slate-100">{userProfile?.highScore || 0} highScore</span>
              </div>

              <div className="flex items-center space-x-2 bg-slate-800/80 px-3 py-1.5 rounded-full border border-slate-700 hidden sm:flex">
                <span className="text-yellow-500">🪙</span>
                <span className="font-mono font-bold text-xs uppercase text-slate-100">{userProfile?.coins || 0} coins</span>
              </div>

              <div className="flex items-center space-x-3">
                <div className="text-right hidden sm:block">
                  <p className="text-[10px] text-green-400 uppercase font-bold tracking-wider leading-none">✓ Authenticated</p>
                  <p className="font-black text-xs text-slate-200 uppercase tracking-wide">{username}</p>
                </div>
                <div className="w-9 h-9 rounded-full bg-slate-800 border-2 overflow-hidden flex items-center justify-center text-lg shadow-inner" style={{ borderColor: skinColorMap[selectedSkin] }}>
                  {skinEmojiMap[selectedSkin]}
                </div>
              </div>

              {/* Sign out button */}
              <button
                type="button"
                onClick={async () => {
                  const { signOut } = await import('firebase/auth');
                  const { auth } = await import('../lib/firebase.js');
                  await signOut(auth);
                }}
                className="p-2 border border-slate-800 rounded-xl hover:bg-rose-950/30 hover:border-rose-900 text-slate-400 hover:text-rose-400 transition cursor-pointer"
                title="Log Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setAuthModalOpen(true)}
                className="flex items-center gap-1.5 bg-gradient-to-r from-indigo-500 to-indigo-650 hover:from-indigo-600 hover:to-indigo-700 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase text-white transition shadow-sm cursor-pointer"
              >
                <LogIn className="w-4 h-4" /> Sign In
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Content Area: 3 Panel Layout matching Sleek Interface */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 overflow-y-auto items-stretch max-w-7xl mx-auto w-full">
        
        {/* LEFT PANEL: Skins & Customization (3 cols) */}
        <div className="lg:col-span-3 flex flex-col space-y-4">
          <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between flex-1">
            <div className="space-y-4 text-left">
              <div>
                <label className="text-xs font-black uppercase tracking-[0.2em] text-indigo-400 block mb-2">Nickname Setup</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.slice(0, 16))}
                  disabled={!!currentUser}
                  placeholder="Enter username"
                  className={`w-full border rounded-xl px-4 py-2.5 text-white font-bold font-sans outline-none transition uppercase text-xs tracking-wide ${
                    currentUser 
                      ? 'bg-indigo-950/20 border-indigo-500/20 text-indigo-300' 
                      : 'bg-black/40 border border-slate-700/80 focus:border-indigo-500'
                  }`}
                />
                {currentUser && (
                  <p className="text-[9px] text-green-400 font-bold tracking-wider mt-1 uppercase">✓ Account Authenticated Profile</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-xs font-black uppercase tracking-[0.2em] text-indigo-400">Character Skins</h2>
                  <span className="text-[9px] bg-slate-800 px-2 py-0.5 rounded-full font-mono text-slate-400">5 skins</span>
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {SKINS.map((skin) => (
                    <button
                      key={skin.id}
                      onClick={() => handleSelectSkin(skin.id)}
                      type="button"
                      className={`relative aspect-square rounded-xl border flex items-center justify-center transition ${
                        selectedSkin === skin.id 
                        ? 'border-indigo-500 bg-indigo-500/15 shadow-[0_0_12px_rgba(99,102,241,0.2)]' 
                        : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
                      }`}
                      style={selectedSkin === skin.id ? { borderColor: skin.color } : {}}
                    >
                      <span className="text-lg select-none">
                        {skinEmojiMap[skin.id]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Character specific readout info */}
              {SKINS.map(s => s.id === selectedSkin && (
                <div key={s.id} className="p-3 bg-black/30 rounded-xl border border-slate-800/60 leading-tight space-y-1">
                  <div className="font-sans font-black text-xs uppercase" style={{ color: s.color }}>
                    {s.name}
                  </div>
                  <div className="text-[11px] text-slate-400">{s.description}</div>
                </div>
              ))}

              <div className="pt-2">
                <h2 className="text-xs font-black uppercase tracking-[0.2em] text-indigo-400 mb-2">Equipped Powers</h2>
                <div className="space-y-1.5">
                  <div className="flex items-center p-2.5 bg-slate-800/30 rounded-xl border border-slate-700/50">
                    <span className="w-6 text-center mr-2 text-sm">🧲</span>
                    <span className="text-xs font-medium text-slate-300">Coin Magnet (Active boost)</span>
                  </div>
                  <div className="flex items-center p-2.5 bg-slate-800/30 rounded-xl border border-slate-700/50">
                    <span className="w-6 text-center mr-2 text-sm">🛡️</span>
                    <span className="text-xs font-medium text-slate-300">Tactical Crash Shields</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Controller labels */}
            <div className="mt-4 p-3 bg-black/50 border border-slate-800/80 rounded-xl text-[10px] font-mono text-slate-400 space-y-1 leading-none">
              <span className="text-indigo-400 font-bold uppercase tracking-widest block mb-1">DASH INSTRUCTIONS</span>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
                <div>🏎️ A / D - Lanes</div>
                <div>🦘 Space - Jump</div>
                <div>🎒 S - Slides</div>
                <div>⚡ Pick - Power-ups</div>
              </div>
            </div>

          </div>
        </div>

        {/* CENTER PANEL: 3D Preview (5 cols) */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-3xl relative overflow-hidden flex flex-col items-center justify-center p-8 min-h-[360px]">
          {/* Grid Lines for 3D Track Look */}
          <div className="absolute inset-0 opacity-25 pointer-events-none">
            <div className="absolute top-1/2 left-0 w-full h-px bg-indigo-500/40"></div>
            <div className="absolute left-1/3 top-0 w-px h-full bg-indigo-500/40"></div>
            <div className="absolute right-1/3 top-0 w-px h-full bg-indigo-500/40"></div>
          </div>
          
          {/* Character Mockup */}
          <div className="relative flex flex-col items-center">
            {/* Pulsating colorful circle background glow based on skin */}
            <div className="w-56 h-56 rounded-full blur-3xl opacity-40 absolute -bottom-8 pointer-events-none transition-all duration-500" 
              style={{ background: `radial-gradient(circle, ${skinColorMap[selectedSkin]} 0%, transparent 70%)` }}
            />
            
            {/* Elevated display emoji */}
            <motion.div
              animate={{ y: [0, -10, 0] }}
              transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
              className="text-[110px] filter drop-shadow-[0_15px_15px_rgba(0,0,0,0.8)] z-10 select-none"
            >
              {skinEmojiMap[selectedSkin]}
            </motion.div>
            
            <div className="mt-8 text-center z-10">
              <h1 className="text-3xl font-black italic tracking-tighter uppercase mb-1 leading-none text-white">Dynamic Preview</h1>
              <p className="text-xs font-mono tracking-widest text-slate-400 uppercase" style={{ color: skinColorMap[selectedSkin] }}>
                LANE: CENTER | LATENCY: 24MS | RUNNER: READY
              </p>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Lobby & Server Management (4 cols) */}
        <div className="lg:col-span-4 flex flex-col space-y-4">
          
          {/* Mode Selector */}
          <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-4">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-indigo-400 mb-3 text-left">Select Game Mode</h2>
            <div className="flex space-x-2 p-1 bg-black/40 rounded-xl border border-slate-800/80">
              <button 
                type="button"
                onClick={() => setGameMode('survival')}
                className={`flex-1 py-2 rounded-lg text-xs font-black uppercase transition-all duration-150 ${gameMode === 'survival' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-300'}`}
              >
                Survival
              </button>
              <button 
                type="button"
                onClick={() => setGameMode('race')}
                className={`flex-1 py-2 rounded-lg text-xs font-black uppercase transition-all duration-150 ${gameMode === 'race' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-300'}`}
              >
                Score Race
              </button>
            </div>
          </div>

          {/* Connected Server Lobbies with interactive tab routes */}
          <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-4 flex-1 flex flex-col justify-between space-y-4">
            
            {/* Tab links row */}
            <div className="flex border-b border-slate-800/80 bg-black/20 rounded-t-xl overflow-hidden animate-none">
              <button
                type="button"
                onClick={() => setActiveTab('public')}
                className={`flex-1 py-2.5 text-[10px] font-mono font-black uppercase tracking-wider transition ${
                  activeTab === 'public' ? 'text-indigo-400 border-b-2 border-indigo-500 bg-slate-800/20' : 'text-slate-400 hover:text-slate-300'
                }`}
              >
                Public Rooms
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('private')}
                className={`flex-1 py-2.5 text-[10px] font-mono font-black uppercase tracking-wider transition ${
                  activeTab === 'private' ? 'text-indigo-400 border-b-2 border-indigo-500 bg-slate-800/20' : 'text-slate-400 hover:text-slate-300'
                }`}
              >
                Private Key
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className={`flex-1 py-2.5 text-[10px] font-mono font-black uppercase tracking-wider transition ${
                  activeTab === 'create' ? 'text-indigo-400 border-b-2 border-indigo-500 bg-slate-800/20' : 'text-slate-400 hover:text-slate-300'
                }`}
              >
                Setup Host
              </button>
            </div>

            {/* Rendered content based on tab selection */}
            <div className="flex-1 overflow-y-auto max-h-[190px] pr-1">
              
              {activeTab === 'public' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">Active Public Servers</span>
                    <button 
                      type="button"
                      onClick={fetchLobbies} 
                      className="p-1 px-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-full text-[9px] font-mono text-indigo-400 hover:text-white transition flex items-center gap-1 leading-none cursor-pointer"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${loadingLobbies ? 'animate-spin' : ''}`} /> Sync
                    </button>
                  </div>

                  {lobbies.length === 0 ? (
                    <div className="flex flex-col items-center justify-center text-center py-8 p-3 bg-black/20 rounded-xl border border-slate-800/50">
                      <Users className="w-6 h-6 text-slate-700 mb-1" />
                      <div className="text-slate-400 font-bold text-[10px] uppercase font-mono">No Active Arenas</div>
                      <p className="text-[9px] text-slate-550 max-w-[180px] mt-0.5">Directly startup quickmatch or use Host tab.</p>
                    </div>
                  ) : (
                    lobbies.map((room) => (
                      <div key={room.id} className="p-2.5 bg-slate-800/40 rounded-xl border border-slate-700 flex items-center justify-between hover:border-slate-600 transition">
                        <div className="text-left min-w-0">
                          <p className="text-xs font-bold text-slate-200 truncate pr-2 uppercase font-sans">🏛️ Arena {room.id}</p>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[9px] font-mono text-slate-500">
                            <span className="bg-slate-850 px-1 py-0.2 rounded font-bold text-slate-300 uppercase leading-none">{room.gameMode}</span>
                            <span>{room.status === 'lobby' ? 'Open' : 'Running'}</span>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="text-[10px] font-semibold font-mono text-slate-400 shrink-0">{room.playerCount}/{room.maxPlayers}</span>
                          <button 
                            type="button"
                            onClick={() => handleJoinPublic(room.id, room.gameMode as any)}
                            disabled={room.status !== 'lobby'}
                            className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-55 text-[9px] font-black uppercase text-white rounded transition cursor-pointer"
                          >
                            Join
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'private' && (
                <form 
                  onSubmit={handleJoinPrivate} 
                  className="space-y-3 pt-1 text-left"
                >
                  <div>
                    <label className="text-[10px] font-mono text-slate-400 uppercase font-black tracking-widest block mb-1">6-Digit Room Key</label>
                    <input 
                      type="text" 
                      value={privateCode}
                      onChange={(e) => setPrivateCode(e.target.value.toUpperCase().slice(0, 6))}
                      placeholder="e.g. 845621" 
                      className="w-full bg-black/40 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono tracking-widest outline-none text-white focus:border-indigo-500 transition uppercase"
                    />
                  </div>
                  <button 
                    type="submit"
                    disabled={privateCode.trim().length !== 6 || !username.trim()}
                    className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-black uppercase tracking-wider rounded-lg text-white transition-all duration-150 cursor-pointer"
                  >
                    Connect Room
                  </button>
                </form>
              )}

              {activeTab === 'create' && (
                <div className="space-y-3 pt-1 text-left">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[9px] font-mono text-slate-400 uppercase font-black block mb-1">Max Surfers</label>
                      <select
                        value={maxPlayers}
                        onChange={(e) => setMaxPlayers(parseInt(e.target.value))}
                        className="w-full bg-black/40 border border-slate-700/80 rounded-lg p-1.5 text-[10px] text-white outline-none"
                      >
                        {[2, 3, 4, 5, 8, 10].map(n => (
                          <option key={n} value={n} className="bg-slate-900">👥 {n} Max</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[9px] font-mono text-slate-400 uppercase font-black block mb-1">Game Style</label>
                      <select
                        value={gameMode}
                        onChange={(e: any) => setGameMode(e.target.value)}
                        className="w-full bg-black/40 border border-slate-700/80 rounded-lg p-1.5 text-[10px] text-white outline-none"
                      >
                        <option value="survival" className="bg-slate-900">☠️ Survival</option>
                        <option value="race" className="bg-slate-900">⏱️ Score Race</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[9px] font-mono text-slate-400 uppercase font-black block mb-1">Dynamic Prompt Theme</label>
                    <input
                      type="text"
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value.slice(0, 80))}
                      placeholder="e.g. Candy Candyland, Magma Cavern..."
                      className="w-full bg-black/40 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[10px] text-white focus:border-indigo-500 outline-none transition"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Create Options */}
            <div className="pt-2 border-t border-slate-850 flex space-x-2">
              <button 
                type="button"
                onClick={(e) => handleCreateRoom(e, false)}
                className="flex-1 py-2 border border-slate-700 rounded-lg text-[10px] font-bold uppercase text-slate-300 hover:bg-slate-800 transition cursor-pointer"
              >
                Host Public
              </button>
              <button 
                type="button"
                onClick={(e) => handleCreateRoom(e, true)}
                className="flex-1 py-2 bg-indigo-650 hover:bg-indigo-600 text-white rounded-lg text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
              >
                Host Private Code
              </button>
            </div>

          </div>
        </div>

      </main>

      {/* Bottom Action Bar */}
      <div className="h-24 bg-slate-900 border-t border-slate-800 flex flex-col md:flex-row items-center justify-between px-6 md:px-12 py-4 space-y-3 md:space-y-0 text-slate-300 shrink-0">
        <div className="flex space-x-8 text-left leading-tight shrink-0">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Multiplayer Logic</p>
            <p className="text-xs font-bold text-indigo-300">WebSockets Engine Live</p>
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Active Node Region</p>
            <p className="text-xs font-bold text-indigo-300">Google Cloud Run Sandboxed</p>
          </div>
        </div>
        
        <div className="flex items-center space-x-4">
          <button 
            type="button"
            className="h-12 px-6 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl font-black uppercase tracking-widest text-xs transition cursor-pointer"
          >
            How To Play
          </button>
          
          <button 
            type="button"
            onClick={() => {
              const id = `PUB_${Math.floor(100 + Math.random() * 900)}`;
              handleJoinPublic(id, 'survival');
            }}
            className="h-14 px-10 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 rounded-xl font-black uppercase tracking-[0.2em] text-sm text-white shadow-xl shadow-indigo-500/20 transform active:scale-95 transition-all duration-150 cursor-pointer"
          >
            Play Now
          </button>
        </div>
      </div>

      {/* Account Authentication Dialog */}
      <AuthModal 
        isOpen={authModalOpen} 
        onClose={() => setAuthModalOpen(false)} 
        onAuthSuccess={(uid) => {
          console.log("Logged in Uid successfully:", uid);
        }}
      />

      {/* Global & Friends Leaderboard System */}
      <LeaderboardModal 
        isOpen={leaderboardOpen} 
        onClose={() => setLeaderboardOpen(false)} 
        myUid={currentUser?.uid || null}
      />
    </div>
  );
}
