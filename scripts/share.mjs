#!/usr/bin/env node
/**
 * claw-backup - Share backup with another wallet
 * 
 * Usage:
 *   node scripts/share.mjs --name backup-2026-03-09 --wallet ~/wallet.json --recipient <address>
 *   node scripts/share.mjs --tx <arweave-tx-id> --wallet ~/wallet.json --recipient <address>
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configuration
const DEFAULT_WALLET = path.join(os.homedir(), '.openclaw', 'wallet.json');
const DEFAULT_WORKSPACE = path.join(os.homedir(), '.openclaw', 'workspace');
const FALLBACK_WALLETS = [
  path.join(os.homedir(), 'rakis-agent.json'),
  path.join(os.homedir(), '.arweave', 'wallet.json'),
];

// Parse args
function parseArgs() {
  const args = {
    name: null,
    tx: null,
    wallet: null,
    recipient: null,
    workspace: DEFAULT_WORKSPACE,
  };

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    switch (arg) {
      case '--name':
        args.name = process.argv[++i];
        break;
      case '--tx':
        args.tx = process.argv[++i];
        break;
      case '--wallet':
        args.wallet = process.argv[++i];
        break;
      case '--recipient':
        args.recipient = process.argv[++i];
        break;
      case '--workspace':
        args.workspace = process.argv[++i];
        break;
      case '--help':
      case '-h':
        console.log(`
Usage: node scripts/share.mjs [options]

Options:
  --name <name>       Local backup name (e.g., backup-2026-03-09)
  --tx <id>           Arweave transaction ID
  --wallet <path>     Your wallet file path (required)
  --recipient <addr>  Recipient's wallet address (required)
  --workspace <path>   OpenClaw workspace

Examples:
  node scripts/share.mjs --name backup-2026-03-09 --wallet ~/wallet.json --recipient abc123...
  node scripts/share.mjs --tx xyz789... --wallet ~/wallet.json --recipient abc123... --name shared-backup
`);
        process.exit(0);
    }
  }

  return args;
}

// Find wallet
function findWallet(specifiedPath) {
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

// Decrypt secret with wallet private key
function decryptSecret(encryptedSecret, wallet) {
  const privateKey = crypto.createPrivateKey({
    key: wallet,
    format: 'jwk'
  });

  const decrypted = crypto.privateDecrypt({
    key: privateKey,
    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha-256'
  }, encryptedSecret);

  return decrypted;
}

// Encrypt secret with recipient's public key
async function encryptForRecipient(secret, recipientAddress) {
  // For Arweave, we need the recipient's full JWK public key
  // The address alone is not enough - we need their public key 'n' and 'e' values
  
  // In a real implementation, you would:
  // 1. Ask the recipient for their public JWK
  // 2. Or use a key registry/ArNS
  
  // For now, we'll note that this requires the recipient's public key JWK
  throw new Error('Recipient public key required. The recipient must provide their wallet public key.');
}

// Main share function
async function main() {
  const args = parseArgs();
  
  console.log('🔗 Claw Backup - Share Backup\n');
  
  // Validate inputs
  if (!args.name && !args.tx) {
    console.error('❌ Please specify --name or --tx');
    process.exit(1);
  }
  
  if (!args.recipient) {
    console.error('❌ Please specify --recipient <address>');
    console.error('   The recipient must share their wallet public key with you.');
    process.exit(1);
  }
  
  // Find wallet
  const walletPath = findWallet(args.wallet);
  if (!walletPath) {
    console.error('❌ No wallet found. Specify --wallet path.');
    process.exit(1);
  }
  
  console.log(`✓ Wallet: ${walletPath}`);
  console.log(`✓ Recipient: ${args.recipient}`);
  
  // Load wallet
  const wallet = JSON.parse(fs.readFileSync(walletPath, 'utf8'));
  
  // Load encrypted secret
  let encryptedSecret;
  
  if (args.name) {
    const backupDir = path.join(args.workspace, 'backups');
    const keyPath = path.join(backupDir, `${args.name}.key`);
    
    if (!fs.existsSync(keyPath)) {
      console.error(`❌ Key file not found: ${args.name}`);
      process.exit(1);
    }
    
    console.log(`✓ Loading encrypted key: ${args.name}`);
    encryptedSecret = fs.readFileSync(keyPath);
    
  } else {
    // Arweave backup
    console.error('❌ Arweave share not yet implemented.');
    console.error('Use --name for local backup share.');
    process.exit(1);
  }
  
  // Decrypt secret with your private key
  console.log('🔓 Decrypting key with your wallet...');
  let secret;
  try {
    secret = decryptSecret(encryptedSecret, wallet);
    console.log('✓ Key decrypted');
  } catch (err) {
    console.error('❌ Failed to decrypt key. Wrong wallet?');
    process.exit(1);
  }
  
  // TODO: Encrypt for recipient
  // This requires the recipient's public key JWK
  console.log('\n⚠️  Additional step required:');
  console.log('');
  console.log('To share this backup, you need the recipient\'s public key.');
  console.log('Ask the recipient to run:');
  console.log('');
  console.log('  node scripts/wallet-setup.mjs --show-address');
  console.log('');
  console.log('And share their public key JWK with you (n and e values).');
  console.log('');
  console.log('For now, here is the decrypted secret (keep this safe!):');
  console.log('');
  console.log('  ' + secret.toString('base64'));
  console.log('');
  console.log('⚠️  WARNING: Anyone with this secret can decrypt your backup!');
  console.log('');
  console.log('To enable secure sharing, implement:');
  console.log('  node scripts/share.mjs --recipient-public-key \'{"n":"...","e":"AQAB"}\'');
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});