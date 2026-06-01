// ==================== SETUP ====================
let animals=[],ammoShots=[],splashParts=[],dmgInds=[];
let score=0,ammo=100,maxAmmo=100,round=1,playing=false,paused=false;
let playerHP=100,maxHP=100,reloading=false,reloadT=0;
let nextUpgradeCost = 150;
let playerHunger=100,maxHunger=100;
let difficultyMultiplier=1.0,weaponDamage=1;
let weaponLevel = 1;
let upgradeCost = 150;
let fruits=[],villagers=[],clouds=[],trees=[];
const scene=new THREE.Scene();scene.background=new THREE.Color(0x6aafe6);scene.fog=new THREE.FogExp2(0x88bbdd,0.008);
const camera=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,0.1,500);
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;
document.body.appendChild(renderer.domElement);
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
const environmentObstacles=[];
const audioContext=new (window.AudioContext||window.webkitAudioContext)();
function playFx(freq, duration, type='sine', volume=0.25) {
  // Always make sure the context is active when a sound plays
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }

  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioContext.currentTime);
  
  // Use linear ramp instead of exponential to prevent silent audio clipping dropouts
  gain.gain.setValueAtTime(volume, audioContext.currentTime);
  gain.gain.linearRampToValueAtTime(0.0001, audioContext.currentTime + duration);
  
  osc.connect(gain);
  gain.connect(audioContext.destination);
  
  osc.start();
  // Stop it a tiny fraction after the volume ramp finishes to prevent clipping artifacts
  osc.stop(audioContext.currentTime + duration + 0.05); 
}
function resumeAudio(){if(audioContext.state==='suspended')audioContext.resume();}
scene.add(new THREE.AmbientLight(0x6688aa,0.6));
const dl=new THREE.DirectionalLight(0xffeedd,0.8);dl.position.set(100,200,50);dl.castShadow=true;
dl.shadow.camera.left=-200;dl.shadow.camera.right=200;dl.shadow.camera.top=200;dl.shadow.camera.bottom=-200;dl.shadow.mapSize.width=2048;dl.shadow.mapSize.height=2048;scene.add(dl);

// ==================== VILLAGER GENERATION ====================
const headMat = new THREE.MeshLambertMaterial({ color: 0xffdbac }); // Skin tone
const pantsMat = new THREE.MeshLambertMaterial({ color: 0x333333 }); // Dark pants
const shirtColors = [0x3377ff, 0xff5555, 0x33cc66, 0xffcc33, 0xaa55ff]; // Dynamic outfit choices

for (let i = 0; i < 6; i++) {
  const villagerGroup = new THREE.Group();

  // 1. Torso/Shirt
  const shirtMat = new THREE.MeshLambertMaterial({ color: shirtColors[Math.floor(Math.random() * shirtColors.length)] });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1.4, 0.6), shirtMat);
  body.position.y = 1.3;
  body.castShadow = true;
  villagerGroup.add(body);

  // 2. Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), headMat);
  head.position.y = 2.35;
  head.castShadow = true;
  villagerGroup.add(head);

  // 3. Legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.6, 0.35), pantsMat);
  leftLeg.position.set(-0.22, 0.3, 0);
  leftLeg.castShadow = true;
  villagerGroup.add(leftLeg);

  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.22;
  villagerGroup.add(rightLeg);

  // Set initial random position strictly inside the town (-45 to 45)
  const vx = (Math.random() - 0.5) * 90;
  const vz = (Math.random() - 0.5) * 90;
  villagerGroup.position.set(vx, 0, vz);

  // Set up AI behavioral states inside userData
  villagerGroup.userData = {
    targetX: vx,
    targetZ: vz,
    speed: 2 + Math.random() * 2,
    changeDirTimer: 0,
    animTime: Math.random() * 100 // Leg swing offset
  };

  scene.add(villagerGroup);
  villagers.push(villagerGroup);
  
}

// ==================== DAY/NIGHT CYCLE STATE ====================
let dayTime = 0;             // Current time in radians (0 to 2*Math.PI)
const DAY_SPEED = 0.0001;    // Controls how fast time passes (higher = faster days)

// Store colors for smooth transitions
const skyDayColor = new THREE.Color(0x6aafe6);   // Your original sky blue 
const skyNightColor = new THREE.Color(0x050b14); // Dark space blue
const fogDayColor = new THREE.Color(0x88bbdd);   // Your original fog 
const fogNightColor = new THREE.Color(0x03070d); // Dark fog

// --- VISUAL SUN & MOON CELESTIAL BODIES ---
const sunGeom = new THREE.SphereGeometry(20, 16, 16);
const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff5cc, fog: false }); // fog: false keeps it bright
const visualSun = new THREE.Mesh(sunGeom, sunMat);
scene.add(visualSun);

const moonGeom = new THREE.SphereGeometry(12, 16, 16);
const moonMat = new THREE.MeshBasicMaterial({ color: 0xccf0ff, fog: false });
const visualMoon = new THREE.Mesh(moonGeom, moonMat);
scene.add(visualMoon);

// Environment
const texL=new THREE.TextureLoader();
const ground=new THREE.Mesh(new THREE.PlaneGeometry(400,400),new THREE.MeshLambertMaterial({color:0x3a5f2b}));
ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);

// ==================== CLOUD GENERATION ====================
const cloudMat = new THREE.MeshLambertMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0.85,      // Slightly see-through
  flatShading: true   // Enhances the low-poly look
});

for (let i = 0; i < 20; i++) {
  const cloudGroup = new THREE.Group();
  
  // Create a cluster of 3 to 5 overlapping boxes to make a fluffy shape
  const boxCount = 3 + Math.floor(Math.random() * 3);
  for (let j = 0; j < boxCount; j++) {
    const w = 10 + Math.random() * 15; // Width
    const h = 4 + Math.random() * 6;   // Height
    const d = 8 + Math.random() * 12;  // Depth
    
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cloudMat);
    
    // Offset the sub-boxes slightly so they bunch up randomly
    boxMesh.position.set(
      (Math.random() - 0.5) * 8,
      (Math.random() - 0.5) * 2,
      (Math.random() - 0.5) * 8
    );
    cloudGroup.add(boxMesh);
  }

  // Position the entire cloud randomly across the map, high in the sky
  const cloudX = (Math.random() - 0.5) * 380;
  const cloudY = 45 + Math.random() * 20; // Float between 45 and 65 units high
  const cloudZ = (Math.random() - 0.5) * 380;
  
  cloudGroup.position.set(cloudX, cloudY, cloudZ);
  
  // Assign a random drifting speed to each individual cloud
  cloudGroup.userData = { speed: 0.02 + Math.random() * 0.04 };
  
  scene.add(cloudGroup);
  clouds.push(cloudGroup);
}
// ==================== ENVIRONMENT GENERATION (SQUARE TOWN CLEARANCE) ====================
const trunkM = new THREE.MeshLambertMaterial({ color: 0x4a3219 });
const leavesM = new THREE.MeshLambertMaterial({ color: 0x2d4c1e });
const rockM = new THREE.MeshLambertMaterial({ color: 0x777777 });

