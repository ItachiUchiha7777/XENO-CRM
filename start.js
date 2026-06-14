const { spawn } = require('child_process');
const path = require('path');

// Setup environment overrides
const env = {
  ...process.env,
  NODE_OPTIONS: '--max-old-space-size=256',
  MONGOMS_DOWNLOAD_DIR: path.join(__dirname, '.npm-tmp', 'mongodb-binaries'),
  TEMP: path.join(__dirname, '.npm-tmp'),
  TMP: path.join(__dirname, '.npm-tmp')
};

console.log('==================================================');
console.log('⚡ Starting Xeno CRM Services Orchestrator ⚡');
console.log('==================================================');

// 1. Start CRM Backend
const backend = spawn('node', ['server.js'], {
  cwd: path.join(__dirname, 'crm-backend'),
  env,
  shell: true
});

backend.stdout.on('data', (data) => {
  const lines = data.toString().trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) console.log(`[CRM Backend] ${line.trim()}`);
  });
});

backend.stderr.on('data', (data) => {
  const lines = data.toString().trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) console.error(`[CRM Backend ERROR] ${line.trim()}`);
  });
});

backend.on('close', (code) => {
  console.log(`[CRM Backend] Process exited with code ${code}`);
});

// 2. Start Channel Simulator
const simulator = spawn('node', ['server.js'], {
  cwd: path.join(__dirname, 'channel-service'),
  env,
  shell: true
});

simulator.stdout.on('data', (data) => {
  const lines = data.toString().trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) console.log(`[Channel Simulator] ${line.trim()}`);
  });
});

simulator.stderr.on('data', (data) => {
  const lines = data.toString().trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) console.error(`[Channel Simulator ERROR] ${line.trim()}`);
  });
});

simulator.on('close', (code) => {
  console.log(`[Channel Simulator] Process exited with code ${code}`);
});

// 3. Start CRM Frontend (Vite)
const frontend = spawn('npx', ['vite'], {
  cwd: path.join(__dirname, 'crm-frontend'),
  env,
  shell: true
});

frontend.stdout.on('data', (data) => {
  const lines = data.toString().trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) console.log(`[CRM Frontend] ${line.trim()}`);
  });
});

frontend.stderr.on('data', (data) => {
  const lines = data.toString().trim().split('\n');
  lines.forEach(line => {
    if (line.trim()) console.error(`[CRM Frontend ERROR] ${line.trim()}`);
  });
});

frontend.on('close', (code) => {
  console.log(`[CRM Frontend] Process exited with code ${code}`);
});

console.log('✔ Process dispatches completed. Listening on:');
console.log('   - CRM Dashboard (React Dev): http://localhost:5173');
console.log('   - CRM Platform API / Static: http://localhost:5000');
console.log('   - Channel Simulator Log UI: http://localhost:5001');
console.log('==================================================\n');
