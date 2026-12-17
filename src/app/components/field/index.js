import { useFieldLogic } from '@/hooks/useFieldLogic';

import FieldView from '../fieldView';

function Field({ isPlayer = false, gameState, setGameState, zoom, setZoom }) {
  const logicResult = useFieldLogic({ isPlayer, gameState, setGameState });

  return <FieldView {...logicResult} zoom={zoom} setZoom={setZoom} />;
}

export default Field;