// Define a square boundary box for the town center.
// This creates a safe rectangle from -60 to +60 on both X and Z axes.
const TOWN_MIN = -60;
const TOWN_MAX = 60;

// Generate Trees safely outside the town box
for (let i = 0; i < 250; i++) {
  let tx, tz;
  let insideTown = true;
  
  // Keep picking positions until the coordinates fall OUTSIDE the town square box
  while (insideTown) {
    tx = (Math.random() - 0.5) * 380;
    tz = (Math.random() - 0.5) * 380;
    
    // Check if it's inside the square town boundary
    if (tx > TOWN_MIN && tx < TOWN_MAX && tz > TOWN_MIN && tz < TOWN_MAX) {
      insideTown = true; // It's in town, keep looping to find a new spot
    } else {
      insideTown = false; // Safe! It's out in the wild
    }
  }

  const t = new THREE.Group();
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(.5, .7, 10, 5), trunkM); 
  tr.position.y = 1.5; tr.castShadow = true; t.add(tr);
  
  const l = new THREE.Mesh(new THREE.ConeGeometry(5.20, 6, 5), leavesM); 
  l.position.y = 8; l.castShadow = true; t.add(l);
  
  t.userData = {
    fruitSlots: [
      new THREE.Vector3(0.8, 2.0, 0.5),
      new THREE.Vector3(-0.8, 2.2, -0.6),
      new THREE.Vector3(0.2, 1.9, -1.0)
    ],
    hasFruit: [false, false, false]
  };

  t.position.set(tx, 0, tz);
  scene.add(t);
  environmentObstacles.push({ mesh: t, radius: 1 });
  trees.push(t);
}

// Generate Small Rocks safely outside the town box
for (let i = 0; i < 40; i++) {
  let rx, rz;
  let insideTown = true;
  
  while (insideTown) {
    rx = (Math.random() - 0.5) * 380;
    rz = (Math.random() - 0.5) * 380;
    if (rx > TOWN_MIN && rx < TOWN_MAX && rz > TOWN_MIN && rz < TOWN_MAX) {
      insideTown = true;
    } else {
      insideTown = false;
    }
  }

  const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + Math.random() * 1.5), rockM);
  r.position.set(rx, 0.5, rz);
  r.castShadow = true; r.receiveShadow = true;
  scene.add(r);
  environmentObstacles.push({ mesh: r, radius: 2.2 });
}

// Generate Big Rocks safely outside the town box
for (let i = 0; i < 15; i++) {
  let bx, bz;
  let insideTown = true;
  
  while (insideTown) {
    bx = (Math.random() - 0.5) * 350;
    bz = (Math.random() - 0.5) * 350;
    if (bx > TOWN_MIN && bx < TOWN_MAX && bz > TOWN_MIN && bz < TOWN_MAX) {
      insideTown = true;
    } else {
      insideTown = false;
    }
  }

  const br = new THREE.Mesh(new THREE.DodecahedronGeometry(3 + Math.random() * 3), rockM);
  br.position.set(bx, 1, bz);
  br.scale.set(1, 0.6 + Math.random() * 0.6, 1);
  br.castShadow = true; br.receiveShadow = true;
  scene.add(br);
  environmentObstacles.push({ mesh: br, radius: 5 });
}




// ==================== MINI TOWN GENERATION ====================
// Materials & Colors
const wallM = new THREE.MeshLambertMaterial({ color: 0xccbba3 });      // Cream walls
const wallDarkM = new THREE.MeshLambertMaterial({ color: 0x8a7663 });  // Darker wood walls
const roofM = new THREE.MeshLambertMaterial({ color: 0x993333 });      // Red roofs
const roadM = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });      // Dark cobblestone roads
const wellM = new THREE.MeshLambertMaterial({ color: 0x666666 });      // Gray stone well
const lampMat = new THREE.MeshBasicMaterial({ color: 0xffdd66 });      // Glowing yellow bulb

// --- 1. THE TOWN SQUARE ROAD NETWORK ---
// Main Center Crossroads (a large square flat road)
const townSquare = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), roadM);
townSquare.rotation.x = -Math.PI / 2;
townSquare.position.y = 0.01; // Slightly above grass to prevent texture flickering
townSquare.receiveShadow = true;
scene.add(townSquare);

// Main Long Roads extending out to the edges
const roadN = new THREE.Mesh(new THREE.PlaneGeometry(16, 120), roadM);
roadN.rotation.x = -Math.PI / 2; roadN.position.set(0, 0.01, -60); roadN.receiveShadow = true; scene.add(roadN);

const roadS = new THREE.Mesh(new THREE.PlaneGeometry(16, 120), roadM);
roadS.rotation.x = -Math.PI / 2; roadS.position.set(0, 0.01, 60); roadS.receiveShadow = true; scene.add(roadS);


// --- 2. THE CENTERPIECE: TOWN WELL ---
const wellGroup = new THREE.Group();
const wellBase = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 2, 8), wellM);
wellBase.position.y = 1; wellBase.castShadow = true; wellBase.receiveShadow = true; wellGroup.add(wellBase);

const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(3.5, 2, 4), roofM);
wellRoof.position.y = 4.5; wellRoof.rotation.y = Math.PI/4; wellRoof.castShadow = true; wellGroup.add(wellRoof);

const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.5), wallDarkM);
post.position.set(2, 2.5, 0); wellGroup.add(post);
const post2 = post.clone(); post2.position.x = -2; wellGroup.add(post2);

wellGroup.position.set(0, 0, 0); // Placed perfectly dead center
scene.add(wellGroup);
environmentObstacles.push({ mesh: wellGroup, radius: 1});


// --- 3. TOWN BUILDINGS GRID LAYOUT ---
// We define precise layouts [Width, Height, Depth, X, Z, Type] instead of completely random scattering
const townBuildings = [
  { w: 14, h: 16, d: 14, x: -22, z: -22, type: 'townhouse' }, // Northwest Tall Building
  { w: 20, h: 8,  d: 12, x: 25,  z: -20, type: 'shop' },      // Northeast Long Shop
  { w: 12, h: 9,  d: 12, x: -24, z: 24,  type: 'house' },     // Southwest Standard House
  { w: 14, h: 18, d: 14, x: 24,  z: 24,  type: 'townhouse' }, // Southeast Clock/Town Tower
  { w: 12, h: 9,  d: 12, x: -45, z: -10, type: 'house' },     // Outer West House
  { w: 18, h: 8,  d: 12, x: 45,  z: 10,  type: 'shop' }       // Outer East Market
];

