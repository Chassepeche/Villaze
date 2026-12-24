const KEY = 'villaze-music';
const URL_LOOP = `${import.meta.env.BASE_URL}assets/audio/village-loop.ogg`;
const VOLUME = 0.5;

/** Boucle de fond : démarre au premier geste (politique d'autoplay), se coupe quand l'onglet est masqué. */
export function initMusic(input: HTMLInputElement, storage: Pick<Storage, 'getItem' | 'setItem'>): void {
  let enabled = true;
  try { enabled = storage.getItem(KEY) !== 'off'; } catch { /* stockage indisponible */ }
  input.checked = enabled;
  let context: AudioContext | null = null;

  async function load(audio: AudioContext): Promise<void> {
    try {
      const response = await fetch(URL_LOOP);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const source = audio.createBufferSource();
      source.buffer = await audio.decodeAudioData(await response.arrayBuffer());
      source.loop = true;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0, audio.currentTime);
      gain.gain.linearRampToValueAtTime(VOLUME, audio.currentTime + 3);
      source.connect(gain).connect(audio.destination);
      source.start();
    } catch (error) {
      console.warn('Musique indisponible', error);
    }
  }

  function sync(): void {
    const play = enabled && !document.hidden;
    if (!context) {
      if (!play) return;
      context = new AudioContext();
      void load(context);
    }
    void (play ? context.resume() : context.suspend());
  }

  window.addEventListener('pointerdown', sync, true);
  window.addEventListener('pointerup', sync, true); // tactile : seul le relâchement autorise le son
  window.addEventListener('keydown', sync, true);
  document.addEventListener('visibilitychange', () => { if (context) sync(); });
  input.addEventListener('change', () => {
    enabled = input.checked;
    try { storage.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* préférence non enregistrée */ }
    sync();
    input.blur(); // rend les flèches à la caméra
  });
}
