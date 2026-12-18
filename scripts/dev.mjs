import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const url = 'http://127.0.0.1:5173';
const root = process.cwd();

const vite = spawn('npm', ['run', 'dev:vite', '--', '--host', '127.0.0.1'], {
  cwd: root,
  shell: true,
  stdio: 'inherit',
});

async function waitForVite() {
  for (let i = 0; i < 100; i += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return true;
    } catch {
      // server not ready yet
    }
    await delay(200);
  }
  return false;
}

const ready = await waitForVite();
if (!ready) {
  console.error('Vite 启动失败，请检查端口 5173 是否被占用。');
  vite.kill('SIGTERM');
  process.exit(1);
}

const electronEnv = { ...process.env, VITE_DEV_SERVER_URL: url };
// 某些环境会预设该变量，导致 Electron 退化成纯 Node 进程，必须在启动时清除。
delete electronEnv.ELECTRON_RUN_AS_NODE;

const electron = spawn('npm', ['run', 'dev:electron'], {
  cwd: root,
  shell: true,
  stdio: 'inherit',
  env: electronEnv,
});

electron.on('exit', (code) => {
  vite.kill('SIGTERM');
  process.exit(code ?? 0);
});

vite.on('exit', (code) => {
  if (code) {
    electron.kill('SIGTERM');
    process.exit(code);
  }
});
