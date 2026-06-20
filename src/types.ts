export interface Player {
  id: string;
  username: string;
  skin: string;
  lane: number; // -1 (left), 0 (center), 1 (right)
  x: number; // current visual x-pos
  y: number; // current visual y-pos
  z: number; // current visual distance run
  isJumping: boolean;
  isSliding: boolean;
  isDead: boolean;
  deathReason: string;
  score: number;
  coins: number;
  activePowerUp: 'magnet' | 'multiplier' | 'shield' | 'boots' | null;
  powerUpTimeLeft: number; // in seconds
  color: string;
}

export interface ObstacleData {
  id: string;
  type: 'train' | 'barrier' | 'arch' | 'coin' | 'powerup';
  lane: number; // -1, 0, 1
  z: number; // position along the infinite track
  powerUpType?: 'magnet' | 'multiplier' | 'shield' | 'boots';
  width?: number;
  height?: number;
  color?: string;
  collected?: boolean;
}

export interface AITheme {
  name: string;
  skyColor: string;
  groundColor: string;
  railColor: string;
  obstacleType: 'cyberpunk' | 'classic' | 'jurassic' | 'steampunk' | 'candy';
  description: string;
}

export interface RoomState {
  id: string;
  isPrivate: boolean;
  maxPlayers: number;
  gameMode: 'survival' | 'race';
  status: 'lobby' | 'countdown' | 'playing' | 'gameover';
  players: Record<string, Player>;
  obstacles: ObstacleData[];
  seed: number;
  duration: number; // countdown or race timer
  winnerId: string | null;
  aiTheme: AITheme;
  commentary: string | null;
  commentaryLoading: boolean;
  createdAt: number;
}

export type WebSocketMessage =
  | { type: 'join'; username: string; skin: string; roomId: string; isPrivate: boolean; maxPlayers: number; gameMode: 'survival' | 'race' }
  | { type: 'leave' }
  | { type: 'start_game'; action: 'request' }
  | { type: 'retrigger_ai' }
  | { type: 'ready' }
  | { type: 'move'; playerState: Partial<Player> }
  | { type: 'collision'; reason: string; score: number; coins: number }
  | { type: 'collect_coin'; obstacleId: string }
  | { type: 'collect_powerup'; obstacleId: string; powerUpType: 'magnet' | 'multiplier' | 'shield' | 'boots' }
  | { type: 'room_update'; roomState: RoomState }
  | { type: 'room_list'; rooms: { id: string; playerCount: number; maxPlayers: number; gameMode: string; isPrivate: boolean; status: string }[] }
  | { type: 'error'; message: string };
