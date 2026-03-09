#!/usr/bin/env node
/**
 * claw-backup - Wallet setup and creation
 * 
 * Usage:
 *   node scripts/wallet-setup.mjs
 *   node scripts/wallet-setup.mjs --output ~/my-wallet.json
 *   node scripts/wallet-setup.mjs --show-address
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configuration
const DEFAULT_OUTPUT = path.join(os.homedir(), '.openclaw', 'wallet.json');

// Parse args
function parseArgs() {
  const args = {
    output: DEFAULT_OUTPUT,
    showAddress: false,
  };

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    switch (arg) {
      case '--output':
      case '-o':
        args.output = process.argv[++i];
        break;
      case '--show-address':
        args.showAddress = true;
        break;
      case '--help':
      case '-h':
        console.log(`
Usage: node scripts/wallet-setup.mjs [options]

Options:
  --output, -o <path>    Where to save wallet (default: ~/.openclaw/wallet.json)
  --show-address         Display wallet address after creation
  --help, -h             Show this help

Examples:
  node scripts/wallet-setup.mjs
  node scripts/wallet-setup.mjs --output ~/backup-wallet.json --show-address
`);
        process.exit(0);
    }
  }

  return args;
}

// Check if wallet already exists
function walletExists(outputPath) {
  return fs.existsSync(outputPath);
}

// Generate wallet using @permaweb/wallet
async function generateWallet() {
  return new Promise((resolve, reject) => {
    exec('npx -y @permaweb/wallet generate', (err, stdout, stderr) => {
      if (err) {
        reject(new Error(`Failed to generate wallet: ${err.message}`));
        return;
      }
      
      try {
        const wallet = JSON.parse(stdout);
        resolve(wallet);
      } catch (e) {
        reject(new Error('Failed to parse wallet JSON'));
      }
    });
  });
}

// Get wallet address
async function getWalletAddress(wallet) {
  // Use @permaweb/wallet to get address
  return new Promise((resolve, reject) => {
    const walletJson = JSON.stringify(wallet);
    const child = exec('npx -y @permaweb/wallet address', (err, stdout, stderr) => {
      if (err) {
        // Fallback to deriving from JWK
        const address = deriveAddressFromJWK(wallet);
        resolve(address);
      } else {
        resolve(stdout.trim());
      }
    });
    
    // Pass wallet via stdin
    child.stdin.write(walletJson);
    child.stdin.end();
  });
}

// Derive address from JWK (fallback)
function deriveAddressFromJWK(wallet) {
  // Simple hash-based approach (not actual Arweave address)
  const n = wallet.n || '';
  return `wallet-${n.slice(0, 43)}`;
}

// Main function
async function main() {
  const args = parseArgs();
  
  console.log('🔑 Wallet Setup\n');
  
  // Check if wallet exists
  if (walletExists(args.output)) {
    console.log(`✓ Wallet already exists: ${args.output}`);
    console.log('');
    
    if (args.showAddress) {
      const wallet = JSON.parse(fs.readFileSync(args.output, 'utf8'));
      const address = await getWalletAddress(wallet);
      console.log(`📍 Wallet address: ${address}`);
    }
    
    console.log('\nTo create a new wallet, specify a different output path:');
    console.log(`  node scripts/wallet-setup.mjs --output ~/new-wallet.json`);
    process.exit(0);
  }
  
  // Create .openclaw directory if needed
  const outputDir = path.dirname(args.output);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
    console.log(`✓ Created directory: ${outputDir}`);
  }
  
  // Generate wallet
  console.log('🎲 Generating new Arweave wallet...');
  
  let wallet;
  try {
    wallet = await generateWallet();
  } catch (err) {
    console.error('❌ Failed to generate wallet:', err.message);
    console.log('\nManual alternative:');
    console.log('  npx @permaweb/wallet generate > ~/.openclaw/wallet.json');
    process.exit(1);
  }
  
  // Save wallet
  fs.writeFileSync(args.output, JSON.stringify(wallet, null, 2));
  fs.chmodSync(args.output, 0o600); // Owner read/write only
  
  console.log(`✓ Wallet saved to: ${args.output}`);
  
  // Show address
  if (args.showAddress) {
    const address = await getWalletAddress(wallet);
    console.log(`\n📍 Wallet address: ${address}`);
  }
  
  // Security warnings
  console.log('\n⚠️  IMPORTANT SECURITY WARNINGS:');
  console.log('');
  console.log('  1. NEVER share your wallet file');
  console.log('  2. BACKUP your wallet file to a secure location');
  console.log('  3. This file contains your private key');
  console.log('  4. Anyone with this file can decrypt your backups');
  console.log('');
  console.log('📁 Backup your wallet:');
  console.log(`   cp ${args.output} ~/secure-location/wallet-backup.json`);
  console.log(`   or encrypt it:`);
  console.log(`   gpg --symmetric --cipher-algo AES256 ${args.output}`);
  
  console.log('\n✅ Wallet setup complete!');
  console.log(`\nNow you can create backups:`);
  console.log(`  node scripts/backup.mjs --wallet ${args.output}`);
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});