#!/usr/bin/env node
/**
 * claw-backup - List available backups
 * 
 * Usage:
 *   node scripts/list.mjs --wallet ~/wallet.json
 *   node scripts/list.mjs --wallet ~/wallet.json --limit 20
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configuration
const DEFAULT_WALLET = path.join(os.homedir(), '.openclaw', 'wallet.json');
const FALLBACK_WALLETS = [
  path.join(os.homedir(), 'rakis-agent.json'),
  path.join(os.homedir(), '.arweave', 'wallet.json'),
];

// Parse args
function parseArgs() {
  const args = {
    wallet: null,
    workspace: path.join(os.homedir(), '.openclaw', 'workspace'),
    limit: 10,
  };

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    switch (arg) {
      case '--wallet':
        args.wallet = process.argv[++i];
        break;
      case '--workspace':
        args.workspace = process.argv[++i];
        break;
      case '--limit':
        args.limit = parseInt(process.argv[++i], 10);
        break;
      case '--help':
      case '-h':
        console.log(`
Usage: node scripts/list.mjs [options]

Options:
  --wallet <path>     Wallet file path
  --workspace <path>   OpenClaw workspace
  --limit <n>         Max results (default: 10)

Examples:
  node scripts/list.mjs --wallet ~/wallet.json
  node scripts/list.mjs --limit 20
`);
        process.exit(0);
    }
  }

  return args;
}

// Find wallet
async function findWallet(specifiedPath) {
  if (specifiedPath && fs.existsSync(specifiedPath)) {
    return specifiedPath;
  }

  for (const fallback of FALLBACK_WALLETS) {
    if (fs.existsSync(fallback)) {
      return fallback;
    }
  }

  return null;
}

// List local backups
function listLocalBackups(workspace) {
  const backupDir = path.join(workspace, 'backups');
  if (!fs.existsSync(backupDir)) {
    return [];
  }

  const files = fs.readdirSync(backupDir);
  const backups = [];

  // Find backup pairs (archive + key)
  const archives = files.filter(f => f.endsWith('.enc'));
  
  for (const archive of archives) {
    const name = archive.replace('.enc', '');
    const keyFile = `${name}.key`;
    const archivePath = path.join(backupDir, archive);
    const keyPath = path.join(backupDir, keyFile);

    if (fs.existsSync(keyPath)) {
      const archiveStat = fs.statSync(archivePath);
      backups.push({
        name,
        local: true,
        archivePath,
        keyPath,
        size: archiveStat.size,
        created: archiveStat.mtime,
      });
    }
  }

  return backups.sort((a, b) => b.created - a.created);
}

// TODO: List Arweave backups via GraphQL query
async function listArweaveBackups(wallet, limit) {
  // Would query Arweave GraphQL for transactions with:
  // App-Name: OpenClaw-Backup
  // Owner: wallet address
  // Backup-Type: archive
  
  // For now, return empty array
  return [];
}

// Main function
async function main() {
  const args = parseArgs();
  
  console.log('📋 Claw Backup - List Backups\n');
  
  // List local backups
  const localBackups = listLocalBackups(args.workspace);
  
  if (localBackups.length === 0) {
    console.log('No local backups found.');
    console.log('\nTo create a backup:');
    console.log('  node scripts/backup.mjs --wallet ~/.openclaw/wallet.json');
    process.exit(0);
  }
  
  console.log(`Found ${localBackups.length} local backup(s):\n`);
  
  // Format table
  console.log('Name'.padEnd(25) + 'Size'.padEnd(12) + 'Created');
  console.log('-'.repeat(60));
  
  localBackups.slice(0, args.limit).forEach(backup => {
    const sizeKB = (backup.size / 1024).toFixed(2);
    const date = backup.created.toISOString().split('T')[0];
    console.log(backup.name.padEnd(25) + (sizeKB + ' KB').padEnd(12) + date);
  });
  
  console.log('');
  console.log('To restore a backup:');
  console.log('  node scripts/restore.mjs --name <backup-name> --wallet ~/.openclaw/wallet.json');
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});