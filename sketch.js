// ============================================================
//  PIXEL CONVENIENCE STORE — configurable fake pixel art
//  Everything draws to a tiny buffer, then scales up = pixels!
// ============================================================

// ── RESOLUTION / PIXEL SIZE ──────────────────────────────────
// Lower BUFFER_W/H = chunkier pixels.  Canvas is the window you see.
const BUFFER_W = 320;          // internal pixel width  (try 120–240)
const BUFFER_H = 160;          // internal pixel height (Game Boy = 160×144)
const SCALE    = 4;            // how much to blow it up

// ── COLORS  ─  ─ ─────────────────────────────────────────────────
// Colors come from Props.json.
let COL = {};

// ── FLOOR TILE GRID ──────────────────────────────────────────
let TILE_SIZE = 12;

// ── AISLES / SHELF UNITS ─────────────────────────────────────
// Each aisle is a shelf unit: { x, y, w, h, rows, itemsPerRow }
//   x, y   = top‑left of the shelf in buffer coords
//   w, h   = total shelf width / height
//   rows   = how many shelves stacked
//   itemsPerRow = how many boxes per shelf row
let AISLES = [];

// ── CHECKOUT COUNTER ─────────────────────────────────────────
let COUNTER = {};

// ── NPC (CASHIER) ───────────────────────────────────────────
let NPC = {};

// ── DOOR ─────────────────────────────────────────────────────
let DOOR = {};
let doorOpen = false;  // door state
let isOutside = false; // scene state: false = inside store, true = outside

// ── SIGN (on back wall) ──────────────────────────────────────

// ── AD POSTERS ON BACK WALL ──────────────────────────────────
// Simple decorative ads that sit on the upper back wall
// Each: { x, y, w, h, bg, border, text, textColor }

// ── WALL DIMENSIONS ──────────────────────────────────────────
let WALL_TOP_Y    = 10;       // where the upper wall starts
let WALL_TRIM_Y   = 34;       // where the trim strip sits
let WALL_BOTTOM_Y = 36;       // where the lower wall begins
let FLOOR_Y       = 40;       // where the floor starts

// ── CEILING LIGHTS ───────────────────────────────────────────

// ── EXTRA DECORATIONS ────────────────────────────────────────
// Small floor items or standalone objects: { x, y, w, h, color }
let EXTRAS = [];
let TRASH_CAN_INDEX = 0;

// Outside plants come from Props.json.
let OUTSIDE_PLANTS = [];


let outsideNPCsData = [];

// Giant apple tree placed in the outside scene. Contains apples that can be
// picked (if the apple image is available). Coordinates are buffer-space.
let OUTSIDE_TREE = {};

// Small Japanese-style kei truck parked outside
let OUTSIDE_TRUCK = {};

// Vertical offset applied when drawing/placing items on the truck bed
const TRUCK_ITEM_OFFSET_Y = -8;

// Multiplier used when drawing fruit inside crates (makes fruit larger than
// the tiny crate cell). Change this to resize crate fruit globally.
const CRATE_FRUIT_SCALE = 5;

// How many pixels to raise shelf items from their default placement
// (positive = raise up). Increase to move items further up on the shelf.
let SHELF_ITEM_RAISE = 18;

// Proportion of the aisle width used for the item grid. Values <1.0 make
// the items occupy less horizontal space so they appear closer together
// near the center. Lower values = tighter grouping.
let SHELF_ITEM_SCALE = 0.8;

// Number of pixels to reduce the shelf collider height by (positive = shrink).
// Use this to make colliders less tall than the visual shelf area.
let SHELF_COLLIDER_SHRINK = 30;

// Vertical offset to apply to shelf colliders (positive moves the collider down).
// Use this to nudge colliders lower than the visual shelf position.
let SHELF_COLLIDER_OFFSET = 20;

// ── PLAYER CHARACTER ─────────────────────────────────────────
const PLAYER = {
  startX:   80,                  // starting X position (buffer coords)
  startY:   120,                 // starting Y position
  w:        10,                  // character width
  h:        14,                  // character height
  speed:    1.2,                 // pixels per frame

  // colors
  hair:     [ 40,  30,  20],    // dark brown hair
  skin:     [255, 210, 170],    // skin tone
  shirt:    [ 60, 100, 200],    // blue shirt
  pants:    [ 50,  50,  60],    // dark pants
  shoes:    [ 80,  40,  30],    // brown shoes
  eyes:     [ 30,  30,  30],    // eye color
};

// ── INVENTORY ─────────────────────────────────────────────────
const MAX_INVENTORY_SIZE = 8;  // Maximum number of items player can carry

// ============================================================
//  SKETCH — you probably don't need to edit below here,
//  but feel free to tweak draw helpers for different looks.
// ============================================================

let buf; // offscreen low‑res buffer
let shelfImages = {}; // key -> p5.Image, loaded in preload()
let propImages = {}; // key -> p5.Image, loaded in preload()

// player state (mutable)
let player;
const keysDown = {};

// items in aisles - each item: { x, y, w, h, color, aisleIndex, row, itemIndex, pickedUp }
let aisleItems = [];
let playerInventory = [];
let selectedInventoryIndex = -1; // index into playerInventory; -1 means none selected
let counterItems = []; // items placed on counter: { x, y, color, imageKey, priceCents }
let moneyTotalCents = 0; // total money on the counter, in cents
// items placed on the parked truck's bed when outside
let truckItems = []; // same shape as counterItems
let truckMoneyCents = 0; // money collected on the truck

// full-screen special item overlay (e.g., banana description)
// when active: { imageKey, title, text }
let specialItemOverlay = null;
let receiptOverlay = null;
let seenShelfItemIds = new Set();

// Items on outside crates (populated every frame in drawOutsideScene())
let outsideCrateItems = [];

// Apples hanging from the giant outside tree (populated in drawOutsideScene)
let outsideTreeApples = [];

// NPC state
let npcAnimTimer = 0;
let npcSpeechBubble = null; // { text: string, timer: number }
const SPEECH_BUBBLE_DURATION = 120; // frames (2 seconds at 60fps)

let npcDialogue = null; // When talking: { lineIndex: number, lines: string[] }
let npcData = {};

// Queue for speech bubbles that should render on top of all layers.
// Each entry: { x, y, text }
let speechBubbleQueue = [];
// Optional outside background image (set in preload if you add a file)
let BackgrassImage = null;
let backgroundImage = null;
let TruckSprite = null;
let TrashSprite = null;
let assetLoadErrors = [];

// Optional shelf prop image to use instead of drawn shelf background
let shelfPropImage = null;
let propsData = {};

let itemsData = [];
function getCashierDialogueLines() {
  return Array.isArray(NPC.lines) ? NPC.lines : [];
}

function getOutsideNPCConfig(index) {
  if (!outsideNPCsData.length) return null;
  return outsideNPCsData[index % outsideNPCsData.length] || null;
}

function applyNPCData() {
  if (!npcData || typeof npcData !== "object") return;

  if (npcData.cashier && typeof npcData.cashier === "object") {
    NPC = npcData.cashier;
  }

  outsideNPCsData = Array.isArray(npcData.outsideVendors) ? npcData.outsideVendors : [];
}

function applyPropsData() {
  if (!propsData || typeof propsData !== "object") return;

  if (propsData.colors && typeof propsData.colors === "object") {
    COL = propsData.colors;
  }

  if (typeof propsData.tileSize === "number") {
    TILE_SIZE = propsData.tileSize;
  }

  if (propsData.counter && typeof propsData.counter === "object") {
    COUNTER = propsData.counter;
  }

  if (propsData.door && typeof propsData.door === "object") {
    DOOR = propsData.door;
  }

  if (propsData.walls && typeof propsData.walls === "object") {
    if (typeof propsData.walls.topY === "number") WALL_TOP_Y = propsData.walls.topY;
    if (typeof propsData.walls.trimY === "number") WALL_TRIM_Y = propsData.walls.trimY;
    if (typeof propsData.walls.bottomY === "number") WALL_BOTTOM_Y = propsData.walls.bottomY;
    if (typeof propsData.walls.floorY === "number") FLOOR_Y = propsData.walls.floorY;
  }

  if (Array.isArray(propsData.aisles) && propsData.aisles.length > 0) {
    AISLES = propsData.aisles;
  }

  if (Array.isArray(propsData.extras)) {
    EXTRAS = propsData.extras;
  }

  if (Array.isArray(propsData.outsidePlants)) {
    OUTSIDE_PLANTS = propsData.outsidePlants;
  }

  if (propsData.outsideTree && typeof propsData.outsideTree === "object") {
    OUTSIDE_TREE = propsData.outsideTree;
  }

  if (propsData.outsideTruck && typeof propsData.outsideTruck === "object") {
    OUTSIDE_TRUCK = propsData.outsideTruck;
  }

  if (typeof propsData.trashCanIndex === "number") {
    TRASH_CAN_INDEX = propsData.trashCanIndex;
  }

  if (typeof propsData.shelfItemRaise === "number") {
    SHELF_ITEM_RAISE = propsData.shelfItemRaise;
  }

  if (typeof propsData.shelfItemScale === "number") {
    SHELF_ITEM_SCALE = propsData.shelfItemScale;
  }

  if (typeof propsData.shelfColliderShrink === "number") {
    SHELF_COLLIDER_SHRINK = propsData.shelfColliderShrink;
  }

  if (typeof propsData.shelfColliderOffset === "number") {
    SHELF_COLLIDER_OFFSET = propsData.shelfColliderOffset;
  }
}

function getOutsideStorefrontConfig() {
  const cfg = propsData && propsData.outsideStorefront ? propsData.outsideStorefront : {};

  const facadeOffsetX = Number(cfg.facadeOffsetX || 0);
  const facadeOffsetY = Number(cfg.facadeOffsetY || 0);
  const facadeExtraW = Number(cfg.facadeExtraW || 0);
  const facadeExtraH = Number(cfg.facadeExtraH || 0);
  const standWidth = Number(cfg.standWidth || 0);
  const standHeight = Number(cfg.standHeight || 0);
  const standOffsetY = Number(cfg.standOffsetY || 0);
  const canopyOffsetY = Number(cfg.canopyOffsetY || 0);
  const stands = Array.isArray(cfg.stands) ? cfg.stands : [];

  return {
    facadeX: DOOR.x - facadeOffsetX,
    facadeY: DOOR.y - facadeOffsetY,
    facadeW: DOOR.w + facadeExtraW,
    facadeH: DOOR.h + facadeExtraH,
    standWidth,
    standHeight,
    standY: (DOOR.y - facadeOffsetY) + (DOOR.h + facadeExtraH) - standHeight - standOffsetY,
    canopyOffsetY,
    stands
  };
}

function getStoreInventoryItems() {
  if (!itemsData || typeof itemsData !== "object") return [];
  return Array.isArray(itemsData.StoreInventory) ? itemsData.StoreInventory : [];
}

function getShelfItemData(item) {
  if (item && item.itemData) return item.itemData;

  const storeInventory = getStoreInventoryItems();
  if (storeInventory.length === 0) return null;

  if (typeof item.inventoryDataIndex === "number") {
    const wrappedIndex = item.inventoryDataIndex % storeInventory.length;
    return storeInventory[wrappedIndex] || null;
  }

  return storeInventory[item.itemIndex % storeInventory.length] || null;
}

