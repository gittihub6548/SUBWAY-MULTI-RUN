import React, { useState, useEffect, useRef } from 'react';
import MainMenu from './components/MainMenu.jsx';
import ThreeGame from './components/ThreeGame.jsx';
import GameUI from './components/GameUI.jsx';
import { Player, RoomState, WebSocketMessage } from './types.js';
import { ShieldAlert, RefreshCw } from 'lucide-react';
import { auth, db, updateHighScoreIfHigher } from './lib/firebase.js';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';

export default function App() {
  const [view, setView] = useState<'menu' | 'game'>('menu');
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [socketError, setSocketError] = useState<string | null>(null);
  
  // Real-time Firebase Auth and user profile tracking
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<any>(null);

  // Setup close connection during unmount
  useEffect(() => {
    return () => {
      cleanupSocket();
    };
  }, []);

  // Monitor auth changes and sync profile in real-time
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => {
      unsubAuth();
    };
  }, []);

  useEffect(() => {
    if (currentUser) {
      const unsubProfile = onSnapshot(doc(db, 'users', currentUser.uid), (docSnap) => {
        if (docSnap.exists()) {
          setUserProfile(docSnap.data());
        } else {
          setUserProfile(null);
        }
      }, (err) => {
        console.error("Error watching user profile document:", err);
      });
      return () => {
        unsubProfile();
      };
    } else {
      setUserProfile(null);
    }
  }, [currentUser]);


  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const joinParamsRef = useRef<any | null>(null);

  const cleanupSocket = () => {
    if (socketRef.current) {
      socketRef.current.onopen = null;
      socketRef.current.onclose = null;
      socketRef.current.onerror = null;
      socketRef.current.onmessage = null;
      socketRef.current.close();
      socketRef.current = null;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
  };

  const connectWebSocket = (params: any) => {
    cleanupSocket();
    setSocketError(null);

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    // Align with our custom /ws endpoint path on same port
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    console.log("Connecting to WebSocket at:", wsUrl);
    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      console.log("WebSocket connection established successfully.");
      
      // Dispatch Join Room immediately on connect
      const joinMsg = {
        type: 'join',
        username: params.username,
        skin: params.skin,
        roomId: params.roomId,
        isPrivate: params.isPrivate,
        maxPlayers: params.maxPlayers,
        gameMode: params.gameMode,
        aiPromptOverride: params.aiPromptOverride
      };
      socket.send(JSON.stringify(joinMsg));
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        
        if (msg.type === 'joined') {
          setMyPlayerId(msg.playerId);
          setRoomState(msg.roomState);
          setView('game');
        } else if (msg.type === 'room_update') {
          setRoomState(msg.roomState);
        } else if (msg.type === 'error') {
          setSocketError(msg.message);
          cleanupSocket();
          setView('menu');
        }
      } catch (err) {
        console.error("Failed to parse websocket frame:", err);
      }
    };

    socket.onerror = (e) => {
      console.error("WebSocket encounter error:", e);
      setSocketError("Unable to establish communication with game stream server.");
    };

    socket.onclose = () => {
      console.log("WebSocket closed.");
      // Attempt exponential or simple reconnect if we have stored parameters
      if (joinParamsRef.current) {
        console.log("Attempting automatic socket reconnection in 3 seconds...");
        reconnectTimeoutRef.current = window.setTimeout(() => {
          if (joinParamsRef.current) connectWebSocket(joinParamsRef.current);
        }, 3000);
      }
    };
  };

  const handleJoinOrCreateRoom = (params: {
    username: string;
    skin: string;
    roomId: string;
    isPrivate: boolean;
    maxPlayers: number;
    gameMode: 'survival' | 'race';
    aiPromptOverride?: string;
  }) => {
    joinParamsRef.current = params;
    connectWebSocket(params);
  };

  // Dispatch coordinates coordinates to other synchronized peers
  const handlePlayerMove = (partialState: Partial<Player>) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: 'move',
        playerState: partialState
      }));
    }
  };

  // Dispatch player obstacle hit details
  const handlePlayerCollision = (reason: string, finalScore: number, finalCoins: number) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: 'collision',
        reason,
        score: finalScore,
        coins: finalCoins
      }));
    }
    // Record score metrics to Firestore profile if signed in
    if (currentUser) {
      updateHighScoreIfHigher(currentUser.uid, finalScore, finalCoins)
        .catch(err => console.error("Failed to commit final scores to Firestore:", err));
    }
  };

  // Dispatch coin selection notification
  const handleCollectCoin = (obstacleId: string) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: 'collect_coin',
        obstacleId
      }));
    }
  };

  // Dispatch power-up selection notification
  const handleCollectPowerUp = (obstacleId: string, type: 'magnet' | 'multiplier' | 'shield' | 'boots') => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: 'collect_powerup',
        obstacleId,
        powerUpType: type
      }));
    }
  };

  // Host starts the match countdown
  const handleStartGame = () => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: 'start_game',
        action: 'request'
      }));
    }
  };

  // Retrigger AI recap generation
  const handleRetriggerAI = () => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: 'retrigger_ai'
      }));
    }
  };

  // Leave current game match and return to menu list
  const handleLeaveRoom = () => {
    joinParamsRef.current = null;
    cleanupSocket();
    setMyPlayerId(null);
    setRoomState(null);
    setView('menu');
  };

  return (
    <div className="w-full h-screen bg-slate-950 text-slate-100 font-sans overflow-hidden select-none">
      
      {/* Alert toast if server socket goes stale */}
      {socketError && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 max-w-sm w-full bg-rose-950 border border-rose-800 p-4 rounded-xl shadow-2xl backdrop-blur-md z-50 flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0" />
          <div className="flex-1">
            <h4 className="text-xs font-bold font-sans uppercase tracking-wider text-rose-400">Connection Interrupted</h4>
            <p className="text-[10px] text-rose-300 leading-tight mt-0.5">{socketError}</p>
          </div>
          <button 
            onClick={() => setSocketError(null)}
            className="text-[10px] uppercase font-mono font-bold text-rose-500 hover:text-white transition px-2 py-1 hover:bg-rose-900 rounded"
          >
            Acknowledge
          </button>
        </div>
      )}

      {/* Primary Switch router view */}
      {view === 'menu' ? (
        <MainMenu 
          onJoinRoom={handleJoinOrCreateRoom} 
          currentUser={currentUser}
          userProfile={userProfile}
        />
      ) : (
        roomState && myPlayerId && (
          <div className="relative w-full h-full flex flex-col justify-stretch items-stretch">
            {/* 3D Canvas rendering */}
            <ThreeGame
              room={roomState}
              myPlayerId={myPlayerId}
              onMove={handlePlayerMove}
              onCollision={handlePlayerCollision}
              onCollectCoin={handleCollectCoin}
              onCollectPowerUp={handleCollectPowerUp}
            />

            {/* Menu Lobbies controls and Countdown overlay HUD element */}
            <GameUI
              room={roomState}
              myPlayerId={myPlayerId}
              onStartGame={handleStartGame}
              onRetriggerAI={handleRetriggerAI}
              onLeaveRoom={handleLeaveRoom}
            />
          </div>
        )
      )}
    </div>
  );
}
