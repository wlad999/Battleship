const horizon = 'horizontal';
const vertical = 'vertical';
const shipsConfig = [
  { size: 4, count: 1 },
  { size: 3, count: 2 },
  { size: 2, count: 3 },
  { size: 1, count: 4 },
];

const PLAYER = 'Player';
const ENEMY = 'Enemy';
const NEXT_TO_SHIP_CELL = 'nextToShipCell';
const NEXT_TO_DESTROYED_SHIP = 'nextToDestroyedShip';

const FIELD_WIDTH = 10;
const FIELD_SIZE = FIELD_WIDTH * FIELD_WIDTH;
const FIRST_COL_NUM = 0;
const FIRST_ROW_NUM = 0;
const LAST_COL_NUM = FIELD_WIDTH - 1;
const LAST_ROW_NUM = FIELD_WIDTH - 1;
const FIRST_IDX = 0;
const LAST_IDX = FIELD_SIZE - 1;

const MAX_PLACEMENT_ATTEMPTS = 50;

// Where a tap enlarges the small own field: $phone-portrait in
// src/app/styles/_breakpoints.scss up to 767px wide, on wider screens the
// field is large enough
const PHONE_PORTRAIT_QUERY =
  'screen and (max-width: 767px) and (orientation: portrait)';
// Same as $phone (portrait or landscape) in _breakpoints.scss
const PHONE_QUERY =
  'screen and (orientation: portrait), screen and (orientation: landscape) and (max-height: 500px) and (pointer: coarse), screen and (pointer: fine) and (orientation: landscape), screen and (min-width: 768px) and (orientation: landscape)';
// What is enlarged in phone portrait: zoom state { target, covers } or null
const ZOOM_FIELD = 'field';
const ZOOM_STATUS = 'status';
// Game modes: vs CPU in the browser, or online through the WebSocket server
const MODE_CPU = 'cpu';
const MODE_ONLINE = 'online';
// Online: a hit enemy cell whose ship is not known yet (the server tells
// which ship it was only when the ship is sunk)
const HIDDEN_SHIP_ID = 'hidden';

export {
  horizon,
  vertical,
  shipsConfig,
  PLAYER,
  ENEMY,
  FIRST_IDX,
  LAST_IDX,
  FIELD_WIDTH,
  LAST_ROW_NUM,
  LAST_COL_NUM,
  NEXT_TO_SHIP_CELL,
  NEXT_TO_DESTROYED_SHIP,
  FIRST_COL_NUM,
  FIRST_ROW_NUM,
  FIELD_SIZE,
  MAX_PLACEMENT_ATTEMPTS,
  PHONE_PORTRAIT_QUERY,
  PHONE_QUERY,
  ZOOM_FIELD,
  ZOOM_STATUS,
  MODE_CPU,
  MODE_ONLINE,
  HIDDEN_SHIP_ID,
};
