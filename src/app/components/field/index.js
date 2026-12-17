import { useFieldLogic } from '@/hooks/useFieldLogic';

import FieldView from '../fieldView';

function Field({
  isPlayer = false,
  gameState,
  setGameState,
  zoomed,
  setZoomed,
}) {
  const logicResult = useFieldLogic({ isPlayer, gameState, setGameState });

  return <FieldView {...logicResult} zoomed={zoomed} setZoomed={setZoomed} />;
}

export default Field;
