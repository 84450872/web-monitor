import type { SoundStyle } from '../shared/types';

let audioContext: AudioContext | null = null;
let customHtmlAudio: HTMLAudioElement | null = null;

/** 在用户首次点击时解锁浏览器音频，避免后台报警被自动播放策略拦截。 */
export function unlockAlarmAudio(): void {
  try {
    const AudioContextClass = window.AudioContext
      ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    audioContext ??= new AudioContextClass();
    void audioContext.resume();
  } catch {
    // 忽略音频不可用情况。
  }
}

type Tone = { freq: number; at: number; dur: number; type: OscillatorType; vol: number };

/** 播放一串本地合成音（Web Audio），无需外部音频文件。 */
function playTones(tones: Tone[]): void {
  try {
    const AudioContextClass = window.AudioContext
      ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    audioContext ??= new AudioContextClass();
    const ctx = audioContext;
    void ctx.resume();

    const base = ctx.currentTime + 0.01;
    for (const tone of tones) {
      const at = base + tone.at;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = tone.type;
      oscillator.frequency.setValueAtTime(tone.freq, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(tone.vol, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + tone.dur);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(at);
      oscillator.stop(at + tone.dur + 0.02);
    }
  } catch {
    // 声音不可用时不影响监测功能。
  }
}

function builtinTones(style: Exclude<SoundStyle, 'custom'>): Tone[] {
  switch (style) {
    case 'chime':
      // 柔和三音阶叮咚
      return [
        { freq: 523, at: 0, dur: 0.5, type: 'sine', vol: 0.18 },
        { freq: 659, at: 0.16, dur: 0.5, type: 'sine', vol: 0.18 },
        { freq: 784, at: 0.32, dur: 0.6, type: 'sine', vol: 0.18 },
      ];
    case 'rapid':
      // 急促四连短滴
      return [0, 1, 2, 3].map((i) => ({
        freq: 1000, at: i * 0.13, dur: 0.09, type: 'square' as const, vol: 0.16,
      }));
    case 'siren':
      // 高低交替警报，滑音
      return [
        { freq: 440, at: 0, dur: 0.32, type: 'sawtooth', vol: 0.14 },
        { freq: 880, at: 0.3, dur: 0.32, type: 'sawtooth', vol: 0.14 },
        { freq: 440, at: 0.6, dur: 0.32, type: 'sawtooth', vol: 0.14 },
        { freq: 880, at: 0.9, dur: 0.32, type: 'sawtooth', vol: 0.14 },
      ];
    case 'classic':
    default:
      // 经典三连音（原默认）
      return [
        { freq: 880, at: 0, dur: 0.2, type: 'square', vol: 0.16 },
        { freq: 660, at: 0.27, dur: 0.2, type: 'square', vol: 0.16 },
        { freq: 880, at: 0.54, dur: 0.2, type: 'square', vol: 0.16 },
      ];
  }
}

export const SOUND_STYLE_LABELS: Record<SoundStyle, string> = {
  classic: '经典三连音',
  chime: '柔和叮咚',
  rapid: '急促滴滴',
  siren: '警报滑音',
  custom: '自定义音频',
};

/**
 * 播放报警提示音。
 * @param style 预设风格，或 'custom'
 * @param customDataUrl 自定义音频 data URL（style 为 custom 时必填）
 */
export function playAlarmSound(style: SoundStyle = 'classic', customDataUrl?: string | null): void {
  if (style === 'custom') {
    if (!customDataUrl) return;
    try {
      if (customHtmlAudio) {
        customHtmlAudio.pause();
        customHtmlAudio.currentTime = 0;
      }
      customHtmlAudio = new Audio(customDataUrl);
      customHtmlAudio.volume = 1;
      void customHtmlAudio.play().catch(() => {
        // 自动播放被拦截时忽略。
      });
    } catch {
      // 声音不可用时不影响监测功能。
    }
    return;
  }
  playTones(builtinTones(style));
}