townBuildings.forEach((bld, idx) => {
  const bGroup = new THREE.Group();

  // Wall structure
  const currentWallMat = bld.type === 'townhouse' ? wallDarkM : wallM;
  const walls = new THREE.Mesh(new THREE.BoxGeometry(bld.w, bld.h, bld.d), currentWallMat);
  walls.position.y = bld.h / 2;
  walls.castShadow = true; walls.receiveShadow = true;
  bGroup.add(walls);

  // Roof structure adapts based on house type
  if (bld.type === 'shop') {
    // Slanted wedge roof style
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bld.w + 2, 2, bld.d + 2), roofM);
    roof.position.y = bld.h + 0.5;
    roof.rotation.x = 0.15;
    roof.castShadow = true; bGroup.add(roof);
  } else {
    // Pointy classic cone roof style
    const roofRadius = Math.max(bld.w, bld.d) * 0.8;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(roofRadius, 7, 4), roofM);
    roof.position.y = bld.h + 3.5;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true; bGroup.add(roof);
  }

  // Set the structural town position
  bGroup.position.set(bld.x, 0, bld.z);
  scene.add(bGroup);

  // Generate dynamic physics footprint size depending on building dimensions
  const collisionRadius = Math.max(bld.w, bld.d) * 0.5 + 2;
  environmentObstacles.push({ mesh: bGroup, radius: collisionRadius });
});


// --- 4. STREET LIGHT POSTS ---
const lampPositions = [
  { x: -10, z: -10 }, { x: 10, z: -10 },
  { x: -10, z: 10 },  { x: 10, z: 10 }
];

lampPositions.forEach(pos => {
  const lampGroup = new THREE.Group();
  
  // Metal Post
  const postMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 7, 5), wallDarkM);
  postMesh.position.y = 3.5; postMesh.castShadow = true; lampGroup.add(postMesh);
  
  // Glass Glowing Bulb Container
  const bulbMesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 0.8), lampMat);
  bulbMesh.position.y = 7; lampGroup.add(bulbMesh);

  // actual point light source cast downward
  const sLight = new THREE.PointLight(0xffcc66, 2, 30, 2);
  sLight.position.set(0, 6.8, 0);
  sLight.castShadow = true;
  sLight.shadow.mapSize.width = 256; sLight.shadow.mapSize.height = 256;
  lampGroup.add(sLight);

  lampGroup.position.set(pos.x, 0, pos.z);
  scene.add(lampGroup);
  environmentObstacles.push({ mesh: lampGroup, radius: 1.5 });
});

// Player
const player=new THREE.Group();
const pBody=new THREE.Mesh(new THREE.BoxGeometry(1,1.8,.5),new THREE.MeshLambertMaterial({color:0x224488}));pBody.position.y=.9;pBody.castShadow=true;player.add(pBody);
const pHead=new THREE.Mesh(new THREE.BoxGeometry(.7,.7,.7),new THREE.MeshLambertMaterial({color:0xffccaa}));pHead.position.y=2.1;pHead.castShadow=true;player.add(pHead);
const leftLeg=new THREE.Mesh(new THREE.BoxGeometry(.4,.9,.4),new THREE.MeshLambertMaterial({color:0x112244}));leftLeg.position.set(-.25,.45,0);leftLeg.castShadow=true;
const rightLeg=leftLeg.clone();rightLeg.position.set(.25,.45,0);player.add(leftLeg,rightLeg);
const leftArm=new THREE.Mesh(new THREE.BoxGeometry(.3,.8,.3),new THREE.MeshLambertMaterial({color:0x224488}));leftArm.position.set(-.65,1.4,0);leftArm.castShadow=true;
const rightArm=leftArm.clone();rightArm.position.set(.65,1.4,0);player.add(leftArm,rightArm);
player.position.set(0,0,0);scene.add(player);player.visible=false; // Force FPP

const fppGun=new THREE.Group();
const gB=new THREE.Mesh(new THREE.BoxGeometry(.2,.2,1.2),new THREE.MeshLambertMaterial({color:0x333333}));gB.position.z=-.4;fppGun.add(gB);
const gH=new THREE.Mesh(new THREE.BoxGeometry(.2,.4,.3),new THREE.MeshLambertMaterial({color:0x222222}));gH.position.set(0,-.2,.1);fppGun.add(gH);
fppGun.position.set(.4,-.3,-.5);camera.add(fppGun);scene.add(camera);

// ==================== STATE ====================
const RELOAD_MS=1500;
let targetType='',targetCount=0,targetKilled=0;
let jumpVel=0,isGrounded=true,playerY=0;
let keys={};
let pitch=0,yaw=0,targetYaw=0,smoothPitch=0;
const sens=0.002;
let sprinting=false,scoping=false;
const sprintSpeed=0.22,walkSpeed=0.12;
const normalFOV=75,scopeFOV=35;
let lastHitTime=0,recoilT=0;
const REGEN_DELAY=3000,REGEN_RATE=5;
let footstepTimer=0;

