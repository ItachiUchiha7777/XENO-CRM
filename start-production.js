const { spawn } = require('child_process');
const path = require('path');

// Setup environment overrides for production
const env = {
  ...process.env,
  NODE_OPTIONS: '--max-old-space-size=256',
  MONGOMS_DOWNLOAD_DIR: path.join(__dirname, '.npm-tmp', 'mongodb-binaries'),
  TEMP: path.join(__dirname, '.npm-tmp'),
  TMP: path.join(__dirname, '.npm-tmp')
};

console.log('==================================================');
console.log('⚡ Starting Xeno CRM Production Services Orchestrator ⚡');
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
  process.exit(code || 0);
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

console.log('✔ Process dispatches completed. Backend and Simulator are running.');
console.log('==================================================\n');
