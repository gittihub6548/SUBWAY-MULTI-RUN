import express from 'express';
import http from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { RoomState, Player, ObstacleData, AITheme } from './src/types.js';

// Load environment variables
dotenv.config();

const app = express();
const server = http.createServer(app);
const PORT = 3000;

// Initialize state
const rooms: Record<string, RoomState> = {};

// Default theme parameters
const DEFAULT_THEMES: AITheme[] = [
  {
    name: "Classic Cyber Subway",
    skyColor: "#050510",
    groundColor: "#10101b",
    railColor: "#00ffcc",
    obstacleType: "cyberpunk",
    description: "Slick dark streets illuminated by neon rails and soaring holo-trains."
  },
  {
    name: "Neon City Grind",
    skyColor: "#090111",
    groundColor: "#1a082a",
    railColor: "#ff0077",
    obstacleType: "cyberpunk",
    description: "An overclocked synthwave aesthetic with magenta lights and glitch hurdles."
  },
  {
    name: "Jurassic Jungle Safari",
    skyColor: "#0b2010",
    groundColor: "#1c2e17",
    railColor: "#ffee33",
    obstacleType: "jurassic",
    description: "Run between massive dinosaur skeletons, toxic swamps, and vine barriers."
  },
  {
    name: "Rust & Steam Station",
    skyColor: "#1d150b",
    groundColor: "#2c2013",
    railColor: "#ff7700",
    obstacleType: "steampunk",
    description: "Industrial brass tunnels with heavy copper pipes, steam vents, and clockwork barriers."
  },
  {
    name: "Sugar Rush Kingdom",
    skyColor: "#200d1e",
    groundColor: "#401c3b",
    railColor: "#ff88dd",
    obstacleType: "candy",
    description: "Peppermint rails, bubblegum barricades, and marshmallow platforms."
  }
];

// Initialize Gemini SDK with telemetry header
let aiClient: GoogleGenAI | null = null;
function getGemini() {
  if (aiClient) return aiClient;
  const key = process.env.GEMINI_API_KEY;
  if (key && key !== "MY_GEMINI_API_KEY") {
    try {
      aiClient = new GoogleGenAI({
        apiKey: key,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });
      console.log("GoogleGenAI initialized successfully on server.");
    } catch (e) {
      console.error("Failed to initialize GoogleGenAI:", e);
    }
  }
  return aiClient;
}