// ==================== SPAWN ANIMAL ====================
const animalTypes={
  deer:{col:0x8b5a2b,w:.8,h:1.2,hp:2,speed:.040,points:100,dmg:5,range:2,cd:2000,aggro:false,label:'Deer',head:{c:0x8b5a2b,w:.6,h:.6,d:.8,y:1.5,z:.5,ears:true,antlers:true}},
  rabbit:{col:0xdddddd,w:.4,h:.4,hp:1,speed:.06,points:50,dmg:3,range:1.5,cd:1500,aggro:false,label:'Rabbit',head:{c:0xdddddd,w:.3,h:.3,d:.4,y:.5,z:.3,ears:true,earsLong:true}},
  bear:{col:0x3a2511,w:1.4,h:1.6,hp:4,speed:.030,points:200,dmg:15,range:3,cd:2500,aggro:true,label:'Bear',head:{c:0x3a2511,w:.9,h:.8,d:.9,y:1.8,z:.8,ears:true,snout:true}},
  boar:{col:0x4a3b32,w:1.1,h:1.0,hp:5,speed:.045,points:300,dmg:12,range:2.5,cd:2000,aggro:true,label:'Boar',head:{c:0x4a3b32,w:.7,h:.7,d:1.0,y:1.1,z:.7,snout:true,tusks:true}},
  wolf:{col:0x666677,w:.9,h:1.1,hp:3,speed:.05,points:250,dmg:18,range:2.5,cd:1200,aggro:true,label:'Wolf',head:{c:0x666677,w:.6,h:.6,d:.9,y:1.3,z:.7,ears:true,snout:true}},
  fox:{col:0xcc5500,w:.6,h:.7,hp:1,speed:.065,points:80,dmg:4,range:1.5,cd:1800,aggro:false,label:'Fox',head:{c:0xcc5500,w:.4,h:.4,d:.6,y:.9,z:.5,ears:true,snout:true,tail:true}},
  elk:{col:0x6b4a2b,w:1.0,h:1.5,hp:3,speed:.04,points:150,dmg:8,range:2.5,cd:2200,aggro:false,label:'Elk',head:{c:0x6b4a2b,w:.7,h:.7,d:.9,y:1.8,z:.6,ears:true,antlers:true,antlersBig:true}}
};
function spawnAnimal(type,x,z){
  const t=animalTypes[type];if(!t)return;
  const g=new THREE.Group();
  const mat=new THREE.MeshLambertMaterial({color:t.col});
  const body=new THREE.Mesh(new THREE.BoxGeometry(t.w,t.h*.35,t.w*1.8),mat);body.position.y=t.h*.6;body.castShadow=true;g.add(body);
  const headGroup=new THREE.Group();
  const head=new THREE.Mesh(new THREE.BoxGeometry(t.head.w,t.head.h,t.head.d),new THREE.MeshLambertMaterial({color:t.head.c}));head.castShadow=true;headGroup.add(head);
  if(t.head.ears){
    const ear=new THREE.Mesh(new THREE.BoxGeometry(.1,t.head.earsLong?.4:.2,.1),mat);ear.position.set(t.head.w*.4,t.head.h*.5,-.1);headGroup.add(ear);
    const ear2=ear.clone();ear2.position.set(-t.head.w*.4,t.head.h*.5,-.1);headGroup.add(ear2);
  }
  if(t.head.snout){const sn=new THREE.Mesh(new THREE.BoxGeometry(t.head.w*.5,t.head.h*.4,.3),new THREE.MeshLambertMaterial({color:0x222222}));sn.position.set(0,-t.head.h*.2,t.head.d*.5+.1);headGroup.add(sn);}
  if(t.head.tusks){const tu=new THREE.Mesh(new THREE.BoxGeometry(.05,.3,.05),new THREE.MeshLambertMaterial({color:0xeeeeee}));tu.position.set(.2,-t.head.h*.2,t.head.d*.5+.2);tu.rotation.x=Math.PI/4;headGroup.add(tu);const tu2=tu.clone();tu2.position.set(-.2,-t.head.h*.2,t.head.d*.5+.2);headGroup.add(tu2);}
  if(t.head.antlers){
    const ant=new THREE.Mesh(new THREE.BoxGeometry(.1,t.head.antlersBig?.8:.5,.1),new THREE.MeshLambertMaterial({color:0xddccbb}));ant.position.set(.3,t.head.h*.6,0);ant.rotation.z=-.2;headGroup.add(ant);
    const ant2=ant.clone();ant2.position.set(-.3,t.head.h*.6,0);ant2.rotation.z=.2;headGroup.add(ant2);
  }
  headGroup.position.set(0,t.head.y,t.head.z);g.add(headGroup);
  
  const legG=new THREE.BoxGeometry(t.w*.3,t.h*.5,t.w*.3);
  const fl=new THREE.Mesh(legG,mat);fl.position.set(t.w*.3,t.h*.25,t.w*.6);fl.castShadow=true;g.add(fl);
  const fr=new THREE.Mesh(legG,mat);fr.position.set(-t.w*.3,t.h*.25,t.w*.6);fr.castShadow=true;g.add(fr);
  const bl=new THREE.Mesh(legG,mat);bl.position.set(t.w*.3,t.h*.25,-t.w*.6);bl.castShadow=true;g.add(bl);
  const br=new THREE.Mesh(legG,mat);br.position.set(-t.w*.3,t.h*.25,-t.w*.6);br.castShadow=true;g.add(br);

  // HP Bar
  const hpBg=new THREE.Mesh(new THREE.PlaneGeometry(1.2,.15),new THREE.MeshBasicMaterial({color:0x000000,depthTest:false}));hpBg.position.set(0,t.h+1.2,0);
  const hpFill=new THREE.Mesh(new THREE.PlaneGeometry(1.18,.11),new THREE.MeshBasicMaterial({color:0x00ff00,depthTest:false}));hpFill.position.set(0,t.h+1.2,.01);
  g.add(hpBg,hpFill);

  g.position.set(x,0,z);scene.add(g);
  // Name tag
  try{
    const nameSprite = createNameSprite(t.label);
    nameSprite.position.set(0,t.h+1.6,0);
    g.add(nameSprite);
    g.userData.nameSprite = nameSprite;
  }catch(e){}
  
  const modHP=Math.floor(t.hp*difficultyMultiplier*(1+(round-1)*0.2));
  const modDmg=Math.floor(t.dmg*difficultyMultiplier*(1+(round-1)*0.2));
  const modSpeed=t.speed*(1+(round-1)*0.05);

  g.userData={type,hp:modHP,maxHp:modHP,speed:modSpeed,dir:Math.random()*Math.PI*2,turnT:Math.random()*3000,
    points:t.points,dmg:modDmg,range:t.range,cd:t.cd,aggro:t.aggro,lastAtk:0,
    state:'wander',hpBar:hpFill,hpBarBg:hpBg,angered:false,walkCycle:0, headGroup};
  animals.push(g);
}

// ==================== ACTIONS ====================
function shootBullet(){
  if(ammo<=0||reloading)return;
  ammo-=5;updateHUD();
  resumeAudio();
  playFx(900,0.06,'square',0.16);
  const dir=new THREE.Vector3();camera.getWorldDirection(dir);
  const sp=new THREE.Vector3();fppGun.getWorldPosition(sp);
  const ball=new THREE.Mesh(new THREE.SphereGeometry(.05,4,4),new THREE.MeshBasicMaterial({color:0xffcc00}));
  ball.position.copy(sp);
  scene.add(ball);ammoShots.push({mesh:ball,vel:dir.multiplyScalar(2.0),life:80}); // much faster
  // Recoil on active gun
  fppGun.rotation.x=-.15;recoilT=80;
}
function startReload(){if(reloading||ammo>=maxAmmo)return;reloading=true;reloadT=RELOAD_MS;resumeAudio();playFx(480,0.35,'sawtooth',0.08);showMsg('RELOADING...')}
function splash(pos){for(let i=0;i<10;i++){const p=new THREE.Mesh(new THREE.SphereGeometry(.08,4,4),new THREE.MeshBasicMaterial({color:0xffaa00,transparent:true,opacity:.8}));p.position.copy(pos);const v=new THREE.Vector3((Math.random()-.5)*.3,Math.random()*.2,(Math.random()-.5)*.3);scene.add(p);splashParts.push({mesh:p,vel:v,life:30})}}
function canMoveTo(pos){
  const playerRadius=1.1;
  for(const o of environmentObstacles){
    const dx=pos.x-o.mesh.position.x;
    const dz=pos.z-o.mesh.position.z;
    if(dx*dx+dz*dz < (playerRadius+o.radius)*(playerRadius+o.radius)) return false;
  }
  return true;
}

// Find a safe spawn location near center that does not overlap obstacles
function findSpawnSpot(){
  for(let attempt=0;attempt<2000;attempt++){
    // search within a central area first, then expand
    const range = attempt<800 ? 30 : 120;
    const x = (Math.random()-.5)*range;
    const z = (Math.random()-.5)*range;
    const test = new THREE.Vector3(x,0,z);
    if(canMoveTo(test)) return test;
  }
  return new THREE.Vector3(0,0,0);
}

