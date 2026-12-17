// The original Wrapsody loop is bundled with the app and served by the API.
export const MUSIC_AUDIO = '<audio id="wrap-jingle" src="/pundora/api/v1/viewer/audio/wrapsody-jingle.mp3" autoplay loop preload="auto"></audio>';

export function musicButton(classes: string): string {
  return `<button id="wrap-music" class="${classes}" type="button">Mute music</button>`;
}

export const MUSIC_SCRIPT = `
(() => {
  const audio = document.getElementById('wrap-jingle');
  const button = document.getElementById('wrap-music');
  let muted = false;
  audio.volume = .35;
  const play = () => {
    if (!muted && !document.hidden && audio.paused) audio.play().catch(() => {});
  };
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    muted = !muted;
    button.textContent = muted ? 'Unmute music' : 'Mute music';
    if (muted) audio.pause();
    else play();
  });
  document.addEventListener('click', play);
  document.addEventListener('keydown', (event) => {
    if (event.target !== button) play();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.pause();
    else play();
  });
  play();
})();
`;
