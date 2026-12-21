import { useFieldLogic } from '@/hooks/useFieldLogic';

import FieldView from '../fieldView';

function Field({
  isPlayer = false,
  gameState,
  setGameState,
  zoom,
  setZoom,
  onlineShoot,
}) {
  const logicResult = useFieldLogic({
    isPlayer,
    gameState,
    setGameState,
    onlineShoot,
  });

  return <FieldView {...logicResult} zoom={zoom} setZoom={setZoom} />;
}

export default Field;
