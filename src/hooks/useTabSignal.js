import { useEffect } from 'react';

const DOT_YELLOW = '#ffcc00';
const DOT_GREEN = '#4cd964';
const BLINK_MS = 1000;

function getIconLink() {
  return document.querySelector('link[rel~="icon"]');
}

// The tab icon (helm) with a colored dot in the corner, as a data URL
function iconWithDot(src, color) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 32;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, size, size);
      ctx.beginPath();
      ctx.arc(size - 8, size - 8, 7, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#000';
      ctx.stroke();
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Browser tab while waiting online: "Searching…" (queue) or "Waiting for
// a friend…" (invite link) and a yellow dot on the icon. When an opponent
// comes while the tab is in the background: a green dot and a blinking
// title (attention, e.g. "⚓ Opponent found!") until the player comes back.
export function useTabSignal({ waitingTitle, attention }) {
  useEffect(() => {
    if (!waitingTitle && !attention) return;
    const link = getIconLink();
    const originalTitle = document.title;
    const originalIcon = link?.getAttribute('href');
    let cancelled = false;

    if (link && originalIcon) {
      iconWithDot(originalIcon, attention ? DOT_GREEN : DOT_YELLOW).then(
        (url) => {
          if (url && !cancelled) link.setAttribute('href', url);
        },
      );
    }

    let timer = null;
    if (attention) {
      let on = true;
      document.title = attention;
      timer = setInterval(() => {
        on = !on;
        document.title = on ? attention : originalTitle;
      }, BLINK_MS);
    } else {
      document.title = waitingTitle;
    }

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.title = originalTitle;
      if (link && originalIcon) link.setAttribute('href', originalIcon);
    };
  }, [waitingTitle, attention]);
}
