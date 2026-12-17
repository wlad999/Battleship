import { ENEMY, PHONE_PORTRAIT_QUERY, PHONE_QUERY, PLAYER } from '@/constants';

// True when the phone portrait layout is active (checked at click time)
export function isPhonePortrait() {
  return window.matchMedia(PHONE_PORTRAIT_QUERY).matches;
}

// True when any phone layout (portrait or landscape) is active
export function isPhone() {
  return window.matchMedia(PHONE_QUERY).matches;
}

// Phone portrait: will an enlarged own field or status panel (88% of the
// enemy field width) overlap the enemy field? Its top is level with the
// small own field, or lifted so its bottom is at the screen bottom (8px page
// padding) when it does not fit. Must match --zb in page.module.css.
// Call it while the own field is small.
export function zoomCoversEnemy() {
  const enemyField = document.getElementById(`${ENEMY}-0`)?.parentElement;
  const ownField = document.getElementById(`${PLAYER}-0`)?.parentElement;
  if (!enemyField || !ownField) return true;
  const enemyRect = enemyField.getBoundingClientRect();
  const zoomedTop = Math.min(
    ownField.getBoundingClientRect().top,
    window.innerHeight - 8 - enemyRect.width * 0.88,
  );
  return zoomedTop < enemyRect.bottom;
}