function getItemImageKey(itemData, fallbackKey = null) {
  if (!itemData || typeof itemData !== "object") return fallbackKey;
  return itemData.imageKey || fallbackKey;
}

function getStoreInventoryItemAt(index) {
  const storeInventory = getStoreInventoryItems();
  if (storeInventory.length === 0) return null;
  return storeInventory[index % storeInventory.length] || null;
}

function getStoreInventoryItemByName(name) {
  const storeInventory = getStoreInventoryItems();
  return storeInventory.find(item => item && item.name === name) || null;
}

function getStoreInventoryItemByImageKey(imageKey) {
  const storeInventory = getStoreInventoryItems();
  return storeInventory.find(item => item && item.imageKey === imageKey) || null;
}

function getItemImage(item) {
  if (!item) return null;
  if (item.imageKey) return shelfImages[item.imageKey] || null;
  return null;
}

function createSpecialOverlay(imageKey, itemData) {
  if (!itemData) return null;

  return {
    imageKey: imageKey || null,
    title: itemData.name || "Item",
    text: itemData.Description || ""
  };
}

function formatPriceCents(priceCents) {
  if (typeof priceCents !== "number") return "";
  return `$${(priceCents / 100).toFixed(2)}`;
}

function getEmotionFaceStyle(value) {
  const clamped = Math.max(0, Math.min(3, Math.round(value)));
  if (clamped === 0) return { fill: [220, 70, 70], eyes: [70, 20, 20], mouth: "frown" };
  if (clamped === 1) return { fill: [235, 145, 60], eyes: [80, 40, 10], mouth: "sad" };
  if (clamped === 2) return { fill: [235, 210, 70], eyes: [90, 70, 20], mouth: "mild" };
  return { fill: [90, 185, 95], eyes: [20, 70, 30], mouth: "happy" };
}

function drawEmotionFace(g, value, cx, cy, size = 6) {
  const style = getEmotionFaceStyle(value);
  const eyeOffsetX = Math.max(1, Math.round(size * 0.18));
  const eyeY = cy - Math.max(1, Math.round(size * 0.14));
  const mouthY = cy + Math.max(1, Math.round(size * 0.14));

  g.noStroke();
  g.fill(...style.fill);
  g.ellipse(cx, cy, size, size);

  g.fill(...style.eyes);
  g.rect(cx - eyeOffsetX - 1, eyeY - 1, 1, 1);
  g.rect(cx + eyeOffsetX, eyeY - 1, 1, 1);

  g.stroke(...style.eyes);
  if (style.mouth === "frown") {
    g.line(cx - 2, mouthY + 1, cx, mouthY);
    g.line(cx, mouthY, cx + 2, mouthY + 1);
  } else if (style.mouth === "sad") {
    g.line(cx - 2, mouthY, cx, mouthY - 1);
    g.line(cx, mouthY - 1, cx + 2, mouthY);
  } else if (style.mouth === "mild") {
    g.line(cx - 2, mouthY, cx + 2, mouthY);
  } else {
    g.line(cx - 2, mouthY - 1, cx, mouthY);
    g.line(cx, mouthY, cx + 2, mouthY - 1);
  }
  g.noStroke();
}

