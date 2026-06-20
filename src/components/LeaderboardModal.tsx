import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, Users, UserPlus, UserMinus, Search, X, RefreshCw, UserCheck, Flame, Medal } from 'lucide-react';
import { 
  getGlobalLeaderboard, 
  getFriendsLeaderboard, 
  getFriendsList, 
  addFriend, 
  removeFriend, 
  UserProfile, 
  FriendRelation 
} from '../lib/firebase.js';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  myUid: string | null;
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

export default function LeaderboardModal({ isOpen, onClose, myUid }: LeaderboardModalProps) {
  const [activeTab, setActiveTab] = useState<'global' | 'friends'>('global');
  const [globalList, setGlobalList] = useState<UserProfile[]>([]);
  const [friendsList, setFriendsList] = useState<UserProfile[]>([]);
  const [myFriendsRelations, setMyFriendsRelations] = useState<FriendRelation[]>([]);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Manual search/add by UID parameter
  const [friendUidSearch, setFriendUidSearch] = useState('');
  const [customAddSuccess, setCustomAddSuccess] = useState<string | null>(null);
  const [customAddError, setCustomAddError] = useState<string | null>(null);

  const fetchScoreboards = async () => {
    if (!isOpen) return;
    setLoading(true);
    try {
      // 1. Fetch global leaderboard
      const globalData = await getGlobalLeaderboard(50);
      setGlobalList(globalData);

      // 2. Fetch friends logic if user is authenticated
      if (myUid) {
        const relations = await getFriendsList(myUid);
        setMyFriendsRelations(relations);
        
        const friendsData = await getFriendsLeaderboard(myUid);
        setFriendsList(friendsData);
      } else {
        setFriendsList([]);
        setMyFriendsRelations([]);
      }
    } catch (err) {
      console.error("Error loading scoreboard statistics:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchScoreboards();
  }, [isOpen, myUid, activeTab]);

  const handleAddFriendClick = async (friendProfile: UserProfile) => {
    if (!myUid) return;
    setActionLoadingId(friendProfile.userId);
    try {
      await addFriend(myUid, friendProfile.userId, friendProfile.username);
      // Re-fetch
      await fetchScoreboards();
    } catch (err) {
      console.error("Error adding friend:", err);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRemoveFriendClick = async (friendId: string) => {
    if (!myUid) return;
    setActionLoadingId(friendId);
    try {
      await removeFriend(myUid, friendId);
      // Re-fetch
      await fetchScoreboards();
    } catch (err) {
      console.error("Error removing friend:", err);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCustomAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomAddError(null);
    setCustomAddSuccess(null);
    
    if (!myUid) {
      setCustomAddError("Please sign in to add friends.");
      return;
    }

    const targetUid = friendUidSearch.trim();
    if (!targetUid) return;

    if (targetUid === myUid) {
      setCustomAddError("You cannot add yourself as a friend.");
      return;
    }

    setLoading(true);
    try {
      // Check if user already friend
      const alreadyFriend = myFriendsRelations.some(f => f.friendId === targetUid);
      if (alreadyFriend) {
        setCustomAddError("This runner is already on your friends list.");
        setLoading(false);
        return;
      }

      // Add friend dynamically - we will generate their label or find them.
      // If we don't have their live document username yet, fallback to "Runner"
      // or look in globalList
      const matchingGlobal = globalList.find(u => u.userId === targetUid);
      const friendUsername = matchingGlobal?.username || `Surfer_${targetUid.slice(0, 5)}`;
      
      await addFriend(myUid, targetUid, friendUsername);
      setCustomAddSuccess(`Successfully added friend: ${friendUsername}!`);
      setFriendUidSearch('');
      await fetchScoreboards();
    } catch (err) {
      setCustomAddError("Unable to register friend relationship. Check ID.");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  // Filter global list by search query (nickname-based search)
  const filteredGlobal = globalList.filter(u => 
    u.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 select-none">
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
        >
          {/* Header gradient banner */}
          <div className="h-1.5 bg-gradient-to-r from-yellow-400 to-indigo-500 shrink-0" />

          {/* Title bar */}
          <div className="p-5 border-b border-slate-800 flex items-center justify-between shrink-0">
            <div className="flex items-center space-x-3 text-left">
              <div className="p-2.5 bg-yellow-400/10 rounded-xl border border-yellow-400/20 text-yellow-500">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-yellow-400 block mb-0.5">Subway Scoreboards</span>
                <h2 className="text-xl font-black uppercase tracking-tight text-white leading-none">Global Rankings</h2>
              </div>
            </div>

            <div className="flex items-center space-x-3.5">
              <button
                onClick={fetchScoreboards}
                disabled={loading}
                className="p-2 border border-slate-800 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition disabled:opacity-40"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>

              <button
                onClick={onClose}
                className="p-2 border border-slate-800 rounded-xl hover:bg-slate-800 text-indigo-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Navigation Tab list */}
          <div className="flex border-b border-slate-800 shrink-0 bg-slate-950/40">
            <button
              onClick={() => {
                setActiveTab('global');
                setSearchQuery('');
              }}
              className={`flex-1 py-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center justify-center gap-2 ${
                activeTab === 'global' ? 'border-yellow-400 text-white bg-slate-900/10' : 'border-transparent text-slate-400 hover:text-slate-300'
              }`}
            >
              <Trophy className="w-4 h-4 text-yellow-400" /> Global Leaderboard
            </button>
            <button
              onClick={() => {
                setActiveTab('friends');
                setSearchQuery('');
              }}
              className={`flex-1 py-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center justify-center gap-2 ${
                activeTab === 'friends' ? 'border-indigo-500 text-white bg-slate-900/10' : 'border-transparent text-slate-400 hover:text-slate-300'
              }`}
            >
              <Users className="w-4 h-4 text-indigo-450" /> Friends Standings {myUid && `(${friendsList.length})`}
            </button>
          </div>

          {/* Tab contents */}
          <div className="p-5 flex-1 overflow-y-auto space-y-4">
            
            {activeTab === 'global' && (
              <div className="space-y-4">
                {/* Search query field */}
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search global surfers by username..."
                    className="w-full bg-slate-950/60 border border-slate-800 focus:border-yellow-400/80 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white outline-none transition"
                  />
                </div>

                {/* Global List */}
                <div className="space-y-2">
                  {filteredGlobal.length === 0 ? (
                    <div className="py-12 p-4 text-center bg-slate-950/20 border border-slate-800/60 rounded-xl text-slate-400">
                      <Search className="w-7 h-7 mx-auto text-slate-650 mb-1.5" />
                      <p className="font-bold text-xs uppercase font-mono">No matching players</p>
                      <p className="text-[10px] text-slate-550 mt-0.5">Change search criteria or refresh statistics.</p>
                    </div>
                  ) : (
                    filteredGlobal.map((profile, idx) => {
                      const isFriend = myFriendsRelations.some(f => f.friendId === profile.userId);
                      const isMe = profile.userId === myUid;
                      return (
                        <div 
                          key={profile.userId} 
                          className={`p-3.5 bg-slate-950/40 rounded-xl border flex items-center justify-between text-left transition ${
                            isMe ? 'border-indigo-500/50 bg-indigo-500/5' : 'border-slate-800/80 hover:border-slate-755'
                          }`}
                        >
                          <div className="flex items-center space-x-3.5 min-w-0">
                            {/* Medal rankings UI */}
                            <span className={`w-6 h-6 rounded-full flex items-center justify-center font-mono font-black text-xs ${
                              idx === 0 ? 'bg-yellow-400 text-slate-950 shadow-md' :
                              idx === 1 ? 'bg-slate-300 text-slate-950' :
                              idx === 2 ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-400'
                            }`}>
                              {idx + 1}
                            </span>

                            <div className="w-8 h-8 rounded-full bg-slate-900 border overflow-hidden flex items-center justify-center text-base" style={{ borderColor: skinColorMap[profile.skin] || '#6366f1' }}>
                              {skinEmojiMap[profile.skin] || '🏃'}
                            </div>

                            <div className="truncate shrink">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-sm text-slate-200 truncate">{profile.username}</span>
                                {isMe && <span className="text-[9px] font-mono tracking-wide bg-indigo-600 text-white font-extrabold px-1.5 py-0.2 rounded-full">ME</span>}
                              </div>
                              <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500">UID: {profile.userId.slice(0, 10)}...</span>
                            </div>
                          </div>

                          <div className="flex items-center space-x-4">
                            {/* Score info */}
                            <div className="text-right">
                              <p className="font-mono text-sm font-black text-yellow-400">{profile.highScore.toLocaleString()} pts</p>
                              <p className="text-[10px] font-mono text-slate-400">🪙 {profile.coins} coins</p>
                            </div>

                            {/* Friend action button if logged in and not me */}
                            {myUid && !isMe && (
                              <button
                                type="button"
                                onClick={() => isFriend ? handleRemoveFriendClick(profile.userId) : handleAddFriendClick(profile)}
                                disabled={actionLoadingId === profile.userId}
                                className={`p-2 rounded-lg transition shrink-0 ${
                                  isFriend 
                                    ? 'bg-emerald-500/10 hover:bg-rose-500/10 border border-emerald-500/20 hover:border-rose-500/20 text-emerald-400 hover:text-rose-400' 
                                    : 'bg-indigo-600/10 hover:bg-indigo-600 border border-indigo-500/20 text-indigo-400 hover:text-white'
                                }`}
                                title={isFriend ? "Remove Friend" : "Add Friend"}
                              >
                                {isFriend ? (
                                  <UserCheck className="w-4 h-4" />
                                ) : (
                                  <UserPlus className="w-4 h-4" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {activeTab === 'friends' && (
              <div className="space-y-4">
                {!myUid ? (
                  <div className="py-12 p-4 text-center bg-slate-950/20 border border-slate-800/60 rounded-xl text-slate-400">
                    <Users className="w-8 h-8 mx-auto text-slate-700 mb-2" />
                    <p className="font-bold text-xs uppercase font-mono">Sign In Required</p>
                    <p className="text-[10px] text-slate-550 mt-0.5">Please sign up or log in to manage your friends list and view standings.</p>
                  </div>
                ) : (
                  <>
                    {/* Add Friend by direct UID utility */}
                    <form onSubmit={handleCustomAddFriend} className="p-3.5 bg-slate-950/50 border border-slate-800 rounded-xl space-y-2.5 text-left">
                      <div>
                        <label className="text-[9px] font-mono text-slate-400 uppercase font-black tracking-widest block mb-1">Direct Add Friend by UID</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            required
                            value={friendUidSearch}
                            onChange={(e) => setFriendUidSearch(e.target.value)}
                            placeholder="Paste your friend's Firebase UID here (e.g. z9pC37...)"
                            className="flex-1 bg-black/40 border border-slate-700 focus:border-indigo-500 rounded-lg px-3 py-1.5 text-xs text-white outline-none font-mono"
                          />
                          <button
                            type="submit"
                            disabled={loading || !friendUidSearch.trim()}
                            className="px-4 py-1.5 bg-indigo-650 hover:bg-indigo-600 rounded-lg text-xs font-black uppercase text-white transition shrink-0"
                          >
                            Add ID
                          </button>
                        </div>
                      </div>

                      {customAddSuccess && <p className="text-[10px] font-bold text-emerald-400">{customAddSuccess}</p>}
                      {customAddError && <p className="text-[10px] font-bold text-rose-400">{customAddError}</p>}
                    </form>

                    {/* Friends standings list */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-mono text-slate-500 uppercase tracking-widest leading-none">Friends Ranking Standings</span>
                        <span className="text-[9px] bg-indigo-500/10 border border-indigo-500/25 px-2 py-0.5 rounded-full font-mono text-indigo-400">{friendsList.length} surfers</span>
                      </div>

                      {friendsList.length <= 1 ? (
                        <div className="py-8 p-3 text-center bg-slate-950/20 border border-slate-800/40 rounded-xl text-slate-450">
                          <Users className="w-6 h-6 mx-auto text-slate-600 mb-1" />
                          <p className="font-bold text-[10px] uppercase font-mono">No buddies added yet</p>
                          <p className="text-[9px] text-slate-550 max-w-sm mx-auto mt-0.5">Use the Global tab and tap the ➕ plus icons on any competitor to make them your friend!</p>
                        </div>
                      ) : (
                        friendsList.map((profile, idx) => {
                          const isMe = profile.userId === myUid;
                          return (
                            <div 
                              key={profile.userId} 
                              className={`p-3 bg-slate-950/40 rounded-xl border flex items-center justify-between text-left transition ${
                                isMe ? 'border-indigo-500/40 bg-indigo-500/5 shadow-sm' : 'border-slate-800/80 hover:border-slate-750'
                              }`}
                            >
                              <div className="flex items-center space-x-3 min-w-0">
                                <span className={`w-5 h-5 rounded-full flex items-center justify-center font-mono font-bold text-[10px] ${
                                  idx === 0 ? 'bg-yellow-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                                }`}>
                                  #{idx + 1}
                                </span>

                                <div className="w-7 h-7 rounded-full bg-slate-900 border overflow-hidden flex items-center justify-center text-sm" style={{ borderColor: skinColorMap[profile.skin] || '#6366f1' }}>
                                  {skinEmojiMap[profile.skin] || '🏃'}
                                </div>

                                <div className="truncate font-sans">
                                  <div className="flex items-center gap-1.5 leading-tight">
                                    <span className="font-extrabold text-xs text-slate-200 truncate">{profile.username}</span>
                                    {isMe && <span className="text-[8px] font-mono bg-indigo-605 text-white px-1 rounded-sm">ME</span>}
                                  </div>
                                  <p className="text-[8px] text-slate-500 font-mono tracking-tight mt-0.5 uppercase">ID: {profile.userId.slice(0, 8)}</p>
                                </div>
                              </div>

                              <div className="flex items-center space-x-3">
                                <div className="text-right shrink-0 font-mono text-[11px]">
                                  <span className="font-black text-indigo-400">{profile.highScore.toLocaleString()} pts</span>
                                  <p className="text-[9px] text-slate-455">🪙 {profile.coins}</p>
                                </div>

                                {!isMe && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveFriendClick(profile.userId)}
                                    disabled={actionLoadingId === profile.userId}
                                    className="p-1 px-1.5 bg-rose-500/10 border border-rose-500/20 rounded-md text-rose-400 hover:bg-rose-650 hover:text-white transition shrink-0"
                                    title="Unfriend"
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

          </div>

          {/* Footer note displaying customer user ID copy tool */}
          {myUid && (
            <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs font-mono text-slate-400 shrink-0 select-text">
              <span>My Friend ID:</span>
              <span className="font-bold text-indigo-400 cursor-pointer hover:underline text-[10px]" title="Copy to clipboard" onClick={() => {
                navigator.clipboard.writeText(myUid);
                alert("Copied UID to Clipboard!");
              }}>
                {myUid} (Copy)
              </span>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
