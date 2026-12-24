import { useState } from 'react';

import cls from 'classnames';

import { playSound } from '@/audio/soundManager';

import styles from './styles.module.scss';

const NICK_MAX_LENGTH = 20;
const COPIED_SHOW_MS = 2000;

// Same click sound as the other menu buttons
const withSound = (action) => () => {
  playSound('menuButton-0');
  action();
};

// Own name at the top of the panel: "You: Corsair 42 ✎", a tap edits it
function NickRow({ online }) {
  const { nick, autoNick, nickError } = online.profile;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  // Closes the input once the server accepted the new name
  const [savedNick, setSavedNick] = useState(nick);
  if (nick !== savedNick) {
    setSavedNick(nick);
    setEditing(false);
  }

  const startEdit = () => {
    playSound('menuButton-0');
    setDraft(nick);
    online.clearNickError();
    setEditing(true);
  };

  const save = (e) => {
    e.preventDefault();
    playSound('menuButton-0');
    const value = draft.trim();
    if (value === nick) setEditing(false);
    else online.setNick(value);
  };

  if (!editing) {
    return (
      <button className={styles.nick} onClick={startEdit}>
        You: <span className={styles.nickName}>{nick || autoNick}</span> ✎
      </button>
    );
  }

  return (
    <form className={styles.nickForm} onSubmit={save}>
      <div className={styles.row}>
        <input
          className={styles.input}
          value={draft}
          maxLength={NICK_MAX_LENGTH}
          placeholder={autoNick}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
        />
        <button className={styles.small} type="submit" aria-label="Save name">
          ✓
        </button>
        <button
          className={styles.small}
          type="button"
          aria-label="Cancel"
          onClick={withSound(() => setEditing(false))}
        >
          ✖
        </button>
      </div>
      {nickError && <p className={styles.error}>{nickError}</p>}
    </form>
  );
}

// Invite link: copy, share (phones), cancel
function InviteBlock({ online }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    playSound('menuButton-0');
    online.copyLink().then((ok) => {
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_SHOW_MS);
    });
  };

  return (
    <>
      <input
        className={styles.input}
        value={online.inviteLink}
        readOnly
        onFocus={(e) => e.target.select()}
      />
      <div className={styles.row}>
        <button className={styles.button} onClick={copy}>
          {copied ? 'Copied ✓' : 'copy'}
        </button>
        {online.canShare && (
          <button
            className={styles.button}
            onClick={withSound(online.shareLink)}
          >
            share
          </button>
        )}
      </div>
      {/* Before the link is sent this is just the way back */}
      <button
        className={styles.button}
        onClick={withSound(online.cancelInvite)}
      >
        {online.linkSent ? 'Waiting for a friend… ✖' : 'Back'}
      </button>
    </>
  );
}

// Body of the "online" panel (opened from the top-right bar)
function OnlineMenu({ online }) {
  const { connected, phase, queue } = online;
  const { waitingNick, inQueue } = queue;

  // No connection: the same buttons, blocked, and why
  if (!connected) {
    return (
      <div className={styles.body}>
        <p className={styles.text}>Connecting to the server…</p>
        <button className={styles.button} disabled>
          Play random
        </button>
        <button className={styles.button} disabled>
          Invite a friend
        </button>
      </div>
    );
  }

  let queueButton = (
    <button className={styles.button} onClick={withSound(online.joinQueue)}>
      Play random
    </button>
  );
  // Also while the player we found decides
  if (inQueue || online.waitingFor) {
    queueButton = (
      <button className={styles.button} onClick={withSound(online.leaveQueue)}>
        Searching… ✖
      </button>
    );
  } else if (waitingNick !== null) {
    queueButton = (
      <button
        className={cls(styles.button, styles.green)}
        onClick={withSound(online.joinQueue)}
      >
        Play with {waitingNick}
      </button>
    );
  }

  return (
    <div className={styles.body}>
      <NickRow online={online} />
      {phase === 'hosting' ? (
        <InviteBlock online={online} />
      ) : (
        <>
          {queueButton}
          <button
            className={styles.button}
            onClick={withSound(online.playWithFriend)}
          >
            Invite a friend
          </button>
        </>
      )}
    </div>
  );
}

export default OnlineMenu;