// Create a name sprite (texture from canvas) for labels above entities
function createNameSprite(text,opts={font:'36px Rajdhani, sans-serif',color:'#ffffff',bg:'#000000'}){
  const pad = 8;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = opts.font;
  const metrics = ctx.measureText(text);
  const w = Math.ceil(metrics.width) + pad*2;
  const h = 48;
  canvas.width = w; canvas.height = h;
  // background
  ctx.fillStyle = opts.bg; ctx.globalAlpha = 0.6; ctx.fillRect(0,0,w,h); ctx.globalAlpha = 1.0;
  // text
  ctx.fillStyle = opts.color; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.font = opts.font; ctx.fillText(text, w/2, h/2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({map:tex, depthTest:false});
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(w/40, h/40, 1);
  return sprite;
}

// ==================== MISSIONS (10 Levels) ====================
const missions=[];
const animalKeys=Object.keys(animalTypes);
for(let i=1;i<=10;i++){
  const tKey=animalKeys[i%animalKeys.length];
  missions.push({
    title:'ROUND '+i,
    desc:`Hunt ${5+i*2} ${animalTypes[tKey].label}s!`,
    target:tKey,
    count:5+i*2,
    spawns:animalKeys.map(k=>({t:k,n: k===tKey ? (8+i*2) : (3+Math.floor(Math.random()*4))}))
  });
}

function startRound(){
  for(const a of animals)scene.remove(a);animals=[];
  ammo=maxAmmo;playerHP=maxHP;reloading=false; // Weapon upgrade every 3 levels

  // Spawn fruits hanging from trees
  for(const f of fruits) {
    if(f.parent) f.parent.remove(f);
    else scene.remove(f);
  }
  fruits=[];
  
  // Reset all fruit slots on all trees before spawning new ones
  for(const t of trees) {
    if(t.userData && t.userData.hasFruit) { }
  }

  const fruitMat=new THREE.MeshLambertMaterial({color:0xff3333});
  
  // Force exactly 30 fruits to spawn onto actual trees
  let fruitsSpawned = 0;
  while(fruitsSpawned < 100 && trees.length > 0) {
    // Pick from the TREES array only! No rocks allowed.
    const treeGroup = trees[Math.floor(Math.random() * trees.length)];
    
    let slotIndex = treeGroup.userData.hasFruit.indexOf(false);
    if(slotIndex !== -1) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(.5,.5,.5), fruitMat);
      const localPos = treeGroup.userData.fruitSlots[slotIndex];
      mesh.position.copy(localPos);
      mesh.castShadow = true;
      
      treeGroup.add(mesh); 
      treeGroup.userData.hasFruit[slotIndex] = true;
      fruits.push(mesh);
      
      fruitsSpawned++;
    }
  }

  const m=missions[Math.min(round-1,9)];
  targetType=m.target;targetCount=m.count;targetKilled=0;
  for(const s of m.spawns){
    const spawnCount=Math.floor(s.n*difficultyMultiplier);
    for(let i=0;i<spawnCount;i++){
      let ax,az;do{ax=(Math.random()-.05)*360;az=(Math.random()-.5)*360}while(Math.sqrt(ax*ax+az*az)<40);
      spawnAnimal(s.t,ax,az);
    }
  }
  document.getElementById('round-title').textContent='ROUND '+round;
  document.getElementById('round-mission').textContent=m.desc;
  document.getElementById('target-label').textContent='TARGET: '+animalTypes[targetType].label.toUpperCase();
  document.getElementById('target-count').textContent=targetKilled+' / '+targetCount;
  document.getElementById('round-screen').classList.remove('hidden');
  setTimeout(()=>document.getElementById('round-screen').classList.add('hidden'),2500);
  resumeAudio();playFx(760,0.18,'sine',0.14);
  updateHUD();
}

function updateHUD(){
  document.getElementById('score').textContent=score;
  document.getElementById('animals-left').textContent=animals.length;
  document.getElementById('water-bar').style.width=(ammo/maxAmmo*100)+'%';
  const hpEl=document.getElementById('hp-bar');
  hpEl.style.width=(playerHP/maxHP*100)+'%';
  hpEl.style.background=playerHP>60?'linear-gradient(90deg,#44ff44,#88ff44)':playerHP>30?'linear-gradient(90deg,#ffaa00,#ffcc00)':'linear-gradient(90deg,#ff2200,#ff6644)';
  document.getElementById('hunger-bar').style.width=(playerHunger/maxHunger*100)+'%';
  document.getElementById('target-count').textContent=targetKilled+' / '+targetCount;
  
  // --- GUNSMITH SYNC LAYER ---
  if(document.getElementById('gs-level')) {
    document.getElementById('gs-level').textContent = weaponDamage;
    document.getElementById('gs-damage').textContent = weaponDamage;
    
    const pointsBoard = document.getElementById('gs-points');
    pointsBoard.textContent = score;
    
    const upBtn = document.getElementById('upgrade-btn');
    
    // Use the global variable here so it doesn't get reset to 150!
    upBtn.textContent = `UPGRADE (-${nextUpgradeCost} PTS)`;
    
    if (score >= nextUpgradeCost) {
      upBtn.style.background = '#44aa44'; 
      upBtn.style.color = '#ffffff';
      pointsBoard.style.color = '#44ff44'; 
    } else {
      upBtn.style.background = '#331111'; 
      upBtn.style.color = '#887777';
      pointsBoard.style.color = '#ff4444'; 
    }
  }
}

function showDmgNum(pos,txt,col){
  const el=document.createElement('div');el.textContent=txt;
  el.style.position='absolute';el.style.color=col;el.style.fontSize='24px';el.style.fontWeight='bold';el.style.pointerEvents='none';
  el.style.textShadow='0 2px 5px rgba(0,0,0,1)';
  el.style.fontFamily="'Rajdhani',sans-serif";
  document.body.appendChild(el);
  dmgInds.push({el,pos,life:40});
}
function showMsg(m){const el=document.getElementById('center-msg');el.textContent=m;el.classList.remove('hidden');setTimeout(()=>el.classList.add('hidden'),2000)}
function dmgFlash(){const el=document.getElementById('damage-flash');el.style.opacity='0.5';setTimeout(()=>el.style.opacity='0',300)}

let animFrameId=null;

