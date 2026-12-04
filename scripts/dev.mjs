import { spawn } from 'node:child_process';

// One command starts both application processes; no database is changed here.
const children = [];
let stopping = false;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  process.exitCode = code;
}

function start(args) {
  const child = spawn(process.execPath, args, { stdio: 'inherit', env: process.env });
  children.push(child);
  child.on('error', (error) => {
    console.error(error.message);
    stop(1);
  });
  child.on('exit', (code) => { if (!stopping) stop(code ?? 1); });
}

start(['--import', 'tsx', 'src/server/devServer.ts']);
const viteArgs = process.argv.slice(2);
if (!viteArgs.some(arg => /^--host(?:=|$)/.test(arg))) viteArgs.push('--host', '127.0.0.1');
if (!viteArgs.some(arg => /^--port(?:=|$)/.test(arg))) viteArgs.push('--port', process.env.PORT || '5173');
start(['node_modules/vite/bin/vite.js', ...viteArgs]);
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