// Generate deterministic random based on seed
function createRandom(seed: number) {
  let s = seed;
  return function() {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// Generate obstacle track based on game seed and theme
function generateTrack(seed: number, obstacleType: string): ObstacleData[] {
  const rand = createRandom(seed);
  const track: ObstacleData[] = [];
  
  // Powerup choices
  const powerUps: ('magnet' | 'multiplier' | 'shield' | 'boots')[] = ['magnet', 'multiplier', 'shield', 'boots'];
  
  let obsIdCounter = 0;
  
  // Generate items from z = 70 up to z = 10000 at increments
  for (let z = 70; z < 10000; z += 100 + Math.floor(rand() * 65)) {
    const lane = Math.floor(rand() * 3) - 1; // -1, 0, 1
    const roll = rand();
    
    if (roll < 0.25) {
      // 1. HIGH TRAIN (Ramp)
      // Height block, width 1, z length 20
      track.push({
        id: `obs_train_${obsIdCounter++}`,
        type: 'train',
        lane,
        z,
        width: 1.2,
        height: 3.5,
        color: obstacleType === 'candy' ? '#ff3366' : '#2255ff'
      });
      
      // Put a powerup or coins on top of the train!
      if (rand() < 0.5) {
        track.push({
          id: `obs_coin_train_${obsIdCounter++}`,
          type: 'coin',
          lane,
          z: z + 6,
          height: 4.2
        });
        track.push({
          id: `obs_coin_train_${obsIdCounter++}`,
          type: 'coin',
          lane,
          z: z + 12,
          height: 4.2
        });
      }
    } else if (roll < 0.55) {
      // 2. LOW BARRIER (Must jump or bypass)
      track.push({
        id: `obs_barrier_${obsIdCounter++}`,
        type: 'barrier',
        lane,
        z,
        width: 1.2,
        height: 1.2,
        color: obstacleType === 'jurassic' ? '#44cc22' : '#ff3300'
      });
    } else if (roll < 0.80) {
      // 3. ARCH / HIGH OBSTACLE (Must slide or bypass)
      track.push({
        id: `obs_arch_${obsIdCounter++}`,
        type: 'arch',
        lane,
        z,
        width: 1.2,
        height: 2.2,
        color: '#ffff33'
      });
    } else {
      // 4. POWER-UP
      const puType = powerUps[Math.floor(rand() * powerUps.length)];
      track.push({
        id: `obs_pu_${obsIdCounter++}`,
        type: 'powerup',
        lane,
        z,
        powerUpType: puType,
        height: 1.0
      });
    }
    
    // Add columns of coins around the obstacles
    if (rand() < 0.6) {
      const coinLane = Math.floor(rand() * 3) - 1;
      const coinZStart = z - 40 - Math.floor(rand() * 20);
      for (let c = 0; c < 5; c++) {
        // Avoid superimposing coins exactly on other objects unless intended
        track.push({
          id: `obs_coin_${obsIdCounter++}`,
          type: 'coin',
          lane: coinLane,
          z: coinZStart + c * 6,
          height: 0.6
        });
      }
    }
  }
  
  return track;
}

// Generate AI Theme using Gemini
async function fetchAITheme(promptRequest?: string): Promise<AITheme> {
  const ai = getGemini();
  if (!ai) {
    // If no key, return any random theme from our presets
    return DEFAULT_THEMES[Math.floor(Math.random() * DEFAULT_THEMES.length)];
  }

  const prompt = `You are the Art Director for an action 3D runner game.
Create a custom atmospheric, arcade-style race track theme based on user idea: "${promptRequest || 'random cool concept'}".
Generate a JSON output matching this schema:
{
  "name": "Creative capitalized name of theme",
  "skyColor": "hex string",
  "groundColor": "hex string",
  "railColor": "hex string visual color for the speed rails",
  "obstacleType": "one of 'cyberpunk' | 'classic' | 'jurassic' | 'steampunk' | 'candy'",
  "description": "Short vivid 1-sentence description"
}
Ensure colors contrast nicely, are suitable for a full speed racing background, and match the selected style.
Make sure the returned text contains ONLY valid JSON.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            skyColor: { type: Type.STRING },
            groundColor: { type: Type.STRING },
            railColor: { type: Type.STRING },
            obstacleType: { type: Type.STRING },
            description: { type: Type.STRING }
          },
          required: ["name", "skyColor", "groundColor", "railColor", "obstacleType", "description"]
        }
      }
    });

    const parsedJson = JSON.parse(response.text.trim()) as AITheme;
    // Validate style tag or map to valid
    const validStyles = ['cyberpunk', 'classic', 'jurassic', 'steampunk', 'candy'];
    if (!validStyles.includes(parsedJson.obstacleType)) {
      parsedJson.obstacleType = 'cyberpunk';
    }
    return parsedJson;
  } catch (err) {
    console.error("Error generating theme from Gemini, fallback used:", err);
    return DEFAULT_THEMES[Math.floor(Math.random() * DEFAULT_THEMES.length)];
  }
}

// Generate commentary recap using Gemini
async function generateGameCommentary(room: RoomState): Promise<string> {
  const ai = getGemini();
  if (!ai) {
    return "The race finished with electronic sirens sounding over the digital race track! An outstanding show of speed and adrenaline!";
  }

  const leaderboard = Object.values(room.players).sort((a, b) => b.score - a.score);
  const playerStats = leaderboard.map(p => 
    `- ${p.username}: Score ${p.score}, Coins ${p.coins}, Dead: ${p.isDead ? 'Yes (Reason: ' + p.deathReason + ')' : 'No (Still Running!)'}, Max distance z = ${Math.floor(p.z)}`
  ).join("\n");

  const prompt = `You are a high-energy, funny, slightly sarcastic, and extremely entertaining retro arcade game commentator.
Analyze the following results of a real-time multiplayer 3D Subway Surf runner race running in the theme "${room.aiTheme.name}" (${room.aiTheme.description}):

Game Mode: ${room.gameMode === 'survival' ? 'Survival Mode (Last Player Alive Wins)' : 'Time-limited Score Race (60 seconds)'}
Player Stats:
${playerStats}

Generate a short, rapid-fire, witty recap (max 3-4 sentences total) containing:
1. Enthusiastic mention of the theme backdrop
2. Praise the top winner or highlight a dramatic survival moment
3. Crack a friendly, funny joke/roast about whoever crashed first or got a super low score
Ensure the output is pure text without markdown headers, bullet lists, or bolding. Keep it extremely punchy!`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt
    });
    return response.text.trim();
  } catch (err) {
    console.error("Error generating commentary from Gemini:", err);
    return "What an absolutely crazy performance out there! Some ran like wind-spirits, others kissed the cybernetic trains at high velocity!";
  }
}

// Global maps for WebSockets state tracking
const clientsMap = new Map<string, WebSocket>();

// Helper function to broadcast message to all connected players in a room
function broadcastToRoom(roomId: string, msg: any, skipSelfId: string | null = null) {
  const room = rooms[roomId];
  if (!room) return;
  
  Object.keys(room.players).forEach((pId) => {
    if (pId === skipSelfId) return;
    const client = clientsMap.get(pId);
    if (client && client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(msg));
    }
  });
}

// Setup WebSocket server
const wss = new WebSocketServer({ noServer: true });

// Handle WebSocket connection
wss.on('connection', (ws: WebSocket) => {
  let playerRoomId: string | null = null;
  let playerId: string | null = null;

  const send = (msg: any) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  };

  ws.on('message', async (data: string) => {
    try {
      const msg = JSON.parse(data);
      
      switch (msg.type) {
        case 'join': {
          const { username, skin, roomId, isPrivate, maxPlayers, gameMode } = msg;
          
          playerRoomId = roomId;
          playerId = Math.random().toString(36).substring(2, 9);
          
          // Pre-populate room if it doesn't exist
          if (!rooms[roomId]) {
            const seed = Math.floor(Math.random() * 10000);
            const rTheme = DEFAULT_THEMES[Math.floor(Math.random() * DEFAULT_THEMES.length)];
            
            rooms[roomId] = {
              id: roomId,
              isPrivate: !!isPrivate,
              maxPlayers: Math.max(1, Math.min(10, maxPlayers || 4)),
              gameMode: gameMode || 'survival',
              status: 'lobby',
              players: {},
              obstacles: generateTrack(seed, rTheme.obstacleType),
              seed,
              duration: 60,
              winnerId: null,
              aiTheme: rTheme,
              commentary: null,
              commentaryLoading: false,
              createdAt: Date.now()
            };

            // Trigger AI Theme generation in background
            try {
              fetchAITheme(msg.aiPromptOverride).then((generatedTheme) => {
                if (rooms[roomId]) {
                  rooms[roomId].aiTheme = generatedTheme;
                  rooms[roomId].obstacles = generateTrack(rooms[roomId].seed, generatedTheme.obstacleType);
                  broadcastToRoom(roomId, { type: 'room_update', roomState: rooms[roomId] });
                }
              });
            } catch (themeErr) {
              console.error("Backgound theme error:", themeErr);
            }
          }
          
          const room = rooms[roomId];
          const playerCount = Object.keys(room.players).length;
          
          if (playerCount >= room.maxPlayers && !room.players[playerId]) {
            send({ type: 'error', message: 'Room is completely full!' });
            return;
          }
          
          if (room.status !== 'lobby' && room.status !== 'countdown') {
            send({ type: 'error', message: 'Match has already started!' });
            return;
          }

          // Generate player setup
          const skinsColors: Record<string, string> = {
            'ninja': '#10e010',
            'cyber': '#ee0ae2',
            'robo': '#00ddff',
            'hacker': '#ffff11',
            'glitch': '#ff5500'
          };
          const color = skinsColors[skin] || '#eeddcc';

          const newPlayer: Player = {
            id: playerId,
            username: username || `Player_${playerId}`,
            skin: skin || 'ninja',
            lane: 0,
            x: 0,
            y: 0,
            z: 0,
            isJumping: false,
            isSliding: false,
            isDead: false,
            deathReason: '',
            score: 0,
            coins: 0,
            activePowerUp: null,
            powerUpTimeLeft: 0,
            color
          };
          
          room.players[playerId] = newPlayer;
          clientsMap.set(playerId, ws);
          
          console.log(`Player ${username} (${playerId}) joined room ${roomId}`);
          
          // Send room update
          broadcastToRoom(roomId, { type: 'room_update', roomState: room });
          send({ type: 'joined', playerId, roomState: room });
          break;
        }

        case 'move': {
          if (!playerRoomId || !playerId) return;
          const room = rooms[playerRoomId];
          if (!room || !room.players[playerId]) return;
          
          // Update player coordinates and values
          const updatedState = msg.playerState || {};
          room.players[playerId] = {
            ...room.players[playerId],
            ...updatedState
          };
          
          // Fast-broadcast positional updates to minimize latency
          broadcastToRoom(playerRoomId, { type: 'room_update', roomState: room }, playerId);
          break;
        }

        case 'collision': {
          if (!playerRoomId || !playerId) return;
          const room = rooms[playerRoomId];
          if (!room || !room.players[playerId]) return;
          
          const { reason, score, coins } = msg;
          const p = room.players[playerId];
          p.isDead = true;
          p.deathReason = reason || 'Crashed into a train';
          p.score = score;
          p.coins = coins;

          console.log(`Player ${p.username} died: ${p.deathReason}`);
          
          // Assess if game over rules apply
          checkGameOver(playerRoomId);
          broadcastToRoom(playerRoomId, { type: 'room_update', roomState: room });
          break;
        }

        case 'collect_coin': {
          if (!playerRoomId || !playerId) return;
          const room = rooms[playerRoomId];
          if (!room) return;
          
          const { obstacleId } = msg;
          const obs = room.obstacles.find(o => o.id === obstacleId);
          if (obs && !obs.collected) {
            obs.collected = true;
            if (room.players[playerId]) {
              // Add coins with factor if multiplier is on
              const multiplier = room.players[playerId].activePowerUp === 'multiplier' ? 2 : 1;
              room.players[playerId].coins += 1;
              room.players[playerId].score += 15 * multiplier;
            }
            broadcastToRoom(playerRoomId, { type: 'room_update', roomState: room });
          }
          break;
        }

        case 'collect_powerup': {
          if (!playerRoomId || !playerId) return;
          const room = rooms[playerRoomId];
          if (!room) return;
          
          const { obstacleId, powerUpType } = msg;
          const obs = room.obstacles.find(o => o.id === obstacleId);
          if (obs && !obs.collected) {
            obs.collected = true;
            if (room.players[playerId]) {
              room.players[playerId].activePowerUp = powerUpType;
              room.players[playerId].powerUpTimeLeft = 10; // 10 seconds of bliss
              room.players[playerId].score += 100;
            }
            broadcastToRoom(playerRoomId, { type: 'room_update', roomState: room });
          }
          break;
        }

        case 'start_game': {
          if (!playerRoomId) return;
          const room = rooms[playerRoomId];
          if (!room) return;
          
          if (room.status === 'lobby') {
            room.status = 'countdown';
            room.duration = 5; // 5 seconds pregame countdown
            room.obstacles.forEach(o => o.collected = false); // reset coin collection
            
            // Reset player states
            Object.keys(room.players).forEach(pId => {
              room.players[pId].isDead = false;
              room.players[pId].deathReason = '';
              room.players[pId].score = 0;
              room.players[pId].coins = 0;
              room.players[pId].lane = 0;
              room.players[pId].x = 0;
              room.players[pId].y = 0;
              room.players[pId].z = 0;
              room.players[pId].activePowerUp = null;
              room.players[pId].powerUpTimeLeft = 0;
            });
            
            console.log(`Starting countdown in room ${playerRoomId}`);
            broadcastToRoom(playerRoomId, { type: 'room_update', roomState: room });
          }
          break;
        }

        case 'retrigger_ai': {
          if (!playerRoomId) return;
          const room = rooms[playerRoomId];
          if (!room) return;
          
          try {
            room.commentaryLoading = true;
            broadcastToRoom(playerRoomId, { type: 'room_update', roomState: room });
            generateGameCommentary(room).then((text) => {
              room.commentary = text;
              room.commentaryLoading = false;
              broadcastToRoom(playerRoomId, { type: 'room_update', roomState: room });
            });
          } catch (e) {
            room.commentaryLoading = false;
          }
          break;
        }
      }
    } catch (e) {
      console.error("Invalid frame payload received:", e);
    }
  });

  ws.on('close', () => {
    if (playerId) {
      clientsMap.delete(playerId);
    }
    
    if (playerRoomId && playerId) {
      const room = rooms[playerRoomId];
      if (room) {
        delete room.players[playerId];
        console.log(`Player ${playerId} disconnected from room ${playerRoomId}`);
        
        const remainingPlayers = Object.keys(room.players).length;
        if (remainingPlayers === 0) {
          // Garbage collect empty room
          delete rooms[playerRoomId];
          console.log(`Room ${playerRoomId} deleted as all players left`);
        } else {
          checkGameOver(playerRoomId);
          broadcastToRoom(playerRoomId, { type: 'room_update', roomState: room });
        }
      }
    }
  });
});

// Helper function to handle timing transitions
function checkGameOver(roomId: string) {
  const room = rooms[roomId];
  if (!room || room.status !== 'playing') return;

  const playerList = Object.values(room.players);
  if (playerList.length === 0) return;

  const activePlayers = playerList.filter(p => !p.isDead);
  
  if (room.gameMode === 'survival') {
    // Survival Mode Ends when all players are dead, or if there were multiple players, in-turn only 1 survives
    const initialPlayersCount = playerList.length;
    
    if (activePlayers.length === 0) {
      endGame(room);
    } else if (initialPlayersCount > 1 && activePlayers.length === 1) {
      // declared winner is the survivor
      room.winnerId = activePlayers[0].id;
      endGame(room);
    }
  } else {
    // Race Mode ends either when timer reaches 0 or all players die prematurely
    if (activePlayers.length === 0) {
      endGame(room);
    }
  }
}

function endGame(room: RoomState) {
  room.status = 'gameover';
  room.duration = 0;
  
  // Decide winner
  const sorted = Object.values(room.players).sort((a, b) => b.score - a.score);
  if (sorted.length > 0) {
    if (room.gameMode === 'race') {
      room.winnerId = sorted[0].id;
    } else if (room.gameMode === 'survival') {
      // If we didn't assign a sole survivor, find the one with the highest score
      if (!room.winnerId) {
        room.winnerId = sorted[0].id;
      }
    }
  }
  
  // Trigger Gemini AI Commentary
  try {
    room.commentaryLoading = true;
    generateGameCommentary(room).then((text) => {
      room.commentary = text;
      room.commentaryLoading = false;
      broadcastToRoom(room.id, { type: 'room_update', roomState: room });
    }).catch(() => {
      room.commentaryLoading = false;
    });
  } catch (err) {
    room.commentaryLoading = false;
  }
}

// Global server loop for room clocks (1 second intervals)
setInterval(() => {
  Object.keys(rooms).forEach((roomId) => {
    const room = rooms[roomId];
    if (room.status === 'countdown') {
      room.duration -= 1;
      if (room.duration <= 0) {
        room.status = 'playing';
        room.duration = room.gameMode === 'race' ? 60 : 300; // 60s for race, or max 5m for survival
      }
      broadcastToRoom(roomId, { type: 'room_update', roomState: room });
    } else if (room.status === 'playing') {
      room.duration -= 1;
      
      // Update powerups timer
      Object.keys(room.players).forEach(pId => {
        const p = room.players[pId];
        if (p.activePowerUp && p.powerUpTimeLeft > 0) {
          p.powerUpTimeLeft -= 1;
          if (p.powerUpTimeLeft <= 0) {
            p.activePowerUp = null;
          }
        }
      });

      if (room.duration <= 0) {
        endGame(room);
      } else {
        // Also safeguard checks
        checkGameOver(roomId);
      }
      broadcastToRoom(roomId, { type: 'room_update', roomState: room });
    }
  });
}, 1000);

// API endpoint to query public rooms
app.get('/api/lobbies', (req, res) => {
  const lobbiesList = Object.values(rooms)
    .filter(r => !r.isPrivate)
    .map(r => ({
      id: r.id,
      playerCount: Object.keys(r.players).length,
      maxPlayers: r.maxPlayers,
      gameMode: r.gameMode,
      isPrivate: r.isPrivate,
      status: r.status
    }));
  res.json({ lobbies: lobbiesList });
});

// Upgrade HTTP Server to WebSockets
server.on('upgrade', (request, socket, head) => {
  const pathname = new URL(request.url || '', `http://${request.headers.host}`).pathname;
  if (pathname === '/ws') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

// Vite Middleware & static assets
async function startApp() {
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in DEVELOPMENT mode with Vite Middleware.");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in PRODUCTION mode.");
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on ingress http://localhost:${PORT}`);
  });
}

startApp().catch((err) => {
  console.error("Critical error startup failed:", err);
});