// ==================== INIT ====================
function init(){
  score=0;round=1;playing=true;paused=false;playerHP=maxHP;playerHunger=maxHunger;
  playerY=0;jumpVel=0;isGrounded=true;sprinting=false;
  weaponDamage=1;
  const spawn = findSpawnSpot(); player.position.copy(spawn); targetYaw=0;pitch=0;yaw=0;smoothPitch=0;
  fppGun.rotation.x=0;recoilT=0;
  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('death-screen').classList.add('hidden');
  document.getElementById('lock-prompt').classList.add('hidden');
  resumeAudio();
  try{renderer.domElement.requestPointerLock()}catch(e){}
  if(animFrameId)cancelAnimationFrame(animFrameId);
  startRound();lastTime=performance.now();animate();
}
// ==================== UPDATED MOUSE OVERRIDE LOOP ====================
document.addEventListener('pointerlockchange',()=>{
  if(!document.pointerLockElement && playing){
    paused=true;
    document.getElementById('lock-prompt').classList.remove('hidden');
    
    // Force the browser to release the invisible cursor so you can click buttons
    try { document.exitPointerLock(); } catch(e) {}
  } else if (playing) {
    paused=false;
    lastTime=performance.now();[cite = 1]
    document.getElementById('lock-prompt').classList.add('hidden');
  }
});
// ==================== GAME LOOP ====================
let lastTime=performance.now(),walkAnim=0;
function animate(){
  if(!playing)return;
  if(animFrameId)cancelAnimationFrame(animFrameId);
  animFrameId=requestAnimationFrame(animate);
  if(paused)return;
  const now=performance.now(),dt=Math.min(now-lastTime,50);lastTime=now;

  // ==================== VILLAGER AI & ANIMATION ====================
  for (let i = 0; i < villagers.length; i++) {
    const v = villagers[i];
    const vd = v.userData;

    vd.changeDirTimer -= dt;
    vd.animTime += dt * 0.01 * vd.speed;

    // Check distance to current destination target point
    const dx = vd.targetX - v.position.x;
    const dz = vd.targetZ - v.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    // If they reached their spot or the timer ran out, choose a new destination in town
    if (dist < 1 || vd.changeDirTimer <= 0) {
      vd.targetX = (Math.random() - 0.5) * 90;
      vd.targetZ = (Math.random() - 0.5) * 90;
      vd.changeDirTimer = 4000 + Math.random() * 4000; // Reset timer (4-8 seconds)
    }

    // Move toward the destination point if they aren't directly there
    if (dist > 0.5) {
      // Calculate angle and rotate the villager smoothly toward where they walk
      const angle = Math.atan2(dx, dz);
      v.rotation.y = angle;

      // Old position backup for collision reversion
      const oldX = v.position.x;
      const oldZ = v.position.z;

      // Step forward along direction vector
      v.position.x += Math.sin(angle) * vd.speed * dt * 0.001;
      v.position.z += Math.cos(angle) * vd.speed * dt * 0.001;

      // --- Collision Check against Buildings/Obstacles ---
      for (const obs of environmentObstacles) {
        const ox = v.position.x - obs.mesh.position.x;
        const oz = v.position.z - obs.mesh.position.z;
        const oDist = Math.sqrt(ox * ox + oz * oz);

        // If hitting a structure radius boundaries, stop movement immediately and pick a new path
        if (oDist < obs.radius + 0.1) {
          v.position.x = oldX;
          v.position.z = oldZ;
          vd.targetX = (Math.random() - 0.1) * 1;
          vd.targetZ = (Math.random() - 0.1) * 1;
          break;
        }
      }

      // --- Leg Swing Animation ---
      // Children indices: [0]=body, [1]=head, [2]=leftLeg, [3]=rightLeg
      if (v.children[2] && v.children[3]) {
        v.children[2].rotation.x = Math.sin(vd.animTime) * 0.6;
        v.children[3].rotation.x = -Math.sin(vd.animTime) * 0.6;
      }
    } else {
      // Idle state: keep legs flat on the ground
      if (v.children[2] && v.children[3]) {
        v.children[2].rotation.x = 0;
        v.children[3].rotation.x = 0;
      }
    }
  }


  // ==================== ADVANCE DAY/NIGHT CYCLE ====================
  // Advance time based on delta time (dt) 
  dayTime += DAY_SPEED * dt;
  if (dayTime > Math.PI * 2) dayTime = 0; // Reset after a full 24-hour cycle

  // Calculate the position of the sun using trigonometry (an orbiting circle)
  // Math.sin gives us the altitude (height), Math.cos gives us horizontal movement
  const sunY = Math.sin(dayTime);
  const sunX = Math.cos(dayTime);

  // Update the Directional Light position relative to your map size [cite: 136]
const orbitRadius = 220; // Keeps them visible just outside the cloud layers
const celestialX = sunX * orbitRadius;
const celestialY = sunY * orbitRadius;

dl.position.set(celestialX, celestialY, 50);

// Update visual sun position (orbits normally)
visualSun.position.set(celestialX, celestialY, 0);

// Update visual moon position (placed directly opposite the sun in the orbit)
visualMoon.position.set(-celestialX, -celestialY, 0);

// Toggle visibility when below the horizon line so they don't clip through the grass
visualSun.visible = celestialY > -10;
visualMoon.visible = celestialY < 10;

  // Determine if it is day or night based on sun position height
  const isDay = sunY > 0;

  // Smoothly blend sky and fog colors based on how high the sun is
  // Math.max(0, sunY) ensures negative values (night) stay at 0
  const dayIntensity = Math.max(0, sunY); 
  
  // Update Background and Fog colors dynamically
  scene.background.copy(skyNightColor).lerp(skyDayColor, dayIntensity);
  scene.fog.color.copy(fogNightColor).lerp(fogDayColor, dayIntensity);

  // Update Lighting Brightness
  if (isDay) {
    // Daytime: Sun gets brighter up to 0.8 intensity [cite: 3]
    dl.intensity = dayIntensity * 0.8; [cite = 3]
    dl.color.setHex(0xffeedd); // Warm sunlight [cite: 3]
    
    // Ambient light brightens up slightly [cite: 3]
    scene.children.forEach(child => {
      if (child instanceof THREE.AmbientLight) {
        child.intensity = 0.4 + (dayIntensity * 0.2); // standard daylight [cite: 3]
      }
    });
  } else {
    // Nighttime: Turn the sun into a dim, cool blue moon
    const nightIntensity = Math.abs(sunY); // invert negative height to positive intensity
    dl.intensity = nightIntensity * 0.2;   // Faint moonlight
    dl.color.setHex(0xaaeeff);             // Cool blue moonlight
    
    // Ambient light drops down significantly so things are dark but visible
    scene.children.forEach(child => {
      if (child instanceof THREE.AmbientLight) {
        child.intensity = Math.max(0.1, 0.4 - (nightIntensity * 0.3)); 
      }
    });
  }

  // Dynamic Torch Brightness based on Day/Night cycle
  scene.traverse(child => {
    if (child instanceof THREE.PointLight) {
      // sunY is negative during the night, so (1 - sunY) makes the torches glow brightest at midnight!
      const nightFactor = Math.max(0, 1 - Math.max(0, sunY)); 
      child.intensity = nightFactor * 2.0; // Scale up torch brightness at night
    }
  });

  // Check Fruits (Updated for hanging positions)
  const fruitGlobalPos = new THREE.Vector3();
  for(let i=fruits.length-1;i>=0;i--){
    const f=fruits[i];
    f.getWorldPosition(fruitGlobalPos); // Get true world position instead of local tree position
    
    // Check distance. We ignore the Y axis slightly so the player can collect it from the ground underneath the tree branch
    const dx = player.position.x - fruitGlobalPos.x;
    const dz = player.position.z - fruitGlobalPos.z;
    const horizontalDist = Math.sqrt(dx*dx + dz*dz);
    
    if(horizontalDist < 2.5 && player.position.y + 3 > fruitGlobalPos.y){
      // Mark the tree slot as empty again
      if(f.parent && f.parent.userData && f.parent.userData.hasFruit) {
        // Find which slot this fruit belonged to and reset it
        // (For simplicity, we just clear the mesh from the scene)
        f.parent.remove(f);
      }
      
      fruits.splice(i,1);
      playerHunger=Math.min(maxHunger,playerHunger+20);
      resumeAudio();playFx(880,0.12,'sine',0.12);
      showMsg('+20 HUNGER');updateHUD();
    }
  }

// Update Clouds (Drift Animation)
  for (let i = 0; i < clouds.length; i++) {
    const cloud = clouds[i];
    
    // Move the cloud forward along the Z axis based on delta time
    cloud.position.z += cloud.userData.speed * dt * 0.1;
    
    // Boundary check: If a cloud drifts past the edge of the map (200),
    // wrap it around to the opposite side (-200) to keep a continuous loop.
    if (cloud.position.z > 200) {
      cloud.position.z = -200;
      cloud.position.x = (Math.random() - 0.5) * 380; // Randomize its new track lane
    }
  }
  // Smooth camera
  yaw+=(targetYaw-yaw)*0.5;
  smoothPitch+=(pitch-smoothPitch)*0.5;

  // Input
  let moving=false;
  const fw=new THREE.Vector3(0,0,-1).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
  const rt=new THREE.Vector3(1,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
  const sp=sprinting?sprintSpeed:walkSpeed;
  const move=new THREE.Vector3();
  if(keys['KeyW']){move.addScaledVector(fw,sp*dt*.1);moving=true}
  if(keys['KeyS']){move.addScaledVector(fw,-sp*dt*.1);moving=true}
  if(keys['KeyA']){move.addScaledVector(rt,-sp*dt*.1);moving=true}
  if(keys['KeyD']){move.addScaledVector(rt,sp*dt*.1);moving=true}

  let bumped=false;
  if(move.x!==0){
    const test=player.position.clone();
    test.x += move.x;
    if(canMoveTo(test)) player.position.x = test.x;
    else bumped = true;
  }
  if(move.z!==0){
    const test=player.position.clone();
    test.z += move.z;
    if(canMoveTo(test)) player.position.z = test.z;
    else bumped = true;
  }
  if(bumped){
    resumeAudio();
    playFx(220,0.12,'triangle',0.08);
  }
  
  // Character Boundary Limits (Map limit)
  player.position.x = Math.max(-195, Math.min(195, player.position.x));
  player.position.z = Math.max(-195, Math.min(195, player.position.z));
  // Animal boundary limits
  for(const a of animals){
    a.position.x = Math.max(-195, Math.min(195, a.position.x));
    a.position.z = Math.max(-195, Math.min(195, a.position.z));
  }
  // Jump physics
  playerY+=jumpVel*dt*.1;
  jumpVel-=0.008*dt*.1;
  if(playerY<=0){playerY=0;jumpVel=0;isGrounded=true}
  player.position.y=playerY;

  // Walk animation
  if(moving){walkAnim+=dt*.008;
    leftLeg.rotation.x=Math.sin(walkAnim)*.4;rightLeg.rotation.x=-Math.sin(walkAnim)*.4;
    leftArm.rotation.x=-Math.sin(walkAnim)*.3;rightArm.rotation.x=Math.sin(walkAnim)*.3;
  }else{leftLeg.rotation.x=0;rightLeg.rotation.x=0;leftArm.rotation.x=0;rightArm.rotation.x=0}

  // Footsteps
  if(moving && isGrounded){
    footstepTimer -= dt;
    if(footstepTimer <= 0){
      resumeAudio();
      playFx(sprinting?320:420,0.06,'square',0.06);
      footstepTimer = sprinting ? 200 : 380;
    }
  } else { footstepTimer = 0 }

  // Recoil recovery
  if(recoilT>0){recoilT-=dt;if(recoilT<=0)fppGun.rotation.x=0}

  // Camera mode
  camera.position.set(player.position.x,player.position.y+3,player.position.z);
  camera.rotation.order='YXZ';camera.rotation.y=yaw;camera.rotation.x=smoothPitch;

  // Hunger drain and starve
  playerHunger-=dt*0.001; // Drain
  if(playerHunger<=0){
    playerHunger=0;
    playerHP-=dt*0.002; // Starve damage
    if(playerHP>0){ resumeAudio(); playFx(200,0.06,'sine',0.06); }
    if(playerHP<=0){ resumeAudio(); playFx(60,1.0,'sine',0.22); playing=false;document.getElementById('death-score').textContent=score;
      document.getElementById('death-screen').classList.remove('hidden');document.exitPointerLock();return}
    updateHUD();
  }

  // Reload
  if(reloading){
    reloadT-=dt;
    if(reloadT<=0){
      reloading=false;ammo=maxAmmo;resumeAudio();playFx(720,0.18,'triangle',0.12);showMsg('RELOADED!');updateHUD()
    }
  }

  // Update Animals
  for(let i=animals.length-1;i>=0;i--){
    const a=animals[i];
    const dist=player.position.distanceTo(a.position);
    
    // State machine
    if(a.userData.angered||a.userData.aggro){
      a.userData.state=dist<a.userData.range?'attack':dist<150?'chase':'wander';
    }else{
      a.userData.state=dist<60?'flee':'wander';
    }

    if(a.userData.state==='wander'){
      a.userData.turnT-=dt;if(a.userData.turnT<=0){a.userData.dir+=(Math.random()-.5)*2;a.userData.turnT=1000+Math.random()*2000}
      a.position.x+=Math.sin(a.userData.dir)*a.userData.speed*0.5*dt*.1;
      a.position.z+=Math.cos(a.userData.dir)*a.userData.speed*0.5*dt*.1;
      a.rotation.y=a.userData.dir;
    }else if(a.userData.state==='chase'){
      a.lookAt(player.position.x,a.position.y,player.position.z);
      a.translateZ(a.userData.speed*1.5*dt*.1);
    }else if(a.userData.state==='attack'){
      a.lookAt(player.position.x,a.position.y,player.position.z);
      if(now-a.userData.lastAtk>a.userData.cd){
        a.userData.lastAtk=now;playerHP=Math.max(0,playerHP-a.userData.dmg);dmgFlash();
        resumeAudio();playFx(220,0.18,'sine',0.14);
        showDmgNum(player.position.clone(),'-'+a.userData.dmg,'#ff4444');updateHUD();
        if(playerHP<=0){
          resumeAudio();playFx(60,1.0,'sine',0.22);
          playing=false;document.getElementById('death-score').textContent=score;
          document.getElementById('death-screen').classList.remove('hidden');document.exitPointerLock();return}
      }
    }else if(a.userData.state==='flee'){
      const dx=a.position.x-player.position.x,dz=a.position.z-player.position.z;
      const ang=Math.atan2(dx,dz);a.rotation.y=ang;
      a.translateZ(a.userData.speed*1.8*dt*.1);
    }
    // Boundaries
    if(Math.abs(a.position.x)>195||Math.abs(a.position.z)>195)a.userData.dir+=Math.PI;
    
    // Walk cycle
    a.userData.walkCycle+=dt*.01;
    if(a.children[1]&&a.children[2]){
      a.children[1].rotation.x=Math.sin(a.userData.walkCycle)*.4;
      a.children[2].rotation.x=-Math.sin(a.userData.walkCycle)*.4;
    }

    // Billboard HP
    a.userData.hpBarBg.lookAt(camera.position);a.userData.hpBar.lookAt(camera.position);
    a.userData.hpBar.scale.x=a.userData.hp/a.userData.maxHp;
    if(a.userData.hp<a.userData.maxHp){a.userData.hpBarBg.visible=true;a.userData.hpBar.visible=true}else{a.userData.hpBarBg.visible=false;a.userData.hpBar.visible=false}
    a.userData.hpBar.material.color.setHex(a.userData.hp/a.userData.maxHp>0.5?0x00ff00:0xffaa00);
  }

  // Update Bullets
  for(let i=ammoShots.length-1;i>=0;i--){
    const w=ammoShots[i];
    w.mesh.position.addScaledVector(w.vel,dt*.1);
    w.life-=dt*.1;
    if(w.life<=0){scene.remove(w.mesh);ammoShots.splice(i,1);continue}
    // Hit check
    for(let j=animals.length-1;j>=0;j--){
      const a=animals[j];
      if(w.mesh.position.distanceTo(a.position)<(animalTypes[a.userData.type].w+1)){
        scene.remove(w.mesh);ammoShots.splice(i,1);
        a.userData.hp-=weaponDamage;splash(w.mesh.position);showDmgNum(a.position.clone(),'-'+weaponDamage,'#ffcc00');
        resumeAudio();playFx(1200,0.04,'square',0.14);
        if(!a.userData.aggro)a.userData.angered=true;
        if(a.userData.hp<=0){
          score+=a.userData.points;splash(a.position);scene.remove(a);animals.splice(j,1);
          resumeAudio();playFx(160,0.5,'sawtooth',0.14);
          if(a.userData.type===targetType){targetKilled++;
            if(targetKilled>=targetCount){
              if(round>=10){showMsg('YOU WIN! Score: '+score);playing=false}
              else{round++;setTimeout(()=>startRound(),1500);showMsg('Round Complete!')}
            }
          }
          updateHUD();
        }else{a.children[0].material.color.setHex(0xcc5555);a.userData.speed=animalTypes[a.userData.type].speed*1.5}
        break;
      }
    }
  }

  // Update particles
  for(let i=splashParts.length-1;i>=0;i--){
    const p=splashParts[i];p.mesh.position.addScaledVector(p.vel,dt*.1);p.life-=dt*.1;
    if(p.life<=0){scene.remove(p.mesh);splashParts.splice(i,1)}
  }
  for(let i=dmgInds.length-1;i>=0;i--){
    const d=dmgInds[i];d.life-=dt*.1;
    if(d.life<=0){d.el.remove();dmgInds.splice(i,1)}
    else{
      d.pos.y+=0.05*dt*.1;
      const v=d.pos.clone().project(camera);
      const x=(v.x*.5+.5)*innerWidth,y=(v.y*-.5+.5)*innerHeight;
      d.el.style.left=`${x}px`;d.el.style.top=`${y}px`;
      d.el.style.opacity=d.life/40;
    }
  }
  
  renderer.render(scene,camera);
}

// ==================== INPUT ====================
document.addEventListener('keydown',e=>{
  if(e.code==='Escape' && paused) {
    e.preventDefault();
    document.getElementById('resume-btn').click();
    return;
  }
  keys[e.code]=true;
  if(e.code==='Space'&&isGrounded&&playing){jumpVel=0.15;isGrounded=false}
  if((e.code==='ShiftLeft'||e.code==='ShiftRight')&&playing){sprinting=true;camera.fov=normalFOV+10;camera.updateProjectionMatrix()}
  if(e.code==='KeyR'&&playing)startReload();
});
document.addEventListener('keyup',e=>{
  keys[e.code]=false;
  if(e.code==='ShiftLeft'||e.code==='ShiftRight'){sprinting=false;camera.fov=normalFOV;camera.updateProjectionMatrix()}
});
document.addEventListener('mousemove',e=>{
  if(!playing||!document.pointerLockElement)return;
  targetYaw-=e.movementX*sens;
  pitch-=e.movementY*sens;
  pitch=Math.max(-0.8,Math.min(0.8,pitch));
});
document.addEventListener('mousedown',e=>{
  if(!playing||!document.pointerLockElement)return;
  if(e.button===0)shootBullet();
  if(e.button===2){e.preventDefault();scoping=true;camera.fov=scopeFOV;camera.updateProjectionMatrix()}
});
document.addEventListener('mouseup',e=>{
  if(e.button===2){scoping=false;camera.fov=normalFOV;camera.updateProjectionMatrix()}
});
document.addEventListener('contextmenu',e=>e.preventDefault());

document.querySelectorAll('.diff-btn').forEach(b=>{
  b.addEventListener('click',e=>{
    e.stopPropagation();
    const d=e.currentTarget.getAttribute('data-diff');
    difficultyMultiplier=d==='hard'?2.0:d==='medium'?1.5:1.0;
    init();
  });
});
document.getElementById('restart-btn').addEventListener('click',e=>{e.stopPropagation();init()});
document.getElementById('resume-btn').addEventListener('click', e => {
  e.stopPropagation();[cite= 1]
  // Locking the pointer automatically turns off the pause screen via our listener above!
  try { renderer.domElement.requestPointerLock(); } catch(ex) {}[cite= 1]
});
renderer.domElement.addEventListener('click',()=>{
  // Force browser to unlock the audio context on user click
  resumeAudio(); 
  
  if(playing&&!paused&&!document.pointerLockElement){
    try{renderer.domElement.requestPointerLock()}catch(ex){}
  }
});

// --- SHOP INTERACTION LOGIC ---
const upgradeBtn = document.getElementById('upgrade-btn');

upgradeBtn.addEventListener('click', (e) => {
  // Prevent clicking the button from breaking your pointer lock orientation
  e.stopPropagation(); 
  
  if (score >= upgradeCost) {
    // Deduct currency score and scale up properties
    score -= upgradeCost;
    weaponLevel++;
    weaponDamage += 1; // Double or increment total project output damage
    
    // Scale up the price tag exponentially for next tiers
    upgradeCost = Math.floor(upgradeCost * 1.8); 
    
    // Play a crisp high-pitched purchase synth effect tone
    resumeAudio();
    playFx(1100, 0.15, 'sine', 0.2);
    showMsg('WEAPON UPGRADED!');
    
    // Update structural layouts
    updateHUD();
    updateShopUI();
  } else {
    // Reject transaction if funds are insufficient
    resumeAudio();
    playFx(180, 0.2, 'sawtooth', 0.15);
    showMsg('NOT ENOUGH POINTS!');
  }
});

// Sync Shop values cleanly
function updateShopUI() {
  document.getElementById('shop-wpn-lvl').textContent = weaponLevel;
  document.getElementById('shop-wpn-dmg').textContent = weaponDamage;
  document.getElementById('upgrade-btn').textContent = `UPGRADE (-${upgradeCost} PTS)`;
}

// ==================== FUNCTIONAL GUNSMITH UPGRADE CLICK ====================
document.getElementById('upgrade-btn').addEventListener('click', e => {
  e.stopPropagation(); 
  
  if (score >= nextUpgradeCost) {
    score -= nextUpgradeCost;   // Deduct current price
    weaponDamage += 1;          // Add damage
    
    nextUpgradeCost += 150;      // Increase price scaling for the NEXT purchase
    
    resumeAudio();
    playFx(1300, 0.25, 'triangle', 0.15); 
    
    showMsg('GUNSMITH: WEAPON UPGRADED!');
    updateHUD();                // Force the HUD to show the new price immediately
  } else {
    resumeAudio();
    playFx(180, 0.3, 'sawtooth', 0.12);
    showMsg('NOT ENOUGH POINTS!');
  }
});