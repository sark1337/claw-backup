#!/usr/bin/env node
/**
 * claw-backup - Restore from backup
 * 
 * Usage:
 *   node scripts/restore.mjs --name backup-2026-03-09 --wallet ~/wallet.json
 *   node scripts/restore.mjs --tx <arweave-tx-id> --wallet ~/wallet.json
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { Readable, PassThrough } from 'stream';
import unzipper from 'unzipper';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configuration
const DEFAULT_WALLET = path.join(os.homedir(), 'rakis-agent.json');
const DEFAULT_WORKSPACE = path.join(os.homedir(), '.openclaw', 'workspace');
const FALLBACK_WALLETS = [
  path.join(os.homedir(), 'rakis-agent.json'),
  path.join(os.homedir(), '.openclaw', 'wallet.json'),
  path.join(os.homedir(), '.arweave', 'wallet.json'),
];

// Parse args
function parseArgs() {
  const args = {
    name: null,
    tx: null,
    keyTx: null,
    gateway: 'https://arweave.net',
    wallet: null,
    workspace: DEFAULT_WORKSPACE,
    output: null,
    dryRun: false,
  };

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    switch (arg) {
      case '--name':
      case '-n':
        args.name = process.argv[++i];
        break;
      case '--tx':
        args.tx = process.argv[++i];
        break;
      case '--key-tx':
        args.keyTx = process.argv[++i];
        break;
      case '--gateway':
        args.gateway = process.argv[++i];
        break;
      case '--wallet':
      case '-w':
        args.wallet = process.argv[++i];
        break;
      case '--workspace':
        args.workspace = process.argv[++i];
        break;
      case '--output':
      case '-o':
        args.output = process.argv[++i];
        break;
      case '--dry-run':
        args.dryRun = true;
        break;
      case '--help':
      case '-h':
        console.log(`
Usage: node scripts/restore.mjs [options]

Options:
  --name, -n <name>       Local backup name (e.g., backup-2026-03-09)
  --tx <id>               Arweave archive transaction ID
  --key-tx <id>           Arweave key transaction ID (required with --tx)
  --gateway <url>         Arweave gateway (default: https://arweave.net)
  --wallet, -w <path>     Wallet file path (required)
  --workspace <path>       OpenClaw workspace
  --output, -o <path>     Output directory (default: <workspace>/restored)
  --dry-run               Download without overwriting files

Examples:
  # Restore from local backup
  node scripts/restore.mjs --name backup-2026-03-09 --wallet ~/wallet.json

  # Restore from Arweave
  node scripts/restore.mjs --tx <archive-tx> --key-tx <key-tx> --wallet ~/wallet.json

  # Dry run to see what would be restored
  node scripts/restore.mjs --tx <archive-tx> --key-tx <key-tx> --wallet ~/wallet.json --dry-run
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
      console.log(`Using wallet: ${fallback}`);
      return fallback;
    }
  }

  return null;
}

// Decrypt secret with wallet private key
function decryptSecret(encryptedSecret, wallet) {
  // Create private key from JWK
  const privateKey = crypto.createPrivateKey({
    key: wallet,
    format: 'jwk'
  });

  // Decrypt with RSA-OAEP
  const decrypted = crypto.privateDecrypt({
    key: privateKey,
    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha-256'
  }, encryptedSecret);

  return decrypted;
}

// Decrypt data with AES-256-GCM
function decryptData(encryptedData, secret) {
  // Extract IV, auth tag, and encrypted data
  const iv = encryptedData.subarray(0, 12);
  const authTag = encryptedData.subarray(12, 28);
  const encrypted = encryptedData.subarray(28);

  const decipher = crypto.createDecipheriv('aes-256-gcm', secret, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);

  return decrypted;
}

// Extract ZIP to directory
async function extractZip(zipBuffer, outputDir) {
  return new Promise((resolve, reject) => {
    const directory = unzipper.Extract({ path: outputDir });
    directory.on('close', () => resolve());
    directory.on('error', reject);
    
    const bufferStream = new PassThrough();
    bufferStream.end(zipBuffer);
    bufferStream.pipe(directory);
  });
}

// List ZIP contents using buffer method
async function listZipContents(zipBuffer) {
  return new Promise((resolve, reject) => {
    const fileList = [];
    
    const readable = new Readable();
    readable.push(zipBuffer);
    readable.push(null);
    
    readable.pipe(unzipper.Parse())
      .on('entry', (entry) => {
        fileList.push({
          path: entry.path,
          size: entry.vars.uncompressedSize,
        });
        entry.autodrain();
      })
      .on('finish', () => resolve(fileList))
      .on('error', reject);
  });
}

// Download from Arweave gateway
async function downloadFromArweave(txId, gateway = 'https://arweave.net') {
  const url = `${gateway}/${txId}`;
  console.log(`   Downloading: ${url}`);
  
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download ${txId}: ${response.status} ${response.statusText}`);
  }
  
  const buffer = Buffer.from(await response.arrayBuffer());
  console.log(`   Downloaded: ${buffer.length} bytes`);
  
  return buffer;
}

// Main restore function
async function main() {
  const args = parseArgs();
  
  console.log('📂 Claw Backup - Restore\n');
  
  // Validate inputs
  if (!args.name && !args.tx) {
    console.error('❌ Please specify --name or --tx');
    process.exit(1);
  }
  
  // Find wallet
  const walletPath = findWallet(args.wallet);
  if (!walletPath) {
    console.error('❌ No wallet found. Specify --wallet path.');
    process.exit(1);
  }
  
  console.log(`✓ Wallet: ${walletPath}`);
  
  // Load wallet
  const wallet = JSON.parse(fs.readFileSync(walletPath, 'utf8'));
  
  // Determine output directory
  const outputDir = args.output || path.join(args.workspace, 'restored');
  
  // Load backup files
  let encryptedArchive, encryptedSecret;
  
  if (args.name) {
    // Local backup
    const backupDir = path.join(args.workspace, 'backups');
    const archivePath = path.join(backupDir, `${args.name}.enc`);
    const keyPath = path.join(backupDir, `${args.name}.key`);
    
    if (!fs.existsSync(archivePath) || !fs.existsSync(keyPath)) {
      console.error(`❌ Backup not found: ${args.name}`);
      console.log('\nAvailable backups:');
      const listCmd = 'node scripts/list.mjs --wallet ' + walletPath;
      console.log(`  Run: ${listCmd}`);
      process.exit(1);
    }
    
    console.log(`✓ Loading local backup: ${args.name}`);
    encryptedArchive = fs.readFileSync(archivePath);
    encryptedSecret = fs.readFileSync(keyPath);
    
  } else {
    // Arweave backup
    if (!args.keyTx) {
      console.error('❌ Arweave restore requires --key-tx for the encryption key.');
      console.error('   Usage: --tx <archive-tx> --key-tx <key-tx> --wallet ~/wallet.json');
      process.exit(1);
    }
    
    console.log(`✓ Archive TX: ${args.tx}`);
    console.log(`✓ Key TX: ${args.keyTx}`);
    console.log(`✓ Gateway: ${args.gateway}`);
    console.log('\n⬇️  Downloading from Arweave...');
    
    try {
      encryptedArchive = await downloadFromArweave(args.tx, args.gateway);
      encryptedSecret = await downloadFromArweave(args.keyTx, args.gateway);
      console.log('✓ Download complete');
    } catch (err) {
      console.error('❌ Download failed:', err.message);
      console.error('   Check that the transaction IDs are valid and the gateway is accessible.');
      process.exit(1);
    }
  }
  
  // Decrypt secret
  console.log('🔓 Decrypting key...');
  let secret;
  try {
    secret = decryptSecret(encryptedSecret, wallet);
    console.log('✓ Key decrypted');
  } catch (err) {
    console.error('❌ Failed to decrypt key. Wrong wallet?');
    console.error('   The backup was created with a different wallet.');
    process.exit(1);
  }
  
  // Decrypt archive
  console.log('🔓 Decrypting archive...');
  let archive;
  try {
    archive = decryptData(encryptedArchive, secret);
    console.log('✓ Archive decrypted');
  } catch (err) {
    console.error('❌ Failed to decrypt archive.');
    console.error('   The archive may be corrupted.');
    process.exit(1);
  }
  
  // Parse ZIP
  console.log('📦 Parsing ZIP archive...');
  let files;
  try {
    files = await listZipContents(archive);
    console.log(`✓ Found ${files.length} files`);
  } catch (err) {
    console.error('❌ Failed to parse ZIP:', err.message);
    process.exit(1);
  }
  
  // Dry run
  if (args.dryRun) {
    console.log('\n📋 Files to restore:');
    files.forEach(f => console.log(`   ${f.path} (${f.size} bytes)`));
    console.log(`\n📂 Output: ${outputDir}`);
    console.log('\n🏃 Dry run - no files written.');
    process.exit(0);
  }
  
  // Create output directory
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  
  // Extract files
  console.log(`\n📝 Restoring files to ${outputDir}`);
  
  try {
    await extractZip(archive, outputDir);
    console.log(`\n✅ Restored ${files.length} files to ${outputDir}`);
    console.log('\n📂 Files:');
    files.forEach(f => console.log(`   ${f.path}`));
    console.log(`\n💡 To use these files, copy them to your workspace:`);
    console.log(`   cp -r ${outputDir}/* ${args.workspace}/`);
  } catch (err) {
    console.error('❌ Failed to extract:', err.message);
    process.exit(1);
  }
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});