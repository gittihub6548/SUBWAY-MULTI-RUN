import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Player, ObstacleData, RoomState } from '../types.js';
import { sfx } from '../utils/audio.js';

interface ThreeGameProps {
  room: RoomState;
  myPlayerId: string;
  onMove: (state: Partial<Player>) => void;
  onCollision: (reason: string, finalScore: number, finalCoins: number) => void;
  onCollectCoin: (obstacleId: string) => void;
  onCollectPowerUp: (obstacleId: string, type: 'magnet' | 'multiplier' | 'shield' | 'boots') => void;
}

export default function ThreeGame({
  room,
  myPlayerId,
  onMove,
  onCollision,
  onCollectCoin,
  onCollectPowerUp,
}: ThreeGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameLoopRef = useRef<number | null>(null);

  const roomRef = useRef(room);
  roomRef.current = room;

  // Reset local state coordinates and variables when a new match is launched (lobby -> countdown transition)
  const prevStatusRef = useRef(room.status);
  useEffect(() => {
    if ((room.status === 'countdown' || room.status === 'playing') && prevStatusRef.current === 'lobby') {
      // New match start - reset all local surfer state
      stateRef.current.zOffset = 0;
      stateRef.current.score = 0;
      stateRef.current.coins = 0;
      stateRef.current.currentLane = 0;
      stateRef.current.visualX = 0;
      stateRef.current.visualY = 0;
      stateRef.current.isJumping = false;
      stateRef.current.isSliding = false;
      stateRef.current.jumpVelocity = 0;
      stateRef.current.isDead = false;
    }
    prevStatusRef.current = room.status;
  }, [room.status]);

  // Core Three.js Refs
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  
  // Game parameters and state tracking
  const stateRef = useRef({
    speed: 45, // default meters per second forward
    zOffset: 0, // current distance run by player
    currentLane: 0, // -1 (left), 0 (center), 1 (right)
    visualX: 0, // smooth lane movement
    visualY: 0, // jump tracking
    jumpVelocity: 0,
    isJumping: false,
    slideTimer: 0,
    isSliding: false,
    invincibleTimer: 0,
    score: 0,
    coins: 0,
    activePowerUp: null as 'magnet' | 'multiplier' | 'shield' | 'boots' | null,
    powerUpTimeLeft: 0,
    isDead: false,
  });

  // Track key obstacle mesh instances to animate, collide and collect
  const obstaclesMeshMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const otherPlayersMeshMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const myPlayerMeshRef = useRef<THREE.Group | null>(null);
  const localObstaclesRef = useRef<ObstacleData[]>([]);

  // Limbs and elements for player animation
  const playerLimbsRef = useRef<{
    leftArm: THREE.Object3D | null;
    rightArm: THREE.Object3D | null;
    leftLeg: THREE.Object3D | null;
    rightLeg: THREE.Object3D | null;
    torso: THREE.Object3D | null;
    board: THREE.Object3D | null;
    engineLeft: THREE.Object3D | null;
    engineRight: THREE.Object3D | null;
  }>({
    leftArm: null,
    rightArm: null,
    leftLeg: null,
    rightLeg: null,
    torso: null,
    board: null,
    engineLeft: null,
    engineRight: null,
  });

  // Guard tracking refs
  const guardMeshRef = useRef<THREE.Group | null>(null);
  const guardLimbsRef = useRef<{
    leftArm: THREE.Object3D | null;
    rightArm: THREE.Object3D | null;
    leftLeg: THREE.Object3D | null;
    rightLeg: THREE.Object3D | null;
    torso: THREE.Object3D | null;
  }>({
    leftArm: null,
    rightArm: null,
    leftLeg: null,
    rightLeg: null,
    torso: null,
  });
  
  // Environment objects to recycle
  const floorGridRef = useRef<THREE.GridHelper | null>(null);
  const environmentGroupRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // 1. Scene Setup
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Ambient background color from theme
    const parsedSky = room.aiTheme.skyColor || '#050510';
    scene.background = new THREE.Color(parsedSky);
    scene.fog = new THREE.FogExp2(parsedSky, 0.007);

    // 2. Camera Setup
    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    cameraRef.current = camera;
    // Position camera behind and slightly above the player
    camera.position.set(0, 6, -10);
    camera.lookAt(0, 2, 15);

    // 3. Renderer Setup
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    rendererRef.current = renderer;
    containerRef.current.appendChild(renderer.domElement);

    // 4. Lights Setup
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(5, 20, 15);
    scene.add(dirLight);

    // Create 3 speed lines representing rails
    const railsGroup = new THREE.Group();
    const laneX = [-4, 0, 4];
    const railColorHex = parseInt((room.aiTheme.railColor || '#00ffcc').replace('#', '0x'));
    const railMat = new THREE.MeshBasicMaterial({ color: railColorHex });

    laneX.forEach((xPos) => {
      const railGeo = new THREE.BoxGeometry(0.15, 0.1, 25000);
      const railMesh = new THREE.Mesh(railGeo, railMat);
      railMesh.position.set(xPos, 0.01, 12500 - 100);
      railsGroup.add(railMesh);
    });
    scene.add(railsGroup);

    // Add a glowing structural grid overlay on the ground
    const gridHelper = new THREE.GridHelper(
      300, 
      60, 
      railColorHex || 0x00ffcc, 
      0x444444
    );
    gridHelper.position.set(0, 0, 100);
    gridHelper.rotation.x = 0;
    scene.add(gridHelper);
    floorGridRef.current = gridHelper;

    // Add thematic sci-fi/ambient items in back to enrich scenery
    const envGroup = new THREE.Group();
    const pylonGeo = new THREE.BoxGeometry(1.5, 40, 1.5);
    const pylonMat = new THREE.MeshBasicMaterial({ color: 0x181822 });
    
    // We can spawn pylons, and top them with rotating, glowing theme meshes!
    for (let i = 0; i < 40; i++) {
      const side = Math.random() > 0.5 ? 1 : -1;
      const xOffset = (12 + Math.random() * 28) * side;
      const zOffset = i * 120;
      
      // Base pillar
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(xOffset, 20, zOffset);
      envGroup.add(pylon);

      // Glowing/moving tip or device based on Theme
      if (room.aiTheme.obstacleType === 'cyberpunk' || room.aiTheme.obstacleType === 'classic') {
        // Holographic floating ring/advertising
        const adColor = i % 2 === 0 ? 0x00ffcc : 0xee0ae2;
        const ringGeo = new THREE.TorusGeometry(3.0, 0.25, 8, 24);
        const ringMat = new THREE.MeshPhongMaterial({ 
          color: adColor, 
          emissive: adColor, 
          emissiveIntensity: 0.8,
          transparent: true,
          opacity: 0.8
        });
        const adRing = new THREE.Mesh(ringGeo, ringMat);
        adRing.position.set(xOffset, 42, zOffset);
        adRing.name = "holo_ad"; // tagged to animate!
        envGroup.add(adRing);
        
      } else if (room.aiTheme.obstacleType === 'steampunk') {
        // Brass clockwork rotating gear
        const gearColor = 0xb5a642; // Brass
        const gearGroup = new THREE.Group();
        gearGroup.position.set(xOffset, 40, zOffset);
        gearGroup.name = "steampunk_gear"; // Tagged to animate!
        
        const coreGeo = new THREE.CylinderGeometry(2.5, 2.5, 0.4, 12);
        coreGeo.rotateX(Math.PI / 2); // align face outward facing camera
        const gearCore = new THREE.Mesh(coreGeo, new THREE.MeshPhongMaterial({ color: gearColor, specular: 0xffffff }));
        gearGroup.add(gearCore);
        
        // Add 8 teeth around rim
        const toothGeo = new THREE.BoxGeometry(0.6, 0.8, 0.5);
        for (let t = 0; t < 8; t++) {
          const angle = (t / 8) * Math.PI * 2;
          const tooth = new THREE.Mesh(toothGeo, new THREE.MeshPhongMaterial({ color: gearColor, specular: 0xffffff }));
          tooth.position.set(Math.cos(angle) * 2.5, Math.sin(angle) * 2.5, 0);
          tooth.rotation.z = angle;
          gearGroup.add(tooth);
        }
        envGroup.add(gearGroup);
        
      } else if (room.aiTheme.obstacleType === 'jurassic') {
        // Pterodactyl flying silhouette hovering above
        const pterodactyl = new THREE.Group();
        pterodactyl.position.set(xOffset, 32 + Math.random() * 10, zOffset);
        pterodactyl.name = "pterodactyl"; // Tagged to animate!
        
        // Body plane
        const dinoBody = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 1.8), new THREE.MeshPhongMaterial({ color: 0x221a0f }));
        pterodactyl.add(dinoBody);
        
        // Left Wing Group
        const leftWingGroup = new THREE.Group();
        leftWingGroup.position.set(-0.15, 0, 0);
        leftWingGroup.name = "left_wing";
        const lWingMesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.6), new THREE.MeshPhongMaterial({ color: 0x2d2417 }));
        lWingMesh.position.set(-0.8, 0, 0);
        leftWingGroup.add(lWingMesh);
        pterodactyl.add(leftWingGroup);
        
        // Right Wing Group
        const rightWingGroup = new THREE.Group();
        rightWingGroup.position.set(0.15, 0, 0);
        rightWingGroup.name = "right_wing";
        const rWingMesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.6), new THREE.MeshPhongMaterial({ color: 0x2d2417 }));
        rWingMesh.position.set(0.8, 0, 0);
        rightWingGroup.add(rWingMesh);
        pterodactyl.add(rightWingGroup);
        
        envGroup.add(pterodactyl);
        
      } else if (room.aiTheme.obstacleType === 'candy') {
        // Red and White Peppermint dynamic pinwheel
        const pinwheelGroup = new THREE.Group();
        pinwheelGroup.position.set(xOffset, 41, zOffset);
        pinwheelGroup.name = "candy_pinwheel"; // Tagged to animate!
        
        const cylGeo = new THREE.CylinderGeometry(2.2, 2.2, 0.3, 16);
        cylGeo.rotateX(Math.PI / 2);
        
        const core = new THREE.Mesh(cylGeo, new THREE.MeshPhongMaterial({ color: 0xffffff }));
        pinwheelGroup.add(core);
        
        // 4 red swirl stripes
        const stripeGeo = new THREE.BoxGeometry(0.8, 2.3, 0.32);
        for (let s = 0; s < 4; s++) {
          const swirl = new THREE.Mesh(stripeGeo, new THREE.MeshPhongMaterial({ color: 0xff1144 }));
          swirl.rotation.z = (s / 4) * Math.PI * 2;
          pinwheelGroup.add(swirl);
        }
        envGroup.add(pinwheelGroup);
        
      } else {
        // Default classic glowing neon beacon
        const tipGeo = new THREE.SphereGeometry(1.2, 8, 8);
        const tipMat = new THREE.MeshBasicMaterial({ color: 0x00ffcc });
        const tip = new THREE.Mesh(tipGeo, tipMat);
        tip.position.set(xOffset, 41, zOffset);
        envGroup.add(tip);
      }
    }
    
    // Add general high sky hover-cabs flying in sky
    for (let c = 0; c < 8; c++) {
      const cab = new THREE.Group();
      cab.name = "sky_cab";
      cab.position.set(
        -80 + Math.random() * 160,
        38 + Math.random() * 15,
        Math.random() * 4000
      );
      
      const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 4), new THREE.MeshPhongMaterial({ color: 0x090919, specular: 0xffffff }));
      cab.add(cabBody);
      
      // Headlights / taillights
      const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 6), new THREE.MeshBasicMaterial({ color: 0x00ffff }));
      h1.position.set(-0.6, 0, 2);
      const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 6), new THREE.MeshBasicMaterial({ color: 0x00ffff }));
      h2.position.set(0.6, 0, 2);
      cab.add(h1);
      cab.add(h2);
      
      const r1 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff0055 }));
      r1.position.set(-0.6, 0, -2);
      const r2 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff0055 }));
      r2.position.set(0.6, 0, -2);
      cab.add(r1);
      cab.add(r2);
      
      envGroup.add(cab);
    }
    
    scene.add(envGroup);
    environmentGroupRef.current = envGroup;

    // 5. Create my player avatar (LOW-POLY ARTICULATED HOVERBOARD DESIGN)
    const myPlayerGroup = new THREE.Group();
    
    // Board
    const boardGeo = new THREE.BoxGeometry(1.1, 0.12, 2.2);
    const boardMat = new THREE.MeshPhongMaterial({ 
      color: 0x222222, 
      emissive: railColorHex, 
      emissiveIntensity: 0.6 
    });
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(0, 0.22, 0);
    myPlayerGroup.add(board);
    playerLimbsRef.current.board = board;

    // Glowing engines under board
    const engineGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.5, 8);
    engineGeo.rotateX(Math.PI / 2);
    const engineMat = new THREE.MeshBasicMaterial({ color: 0x00ffff }); // cyan thrusters
    const e1 = new THREE.Mesh(engineGeo, engineMat);
    e1.position.set(-0.35, 0.08, -0.5);
    const e2 = new THREE.Mesh(engineGeo, engineMat);
    e2.position.set(0.35, 0.08, -0.5);
    myPlayerGroup.add(e1);
    myPlayerGroup.add(e2);
    playerLimbsRef.current.engineLeft = e1;
    playerLimbsRef.current.engineRight = e2;

    // Materials
    const suitColor = parseInt((room.players[myPlayerId]?.color || '#ee0ae2').replace('#', '0x'));
    const bodyMat = new THREE.MeshPhongMaterial({ color: suitColor, specular: 0x999999, shininess: 30 });
    const headMat = new THREE.MeshPhongMaterial({ color: 0xffe2cc }); // Skin tone

    // Torso
    const torsoGeo = new THREE.CylinderGeometry(0.22, 0.28, 1.0, 8);
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.set(0, 1.05, 0);
    myPlayerGroup.add(torso);
    playerLimbsRef.current.torso = torso;

    // Head
    const headGeo = new THREE.SphereGeometry(0.32, 12, 12);
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, 1.75, 0);
    myPlayerGroup.add(head);

    // Visor
    const visorGeo = new THREE.BoxGeometry(0.5, 0.12, 0.3);
    const visorMat = new THREE.MeshBasicMaterial({ color: 0x00ffff }); // Glowing cyan visor
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 1.80, 0.2);
    myPlayerGroup.add(visor);

    // Left Arm
    const leftArmGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.6, 6);
    leftArmGeo.translate(0, -0.3, 0); // pivot at shoulder
    const leftArm = new THREE.Mesh(leftArmGeo, bodyMat);
    leftArm.position.set(-0.45, 1.35, 0);
    myPlayerGroup.add(leftArm);
    playerLimbsRef.current.leftArm = leftArm;

    // Right Arm
    const rightArmGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.6, 6);
    rightArmGeo.translate(0, -0.3, 0); // pivot at shoulder
    const rightArm = new THREE.Mesh(rightArmGeo, bodyMat);
    rightArm.position.set(0.45, 1.35, 0);
    myPlayerGroup.add(rightArm);
    playerLimbsRef.current.rightArm = rightArm;

    // Left Leg
    const leftLegGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6);
    leftLegGeo.translate(0, -0.25, 0); // pivot at hip
    const leftLeg = new THREE.Mesh(leftLegGeo, bodyMat);
    leftLeg.position.set(-0.16, 0.55, 0);
    myPlayerGroup.add(leftLeg);
    playerLimbsRef.current.leftLeg = leftLeg;

    // Right Leg
    const rightLegGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6);
    rightLegGeo.translate(0, -0.25, 0); // pivot at hip
    const rightLeg = new THREE.Mesh(rightLegGeo, bodyMat);
    rightLeg.position.set(0.16, 0.55, 0);
    myPlayerGroup.add(rightLeg);
    playerLimbsRef.current.rightLeg = rightLeg;

    scene.add(myPlayerGroup);
    myPlayerMeshRef.current = myPlayerGroup;

    // 5.5 Create COP GUARD / INSPECTOR avatar chasing behind
    const guardGroup = new THREE.Group();
    
    // Torso (Navy Blue Jacket)
    const guardTorsoGeo = new THREE.CylinderGeometry(0.35, 0.42, 1.1, 8);
    const guardTorsoMat = new THREE.MeshPhongMaterial({ color: 0x1a2e5a, specular: 0x666666 }); // Navy cop suit
    const guardTorsoDetail = new THREE.Mesh(guardTorsoGeo, guardTorsoMat);
    guardTorsoDetail.position.set(0, 1.0, 0);
    guardGroup.add(guardTorsoDetail);
    guardLimbsRef.current.torso = guardTorsoDetail;

    // Head (Flesh tone)
    const guardHeadGeo = new THREE.SphereGeometry(0.32, 10, 10);
    const guardHeadMat = new THREE.MeshPhongMaterial({ color: 0xffd1a4 });
    const guardHead = new THREE.Mesh(guardHeadGeo, guardHeadMat);
    guardHead.position.set(0, 1.70, 0);
    guardGroup.add(guardHead);

    // Cop Hat (Navy Cap + Black Visor + Gold Badge)
    const guardHatGroup = new THREE.Group();
    const capGeo = new THREE.CylinderGeometry(0.36, 0.33, 0.14, 8);
    const capMat = new THREE.MeshPhongMaterial({ color: 0x121e3a });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(0, 1.95, 0);
    guardHatGroup.add(cap);

    const copVisorGeo = new THREE.BoxGeometry(0.38, 0.04, 0.2);
    const copVisorMat = new THREE.MeshPhongMaterial({ color: 0x111111 });
    const copVisor = new THREE.Mesh(copVisorGeo, copVisorMat);
    copVisor.position.set(0, 1.9, 0.2);
    guardHatGroup.add(copVisor);

    const badgeGeo = new THREE.BoxGeometry(0.08, 0.08, 0.04);
    const badgeMat = new THREE.MeshPhongMaterial({ color: 0xffd700 }); // Gold badge
    const badge = new THREE.Mesh(badgeGeo, badgeMat);
    badge.position.set(0, 1.97, 0.33);
    guardHatGroup.add(badge);

    guardGroup.add(guardHatGroup);

    // Guard Arms
    const guardLArmGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.65, 6);
    guardLArmGeo.translate(0, -0.325, 0); // pivot
    const guardLArm = new THREE.Mesh(guardLArmGeo, guardTorsoMat);
    guardLArm.position.set(-0.52, 1.4, 0);
    guardGroup.add(guardLArm);
    guardLimbsRef.current.leftArm = guardLArm;

    const guardRArmGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.65, 6);
    guardRArmGeo.translate(0, -0.325, 0); // pivot
    const guardRArm = new THREE.Mesh(guardRArmGeo, guardTorsoMat);
    guardRArm.position.set(0.52, 1.4, 0);
    guardGroup.add(guardRArm);
    guardLimbsRef.current.rightArm = guardRArm;

    // Guard Legs (Black Trousers)
    const guardLegsMat = new THREE.MeshPhongMaterial({ color: 0x151515 });
    const guardLLegGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.55, 6);
    guardLLegGeo.translate(0, -0.275, 0); // pivot
    const guardLLeg = new THREE.Mesh(guardLLegGeo, guardLegsMat);
    guardLLeg.position.set(-0.18, 0.55, 0);
    guardGroup.add(guardLLeg);
    guardLimbsRef.current.leftLeg = guardLLeg;

    const guardRLegGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.55, 6);
    guardRLegGeo.translate(0, -0.275, 0); // pivot
    const guardRLeg = new THREE.Mesh(guardRLegGeo, guardLegsMat);
    guardRLeg.position.set(0.18, 0.55, 0);
    guardGroup.add(guardRLeg);
    guardLimbsRef.current.rightLeg = guardRLeg;

    // Position initial guard behind player
    guardGroup.position.set(0, 0, -6);
    scene.add(guardGroup);
    guardMeshRef.current = guardGroup;

    // Reset player states in ref
    const myData = room.players[myPlayerId];
    if (myData) {
      stateRef.current.score = myData.score;
      stateRef.current.coins = myData.coins;
      stateRef.current.isDead = myData.isDead;
      stateRef.current.activePowerUp = myData.activePowerUp;
      stateRef.current.powerUpTimeLeft = myData.powerUpTimeLeft;
    }

    // 6. Draw Obstacles inside 3D
    renderObstacles(scene, room.obstacles, room.aiTheme.obstacleType);

    // 7. Handle Window Resize
    const resizeObserver = new ResizeObserver(() => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      rendererRef.current.setSize(w, h);
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
    });
    resizeObserver.observe(containerRef.current);

    // 8. Event Listeners for controls
    const handleKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current.isDead || roomRef.current.status !== 'playing') return;

      if (e.key === 'ArrowLeft') {
        // Move lane left
        if (stateRef.current.currentLane > -1) {
          stateRef.current.currentLane--;
          sfx.playSlide();
        }
      } else if (e.key === 'ArrowRight') {
        // Move lane right
        if (stateRef.current.currentLane < 1) {
          stateRef.current.currentLane++;
          sfx.playSlide();
        }
      } else if (e.key === 'ArrowUp' || e.key === ' ') {
        // Jump
        if (!stateRef.current.isJumping) {
          e.preventDefault();
          stateRef.current.isJumping = true;
          // Apply extra leap velocity if boots powerup is active!
          const jumpPower = stateRef.current.activePowerUp === 'boots' ? 22 : 14;
          stateRef.current.jumpVelocity = jumpPower;
          sfx.playJump();
        }
      } else if (e.key === 'ArrowDown') {
        // Slide
        if (!stateRef.current.isSliding) {
          e.preventDefault();
          stateRef.current.isSliding = true;
          stateRef.current.slideTimer = 18; // animation length in frames
          sfx.playSlide();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    // Simple touch swipe listener
    let touchStartX = 0;
    let touchStartY = 0;
    const handleTouchStart = (e: TouchEvent) => {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    };
    const handleTouchEnd = (e: TouchEvent) => {
      if (stateRef.current.isDead || roomRef.current.status !== 'playing') return;
      
      const diffX = e.changedTouches[0].clientX - touchStartX;
      const diffY = e.changedTouches[0].clientY - touchStartY;
      
      if (Math.abs(diffX) > Math.abs(diffY)) {
        // horizontal swipe
        if (Math.abs(diffX) > 40) {
          if (diffX > 0 && stateRef.current.currentLane < 1) {
            stateRef.current.currentLane++;
            sfx.playSlide();
          } else if (diffX < 0 && stateRef.current.currentLane > -1) {
            stateRef.current.currentLane--;
            sfx.playSlide();
          }
        }
      } else {
        // vertical swipe
        if (Math.abs(diffY) > 40) {
          if (diffY < 0 && !stateRef.current.isJumping) {
            stateRef.current.isJumping = true;
            const jumpPower = stateRef.current.activePowerUp === 'boots' ? 22 : 14;
            stateRef.current.jumpVelocity = jumpPower;
            sfx.playJump();
          } else if (diffY > 0 && !stateRef.current.isSliding) {
            stateRef.current.isSliding = true;
            stateRef.current.slideTimer = 18;
            sfx.playSlide();
          }
        }
      }
    };

    window.addEventListener('touchstart', handleTouchStart);
    window.addEventListener('touchend', handleTouchEnd);

    // 9. Start Core Animation Frame Game Loop
    gameLoopRef.current = requestAnimationFrame(animate);

    // Cleanups on unmount
    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
      
      // Memory cleanup
      obstaclesMeshMapRef.current.forEach((obj) => scene.remove(obj));
      otherPlayersMeshMapRef.current.forEach((obj) => scene.remove(obj));
      if (rendererRef.current && containerRef.current) {
        try {
          containerRef.current.removeChild(rendererRef.current.domElement);
        } catch (_) {}
      }
    };
  }, [room.id]);

  // Synchronize remote players whenever the server state updates
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    // Fetch and remove stale player meshes
    otherPlayersMeshMapRef.current.forEach((mesh, pId) => {
      if (!room.players[pId] || pId === myPlayerId) {
        scene.remove(mesh);
        otherPlayersMeshMapRef.current.delete(pId);
      }
    });

    // Spawn or update remote player meshes
    Object.keys(room.players).forEach((pId) => {
      if (pId === myPlayerId) return;
      const remotePlayer = room.players[pId];
      if (!remotePlayer || remotePlayer.isDead) {
        // Remove dead players physically from rendering
        const mesh = otherPlayersMeshMapRef.current.get(pId);
        if (mesh) {
          scene.remove(mesh);
          otherPlayersMeshMapRef.current.delete(pId);
        }
        return;
      }

      let group = otherPlayersMeshMapRef.current.get(pId) as THREE.Group;
      if (!group) {
        // Instantiate holographic capsule representer
        group = new THREE.Group();
        const cylinderGeo = new THREE.CylinderGeometry(0.35, 0.35, 1.8, 6);
        const playerColor = parseInt((remotePlayer.color || '#eeddcc').replace('#', '0x'));
        const shellMat = new THREE.MeshPhongMaterial({ 
          color: playerColor, 
          transparent: true, 
          opacity: 0.65,
          emissive: playerColor,
          emissiveIntensity: 0.3
        });
        const mesh = new THREE.Mesh(cylinderGeo, shellMat);
        mesh.position.set(0, 0.9, 0);
        group.add(mesh);

        // Add small name tag locator
        const tagGeo = new THREE.BoxGeometry(0.6, 0.1, 0.1);
        const tagMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const tag = new THREE.Mesh(tagGeo, tagMat);
        tag.position.set(0, 2.1, 0);
        group.add(tag);

        scene.add(group);
        otherPlayersMeshMapRef.current.set(pId, group);
      }

      // Smooth position lerp for remote players
      group.position.set(remotePlayer.x, remotePlayer.y, remotePlayer.z);
    });

    // Synchronize current local client settings with host update
    const currLoc = room.players[myPlayerId];
    if (currLoc) {
      stateRef.current.activePowerUp = currLoc.activePowerUp;
      stateRef.current.powerUpTimeLeft = currLoc.powerUpTimeLeft;
      
      if (currLoc.isDead && !stateRef.current.isDead) {
        stateRef.current.isDead = true;
        sfx.playCrash();
      }
    }

    // Reconcile collected status of local obstacles
    if (localObstaclesRef.current.length > 0) {
      localObstaclesRef.current.forEach((localObs) => {
        const serverObs = room.obstacles.find(o => o.id === localObs.id);
        if (serverObs) {
          localObs.collected = serverObs.collected;
        }
      });
    }
  }, [room.players]);

  // Synchronize 3D meshes when the server constructs a customized theme track lists
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    renderObstacles(scene, room.obstacles, room.aiTheme.obstacleType);
  }, [room.obstacles, room.aiTheme.obstacleType]);

  // Handle building procedural geometries of active obstacles
  const renderObstacles = (scene: THREE.Scene, list: ObstacleData[], typeStr: string) => {
    // Clear old
    obstaclesMeshMapRef.current.forEach((obj) => scene.remove(obj));
    obstaclesMeshMapRef.current.clear();

    // Copy to client-side local mutable list
    localObstaclesRef.current = JSON.parse(JSON.stringify(list));

    const laneX = [-4, 0, 4];
    
    localObstaclesRef.current.forEach((obs) => {
      let mainObj: THREE.Object3D;
      
      if (obs.type === 'train') {
        const trainGroup = new THREE.Group();
        const themeColorHex = parseInt((obs.color || '#2255ff').replace('#', '0x'));
        
        // Train Body Box
        const bodyGeo = new THREE.BoxGeometry(obs.width || 1.2, obs.height || 3.5, 20);
        const bodyMat = new THREE.MeshPhongMaterial({ color: themeColorHex, specular: 0xffffff });
        const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
        bodyMesh.position.set(0, (obs.height || 3.5) / 2, 0);
        trainGroup.add(bodyMesh);

        // Slope windshield (Ramp to jump upon!)
        const windshieldGeo = new THREE.BoxGeometry(obs.width || 1.2, 0.1, 8);
        const windshieldMat = new THREE.MeshPhongMaterial({ color: 0xdddddd });
        const windshield = new THREE.Mesh(windshieldGeo, windshieldMat);
        windshield.rotation.x = -Math.PI / 8; // Sloped down
        windshield.position.set(0, 1.0, -11.5);
        trainGroup.add(windshield);

        // Glowing windows
        const windowGeo = new THREE.BoxGeometry(1.22, 0.3, 0.6);
        const windowMat = new THREE.MeshBasicMaterial({ color: 0xffff33 });
        for (let i = -8; i <= 8; i += 4) {
          const wLeft = new THREE.Mesh(windowGeo, windowMat);
          wLeft.position.set(-0.02, 2.0, i);
          const wRight = new THREE.Mesh(windowGeo, windowMat);
          wRight.position.set(0.02, 2.0, i);
          trainGroup.add(wLeft);
          trainGroup.add(wRight);
        }

        trainGroup.position.set(laneX[obs.lane + 1], 0, obs.z);
        mainObj = trainGroup;
        
      } else if (obs.type === 'barrier') {
        // Red blockade hurdle
        const barrierColor = parseInt((obs.color || '#ff3300').replace('#', '0x'));
        
        const bGroup = new THREE.Group();
        const feetGeo = new THREE.BoxGeometry(0.15, 0.8, 0.15);
        const feetMat = new THREE.MeshPhongMaterial({ color: 0x333333 });
        
        const f1 = new THREE.Mesh(feetGeo, feetMat);
        f1.position.set(-0.55, 0.4, 0);
        const f2 = new THREE.Mesh(feetGeo, feetMat);
        f2.position.set(0.55, 0.4, 0);
        bGroup.add(f1);
        bGroup.add(f2);

        const barGeo = new THREE.BoxGeometry(obs.width || 1.2, 0.4, 0.3);
        const barMat = new THREE.MeshPhongMaterial({ color: barrierColor, emissive: barrierColor, emissiveIntensity: 0.2 });
        const bar = new THREE.Mesh(barGeo, barMat);
        bar.position.set(0, obs.height || 1.2, 0);
        bGroup.add(bar);

        bGroup.position.set(laneX[obs.lane + 1], 0, obs.z);
        mainObj = bGroup;

      } else if (obs.type === 'arch') {
        // Tall construction arch
        const archGroup = new THREE.Group();
        const archColor = 0xe0c000;
        
        const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.2, 0.15), new THREE.MeshPhongMaterial({ color: 0x333333 }));
        p1.position.set(-0.6, 1.6, 0);
        const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.2, 0.15), new THREE.MeshPhongMaterial({ color: 0x333333 }));
        p2.position.set(0.6, 1.6, 0);
        archGroup.add(p1);
        archGroup.add(p2);

        const bannerGeo = new THREE.BoxGeometry(obs.width || 1.3, 0.6, 0.2);
        const bannerMat = new THREE.MeshPhongMaterial({ color: archColor });
        const banner = new THREE.Mesh(bannerGeo, bannerMat);
        banner.position.set(0, 2.9, 0);
        archGroup.add(banner);

        // Add caution black stripes
        const stripeGeo = new THREE.BoxGeometry(0.15, 0.61, 0.22);
        const stripeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
        [-0.4, 0, 0.4].forEach((sX) => {
          const st = new THREE.Mesh(stripeGeo, stripeMat);
          st.position.set(sX, 2.9, 0);
          archGroup.add(st);
        });

        archGroup.position.set(laneX[obs.lane + 1], 0, obs.z);
        mainObj = archGroup;

      } else if (obs.type === 'coin') {
        const coinMat = new THREE.MeshStandardMaterial({ 
          color: 0xffd700, 
          metalness: 0.9, 
          roughness: 0.1,
          emissive: 0xffa500,
          emissiveIntensity: 0.2
        });
        const coinGeo = new THREE.TorusGeometry(0.3, 0.08, 6, 16);
        const mesh = new THREE.Mesh(coinGeo, coinMat);
        mesh.position.set(laneX[obs.lane + 1], obs.height || 0.6, obs.z);
        mainObj = mesh;

      } else {
        // Powerups floating crystal octahedrons (Magnet / Multiplier / Shield / Boots)
        const gemColors = {
          'magnet': 0x00ff88, // Green
          'multiplier': 0xff00ff, // Purple
          'shield': 0x00dfff, // Light Blue
          'boots': 0xffff00 // Neon Yellow
        };
        const resolvedColor = gemColors[obs.powerUpType || 'magnet'] || 0x00ffff;
        const gemGeo = new THREE.OctahedronGeometry(0.4, 0);
        const gemMat = new THREE.MeshPhongMaterial({ 
          color: resolvedColor, 
          specular: 0xffffff, 
          emissive: resolvedColor, 
          emissiveIntensity: 0.6 
        });
        const crystal = new THREE.Mesh(gemGeo, gemMat);
        
        // Outer glowing ring
        const ringGeo = new THREE.RingGeometry(0.6, 0.7, 8);
        ringGeo.rotateX(Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({ color: resolvedColor, side: THREE.DoubleSide, transparent: true, opacity: 0.5 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        
        const groupPU = new THREE.Group();
        groupPU.add(crystal);
        groupPU.add(ring);
        groupPU.position.set(laneX[obs.lane + 1], obs.height || 1.0, obs.z);
        mainObj = groupPU;
      }

      scene.add(mainObj);
      obstaclesMeshMapRef.current.set(obs.id, mainObj);
    });
  };

  // MAIN RUNNING GAME FRAME UPDATER Loop
  const animate = () => {
    // Continuous loop scheduling
    gameLoopRef.current = requestAnimationFrame(animate);

    // Safeguards for canvas mounts
    if (!sceneRef.current || !rendererRef.current || !cameraRef.current) return;

    const keyState = stateRef.current;

    // Track deltaTime per frame
    if (!(animate as any).lastTime) {
      (animate as any).lastTime = performance.now();
    }
    const now = performance.now();
    const deltaTime = Math.min(0.08, (now - (animate as any).lastTime) / 1000); // safety clamp
    (animate as any).lastTime = now;
    const time = now * 0.001; // absolute time in seconds
    
    const isPlaying = roomRef.current.status === 'playing' && !keyState.isDead;
    const matchSeconds = 60 - roomRef.current.duration;
    const adaptiveSpeed = keyState.speed + (isPlaying ? Math.min(25, matchSeconds * 0.3) : 0);

    if (isPlaying) {
      // 1. Accumulate forward momentum speed (slightly scales up over time to maximize challenge!)
      const deltaZ = adaptiveSpeed * deltaTime; // framerate independent
      keyState.zOffset += deltaZ;
      
      // Update local player state
      keyState.score += Math.floor(deltaZ * 0.4); 

      // 3. Jump Physics Simulation
      if (keyState.isJumping) {
        keyState.visualY += keyState.jumpVelocity * deltaTime * 60;
        keyState.jumpVelocity -= 1.1 * deltaTime * 60; // gravity pull down
        if (keyState.visualY <= 0) {
          keyState.visualY = 0;
          keyState.isJumping = false;
          keyState.jumpVelocity = 0;
        }
      }

      // 4. Slide Timer Simulation
      if (keyState.isSliding) {
        keyState.slideTimer--;
        if (keyState.slideTimer <= 0) {
          keyState.isSliding = false;
        }
      }
    }

    // 2. Handle visual lateral smoother lane transition (Lane target range: Left -4, Middle 0, Right 4)
    const targetX = keyState.currentLane * 4;
    keyState.visualX += (targetX - keyState.visualX) * 0.16; // Lerping lane transitions

    // 5. Update local details inside visual Mesh & Animate Limbs!
    if (myPlayerMeshRef.current) {
      myPlayerMeshRef.current.position.set(keyState.visualX, keyState.visualY, keyState.zOffset);
      
      // Board tilt scaling based on slides/jumps and side leaning
      const leans = (targetX - keyState.visualX) * -0.06;
      myPlayerMeshRef.current.rotation.z = THREE.MathUtils.lerp(myPlayerMeshRef.current.rotation.z, leans, 0.2);

      if (keyState.isSliding && isPlaying) {
        myPlayerMeshRef.current.scale.set(1, 0.4, 1.1); // flatten
      } else {
        myPlayerMeshRef.current.scale.set(1, 1, 1);
      }

      // LIMB ANIMATIONS
      const limbs = playerLimbsRef.current;
      if (limbs.leftArm && limbs.rightArm && limbs.leftLeg && limbs.rightLeg && limbs.torso && limbs.board) {
        // Hoverboard levitation oscillation
        limbs.board.position.y = 0.22 + Math.sin(time * 6) * 0.03;

        // Pulse plasma thrusters
        if (limbs.engineLeft && limbs.engineRight) {
          const pulse = 1.0 + Math.sin(time * 25) * 0.2;
          limbs.engineLeft.scale.set(1, pulse, 1);
          limbs.engineRight.scale.set(1, 1.0 + Math.cos(time * 25) * 0.2, 1);
        }

        if (keyState.isDead) {
          // Tumble layout falling back off board
          limbs.torso.rotation.x = -Math.PI / 3;
          limbs.leftArm.rotation.x = Math.PI / 4;
          limbs.rightArm.rotation.x = Math.PI / 4;
          limbs.leftLeg.rotation.x = -Math.PI / 6;
          limbs.rightLeg.rotation.x = -Math.PI / 6;
        } else if (keyState.isJumping && isPlaying) {
          // Straight limbs flying jump
          limbs.torso.rotation.x = -Math.PI / 12;
          limbs.leftArm.rotation.x = -Math.PI / 1.1;
          limbs.rightArm.rotation.x = -Math.PI / 1.1;
          limbs.leftLeg.rotation.x = 0;
          limbs.rightLeg.rotation.x = 0;
        } else if (keyState.isSliding && isPlaying) {
          // Tuck tight ducking clearance
          limbs.torso.rotation.x = Math.PI / 4;
          limbs.leftArm.rotation.x = Math.PI / 3;
          limbs.rightArm.rotation.x = Math.PI / 3;
          limbs.leftLeg.rotation.x = -Math.PI / 4;
          limbs.rightLeg.rotation.x = -Math.PI / 4;
        } else if (isPlaying) {
          // HIGH ENERGY RUN/SURF BALANCE CYCLE (BODY KEEPS ON MOVING!)
          // Alternated high-speed body lunges and limb cycling
          const runFreq = adaptiveSpeed * 0.55; 
          limbs.torso.rotation.x = 0.2 + Math.sin(time * runFreq) * 0.08; // heavy forward-lean bobbing
          limbs.torso.position.y = 1.05 + Math.abs(Math.sin(time * runFreq * 2)) * 0.1; // hip bob up/down
          
          limbs.leftLeg.rotation.x = Math.sin(time * runFreq) * 0.6;
          limbs.rightLeg.rotation.x = -Math.sin(time * runFreq) * 0.6;
          
          limbs.leftArm.rotation.x = -Math.sin(time * runFreq) * 0.7;
          limbs.rightArm.rotation.x = Math.sin(time * runFreq) * 0.7;
          limbs.leftArm.rotation.z = -0.3 + Math.cos(time * 3) * 0.05;
          limbs.rightArm.rotation.z = 0.3 - Math.cos(time * 3) * 0.05;
        } else {
          // LOBBY/COUNTDOWN IDLE BREATHING SENSATIONAL MOVEMENT
          // Character is alive, breathing, hands on waist balancing gently!
          const idleFreq = 3.2;
          limbs.torso.rotation.x = 0.05 + Math.sin(time * idleFreq) * 0.03;
          limbs.torso.position.y = 1.05 + Math.sin(time * idleFreq) * 0.02; // soft breathing bob
          
          limbs.leftArm.rotation.z = -0.45 + Math.sin(time * idleFreq) * 0.03;
          limbs.rightArm.rotation.z = 0.45 - Math.sin(time * idleFreq) * 0.03;
          limbs.leftArm.rotation.x = 0.1 + Math.sin(time * idleFreq * 0.5) * 0.05;
          limbs.rightArm.rotation.x = 0.1 - Math.sin(time * idleFreq * 0.5) * 0.05;
          
          limbs.leftLeg.rotation.x = 0.04;
          limbs.rightLeg.rotation.x = -0.04;
        }
      }
    }

    // Update Cop Guard position & sprint limbs
    if (guardMeshRef.current) {
      const guardMesh = guardMeshRef.current;
      const gLimbs = guardLimbsRef.current;

      // Smoothly follow player active lane
      guardMesh.position.x = THREE.MathUtils.lerp(guardMesh.position.x, keyState.visualX, 0.12);
      
      // Track behind player, catching up on death!
      const targetBehindDist = keyState.isDead ? 1.5 : (keyState.activePowerUp === 'boots' ? 11.5 : 7.8);
      guardMesh.position.z = THREE.MathUtils.lerp(guardMesh.position.z, keyState.zOffset - targetBehindDist, 0.12);

      // Hover height tracks player y position
      const targetG_Y = THREE.MathUtils.lerp(guardMesh.position.y, keyState.visualY, 0.12);
      
      if (keyState.isDead) {
        // Grab caught surfer animation
        guardMesh.position.y = targetG_Y;
        if (gLimbs.leftArm && gLimbs.rightArm && gLimbs.leftLeg && gLimbs.rightLeg && gLimbs.torso) {
          gLimbs.torso.rotation.x = 0;
          gLimbs.leftArm.rotation.x = 0;
          gLimbs.rightArm.rotation.x = -Math.PI / 2.2; // Point grab hand
          gLimbs.leftLeg.rotation.x = 0;
          gLimbs.rightLeg.rotation.x = 0;
        }
      } else if (isPlaying) {
        // Heavy running stride bobbing!
        const sprintSpeed = 16.0;
        const runBob = Math.abs(Math.sin(time * sprintSpeed)) * 0.12;
        guardMesh.position.y = targetG_Y + runBob;

        // Swing limb cylinders
        if (gLimbs.leftArm && gLimbs.rightArm && gLimbs.leftLeg && gLimbs.rightLeg && gLimbs.torso) {
          const swingValue = Math.sin(time * sprintSpeed);
          gLimbs.torso.rotation.x = 0.15; // lean cop chest forward
          gLimbs.leftArm.rotation.x = swingValue * 1.0;
          gLimbs.rightArm.rotation.x = -swingValue * 1.0;
          gLimbs.leftLeg.rotation.x = -swingValue * 0.8;
          gLimbs.rightLeg.rotation.x = swingValue * 0.8;
        }
      } else {
        // Stand behind inspecting
        guardMesh.position.y = targetG_Y;
        if (gLimbs.leftArm && gLimbs.rightArm && gLimbs.leftLeg && gLimbs.rightLeg && gLimbs.torso) {
          gLimbs.torso.rotation.x = 0;
          gLimbs.leftArm.rotation.x = 0.2;
          gLimbs.rightArm.rotation.x = 0.2;
          gLimbs.leftLeg.rotation.x = 0;
          gLimbs.rightLeg.rotation.x = 0;
        }
      }
    }

    // 6. Camera Follow logic (pulled further back and slightly higher for beautiful overview)
    cameraRef.current.position.set(
      THREE.MathUtils.lerp(cameraRef.current.position.x, keyState.visualX, 0.07),
      keyState.visualY + 5.8,
      keyState.zOffset - 14.5
    );
    cameraRef.current.lookAt(keyState.visualX * 0.7, 1.8, keyState.zOffset + 18);

    // PERFECT ENDLESS SCROLLING GRID EFFECT (creates smooth Z-movement illusion)
    if (floorGridRef.current) {
      floorGridRef.current.position.z = keyState.zOffset - (keyState.zOffset % 5);
    }

    if (isPlaying) {
      // 7. Perform collision checks and coins gathering
      checkCollisions(adaptiveSpeed);

      // 8. Periodically report updated status coordinates to parent Web Socket trigger
      onMove({
        x: keyState.visualX,
        y: keyState.visualY,
        z: keyState.zOffset,
        lane: keyState.currentLane,
        isJumping: keyState.isJumping,
        isSliding: keyState.isSliding,
        score: keyState.score,
        coins: keyState.coins,
      });

      // Update live HUD elements on DOM directly for smooth rendering
      const coinsEl = document.getElementById("player-hud-coins");
      const scoreEl = document.getElementById("player-hud-score");
      const distEl = document.getElementById("player-hud-dist");
      if (coinsEl) coinsEl.textContent = keyState.coins.toString();
      if (scoreEl) scoreEl.textContent = keyState.score.toString();
      if (distEl) distEl.textContent = Math.floor(keyState.zOffset) + "m";
    }

    // Spin coin/powerup meshes for visual arcade sparkle and move oncoming trains!
    localObstaclesRef.current.forEach((obstacle) => {
      const mesh = obstaclesMeshMapRef.current.get(obstacle.id);
      if (!mesh) return;

      if (obstacle.collected) {
        mesh.visible = false;
        return;
      }

      // 1. Oncoming move trains towards player!
      if (obstacle.type === 'train') {
        const idNum = parseInt(obstacle.id.replace(/[^\d]/g, '')) || 0;
        const isOncoming = idNum % 2 === 0; // 50% oncoming
        
        if (isOncoming && roomRef.current.status === 'playing' && !keyState.isDead) {
          const distToPlayer = obstacle.z - keyState.zOffset;
          // Trigger movement when within 250 meters
          if (distToPlayer > 0 && distToPlayer < 250) {
            obstacle.z -= 28.0 * deltaTime; // Speed towards player!
            mesh.position.z = obstacle.z;
          }
        }
      }

      if (obstacle.type === 'coin') {
        mesh.rotation.y += 0.04;
      } else if (obstacle.type === 'powerup') {
        mesh.rotation.y += 0.03;
        mesh.rotation.x += 0.01;
      }

      // World Curve Bend aesthetic logic
      // Curves track downwards off the far horizon relative to active view camera position
      const renderZDistance = obstacle.z - keyState.zOffset;
      if (renderZDistance < -30) {
        mesh.visible = false; // past view frustum
      } else if (renderZDistance > 300) {
        mesh.visible = false; // too far ahead
      } else {
        mesh.visible = !obstacle.collected;
        // Shift visual height of objects based on parabolic delta curve
        const bendOffset = -0.00015 * Math.pow(Math.max(0, renderZDistance), 2);
        
        // Reset base placement relative to curve
        if (obstacle.type === 'coin') {
          mesh.position.y = (obstacle.height || 0.6) + bendOffset;
        } else if (obstacle.type === 'train') {
          mesh.position.y = bendOffset;
          mesh.position.z = obstacle.z; // keep coordinate fully synced!
        } else {
          // If it is a group, shift the whole group mesh relative to curve bend
          mesh.position.y = bendOffset;
        }
      }
    });

    // Animate scenic ambient elements
    if (environmentGroupRef.current) {
      // Loop elements to remain near camera
      environmentGroupRef.current.children.forEach((mesh) => {
        // Continuous rotation/translation based on names!
        if (mesh.name === "holo_ad") {
          mesh.rotation.y += 0.015;
          mesh.rotation.z += 0.005;
        } else if (mesh.name === "steampunk_gear") {
          mesh.rotation.z += 0.02;
        } else if (mesh.name === "pterodactyl") {
          mesh.position.x += Math.sin(time * 2) * 0.05; // hover sway
          // Wing flap animation
          const wingL = mesh.getObjectByName("left_wing");
          const wingR = mesh.getObjectByName("right_wing");
          if (wingL && wingR) {
            wingL.rotation.z = Math.sin(time * 8) * 0.4;
            wingR.rotation.z = -Math.sin(time * 8) * 0.4;
          }
        } else if (mesh.name === "candy_pinwheel") {
          mesh.rotation.z -= 0.025;
        } else if (mesh.name === "sky_cab") {
          // move taxi cabs forward independently across the sky!
          mesh.position.z -= 15.0 * deltaTime;
          if (mesh.position.z < keyState.zOffset - 200) {
            mesh.position.z += 3000; // loop forward
          }
        }

        if (mesh.position.z < keyState.zOffset - 50) {
          mesh.position.z += 4000; // loop forward
        }
      });
    }

    // Render WebGL frame
    rendererRef.current.render(sceneRef.current, cameraRef.current);
  };

  // Standard robust collision check logic
  const checkCollisions = (activeSpeed: number) => {
    const keyState = stateRef.current;
    const myX = keyState.visualX;
    const myY = keyState.visualY;
    const myZ = keyState.zOffset;

    // Hitbox approximations (Player Dimensions: width 0.8, height varies, depth 2.0)
    const pZ = 2.0;

    localObstaclesRef.current.forEach((obs) => {
      if (obs.collected) return;

      // Map lane bounds physically
      const laneCoords = [-4, 0, 4];
      const obsX = laneCoords[obs.lane + 1];
      const obsZ = obs.z;

      // Distance checking along Z axis
      const distZ = Math.abs(obsZ - myZ);
      
      // Check if candidate for overlapping bounds
      if (distZ < (pZ + (obs.type === 'train' ? 10 : 0.6))) {
        // Check X overlapping
        const distX = Math.abs(obsX - myX);
        if (distX < 1.4) {
          
          if (obs.type === 'coin') {
            // Magnet Powerup range check: Magnet drags close coins automatically!
            const magnetActive = keyState.activePowerUp === 'magnet';
            const magnetRange = magnetActive ? 12.0 : 1.4;
            const coinHeight = obs.height || 0.6;
            
            if (distZ < magnetRange && Math.abs(coinHeight - myY) < 3.0) {
              obs.collected = true;
              keyState.coins += 1;
              const mult = keyState.activePowerUp === 'multiplier' ? 2 : 1;
              keyState.score += 25 * mult;
              sfx.playCoin();
              onCollectCoin(obs.id);
            }
          } else if (obs.type === 'powerup') {
            obs.collected = true;
            sfx.playPowerUp();
            const pu = obs.powerUpType || 'magnet';
            onCollectPowerUp(obs.id, pu);
          } else {
            // Obstacle collision check (Train, Barrier, Arch)
            // Arch has sliding immunity, Barrier has jump immunity
            let collided = false;
            
            if (obs.type === 'train') {
              // Special: If user jumps higher than train, or lands on top of train, they runs on top of it!
              // Train is height 3.5. Roof level is y = 3.5
              if (myY >= 3.2 && myZ > (obsZ - 10) && myZ < (obsZ + 10)) {
                // Land safely on train roof
                keyState.visualY = 3.5;
              } else {
                // Hit frontal train grill
                collided = true;
              }
            } else if (obs.type === 'barrier') {
              // Barrier height is 1.2
              // If jumping or sliding safely behind, check logic
              if (myY < 1.1) {
                collided = true;
              }
            } else if (obs.type === 'arch') {
              // Arch height clearance banner starts at 1.8. Anything higher than 0.6 must slide!
              if (!keyState.isSliding && myY < 2.0) {
                collided = true;
              }
            }

            if (collided) {
              // Shield Power-up gives immediate crash protection, breaking the shield instead of dying!
              if (keyState.activePowerUp === 'shield') {
                obs.collected = true; // destroy hurdle
                keyState.activePowerUp = null; // consume shielding buff
                keyState.powerUpTimeLeft = 0;
                sfx.playPowerDown();
              } else {
                // Game Over crash!
                keyState.isDead = true;
                let deadReason = "Crashed into a barricade";
                if (obs.type === 'train') deadReason = "Slammed into an oncoming train!";
                if (obs.type === 'arch') deadReason = "Headbutt into an iron beam support!";
                
                sfx.playCrash();
                // Also update cop position directly right beside
                if (guardMeshRef.current) {
                  guardMeshRef.current.position.z = keyState.zOffset - 1.5;
                }
                onCollision(deadReason, keyState.score, keyState.coins);
              }
            }
          }
        }
      }
    });
  };

  return (
    <div 
      className="relative w-full h-full rounded-2xl overflow-hidden shadow-2xl bg-slate-950 border border-slate-800 cursor-pointer"
      onClick={() => {
        // Force browser and tab focus to ensure immediate keyboard key capture
        window.focus();
      }}
    >
      {/* 3D Target Viewport */}
      <div id="game-canvas-container" ref={containerRef} className="w-full h-full" />

      {/* Floating Retro Speed HUD Layer overlay */}
      <div className="absolute top-4 left-4 flex flex-wrap gap-4 z-10 pointer-events-none select-none">
        <div className="bg-slate-900/90 border border-slate-700/80 px-4 py-2 rounded-xl backdrop-blur-md shadow-lg flex items-center gap-3">
          <span className="text-amber-400 font-bold text-xs uppercase tracking-widest font-mono">Coins</span>
          <span id="player-hud-coins" className="text-white text-lg font-black font-sans">{stateRef.current.coins}</span>
        </div>
        <div className="bg-slate-900/90 border border-slate-700/80 px-4 py-2 rounded-xl backdrop-blur-md shadow-lg flex items-center gap-3">
          <span className="text-cyan-400 font-bold text-xs uppercase tracking-widest font-mono">Score</span>
          <span id="player-hud-score" className="text-white text-lg font-black font-sans">{stateRef.current.score}</span>
        </div>
        <div className="bg-slate-900/90 border border-slate-700/80 px-4 py-2 rounded-xl backdrop-blur-md shadow-lg flex items-center gap-3">
          <span className="text-rose-400 font-bold text-xs uppercase tracking-widest font-mono">Distance</span>
          <span id="player-hud-dist" className="text-white text-lg font-black font-sans">{Math.floor(stateRef.current.zOffset)}m</span>
        </div>
      </div>

      {/* Remote player distance tracker indicator map list */}
      <div className="absolute right-4 top-4 bg-slate-900/80 border border-slate-800 p-3 rounded-xl backdrop-blur-md max-w-xs z-10 pointer-events-none select-none">
        <div className="text-white font-mono text-[10px] uppercase font-bold tracking-wider mb-2 text-slate-400">Position Tracking</div>
        <div className="space-y-1.5 min-w-44">
          {Object.values(room.players)
            .sort((a, b) => b.z - a.z)
            .map((p, idx) => (
              <div 
                key={p.id} 
                className={`flex items-center justify-between text-xs px-2 py-1 rounded ${
                  p.id === myPlayerId ? 'bg-indigo-600/30 border border-indigo-500/40' : 'bg-slate-950/40'
                }`}
              >
                <div className="flex items-center gap-1.5 truncate max-w-[110px]">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                  <span className={`truncate ${p.isDead ? 'text-slate-500 line-through' : 'text-white font-bold'}`}>
                    {p.username}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-300 font-semibold">{Math.floor(p.z)}m</span>
              </div>
            ))
          }
        </div>
      </div>
      
      {/* Dynamic mobile instructions widget overlay */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-950/80 font-mono text-[10px] text-slate-500 text-center py-1.5 px-4 rounded-full border border-slate-800 backdrop-blur-sm pointer-events-none">
        Swipe/Arrows: Turn / Jump / Slide
      </div>
    </div>
  );
}