function getItemEmotionalValue(item) {
  if (!item) return 0;
  if (typeof item.emotionalValue === "number") return item.emotionalValue;
  const itemData = item.itemData || getStoreInventoryItemByImageKey(item.imageKey);
  if (!itemData) return 0;
  const rawValue = itemData["emotional value"];
  const parsed = Number(rawValue);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getItemDisplayName(item) {
  if (!item) return "Item";
  if (item.itemName) return item.itemName;
  const itemData = item.itemData || getStoreInventoryItemByImageKey(item.imageKey);
  if (itemData && itemData.name) return itemData.name;
  return "Item";
}

function shouldShowShelfItemOverlay(itemData) {
  if (!itemData || itemData.id == null) return false;
  if (seenShelfItemIds.has(itemData.id)) return false;
  seenShelfItemIds.add(itemData.id);
  return true;
}

function buildReceiptEntries(items) {
  const grouped = new Map();
  for (const item of items) {
    const name = getItemDisplayName(item);
    const priceCents = typeof item.priceCents === "number" ? item.priceCents : 0;
    const emotionalValue = getItemEmotionalValue(item);
    const key = `${name}::${priceCents}::${emotionalValue}`;
    if (!grouped.has(key)) {
      grouped.set(key, { name, priceCents, emotionalValue, quantity: 0 });
    }
    grouped.get(key).quantity++;
  }
  return Array.from(grouped.values());
}

function openCounterReceipt() {
  if (isOutside || counterItems.length === 0) return false;
  const entries = buildReceiptEntries(counterItems);
  const emotionalTotal = entries.reduce(
    (sum, entry) => sum + entry.emotionalValue * entry.quantity,
    0
  );
  const itemCount = entries.reduce((sum, entry) => sum + entry.quantity, 0);
  receiptOverlay = {
    title: "Receipt Preview",
    entries,
    totalCents: moneyTotalCents,
    emotionalTotal,
    emotionalAverage: itemCount > 0 ? emotionalTotal / itemCount : 0
  };
  return true;
}

function registerAssetLoadError(path, err) {
  if (assetLoadErrors.some(entry => entry.path === path)) return;
  assetLoadErrors.push({ path, err: err ? String(err) : "" });
}

function loadTrackedImage(path, onSuccess = null) {
  if (!path) return null;

  return loadImage(
    path,
    () => {
      if (typeof onSuccess === "function") onSuccess();
    },
    (err) => {
      registerAssetLoadError(path, err);
      console.error(`Failed to load image: ${path}`, err);
    }
  );
}

function loadStoreItemSprite(itemData) {
  if (!itemData || !itemData.src) return;

  const imageKey = getItemImageKey(itemData, `store-item-${itemData.id}`);
  if (shelfImages[imageKey]) return;
  shelfImages[imageKey] = loadTrackedImage(
    itemData.src,
    () => console.log(`Loaded fruit sprite: ${itemData.src}`)
  );
}

function ensureStoreItemSpritesLoaded() {
  for (const item of getStoreInventoryItems()) {
    loadStoreItemSprite(item);
  }
}

function getPropSpriteDefinitions() {
  if (!propsData || typeof propsData !== "object") return {};
  return propsData.sprites && typeof propsData.sprites === "object"
    ? propsData.sprites
    : {};
}

function loadPropSprite(key, path) {
  if (!key || !path) return;
  if (propImages[key]) return;
  propImages[key] = loadTrackedImage(
    path,
    () => console.log(`Loaded prop sprite: ${path}`)
  );
}

function ensurePropSpritesLoaded() {
  const sprites = getPropSpriteDefinitions();
  for (const [key, path] of Object.entries(sprites)) {
    loadPropSprite(key, path);
  }
}

function assignPropImages() {
  shelfPropImage = propImages.shelf || null;
  TruckSprite = propImages.truck || null;
  TrashSprite = propImages.trashcan || null;
}

function assignStoreInventoryImages() {
  for (const item of getStoreInventoryItems()) {
    if (!item) continue;
    item.imageKey = getItemImageKey(item, `store-item-${item.id}`);
  }
}

function preload() {
 itemsData = loadJSON("Items.json");
 npcData = loadJSON("NPC_data.json");
 propsData = loadJSON("Props.json");
console.log('Loaded items data:', itemsData);
  shelfImages = {};
  propImages = {};
  assetLoadErrors = [];
  
  backgroundImage = loadTrackedImage("Grocery Background.png");
  BackgrassImage = loadTrackedImage("Outside Background.png");
  ensurePropSpritesLoaded();
  ensureStoreItemSpritesLoaded();
}
function setup() {
  applyNPCData();
  applyPropsData();
  assignStoreInventoryImages();
  ensurePropSpritesLoaded();
  assignPropImages();
  ensureStoreItemSpritesLoaded();
  pixelDensity(1);
  createCanvas(BUFFER_W * SCALE, BUFFER_H * SCALE);
  noSmooth();
  buf = createGraphics(BUFFER_W, BUFFER_H);
  buf.noSmooth();
  buf.pixelDensity(2);

   // Use monospace font for sharper text rendering
  buf.textFont('monospace');
  buf.textStyle(NORMAL);
  
  player = {
    x: PLAYER.startX,
    y: PLAYER.startY, 
    dir: 'down',       // facing direction: up, down, left, right
    frame: 0,          // walk animation frame
    stepTimer: 0,
  };
 
  // Initialize items in aisles
  initializeAisleItems();
}

function initializeAisleItems() {
  aisleItems = [];
  const storeInventory = getStoreInventoryItems();

  for (let aIdx = 0; aIdx < AISLES.length; aIdx++) {
const a = AISLES[aIdx];
  const rowH = a.h / a.rows;
  // calculate a tighter item cell width using SHELF_ITEM_SCALE so items
  // cluster closer to the center
  const scaledAisleW = Math.max(4, Math.round((a.w - 4) * SHELF_ITEM_SCALE));
  const itemW = Math.floor(scaledAisleW / a.itemsPerRow);
    
    for (let r = 0; r < a.rows; r++) {
      const ry = a.y + r * rowH;
      // center the item grid inside the aisle so items appear closer to the
      // aisle's horizontal center rather than hugging the left edge
      const totalGridW = itemW * a.itemsPerRow;
      const startX = a.x + Math.round((a.w - totalGridW) / 2);
      for (let i = 0; i < a.itemsPerRow; i++) {
        const ix = startX + i * itemW;
        const itemH = 5 + (((r * 7 + i * 3) % 4));
  const iy = ry + rowH - 3 - itemH - SHELF_ITEM_RAISE;
        const flatIndex = aIdx * a.rows * a.itemsPerRow + r * a.itemsPerRow + i;
        const itemData = storeInventory.length > 0
          ? storeInventory[flatIndex % storeInventory.length]
          : null;
        const fallbackColor = COL.box_items[(r + i) % COL.box_items.length];
        const priceCents = itemData && typeof itemData.price === "number"
          ? Math.round(itemData.price * 100)
          : 50 + flatIndex * 5;
        const imageKey = getItemImageKey(itemData, null);
        
        aisleItems.push({
          x: ix,
          y: iy,
          w: itemW - 1,
          h: itemH,
          aisleIndex: aIdx,
          row: r,
          itemIndex: i,
          inventoryDataIndex: flatIndex,
          itemData: itemData,
          itemId: itemData ? itemData.id : null,
          itemName: itemData ? itemData.name : null,
          itemDescription: itemData ? itemData.Description : null,
          itemSrc: itemData ? itemData.src : null,
          imageKey: imageKey,
          color: itemData ? null : fallbackColor,
          fallbackColor: fallbackColor,
          pickedUp: false,
          priceCents: priceCents
        });
      }
    }
  }
}

function keyPressed()  { 
  // If a special item overlay is showing, any key press closes it
  if (specialItemOverlay) {
    specialItemOverlay = null;
    return;
  }
  if (receiptOverlay) {
    receiptOverlay = null;
    return;
  }
  
  keysDown[keyCode] = true;
  
  // Check for door interaction (E key or Space)
  if (keyCode === 69 || keyCode === 32) { // E or Space
  // If already in NPC dialogue, advance or close
    if (npcDialogue !== null) {
      npcDialogue.lineIndex++;
      if (npcDialogue.lineIndex >= npcDialogue.lines.length) {
        npcDialogue = null;
      }
    } else {
      // Try interactions in priority order For outside we route
      // place/take actions to the truck handlers so the truck acts
      // like a portable cash register.
      if (!checkDoorInteraction()) {
        if (!checkItemPickup()) {
          if (isOutside) {
            if (!checkPlaceItemOnTruck()) {
              if (!checkTakeItemFromTruck()) {
                if (!checkDiscardItemAtTrash()) {
                  checkTalkToNPC();
                }
              }
            }
          } else {
            if (!checkPlaceItemOnCounter()) {
              if (!checkTakeItemFromCounter()) {
                if (!checkDiscardItemAtTrash()) {
                  checkTalkToNPC();
                }
              }
            }
          }
        }
      }
    }
  }

    
    // Inventory selection
  // - Tab cycles through all items
  // - 1-9 select first 9 items
  // - 0 selects the 10th item
  if (keyCode === 9) { // Tab
    if (playerInventory.length > 0) {
      selectedInventoryIndex = (selectedInventoryIndex + 1) % playerInventory.length;
    }
  } else if (keyCode >= 49 && keyCode <= 57) { // 1-9
    const idx = keyCode - 49;
    if (idx < playerInventory.length) selectedInventoryIndex = idx;
  } else if (keyCode === 48) { // 0 => 10th
    const idx = 9;
    if (idx < playerInventory.length) selectedInventoryIndex = idx;
  }
}
function keyReleased() { keysDown[keyCode] = false; }

function mousePressed() {
  if (specialItemOverlay) {
    specialItemOverlay = null;
    return false;
  }
  if (receiptOverlay) {
    receiptOverlay = null;
    return false;
  }
  if (isOutside || counterItems.length === 0) return false;

  const bx = mouseX / SCALE;
  const by = mouseY / SCALE;
  const counterTopY = COUNTER.y - 18;
  const counterBottomY = COUNTER.y + COUNTER.h;
  if (bx >= COUNTER.x && bx <= COUNTER.x + COUNTER.w && by >= counterTopY && by <= counterBottomY) {
    openCounterReceipt();
    return false;
  }
  return false;
}

function draw() {
  updatePlayer();
  updateNPC();
  
  buf.background(0);

  if (!isOutside) {
     // NOTE: Walls and floor removed to allow a background image to be used
    // as the store backdrop. If you load an image into `backgroundImage` in
    // `preload()`, it will be drawn here to fill the buffer. Otherwise we
    // leave the background empty (only the ceiling/lights/sign/etc. are drawn).
    if (backgroundImage) {
      buf.image(backgroundImage, 0, 0, BUFFER_W, BUFFER_H);
    }
    
    //Inside of Store
    drawAisles(buf);
    drawNPC(buf);
    drawCounter(buf);
    drawDoor(buf);
    drawExtras(buf);
  } else {
    // Outside the store
    drawOutsideScene(buf);
  }
  
  drawPlayer(buf);
  drawInventory(buf);
  
  // Full-screen overlays last, on top of everything
  drawSpecialItemOverlay(buf);
  drawReceiptOverlay(buf);
  drawAssetDebugOverlay(buf);

  // Draw any queued speech bubbles on top of everything else.
  // These were collected during NPC drawing earlier in the frame.
  for (const sb of speechBubbleQueue) {
    drawSpeechBubble(buf, sb.x, sb.y, sb.text);
  }
  // Clear the queue for the next frame
  speechBubbleQueue.length = 0;
  
  // blit the tiny buffer onto the big canvas — instant pixel art
  image(buf, 0, 0, width, height);
}

function drawAssetDebugOverlay(g) {
  if (assetLoadErrors.length === 0) return;

  const visibleErrors = assetLoadErrors.slice(0, 4);
  const lineHeight = 6;
  const boxHeight = 6 + visibleErrors.length * lineHeight;

  g.noStroke();
  g.fill(120, 20, 20, 220);
  g.rect(4, BUFFER_H - boxHeight - 4, BUFFER_W - 8, boxHeight, 2);

  g.fill(255);
  g.textAlign(LEFT, TOP);
  g.textFont('monospace');
  g.textSize(5);
  g.text("Asset load failed:", 7, BUFFER_H - boxHeight - 1);

  for (let i = 0; i < visibleErrors.length; i++) {
    const lineY = BUFFER_H - boxHeight + 4 + i * lineHeight;
    g.text(visibleErrors[i].path, 7, lineY);
  }
}

// ── draw helpers ─────────────────────────────────────────────

function drawCeiling(g) {
  g.noStroke();
  g.fill(...COL.ceiling);
  g.rect(0, 0, BUFFER_W, WALL_TOP_Y);
}

function drawWalls(g) {
  g.noStroke();
  // upper wall
  g.fill(...COL.wallTop);
  g.rect(0, WALL_TOP_Y, BUFFER_W, WALL_TRIM_Y - WALL_TOP_Y);
  // trim
  g.fill(...COL.wallTrim);
  g.rect(0, WALL_TRIM_Y, BUFFER_W, WALL_BOTTOM_Y - WALL_TRIM_Y);
  // lower wall
  g.fill(...COL.wallBottom);
  g.rect(0, WALL_BOTTOM_Y, BUFFER_W, FLOOR_Y - WALL_BOTTOM_Y);
}

function drawFloor(g) {
  g.noStroke();
  g.fill(...COL.floor);
  g.rect(0, FLOOR_Y, BUFFER_W, BUFFER_H - FLOOR_Y);
  // tile grid
  g.stroke(...COL.floorLine);
  g.strokeWeight(1);
  for (let x = 0; x < BUFFER_W; x += TILE_SIZE) {
    g.line(x, FLOOR_Y, x, BUFFER_H);
  }
  for (let y = FLOOR_Y; y < BUFFER_H; y += TILE_SIZE) {
    g.line(0, y, BUFFER_W, y);
  }
  g.noStroke();
}

function drawOutsideScene(g) {
  g.noStroke();
  const storefront = getOutsideStorefrontConfig();
  
  // Background: either use an outside background image (if provided) or
  // fall back to the simple grass fill.
  if (BackgrassImage) {
    g.image(BackgrassImage, 0, 0, BUFFER_W, BUFFER_H);
  } else {
    //Grass
    g.fill(90, 170, 90);
    g.rect(0, 0, BUFFER_W, BUFFER_H);
  }
  // Store front facade behind the door area
  const facadeX = storefront.facadeX;
  const facadeY = storefront.facadeY;
  const facadeW = storefront.facadeW;
  const facadeH = storefront.facadeH;
  
  g.fill(...COL.wallBottom);
  g.rect(facadeX, facadeY, facadeW, facadeH);
  g.fill(...COL.wallTrim);
  g.rect(facadeX, facadeY, facadeW, 3);
  
  // Reuse the same door and mat drawing for the entrance
  drawDoor(g);
  
  // Simple farmers' market stands in front of the store
  const standW = storefront.standWidth;
  const standH = storefront.standHeight;
  const standY = storefront.standY;
  const stands = storefront.stands;
  
 for (let si = 0; si < stands.length; si++) {
    const s = stands[si];
   
    // Draw the vendor NPC behind the stand so they appear under the
    // canopy and crates (NPC drawn first = rendered behind following items).
    const npcCfg = getOutsideNPCConfig(si);
    if (npcCfg) {
      const npcX = Math.round(s.x + standW / 2 - NPC.w / 2);
      const npcY = Math.round(standY - NPC.h + 7);
      const ch = Object.assign({}, npcCfg, { x: npcX, y: npcY, w: NPC.w, h: NPC.h, vendorIndex: si });
      drawNPC(g, ch);
    }
   
    // wooden table
    g.fill(150, 100, 60);
    g.rect(s.x, standY, standW, standH);
    // legs
    g.fill(110, 70, 40);
    g.rect(s.x + 3, standY + standH, 3, 5);
    g.rect(s.x + standW - 6, standY + standH, 3, 5);

    // canopy
    const canopyY = standY - storefront.canopyOffsetY;
    g.fill(...s.canopy);
    g.rect(s.x, canopyY, standW, 6);
    // stripes
    g.fill(...s.stripe);
    for (let x = s.x; x < s.x + standW; x += 6) {
      g.rect(x, canopyY, 3, 6);
    }
    
     // Draw bushes and flowers (from OUTSIDE_PLANTS)
  for (const p of OUTSIDE_PLANTS) {
    if (p.type === 'bush') {
      // Draw a few overlapping ellipses to make a bushy shape
      const cx = Math.round(p.x + p.w / 2);
      const cy = Math.round(p.y + p.h / 2);
      const leafColor = [60, 140, 80];
      g.noStroke();
      g.fill(...leafColor);
      g.ellipse(cx - Math.round(p.w * 0.25), cy, Math.round(p.w * 0.6), p.h);
      g.ellipse(cx + Math.round(p.w * 0.25), cy, Math.round(p.w * 0.6), p.h);
      g.ellipse(cx, cy - 1, Math.round(p.w * 0.7), Math.round(p.h * 0.9));
      // subtle darker base
      g.fill(40, 110, 60);
      g.rect(p.x, p.y + p.h - 2, p.w, 2);
    } else if (p.type === 'flowers') {
      // Draw small flower stems and petals
      const stemColor = [60, 120, 60];
      const petalColors = p.colors || [[255,150,150],[255,220,80]];
      const perRow = 3;
      const spacing = Math.max(2, Math.floor(p.w / perRow));
      for (let i = 0; i < perRow; i++) {
        const fx = p.x + 1 + i * spacing;
        const fy = p.y + p.h - 2;
        // stem
        g.fill(...stemColor);
        g.rect(fx, fy - 5, 1, 5);
        // petals (simple small circle)
        const pc = petalColors[i % petalColors.length];
        g.fill(...pc);
        g.ellipse(fx + 0.5, fy - 6, 3, 3);
        // center
        g.fill(220, 180, 60);
        g.ellipse(fx + 0.5, fy - 6, 1.5, 1.5);
      }
    }
  }

    // simple crates of produce on the table
    const crateW = 8;
    const crateH = 4;
    const crateY = standY + 2;
    const crateColors = [
      [235, 200, 80],  // yellow (corn / squash)
      [210, 70, 70],   // red (tomatoes)
      [90, 170, 90],   // green (lettuce)
      [240, 160, 90],  // orange (carrots)
    ];
    for (let i = 0; i < 3; i++) {
      const cx = s.x + 3 + i * (crateW + 3);
      //Create Crate
      g.fill(120, 80, 40);
      g.rect(cx, crateY + 2, crateW, crateH); // crate
      
      // create or reuse crate item entry (used for picking up). Match by
      // position and imageKey so we keep pickedUp state between frames.
      const crateItemData = getStoreInventoryItemAt(i);
      const fk = getItemImageKey(crateItemData, `crate-item-${i}`);
      const colorFallback = crateColors[i % crateColors.length];
      const cx1 = cx + 1;
      const cy1 = crateY + 1;
      let crateItem = outsideCrateItems.find(it => it.x === cx1 && it.y === cy1 && it.imageKey === fk);
      if (!crateItem) {
        crateItem = {
          x: cx1,
          y: cy1,
          w: crateW - 2,
          h: crateH - 2,
          imageKey: fk,
          itemData: crateItemData,
          color: colorFallback,
          pickedUp: false,
          priceCents: crateItemData && typeof crateItemData.price === "number"
            ? Math.round(crateItemData.price * 100)
            : 75
        };
        outsideCrateItems.push(crateItem);
      }

      // Draw produce only if not picked up
      if (!crateItem.pickedUp) {
        const fruitImg = getItemImage(crateItem);
        if (fruitImg) {
          const innerW = crateItem.w;
          const innerH = crateItem.h;
          const baseScale = Math.min(innerW / fruitImg.width, innerH / fruitImg.height);
          const scaleMultiplier = CRATE_FRUIT_SCALE; // configurable
          const scale = baseScale * scaleMultiplier;
          const dw = Math.max(1, Math.round(fruitImg.width * scale));
          const dh = Math.max(1, Math.round(fruitImg.height * scale));
          const dx = Math.round(crateItem.x + (innerW - dw) / 2);
          const dy = Math.round(crateItem.y + (innerH - dh) / 2);
          g.image(fruitImg, dx, dy, dw, dh);
        } else {
          g.fill(...crateItem.color);
          g.rect(crateItem.x, crateItem.y, crateItem.w, crateItem.h);
        }
      }
    }
  }
  
  const tr = OUTSIDE_TRUCK;
  if (TruckSprite) {
      buf.image(TruckSprite, tr.x-18, tr.y-15, tr.w*1.6, tr.h*2.2);
    } else { 
   // Draw a small Japanese-style kei truck parked on the right side
  // truck bed
  g.noStroke();
  g.fill(...tr.bedColor);
  g.rect(tr.x, tr.y + 2, tr.w, tr.h - 2, 1);
  
  // cab (wider now, uses cabW)
  const cabX = tr.x - (tr.cabW || 6);
  g.fill(...tr.cabColor);
  g.rect(cabX, tr.y, (tr.cabW || 6), tr.h - 1, 1);

  // windshield / headlight accents (approx centered on cab)
  g.fill(255, 255, 240);
  const winW = Math.max(2, Math.round((tr.cabW || 6) * 0.5));
  const winH = Math.max(2, tr.h - 5);
  g.rect(cabX + Math.round(((tr.cabW || 6) - winW) / 2), tr.y + 1, winW, winH);

  // wheels
  const wr = tr.wheelR || 4;
  g.fill(...tr.wheelColor);
  g.ellipse(tr.x + Math.round(tr.w * 0.15), tr.y + tr.h, wr, wr);
  g.ellipse(tr.x + tr.w - Math.round(tr.w * 0.15), tr.y + tr.h, wr, wr);
    }

  // draw any items placed on the truck bed
  if (truckItems && truckItems.length > 0) {
    for (const it of truckItems) {
      const img = getItemImage(it);
      if (img) {
        // Scale to fit the item cell on the truck bed. Don't forcibly upscale
        // large source images — follow the same approach as drawInventory().
        const targetW = it.w || 6;
        const targetH = it.h || 6;
        const baseScale = Math.min(targetW / img.width, targetH / img.height);
        const scale = baseScale * 1.05; // slight overscale so it reads well
        const dw = Math.max(1, Math.round(img.width * scale));
        const dh = Math.max(1, Math.round(img.height * scale));
        const dx = Math.round((it.x + 5)+(targetW - dw) / 2);
        const dy = Math.round((it.y + TRUCK_ITEM_OFFSET_Y) + (targetH - dh) / 2);
        g.image(img, dx, dy, dw, dh);
      } else {
        g.fill(...(it.color || [200,150,120]));
        g.noStroke();
       g.rect(it.x, it.y + TRUCK_ITEM_OFFSET_Y, it.w || 6, it.h || 6, 1);
      }
    }
  }
  
  // small money display on the truck bed (shows the truck's collected total)
  const pcW = Math.min(22, Math.max(14, Math.round(tr.w * 0.5)));
  const pcH = Math.max(5, tr.h - 6);
  const pcX = tr.x + Math.round((tr.w - pcW) / 2);
  const pcY = tr.y + Math.round((tr.h - pcH) / 2);
  g.fill(30);
  g.rect(pcX, pcY, pcW, pcH, 1);
  g.fill(255);
  g.textAlign(CENTER, CENTER);
  g.textFont('monospace');
  g.textSize(6);
  const priceStr = `$${(truckMoneyCents / 100).toFixed(2)}`;
  g.text(priceStr, pcX + Math.round(pcW / 2), pcY + Math.round(pcH / 2));
  
  // Draw the giant apple tree last so it appears above bushes, stands,
  // crates and other outside decorations.
  const t = OUTSIDE_TREE;
  // trunk
  const trunkX = Math.round(t.x + t.canopyW / 2 - t.trunkW / 2);
  const trunkY = Math.round(t.y + t.canopyH - t.trunkH + 10);
  g.fill(120, 80, 40);
  g.noStroke();
  g.rect(trunkX, trunkY, t.trunkW, t.trunkH);
  // canopy (a few overlapping ellipses for a big leafy shape)
  const canopyCX = Math.round(t.x + t.canopyW / 2);
  const canopyCY = Math.round(t.y + t.canopyH / 2);
  g.fill(60, 140, 80);
  g.ellipse(canopyCX, canopyCY, t.canopyW, t.canopyH);
  g.fill(45, 120, 60);
  g.ellipse(canopyCX - 6, canopyCY + 2, Math.round(t.canopyW * 0.7), Math.round(t.canopyH * 0.8));
  g.ellipse(canopyCX + 6, canopyCY - 2, Math.round(t.canopyW * 0.7), Math.round(t.canopyH * 0.9));

  // populate outsideTreeApples (persisting pickedUp state by position)
  const appleW = 5, appleH = 5;
  const radius = Math.min(t.canopyW, t.canopyH) / 2 - 6;
  for (let i = 0; i < t.appleCount; i++) {
    const angle = (i / t.appleCount) * Math.PI * 1.6 + 0.3;
    const ax = Math.round(canopyCX + Math.cos(angle) * radius);
    const ay = Math.round(canopyCY + Math.sin(angle) * radius * 0.8);
    const appleItemData = getStoreInventoryItemByName("Apple");
    const appleImageKey = getItemImageKey(appleItemData, "tree-apple");
    let a = outsideTreeApples.find(it => it.x === ax && it.y === ay && it.imageKey === appleImageKey);
    if (!a) {
      a = {
        x: ax,
        y: ay,
        w: appleW,
        h: appleH,
        imageKey: appleImageKey,
        itemData: appleItemData,
        color: [220, 80, 80],
        pickedUp: false,
        priceCents: appleItemData && typeof appleItemData.price === "number"
          ? Math.round(appleItemData.price * 100)
          : 65
      };
      outsideTreeApples.push(a);
    }
    if (!a.pickedUp) {
      const img = getItemImage(a);
      if (img) {
        const baseScale = Math.min(a.w / img.width, a.h / img.height);
        const scale = baseScale * 1.2;
        const dw = Math.max(1, Math.round(img.width * scale));
        const dh = Math.max(1, Math.round(img.height * scale));
        const dx = Math.round(a.x - dw / 2);
        const dy = Math.round(a.y - dh / 2);
        g.image(img, dx, dy, dw, dh);
      } else {
        g.fill(...a.color);
        g.ellipse(a.x + a.w/2, a.y + a.h/2, a.w, a.h);
      }
    }
  }

}



function drawSign(g) {
  g.fill(...COL.sign);
  g.noStroke();
  g.rect(SIGN.x, SIGN.y, SIGN.w, SIGN.h, 1);

  // draw chunky text manually (5×5‑ish bitmap font is too complex,
  // so we just use p5's built‑in text at tiny size — still pixelates)
  g.fill(...COL.signText);
  g.textSize(8);
  g.textAlign(CENTER, CENTER);
  
  g.textFont('monospace'); // Use monospace for sharper rendering
  g.text(SIGN.text, Math.round(SIGN.x + SIGN.w / 2), Math.round(SIGN.y + SIGN.h / 2));
  
}

function drawPosters(g) {
  for (const p of POSTERS) {
    // background
    g.noStroke();
    g.fill(...p.bg);
    g.rect(p.x, p.y, p.w, p.h, 1);

    // border
    g.noFill();
    g.stroke(...p.border);
    g.strokeWeight(1);
    g.rect(p.x, p.y, p.w, p.h, 1);
    g.noStroke();

    // text
    if (p.text) {
      g.fill(...p.textColor);
      g.textSize(5);
      g.textAlign(CENTER, CENTER);
      g.textFont('monospace');
      const tx = Math.round(p.x + p.w / 2);
      const ty = Math.round(p.y + p.h / 2);
      g.text(p.text, tx, ty);
    }
  }
}

function drawSpecialItemOverlay(g) {
  if (!specialItemOverlay) return;

  // Darken most of the screen (leave slim margins on the sides)
  g.noStroke();
  g.fill(0, 0, 0, 200);
 const marginX = 6;
  g.rect(marginX, 0, BUFFER_W - marginX * 2, BUFFER_H);

  // Big title at top
  g.fill(255);
  g.textAlign(CENTER, TOP);
  g.textFont('monospace');
  g.textSize(10);
  g.text(specialItemOverlay.title, Math.round(BUFFER_W / 2), 8);

  // Large image in the middle (if available)
  const img = getItemImage(specialItemOverlay);
  if (img) {
    const maxW = BUFFER_W * 0.6;
    const maxH = BUFFER_H * 0.35;
    const scale = Math.min(maxW / img.width, maxH / img.height);
    const dw = Math.max(1, Math.round(img.width * scale));
    const dh = Math.max(1, Math.round(img.height * scale));
    const ix = Math.round((BUFFER_W - dw) / 2);
    const iy = Math.round(BUFFER_H * 0.32 - dh / 2);
    g.image(img, ix, iy, dw, dh);
  }

  // Description text block under the image
  const textTop = Math.round(BUFFER_H * 0.5);
  const textBlockWidth = Math.round(BUFFER_W * 0.72);
  const textX = Math.round((BUFFER_W - textBlockWidth) / 2);
  const approxCharWidth = 4;
  const maxCharsPerLine = Math.max(26, Math.floor(textBlockWidth / approxCharWidth));
  const lines = wrapSpeechText(specialItemOverlay.text, maxCharsPerLine);
  const lineHeight = 7;
  g.fill(255);
  g.textAlign(LEFT, TOP);
  g.textSize(6);
  for (let i = 0; i < lines.length; i++) {
    const ty = textTop + i * lineHeight;
    g.text(lines[i], textX, ty);
  }

  // Small hint at the bottom
  g.textSize(5);
  g.textAlign(CENTER, BOTTOM);
  g.fill(200);
  g.text("Press any key to close", Math.round(BUFFER_W / 2), BUFFER_H - 4);
}

function drawReceiptOverlay(g) {
  if (!receiptOverlay) return;

  const boxW = Math.round(BUFFER_W * 0.68);
  const boxH = Math.round(BUFFER_H * 0.72);
  const boxX = Math.round((BUFFER_W - boxW) / 2);
  const boxY = Math.round((BUFFER_H - boxH) / 2);
  const titleY = boxY + 8;
  const lineStartY = boxY + 24;
  const lineHeight = 10;
  const nameX = boxX + 10;
  const priceX = boxX + boxW - 20;
  const emotionX = boxX + boxW - 72;
  const visibleEntries = receiptOverlay.entries.slice(0, 6);

  g.noStroke();
  g.fill(0, 0, 0, 190);
  g.rect(0, 0, BUFFER_W, BUFFER_H);

  g.fill(248, 240, 220);
  g.rect(boxX, boxY, boxW, boxH, 2);
  g.stroke(120, 100, 70);
  g.noFill();
  g.rect(boxX, boxY, boxW, boxH, 2);

  g.noStroke();
  g.fill(70, 50, 30);
  g.textFont('monospace');
  g.textAlign(CENTER, TOP);
  g.textSize(8);
  g.text(receiptOverlay.title, Math.round(BUFFER_W / 2), titleY);

  g.stroke(170, 150, 120);
  g.line(boxX + 8, boxY + 20, boxX + boxW - 8, boxY + 20);
  g.line(boxX + 8, boxY + boxH - 22, boxX + boxW - 8, boxY + boxH - 22);

  g.noStroke();
  g.fill(60, 45, 25);
  g.textSize(5);
  g.textAlign(LEFT, TOP);
  g.text("Item", nameX, boxY + 22);
  g.textAlign(RIGHT, TOP);
  g.text("Mood", emotionX, boxY + 22);
  g.text("Price", priceX, boxY + 22);
  g.textAlign(LEFT, TOP);
  for (let i = 0; i < visibleEntries.length; i++) {
    const entry = visibleEntries[i];
    const lineY = lineStartY + 8 + i * lineHeight;
    const lineLabel = entry.quantity > 1
      ? `${entry.name} x${entry.quantity}`
      : entry.name;
    g.text(lineLabel, nameX, lineY);
    drawEmotionFace(g, entry.emotionalValue, emotionX - 10, lineY + 2, 7);
    if (entry.quantity > 1) {
      g.textAlign(RIGHT, TOP);
      g.text(`x${entry.quantity}`, emotionX, lineY);
    }
    g.text(formatPriceCents(entry.priceCents * entry.quantity), priceX, lineY);
    g.textAlign(LEFT, TOP);
  }

  if (receiptOverlay.entries.length > visibleEntries.length) {
    g.fill(100, 80, 55);
    g.text(`+${receiptOverlay.entries.length - visibleEntries.length} more`, nameX, lineStartY + 8 + visibleEntries.length * lineHeight);
  }

  g.fill(60, 45, 25);
  g.textSize(6);
  g.textAlign(LEFT, TOP);
  g.text("EMOTIONAL COST", nameX, boxY + boxH - 30);
  const averageEmotion = typeof receiptOverlay.emotionalAverage === "number"
    ? receiptOverlay.emotionalAverage
    : 0;
  drawEmotionFace(g, averageEmotion, priceX - 6, boxY + boxH - 30, 14);
  g.textAlign(LEFT, TOP);
  g.text("TOTAL", nameX, boxY + boxH - 18);
  g.textAlign(RIGHT, TOP);
  g.text(formatPriceCents(receiptOverlay.totalCents), priceX, boxY + boxH - 18);

  g.fill(120, 100, 75);
  g.textSize(5);
  g.textAlign(CENTER, BOTTOM);
  g.text("Press any key or click to close", Math.round(BUFFER_W / 2), boxY + boxH - 6);
}

function drawAisles(g) {
  for (const a of AISLES) {
   // If a shelf prop image is provided, draw that for the whole aisle
    if (shelfPropImage) {
      g.image(shelfPropImage, a.x, a.y, a.w, a.h);
    } else {
      const rowH = a.h / a.rows;
      for (let r = 0; r < a.rows; r++) {
        const ry = a.y + r * rowH;

      // shelf plank
      g.fill(...COL.shelf);
      g.noStroke();
      g.rect(a.x, ry + rowH - 3, a.w, 3);

      // shelf edge / lip
      g.fill(...COL.shelfEdge);
      g.rect(a.x, ry + rowH - 1, a.w, 1);

    }
    // shelf legs
    g.fill(...COL.shelfLeg);
    g.rect(a.x,          a.y + a.h, 2, 4);
    g.rect(a.x + a.w - 2, a.y + a.h, 2, 4);
    }
  }
  
  // Draw items that haven't been picked up
  for (const item of aisleItems) {
    if (!item.pickedUp) {
      const img = getItemImage(item);

      // custom image (if provided), otherwise fallback to colored box
      if (img) {
        // Give shelf fruit a minimum on-screen size so it stays readable.
        const minShelfSprite = 10;
        const fitScale = Math.min(item.w / img.width, item.h / img.height);
        const minScale = Math.max(minShelfSprite / img.width, minShelfSprite / img.height);
        const scale = Math.max(fitScale * 1.7, minScale);
        const dw = Math.max(1, Math.round(img.width * scale));
        const dh = Math.max(1, Math.round(img.height * scale));
        const dx = Math.round(item.x + (item.w - dw) / 2);
        const dy = Math.round(item.y + (item.h - dh) / 2);
        g.image(img, dx, dy, dw, dh);
      } else {
      // Only draw a box fallback if this slot has no JSON-backed fruit data.
      const fallbackColor = item.color || item.fallbackColor;
      if (fallbackColor) {
        g.fill(...fallbackColor);
        g.noStroke();
        g.rect(item.x, item.y, item.w, item.h);
      }
      }

      const priceLabel = formatPriceCents(item.priceCents);
      if (priceLabel) {
        const tagW = Math.max(10, priceLabel.length * 3);
        const tagH = 5;
        const aisle = AISLES[item.aisleIndex] || null;
        const itemsPerRow = aisle && typeof aisle.itemsPerRow === "number" ? aisle.itemsPerRow : 1;
        const centerCol = (itemsPerRow - 1) / 2;
        const colOffset = (item.itemIndex - centerCol) * 4;
        const tagX = Math.round(item.x + item.w / 2 - tagW / 2 + colOffset);
        const tagY = Math.round(item.y + item.h + 4);
        g.noStroke();
        g.fill(250, 245, 225);
        g.rect(tagX, tagY, tagW, tagH, 1);
        g.stroke(120, 100, 70);
        g.noFill();
        g.rect(tagX, tagY, tagW, tagH, 1);
        g.noStroke();
        g.fill(60, 45, 25);
        g.textFont('monospace');
        g.textSize(4);
        g.textAlign(CENTER, CENTER);
        g.text(priceLabel, Math.round(tagX + tagW / 2), Math.round(tagY + tagH / 2));
      }
    }
  }
}

function drawCounter(g) {
  // front face
  g.fill(...COL.counterFront);
  g.noStroke();
  g.rect(COUNTER.x, COUNTER.y + 4, COUNTER.w, COUNTER.h - 4);

  // top surface
  g.fill(...COL.counter);
  g.rect(COUNTER.x, COUNTER.y, COUNTER.w, 4);

  // register
  const rx = COUNTER.x + 6;
  const ry = COUNTER.y - 10;
  g.fill(...COL.register);
  g.rect(rx, ry, 14, 10);
  // screen
  g.fill(...COL.registerScreen);
  g.rect(rx + 2, ry + 1, 10, 5);
  
  // money display on the register screen
  g.fill(0, 60, 0);
  g.textSize(4);
  g.textAlign(RIGHT, CENTER);
  g.textFont('monospace');
  const totalDollars = (moneyTotalCents / 100).toFixed(2);
  g.text(`$${totalDollars}`, Math.round(rx + 11.5), Math.round(ry + 3.5));
  
  // keypad dots
  g.fill(60);
  for (let kr = 0; kr < 2; kr++) {
    for (let kc = 0; kc < 3; kc++) {
      g.rect(rx + 3 + kc * 3, ry + 7 + kr * 1.5, 1, 1);
    }
  }
  
  // Draw items placed on counter
  for (const item of counterItems) {
    const img = getItemImage(item);
    if (img) {
      const slotSize = 6;
      const baseScale = Math.min(slotSize / img.width, slotSize / img.height);
      const scale = baseScale * 1.1;
      const dw = Math.max(1, Math.round(img.width * scale));
      const dh = Math.max(1, Math.round(img.height * scale));
      const ix = Math.round(item.x + (slotSize - dw) / 2);
      const iy = Math.round(item.y + (slotSize - dh) / 2);
      g.image(img, ix, iy, dw, dh);
    } else {
    g.fill(...item.color);
    g.noStroke();
    g.rect(item.x, item.y, 6, 6);
    }
  }
  
}

function drawDoor(g) {
  const d = DOOR;
  // frame
  g.fill(...COL.doorFrame);
  g.noStroke();
  g.rect(d.x - 2, d.y - 2, d.w + 4, d.h + 2);

  if (doorOpen) {
    // door is open — draw it shifted to the right
    const openOffset = d.w - 4; // how much the door slides open
    
    // glass (shifted)
    g.fill(...COL.door);
    g.rect(d.x + openOffset, d.y, d.w, d.h);

    // glare streak (shifted)
    g.fill(255, 255, 255, 60);
    g.rect(d.x + openOffset + 4, d.y + 3, 3, d.h - 6);

    // handle (shifted)
    g.fill(200);
    g.rect(d.x + openOffset + d.w - 5, d.y + d.h / 2 - 2, 2, 4);
  } else {
    // door is closed — normal position
    // glass
    g.fill(...COL.door);
    g.rect(d.x, d.y, d.w, d.h);

    // glare streak
    g.fill(255, 255, 255, 60);
    g.rect(d.x + 4, d.y + 3, 3, d.h - 6);

    // handle
    g.fill(200);
    g.rect(d.x + d.w - 5, d.y + d.h / 2 - 2, 2, 4);
  }

  // welcome mat
  g.fill(...COL.mat);
  g.rect(d.x + 2, d.y + d.h, d.w - 4, 4);
}

function isPlayerNearDoor() {
  // Check if player is within interaction range of the door
  const px = player.x + PLAYER.w / 2;
  const py = player.y + PLAYER.h / 2;
  const dx = DOOR.x + DOOR.w / 2;
  const dy = DOOR.y + DOOR.h / 2;
  
  const dist = Math.sqrt((px - dx) ** 2 + (py - dy) ** 2);
  return dist < 30; // interaction range
}

function checkDoorInteraction() {
  if (isPlayerNearDoor()) {
    doorOpen = !doorOpen;
     return true; // Interaction happened
  }
  return false; // No interaction
}

function updateInsideOutsideTransition() {
  if (!doorOpen) return;
  
  // Use player's feet position for doorway checks
  const feetX = player.x + PLAYER.w / 2;
  const feetY = player.y + PLAYER.h;
  
  const doorLeft = DOOR.x;
  const doorRight = DOOR.x + DOOR.w;
  const doorTop = DOOR.y;
  const doorBottom = DOOR.y + DOOR.h;
  
  const withinDoorX = feetX >= doorLeft && feetX <= doorRight;
  
  if (!withinDoorX) return;
  
  // Crossing from inside to outside: feet pass below the door bottom
  if (!isOutside && feetY > doorBottom + 1) {
    isOutside = true;
    // Place player just outside the door on the sidewalk
    player.y = doorBottom + 2 - PLAYER.h;
  }
  // Crossing from outside back inside: feet move up into doorway area
  else if (isOutside && feetY < doorBottom - 2 && feetY >= doorTop) {
    isOutside = false;
    // Place player just inside the store
    player.y = doorBottom - PLAYER.h;
  }
}

function checkItemPickup() {
  
  // Don't allow pickup if inventory is full
  if (playerInventory.length >= MAX_INVENTORY_SIZE) {
     return false;
  }
  
  const px = player.x + PLAYER.w / 2;
  const py = player.y + PLAYER.h / 2;
  
  // Only allow picking shelf/aisle items when the player is inside the store.
  // This prevents accidentally grabbing the colored boxes drawn on outside
  // market stands. When outside, only crate items (outsideCrateItems) are
  // considered for pickup below.
  if (!isOutside) {
    for (const item of aisleItems) {
      if (item.pickedUp) continue;
      
      // Check if player is near this item
      const itemCenterX = item.x + item.w / 2;
      const itemCenterY = item.y + item.h / 2;
      const dist = Math.sqrt((px - itemCenterX) ** 2 + (py - itemCenterY) ** 2);
      
      if (dist < 20) { // pickup range
        item.pickedUp = true;
        const itemData = getShelfItemData(item);
        const key = item.imageKey || `${item.aisleIndex}:${item.row}:${item.itemIndex}`;
        const img = getItemImage(item);
        // Debug: report which key we're picking and whether the image is loaded
        console.log(`Picking aisle item: key=${key}, imageLoaded=${!!img}`);
        playerInventory.push({
          color: item.color,
          pickedUpAt: frameCount,
          emotionalValue: getItemEmotionalValue(itemData),
          itemName: itemData ? itemData.name : null,
          imageKey: img ? key : null,
          priceCents: item.priceCents
        });
        if (shouldShowShelfItemOverlay(itemData)) {
          specialItemOverlay = createSpecialOverlay(img ? key : null, itemData);
        }
        return true; // Item picked up
      }
    }
  }
  
  // If outside, also allow picking up items from the market crates
  if (isOutside) {
    for (const c of outsideCrateItems) {
      if (c.pickedUp) continue;
       // Only allow picking if the crate contains a real image (not a plain colored box)
      const img = getItemImage(c);
      if (!img) continue;
      const itemCenterX = c.x + c.w / 2;
      const itemCenterY = c.y + c.h / 2;
      const dist = Math.sqrt((px - itemCenterX) ** 2 + (py - itemCenterY) ** 2);
      if (dist < 20) {
        c.pickedUp = true;
        // Debug: log crate pickup key and whether shelfImages has it
        console.log(`Picking crate item: key=${c.imageKey}, imageLoaded=${!!shelfImages[c.imageKey]}`);
        playerInventory.push({
          color: c.color,
          pickedUpAt: frameCount,
          emotionalValue: getItemEmotionalValue(c.itemData),
          itemName: c.itemData ? c.itemData.name : null,
          imageKey: c.imageKey,
          priceCents: c.priceCents
        });
        specialItemOverlay = createSpecialOverlay(c.imageKey, c.itemData || null);
        return true;
      }
    }
      // Also allow picking apples from the giant outside tree (if image exists)
    for (const a of outsideTreeApples) {
      if (a.pickedUp) continue;
      const img = getItemImage(a);
      if (!img) continue;
      const itemCenterX = a.x + a.w / 2;
      const itemCenterY = a.y + a.h / 2;
      const dist = Math.sqrt((px - itemCenterX) ** 2 + (py - itemCenterY) ** 2);
      if (dist < 22) {
        a.pickedUp = true;
        console.log(`Picking tree apple: key=${a.imageKey}, imageLoaded=${!!shelfImages[a.imageKey]}`);
        playerInventory.push({ color: a.color, pickedUpAt: frameCount, emotionalValue: getItemEmotionalValue(a.itemData), itemName: a.itemData ? a.itemData.name : null, imageKey: a.imageKey, priceCents: a.priceCents });
        specialItemOverlay = createSpecialOverlay(a.imageKey, a.itemData || null);
        return true;
      }
    }
    
  }
  return false; // No item picked up
}

function isPlayerNearCounter() {
  const px = player.x + PLAYER.w / 2;
  const py = player.y + PLAYER.h / 2;
  const cx = COUNTER.x + COUNTER.w / 2;
  const cy = COUNTER.y + COUNTER.h / 2;
  
  const dist = Math.sqrt((px - cx) ** 2 + (py - cy) ** 2);
  return dist < 25; // interaction range
}

function isPlayerNearTrashCan() {
  const trash = EXTRAS[TRASH_CAN_INDEX];
  const px = player.x + PLAYER.w / 2;
  const py = player.y + PLAYER.h / 2;
  const tx = trash.x + trash.w / 2;
  const ty = trash.y + trash.h / 2;
  const dist = Math.sqrt((px - tx) ** 2 + (py - ty) ** 2);
  return dist < 20;
}


function isPlayerNearTruck() {
  if (!OUTSIDE_TRUCK) return false;
  const tr = OUTSIDE_TRUCK;
  const px = player.x + PLAYER.w / 2;
  const py = player.y + PLAYER.h / 2;
  const tx = tr.x + tr.w / 2;
  const ty = tr.y + tr.h / 2;
  const dist = Math.sqrt((px - tx) ** 2 + (py - ty) ** 2);
  return dist < 36; // interaction range for truck
}

function checkPlaceItemOnTruck() {
  // Only works when outside
  if (!isOutside) return false;
  if (!isPlayerNearTruck() || playerInventory.length === 0) return false;

  // Choose item to place from inventory (selected or last)
  let itemToPlace;
  let itemIndex;
  if (selectedInventoryIndex >= 0 && selectedInventoryIndex < playerInventory.length) {
    itemIndex = selectedInventoryIndex;
    itemToPlace = playerInventory[itemIndex];
  } else {
    itemIndex = playerInventory.length - 1;
    itemToPlace = playerInventory[itemIndex];
  }

  const tr = OUTSIDE_TRUCK;
  const itemSize = 3;
  const spacing = 2;
  const itemsPerRow = Math.max(1, Math.floor((tr.w - 4) / (itemSize + spacing)));
  const itemCount = truckItems.length;
  const row = Math.floor(itemCount / itemsPerRow);
  const col = itemCount % itemsPerRow;
  if (row >= 3) return false; // limit rows on truck bed

  const x = tr.x + 2 + col * (itemSize + spacing);
  const y = tr.y + 2 + row * (itemSize + spacing);

  truckItems.push({ x: x, y: y, color: itemToPlace.color, imageKey: itemToPlace.imageKey || null, priceCents: itemToPlace.priceCents });
  truckMoneyCents += itemToPlace.priceCents;

  // remove from inventory
  playerInventory.splice(itemIndex, 1);
  if (selectedInventoryIndex >= playerInventory.length) selectedInventoryIndex = playerInventory.length - 1;
  if (selectedInventoryIndex < 0 && playerInventory.length > 0) selectedInventoryIndex = 0;

  // small speech bubble feedback
  npcSpeechBubble = { text: "Thanks!", timer: SPEECH_BUBBLE_DURATION };
  return true;
}

function checkTakeItemFromTruck() {
  if (!isOutside) return false;
  if (!isPlayerNearTruck() || truckItems.length === 0 || playerInventory.length >= MAX_INVENTORY_SIZE) return false;

  const item = truckItems.pop();
  playerInventory.push({
    color: item.color,
    pickedUpAt: frameCount,
    imageKey: item.imageKey || null,
    priceCents: item.priceCents
  });
  truckMoneyCents = Math.max(0, truckMoneyCents - item.priceCents);
  return true;
}

function checkDiscardItemAtTrash() {
    // Do not allow discarding while outside
  if (isOutside) return false;
  if (!isPlayerNearTrashCan() || playerInventory.length === 0) {
    return false;
  }
  // Remove selected item, or last item if none selected
  let indexToRemove;
  if (selectedInventoryIndex >= 0 && selectedInventoryIndex < playerInventory.length) {
    indexToRemove = selectedInventoryIndex;
  } else {
    indexToRemove = playerInventory.length - 1;
  }
  playerInventory.splice(indexToRemove, 1);
  if (selectedInventoryIndex >= playerInventory.length) {
    selectedInventoryIndex = playerInventory.length - 1;
  }
  if (selectedInventoryIndex < 0 && playerInventory.length > 0) {
    selectedInventoryIndex = 0;
  }
  return true;
}

function isPlayerNearNPC() {
  const px = player.x + PLAYER.w / 2;
  const py = player.y + PLAYER.h / 2;
  // Check inside-store NPC first
  let nx = NPC.x + NPC.w / 2;
  let ny = NPC.y + NPC.h / 2;
  let dist = Math.sqrt((px - nx) ** 2 + (py - ny) ** 2);
  if (dist < 28) return true;

  // If outside, check any market vendors (computed positions must match
  // those used in drawOutsideScene()).
  if (isOutside) {
    const storefront = getOutsideStorefrontConfig();
    const standW = storefront.standWidth;
    const standY = storefront.standY;
    const standXs = storefront.stands.map(stand => stand.x);
    for (let i = 0; i < standXs.length; i++) {
      const sx = standXs[i];
      const npcX = sx + standW / 2 - NPC.w / 2;
      const npcY = standY - NPC.h - 2;
      const cx = npcX + NPC.w / 2;
      const cy = npcY + NPC.h / 2;
      const d2 = Math.sqrt((px - cx) ** 2 + (py - cy) ** 2);
      if (d2 < 28) return true;
    }
  }
  return false;
}

function checkPlaceItemOnCounter() {
  // Don't place if not near counter, inventory is empty, or player is outside
  if (isOutside) return false;
  if (!isPlayerNearCounter() || playerInventory.length === 0) {
    return false;
  }
  
  // Determine which item to place (selected item, or last item if none selected)
  let itemToPlace;
  let itemIndex;
  
  if (selectedInventoryIndex >= 0 && selectedInventoryIndex < playerInventory.length) {
    itemIndex = selectedInventoryIndex;
    itemToPlace = playerInventory[itemIndex];
  } else {
    // Place the last item if nothing is selected
    itemIndex = playerInventory.length - 1;
    itemToPlace = playerInventory[itemIndex];
  }
  
  // Calculate position on counter (spread items across counter surface)
  const itemSize = 6;
  const spacing = 2;
  const itemsPerRow = Math.floor((COUNTER.w - 4) / (itemSize + spacing));
  const itemCount = counterItems.length;
  const row = Math.floor(itemCount / itemsPerRow);
  const col = itemCount % itemsPerRow;
  
  // Check if there's space on counter (limit to reasonable number)
  if (row >= 3) return false; // Max 3 rows of items
  
  const x = COUNTER.x + 2 + col * (itemSize + spacing);
  const y = COUNTER.y - 2 - row * (itemSize + spacing); // Place above counter surface
  
  // Add item to counter
  counterItems.push({
    x: x,
    y: y,
    color: itemToPlace.color,
    emotionalValue: getItemEmotionalValue(itemToPlace),
    itemName: getItemDisplayName(itemToPlace),
    imageKey: itemToPlace.imageKey || null,
    priceCents: itemToPlace.priceCents
  });
  
  // Increase money total by this item's price
  moneyTotalCents += itemToPlace.priceCents;
  
  // Remove from inventory
  playerInventory.splice(itemIndex, 1);
  
  // Update selected index if needed
  if (selectedInventoryIndex >= playerInventory.length) {
    selectedInventoryIndex = playerInventory.length - 1;
  }
  if (selectedInventoryIndex < 0 && playerInventory.length > 0) {
    selectedInventoryIndex = 0;
  }
  
  // Show NPC speech bubble
  const messages = [
    "Thanks!",
    "Got it!",
    "Next item?",
    "Anything else?",
    "Thank you!"
  ];
  const randomMessage = messages[Math.floor(Math.random() * messages.length)];
  npcSpeechBubble = {
    text: randomMessage,
    timer: SPEECH_BUBBLE_DURATION
  };
  return true;
}

function checkTakeItemFromCounter() {
 // Don't take if outside, not near counter, counter is empty, or inventory is full
  if (isOutside) return false;
  if (!isPlayerNearCounter() || counterItems.length === 0 || playerInventory.length >= MAX_INVENTORY_SIZE) {
    return false;
  }
  
  // Take the last item placed on the counter
  const item = counterItems.pop();
  
  // Add back to inventory
  playerInventory.push({
    color: item.color,
    pickedUpAt: frameCount,
    emotionalValue: getItemEmotionalValue(item),
    itemName: item.itemName || getItemDisplayName(item),
    imageKey: item.imageKey || null,
    priceCents: item.priceCents
  });
  
  // Decrease money total, clamped at 0
   moneyTotalCents = Math.max(0, moneyTotalCents - item.priceCents);
  
  return true;
}

function checkTalkToNPC() {
  if (!isPlayerNearNPC()) return;
  
    // If we're outside, find the nearest vendor and open their dialogue;
  // otherwise open the inside cashier's dialogue.
  if (isOutside) {
    const px = player.x + PLAYER.w / 2;
    const py = player.y + PLAYER.h / 2;
    const storefront = getOutsideStorefrontConfig();
    const standW = storefront.standWidth;
    const standY = storefront.standY;
    const standXs = storefront.stands.map(stand => stand.x);
    let nearest = null;
    let bestDist = Infinity;
    for (let i = 0; i < standXs.length; i++) {
      const sx = standXs[i];
      const npcX = sx + standW / 2 - NPC.w / 2;
      const npcY = standY - NPC.h - 2;
      const cx = npcX + NPC.w / 2;
      const cy = npcY + NPC.h / 2;
      const d = Math.sqrt((px - cx) ** 2 + (py - cy) ** 2);
      if (d < bestDist) {
        bestDist = d;
        nearest = i;
      }
    }
    if (nearest !== null && bestDist < 60) {
      const cfg = getOutsideNPCConfig(nearest);
      if (!cfg) return;
      npcDialogue = { lineIndex: 0, lines: cfg.lines.slice(), speaker: nearest };
      return;
    }
  }

  // Default: inside cashier
  
  npcDialogue = {
    lineIndex: 0,
    lines: getCashierDialogueLines(),
    speaker: 'inside'
  };
}

function drawInventory(g) {
  // Draw inventory in top-left corner
  if (playerInventory.length === 0) return;
  
  const invX = 4;
  const invY = 4;
  const itemSize = 6;
  const spacing = 1;
  const itemsPerRow = 12; // Show 12 items per row
  const maxRows = 5; // Show up to 5 rows (60 items total visible)
  const maxVisible = itemsPerRow * maxRows;
  
  // Calculate grid dimensions
  const totalWidth = (itemSize + spacing) * itemsPerRow - spacing;
  const totalHeight = (itemSize + spacing) * Math.min(Math.ceil(Math.min(playerInventory.length, maxVisible) / itemsPerRow), maxRows) - spacing;
  
  // Background for inventory
  g.fill(0, 0, 0, 150);
  g.noStroke();
  g.rect(invX - 2, invY - 2, (itemSize + spacing) * Math.min(playerInventory.length, 8) - spacing + 4, itemSize + 4);
  
  // Draw items (max 8 visible)
  for (let i = 0; i < Math.min(playerInventory.length, 8); i++) {
    const item = playerInventory[i];
    const row = Math.floor(i / itemsPerRow);
    const col = i % itemsPerRow;
    const x = invX + col * (itemSize + spacing);
    const y = invY + row * (itemSize + spacing);
    
     if (i === selectedInventoryIndex) {
      g.fill(255, 255, 0, 150); // Yellow highlight
      g.rect(x - 1, y - 1, itemSize + 2, itemSize + 2);
    }
    
    const img = getItemImage(item);
    if (img) {
      const baseScale = Math.min(itemSize / img.width, itemSize / img.height);
      const scale = baseScale * 1.1;
      const dw = Math.max(1, Math.round(img.width * scale));
      const dh = Math.max(1, Math.round(img.height * scale));
      const ix = Math.round(x + (itemSize - dw) / 2);
      const iy = Math.round(y + (itemSize - dh) / 2);
      g.image(img, ix, iy, dw, dh);
    } else {
    
    g.fill(...item.color);
    g.rect(x, invY, itemSize, itemSize);
    }
    
   // Border (thicker for selected item)
    if (i === selectedInventoryIndex) {
      g.stroke(255, 255, 0);
      g.strokeWeight(2);
    } else {
      g.stroke(255, 255, 255, 100);
      g.strokeWeight(1);
    }
    g.noFill();
    g.rect(x, y, itemSize, itemSize);
    g.noStroke();
    
    // Show number key hint for first 10 items
    if (i < 10) {
      g.fill(255, 255, 255);
      g.textSize(4);
      g.textAlign(CENTER, CENTER);
      g.textFont('monospace'); // Use monospace for sharper rendering
      const numText = i === 9 ? '0' : String(i + 1);
      g.text(numText, Math.round(x + itemSize / 2), Math.round(y + itemSize / 2));
    }
  }
  
  // Show count if there are more items than visible
  if (playerInventory.length > maxVisible) {
    g.fill(255, 255, 255);
    g.textSize(5);
    g.textAlign(LEFT, TOP);
    g.textFont('monospace'); // Use monospace for sharper rendering
    g.text(`+${playerInventory.length - maxVisible}`, Math.round(invX + totalWidth - 8), Math.round(invY + totalHeight + 2));
  }
}

function updateNPC() {
  // Simple idle animation - slight bob
  npcAnimTimer++;
  
  // Update speech bubble timer (only when not in dialogue)
  if (npcDialogue === null && npcSpeechBubble) {
    npcSpeechBubble.timer--;
    if (npcSpeechBubble.timer <= 0) {
      npcSpeechBubble = null;
    }
  }
  
}

// Draw a character (NPC or vendor). If `ch` is omitted, fall back to the
// inside-store `NPC` object. `ch` may include x, y, and color properties.
function drawNPC(g, ch = null) {
  const C = ch || NPC;
  const px = Math.round(C.x || NPC.x);
  const py = Math.round(C.y || NPC.y);
  const d = 'down'; // faces player/viewer

  // Idle animation bob (shared timer)
  const idleBob = Math.sin(npcAnimTimer * 0.05) * 0.5;
  const armBob = Math.sin(npcAnimTimer * 0.08) * 0.3;

  g.noStroke();

  // ── shadow on floor ──
  g.fill(0, 0, 0, 40);
  g.ellipse(px + 5, py + (C.h || NPC.h), 8, 3);

  // shoes
  g.fill(...(C.shoes || NPC.shoes));
  g.rect(px + 1, py + 12, 3, 2);
  g.rect(px + 6, py + 12, 3, 2);

   // pants
  g.fill(...(C.pants || NPC.pants));
  g.rect(px + 1, py + 9 + idleBob, 8, 3);

  // shirt/body
  g.fill(...(C.shirt || NPC.shirt));
  g.rect(px + 1, py + 5 + idleBob, 8, 5);

  // arms
  g.fill(...(C.skin || NPC.skin));
  g.rect(px,     py + 6 + idleBob + armBob, 2, 3);
  g.rect(px + 8, py + 6 + idleBob - armBob, 2, 3);

 // head
  g.fill(...(C.skin || NPC.skin));
  g.rect(px + 2, py + 1 + idleBob, 6, 5);

  // hair
  g.fill(...(C.hair || NPC.hair));
  g.rect(px + 1, py + idleBob, 8, 2);
  g.rect(px + 1, py + idleBob, 4, 4);
  
  // eyes
  g.fill(...(C.eyes || NPC.eyes));
  g.rect(px + 3, py + 3 + idleBob, 1, 1);
  g.rect(px + 6, py + 3 + idleBob, 1, 1);
  
  // ── mouth (small smile) ──
  g.fill(200, 100, 100);
  g.rect(px + 4, py + 5 + idleBob, 2, 1);
  
  // If this character is the currently speaking NPC (npcDialogue), show
  // their dialogue bubble. For outside vendors we set npcDialogue when
  // the player interacts.
  let bubbleText = null;
  
  // Dialogue bubbles should only appear for the NPC that is actually
  // speaking (tracked by npcDialogue.speaker). For the inside cashier the
  // speaker value is 'inside', for outside vendors it's the vendor index.
  
  if (npcDialogue !== null && npcDialogue.lineIndex < npcDialogue.lines.length) {
    const speaker = npcDialogue.speaker;
    const isThisSpeaker = (ch == null && speaker === 'inside') || (ch && ch.vendorIndex !== undefined && speaker === ch.vendorIndex);
    if (isThisSpeaker) bubbleText = npcDialogue.lines[npcDialogue.lineIndex];
  } else if (npcSpeechBubble && ch == null) {
    // short-lived speech bubbles (like "Thanks!") are still shown for
    // the inside cashier only (ch == null). If you want vendor-specific
    // short bubbles later we can attach a speaker to npcSpeechBubble.
    bubbleText = npcSpeechBubble.text;
  }
   if (bubbleText && (ch == null || ch.showDialogue !== false)) {
     // Enqueue the bubble to be drawn on top of everything later in the
    // frame (after overlays / inventory / player). Use an anchor point
    // lower down (near the NPC's mid body) so the bubble sits closer to
    // the character instead of floating high above their head.
    const anchorY = Math.round(py + (C.h || NPC.h) / 5 );
    speechBubbleQueue.push({ x: Math.round(px + (C.w || NPC.w) / 2), y: anchorY, text: bubbleText });
  }
}

function wrapSpeechText(text, maxCharsPerLine) {
  const words = text.trim().split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const next = current ? current + " " + word : word;
    if (next.length <= maxCharsPerLine) {
      current = next;
    } else {
      if (current) lines.push(current);
      if (word.length <= maxCharsPerLine) {
        current = word;
      } else {
        current = "";
        for (let i = 0; i < word.length; i += maxCharsPerLine) {
          lines.push(word.slice(i, i + maxCharsPerLine));
        }
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawSpeechBubble(g, x, y, text) {
  const padding = 3;
  const textSize = 5;
  const maxCharsPerLine = 18;   // max width in characters
  const charWidth = 3.5;         // approximate width per character at textSize 5
  const lineHeight = textSize + 1;
  
  g.textSize(textSize);
  g.textAlign(CENTER, CENTER);
  g.textFont('monospace');
  
  const lines = wrapSpeechText(text, maxCharsPerLine);
  const bubbleW = Math.round(maxCharsPerLine * charWidth + padding * 2);
  const bubbleH = padding * 2 + lineHeight * lines.length;
  
  const bubbleX = Math.round(x - bubbleW / 2);
  const bubbleY = Math.round(y - bubbleH - 2);
  
  // Draw bubble background
  g.fill(255, 255, 255);
  g.noStroke();
  g.rect(bubbleX, bubbleY, bubbleW, bubbleH, 1);
  
  // Draw bubble border
  g.stroke(0, 0, 0);
  g.strokeWeight(1);
  g.noFill();
  g.rect(bubbleX, bubbleY, bubbleW, bubbleH, 1);
  
  // Draw tail pointing down to NPC (small triangle)
  g.fill(255, 255, 255);
  g.stroke(0, 0, 0);
  g.strokeWeight(1);
  // Simple triangle using three lines
  g.line(x - 2, bubbleY + bubbleH, x, bubbleY + bubbleH + 3);
  g.line(x + 2, bubbleY + bubbleH, x, bubbleY + bubbleH + 3);
  g.line(x - 2, bubbleY + bubbleH, x + 2, bubbleY + bubbleH);
  // Fill the triangle
  g.noStroke();
  g.fill(255, 255, 255);
  for (let i = 0; i < 3; i++) {
    const ty = bubbleY + bubbleH + i;
    const w = 4 - i * 1.3;
    g.rect(x - w/2, ty, w, 1);
  }
  
  // Draw text
  g.fill(0, 0, 0);
  g.noStroke();
  
  const textBlockHeight = lineHeight * lines.length;
  const textStartY = bubbleY + padding + lineHeight / 2;
  for (let i = 0; i < lines.length; i++) {
    const lineY = textStartY + i * lineHeight;
    g.text(lines[i], Math.round(x), Math.round(lineY));
  }
}


function drawExtras(g) {
  g.noStroke();
  for (let i = 0; i < EXTRAS.length; i++) {
    const e = EXTRAS[i];
    
    if (TrashSprite) {
      buf.image(TrashSprite, e.x, e.y-10, e.w*1.3, e.h*1.5);
    } else { 
    g.fill(...e.color);
    g.rect(e.x, e.y, e.w, e.h);
    // subtle highlight on top
    const hi = e.color.map(c => Math.min(255, c + 30));
    g.fill(...hi);
    g.rect(e.x, e.y, e.w, 2);
    
    // Label the trash can
    if (i === TRASH_CAN_INDEX) {
      g.fill(255, 255, 255);
      g.textSize(4);
      g.textAlign(CENTER, CENTER);
      g.textFont('monospace');
      const labelX = Math.round(e.x + e.w / 2);
      const labelY = Math.round(e.y + e.h / 2);
      g.text("TRASH", labelX, labelY);
    }
  }
  }
}

// ── PLAYER MOVEMENT & COLLISION ──────────────────────────────

function getColliders() {
  // build list of solid rectangles the player can't walk into
  const rects = [];
  if (!isOutside) {
    // aisles (include legs area)
    for (const a of AISLES) {
      
      // Move shelf colliders up to match visually raised items. Start the
      // collider slightly above the aisle's `y` by `SHELF_ITEM_RAISE` and
      // increase the height so the bottom remains aligned with previous value.
       const raise = SHELF_ITEM_RAISE;
  const offset = SHELF_COLLIDER_OFFSET;
  // start a little above the visual aisle y (raise) then push down by offset
  const shelfY = Math.max(0, a.y - raise + offset);//SHELF_ITEM_RAISE : 0;
  const shrink = SHELF_COLLIDER_SHRINK;
  let shelfH = a.h + 4 + SHELF_ITEM_RAISE - shrink;
  shelfH = Math.max(0, shelfH);
  rects.push({ x: a.x, y: shelfY, w: a.w, h: shelfH });
    }
    // counter + register
    rects.push({ x: COUNTER.x, y: COUNTER.y - 10, w: COUNTER.w, h: COUNTER.h + 10 });
    // extras
    for (const e of EXTRAS) {
      rects.push({ x: e.x, y: e.y-10, w: e.w, h: e.h*1.3 });
    }
    // door — only blocks if closed
    if (!doorOpen) {
      rects.push({ x: DOOR.x, y: DOOR.y, w: DOOR.w, h: DOOR.h });
    }
    // walls (can't go above floor)
    rects.push({ x: 0, y: 0, w: BUFFER_W, h: FLOOR_Y + 20 });
  } else {
    // Outside: add colliders for farmers' market stands
    const storefront = getOutsideStorefrontConfig();
    const standW = storefront.standWidth;
    const standH = storefront.standHeight;
    const standY = storefront.standY;
    const standXs = storefront.stands.map(stand => stand.x);
    for (const sx of standXs) {
      rects.push({
        x: sx,
        y: standY,
        w: standW,
        h: standH + 5, // include table and legs
      });
    }
    
    // Add colliders for outside plants so bushes/flowers block movement
    for (const p of OUTSIDE_PLANTS) {
      // use the plant bounding box as a simple collider
      rects.push({ x: p.x, y: p.y, w: p.w, h: p.h });
    }
    
    // Add collider for the giant apple tree canopy/trunk so player can't
    // walk through the tree area.
    rects.push({ x: OUTSIDE_TREE.x, y: OUTSIDE_TREE.y, w: OUTSIDE_TREE.canopyW, h: OUTSIDE_TREE.canopyH + OUTSIDE_TREE.trunkH });
    
    // Add collider for the parked truck so the player can't walk through it.
    // Use the same placement as drawOutsideScene() (OUTSIDE_TRUCK.x/y/w/h).
    if (OUTSIDE_TRUCK) {
     const truckLeft = OUTSIDE_TRUCK.x - (OUTSIDE_TRUCK.cabW || 6);
      const truckW = OUTSIDE_TRUCK.w + (OUTSIDE_TRUCK.cabW || 6);
      rects.push({ x: truckLeft, y: OUTSIDE_TRUCK.y, w: truckW, h: OUTSIDE_TRUCK.h + 2 });
    }
  }
  return rects;
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function updatePlayer() {
  let dx = 0, dy = 0;
  if (keysDown[LEFT_ARROW]  || keysDown[65]) dx -= 1;  // A
  if (keysDown[RIGHT_ARROW] || keysDown[68]) dx += 1;  // D
  if (keysDown[UP_ARROW]    || keysDown[87]) dy -= 1;  // W
  if (keysDown[DOWN_ARROW]  || keysDown[83]) dy += 1;  // S

  // set facing direction
  if (dx < 0) player.dir = 'left';
  else if (dx > 0) player.dir = 'right';
  else if (dy < 0) player.dir = 'up';
  else if (dy > 0) player.dir = 'down';

  // walk animation
  if (dx !== 0 || dy !== 0) {
    player.stepTimer++;
    if (player.stepTimer % 8 === 0) player.frame = (player.frame + 1) % 4;
  } else {
    player.frame = 0;
    player.stepTimer = 0;
  }

  // normalize diagonal
  if (dx !== 0 && dy !== 0) {
    dx *= 0.707;
    dy *= 0.707;
  }

  const spd = PLAYER.speed;
  const colliders = getColliders();
  const pw = PLAYER.w;
  // only the bottom half of the sprite is "solid" (feet hitbox)
  const ph = PLAYER.h / 2;
  const feetOffY = PLAYER.h / 2;

  // try X
  let nx = player.x + dx * spd;
  let blocked = false;
  for (const c of colliders) {
    if (rectsOverlap(nx, player.y + feetOffY, pw, ph, c.x, c.y, c.w, c.h)) {
      blocked = true; break;
    }
  }
  if (!blocked && nx >= 0 && nx + pw <= BUFFER_W) player.x = nx;

  // try Y
  let ny = player.y + dy * spd;
  blocked = false;
  for (const c of colliders) {
    if (rectsOverlap(player.x, ny + feetOffY, pw, ph, c.x, c.y, c.w, c.h)) {
      blocked = true; break;
    }
  }
 if (!blocked) {
    if (!isOutside) {
      // Inside: can't go above the floor line
      if (ny + feetOffY >= FLOOR_Y && ny + PLAYER.h <= BUFFER_H) player.y = ny;
    } else {
      // Outside: allow movement across the full screen height
      if (ny >= 0 && ny + PLAYER.h <= BUFFER_H) player.y = ny;
    }
  }

  // After movement, check if we've stepped through the open doorway
  updateInsideOutsideTransition();
}

// ── PLAYER DRAWING ───────────────────────────────────────────
// A tiny Pokemon‑style top‑down sprite built from rects.

function drawPlayer(g) {
  const px = Math.round(player.x);
  const py = Math.round(player.y);
  const d  = player.dir;
  const bobY = (player.frame % 2 === 1) ? -1 : 0;  // walk bob

  g.noStroke();

  // ── shadow on floor ──
  g.fill(0, 0, 0, 40);
  g.ellipse(px + 5, py + PLAYER.h, 8, 3);

  // ── shoes ──
  g.fill(...PLAYER.shoes);
  if (d === 'down' || d === 'up') {
    const footSpread = (player.frame % 2 === 1) ? 1 : 0;
    g.rect(px + 1 - footSpread, py + 12 + bobY, 3, 2);
    g.rect(px + 6 + footSpread, py + 12 + bobY, 3, 2);
  } else {
    // side view — one foot forward
    const step = (player.frame % 2 === 1) ? 1 : -1;
    g.rect(px + 2, py + 12 + bobY + step, 3, 2);
    g.rect(px + 5, py + 12 + bobY - step, 3, 2);
  }

  // ── pants ──
  g.fill(...PLAYER.pants);
  g.rect(px + 1, py + 9 + bobY, 8, 3);

  // ── shirt / body ──
  g.fill(...PLAYER.shirt);
  g.rect(px + 1, py + 5 + bobY, 8, 5);

  // ── arms ──
  const armSwing = (player.frame % 2 === 1) ? 1 : 0;
  if (d === 'left') {
    g.rect(px + 7, py + 5 + bobY + armSwing, 2, 4);
  } else if (d === 'right') {
    g.rect(px + 1, py + 5 + bobY + armSwing, 2, 4);
  } else {
    g.rect(px,     py + 6 + bobY + armSwing, 2, 3);
    g.rect(px + 8, py + 6 + bobY - armSwing, 2, 3);
  }

  // ── head ──
  g.fill(...PLAYER.skin);
  g.rect(px + 2, py + 1 + bobY, 6, 5);

  // ── hair ──
  g.fill(...PLAYER.hair);
  if (d === 'up') {
    // back of head — full hair
    g.rect(px + 1, py + bobY, 8, 4);
  } else if (d === 'down') {
    // front — bangs
    g.rect(px + 1, py + bobY, 8, 2);
  } else if (d === 'left') {
    g.rect(px + 1, py + bobY, 8, 2);
    g.rect(px + 5, py + bobY, 4, 4);
  } else {
    g.rect(px + 1, py + bobY, 8, 2);
    g.rect(px + 1, py + bobY, 4, 4);
  }

  // ── eyes ──
  if (d !== 'up') {
    g.fill(...PLAYER.eyes);
    if (d === 'down') {
      g.rect(px + 3, py + 3 + bobY, 1, 1);
      g.rect(px + 6, py + 3 + bobY, 1, 1);
    } else if (d === 'left') {
      g.rect(px + 3, py + 3 + bobY, 1, 1);
    } else {
      g.rect(px + 6, py + 3 + bobY, 1, 1);
    }
  }
}
