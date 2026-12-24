import { useFieldLogic } from '@/hooks/useFieldLogic';

import FieldView from '../fieldView';

function Field({
  isPlayer = false,
  gameState,
  setGameState,
  zoom,
  setZoom,
  onlineShoot,
  onEarlyShot,
  canPlaceShips = false,
}) {
  const logicResult = useFieldLogic({
    isPlayer,
    gameState,
    setGameState,
    onlineShoot,
    onEarlyShot,
  });

  return (
    <FieldView
      {...logicResult}
      zoom={zoom}
      setZoom={setZoom}
      canPlaceShips={canPlaceShips}
      setGameState={setGameState}
    />
  );
}

export default Field;
