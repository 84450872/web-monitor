import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { MonitorState } from '../shared/types';
import './pet.css';

type Mood = 'sleep' | 'run' | 'alert' | 'greet' | 'love';

interface HeartParticle {
  id: number;
  x: number;
  drift: number;
  size: number;
  duration: number;
  color: string;
}

const SIZE = 260;

export default function Pet() {
  const [mood, setMood] = useState<Mood>('sleep');
  const [downNames, setDownNames] = useState<string[]>([]);
  const [hearts, setHearts] = useState<HeartParticle[]>([]);
  const dragging = useRef(false);
  const dragMoved = useRef(false);
  const dragPoint = useRef({ x: 0, y: 0 });
  const heartId = useRef(0);
  const greetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const normalTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const isAlert = useRef(false);
  const moodRef = useRef<Mood>('sleep');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    void window.petApi.list().then(applyStates);
    return window.petApi.onChange(applyStates);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const context: CanvasRenderingContext2D = ctx;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = SIZE * dpr;
    canvas.height = SIZE * dpr;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    let raf = 0;
    const start = performance.now();
    function frame(now: number) {
      const t = (now - start) / 1000;
      const current = moodRef.current;
      context.clearRect(0, 0, SIZE, SIZE);

      let pose = 'sit';
      if (current === 'run') pose = 'walk';
      else if (current === 'alert') pose = 'scared';
      else if (current === 'greet') pose = 'wave';
      else if (current === 'love') pose = 'cute';
      else pose = Math.floor(t / 4) % 2 === 0 ? 'sit' : 'yawn';

      // 地面投影
      context.save();
      context.fillStyle = 'rgba(31, 41, 55, 0.12)';
      context.beginPath();
      context.ellipse(SIZE / 2, 224, 42, 7, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();

      const art = window.MwrtCatArt;
      if (art) {
        art.drawCat(context, {
          x: SIZE / 2,
          y: 220,
          s: 1.7,
          t,
          pose,
          look: { x: 0, y: 0 },
          dark: false,
          shadow: false,
        });
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  function applyStates(states: MonitorState[]) {
    const down = states.filter((s) => s.status === 'down').map((s) => s.item.name);
    setDownNames(down);
    isAlert.current = down.length > 0;
    if (down.length > 0) {
      stopNormalCycle();
      setMood('alert');
    } else {
      startNormalCycle();
    }
  }

  function startNormalCycle() {
    if (normalTimer.current) return;
    setMood('sleep');
    normalTimer.current = setInterval(() => {
      if (isAlert.current || moodRef.current === 'love' || moodRef.current === 'greet') return;
      setMood((m) => (m === 'run' ? 'sleep' : 'run'));
    }, 4000);
  }

  function stopNormalCycle() {
    if (normalTimer.current) {
      clearInterval(normalTimer.current);
      normalTimer.current = null;
    }
  }

  function burstHearts(count = 5) {
    const batch = Array.from({ length: count }, (_, index): HeartParticle => ({
      id: ++heartId.current,
      x: 28 + Math.random() * 48,
      drift: -34 + Math.random() * 68,
      size: 13 + Math.random() * 13,
      duration: 1100 + Math.random() * 650,
      color: ['#ff5b8d', '#ff87ae', '#ff3d74', '#ffb3ca'][(index + heartId.current) % 4],
    }));
    setHearts((current) => [...current.slice(-18), ...batch]);
    const ids = new Set(batch.map((heart) => heart.id));
    const timer = setTimeout(() => {
      setHearts((current) => current.filter((heart) => !ids.has(heart.id)));
    }, Math.max(...batch.map((heart) => heart.duration)) + 80);
    heartTimers.current.push(timer);
    if (heartTimers.current.length > 20) {
      heartTimers.current = heartTimers.current.slice(-20);
    }
  }

  function showLove(duration = 1400) {
    if (isAlert.current) return;
    burstHearts();
    setMood('love');
    if (loveTimer.current) clearTimeout(loveTimer.current);
    loveTimer.current = setTimeout(() => {
      if (!isAlert.current) setMood('sleep');
    }, duration);
  }

  function greet() {
    if (isAlert.current) return;
    burstHearts(4);
    setMood('greet');
    if (greetTimer.current) clearTimeout(greetTimer.current);
    greetTimer.current = setTimeout(() => {
      if (!isAlert.current && moodRef.current !== 'love') setMood('sleep');
    }, 2200);
  }

  function onMouseDown(e: React.MouseEvent) {
    dragging.current = true;
    dragMoved.current = false;
    dragPoint.current = { x: e.screenX, y: e.screenY };
  }

  function onMouseMove(e: React.MouseEvent) {
    if (!dragging.current) return;
    const dx = e.screenX - dragPoint.current.x;
    const dy = e.screenY - dragPoint.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) dragMoved.current = true;
    dragPoint.current = { x: e.screenX, y: e.screenY };
    if (dragMoved.current) window.petApi.moveBy(dx, dy);
  }

  function onMouseUp() {
    dragging.current = false;
    if (!dragMoved.current && !isAlert.current) showLove(1100);
  }

  useEffect(() => () => {
    if (greetTimer.current) clearTimeout(greetTimer.current);
    if (loveTimer.current) clearTimeout(loveTimer.current);
    if (normalTimer.current) clearInterval(normalTimer.current);
    heartTimers.current.forEach(clearTimeout);
  }, []);

  const title = mood === 'alert'
    ? `异常：${downNames.join('、')}`
    : mood === 'greet'
      ? '喵~ 你好呀'
      : mood === 'love'
        ? '喜欢你~ 双击打开监测面板'
        : mood === 'run'
        ? '一切正常，溜达中'
        : '一切正常，睡梦中';

  return (
    <div
      className={`pet mood-${mood}`}
      onMouseEnter={greet}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onDoubleClick={() => window.petApi.openMain()}
      title={title}
    >
      <div className="bubble">
        {mood === 'greet' ? '喵~' : mood === 'love' ? '爱你哟~' : mood === 'alert' ? `${downNames.length} 个异常!` : ''}
      </div>
      <canvas ref={canvasRef} width={SIZE * 2} height={SIZE * 2} />
      <div className="heart-layer" aria-hidden="true">
        {hearts.map((heart) => (
          <span
            key={heart.id}
            className="heart-particle"
            style={{
              left: `${heart.x}%`,
              fontSize: heart.size,
              color: heart.color,
              animationDuration: `${heart.duration}ms`,
              '--heart-drift': `${heart.drift}px`,
            } as React.CSSProperties}
          >
            ♥
          </span>
        ))}
      </div>
    </div>
  );
}

createRoot(document.getElementById('pet-root')!).render(<Pet />);
