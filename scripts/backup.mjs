#!/usr/bin/env node
/**
 * claw-backup - Create encrypted backup to Arweave via ARx/Turbo
 * 
 * Usage:
 *   node scripts/backup.mjs --wallet ~/wallet.json
 *   node scripts/backup.mjs --wallet ~/wallet.json --full
 *   node scripts/backup.mjs --wallet ~/wallet.json --incremental
 *   node scripts/backup.mjs --wallet ~/wallet.json --dry-run
 *   node scripts/backup.mjs --wallet ~/wallet.json --local-only
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';
import archiver from 'archiver';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configuration
const DEFAULT_WORKSPACE = path.join(os.homedir(), '.openclaw/workspace');
const DEFAULT_WALLET = path.join(os.homedir(), 'rakis-agent.json');
const FALLBACK_WALLETS = [
  path.join(os.homedir(), 'rakis-agent.json'),
  path.join(os.homedir(), '.openclaw', 'wallet.json'),
  path.join(os.homedir(), '.arweave', 'wallet.json'),
];
const DEFAULT_BUNDLER = 'https://turbo.ardrive.io';

// Parse args
function parseArgs() {
  const args = {
    wallet: null,
    workspace: DEFAULT_WORKSPACE,
    name: `backup-${new Date().toISOString().split('T')[0]}`,
    dryRun: false,
    localOnly: false,
    full: false,
    incremental: false,
    bundler: DEFAULT_BUNDLER,
  };

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    switch (arg) {
      case '--wallet':
      case '-w':
        args.wallet = process.argv[++i];
        break;
      case '--workspace':
        args.workspace = process.argv[++i];
        break;
      case '--name':
      case '-n':
        args.name = process.argv[++i];
        break;
      case '--dry-run':
        args.dryRun = true;
        break;
      case '--local-only':
        args.localOnly = true;
        break;
      case '--full':
        args.full = true;
        break;
      case '--incremental':
        args.incremental = true;
        break;
      case '--bundler':
        args.bundler = process.argv[++i];
        break;
      case '--help':
      case '-h':
        console.log(`
Usage: node scripts/backup.mjs [options]

Options:
  --wallet, -w <path>     Wallet file path (default: ~/rakis-agent.json)
  --workspace <path>       OpenClaw workspace (default: ~/.openclaw/workspace)
  --name, -n <name>       Backup name (default: backup-YYYY-MM-DD)
  --dry-run               Show what would be backed up without uploading
  --local-only            Save locally without uploading to Arweave
  --full                  Complete backup (all files)
  --incremental           Only changed files since last backup
  --bundler <url>         Bundler URL (default: https://turbo.ardrive.io)

Examples:
  node scripts/backup.mjs --wallet ~/wallet.json
  node scripts/backup.mjs --full
  node scripts/backup.mjs --incremental
  node scripts/backup.mjs --bundler https://up.arweave.net
  node scripts/backup.mjs --dry-run
`);
        process.exit(0);
    }
  }

  // Default to full if neither specified
  if (!args.full && !args.incremental) {
    args.full = true;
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

// Generate random secret (32 bytes)
function generateSecret() {
  return crypto.randomBytes(32);
}

// Encrypt data with AES-256-GCM
function encryptData(data, secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', secret, iv);
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  const authTag = cipher.getAuthTag();
  
  return Buffer.concat([iv, authTag, encrypted]);
}

// Encrypt secret with wallet public key
async function encryptSecret(secret, wallet) {
  // Create public key from JWK
  const publicKey = crypto.createPublicKey({
    key: wallet,
    format: 'jwk'
  });

  // Encrypt with RSA-OAEP
  const encrypted = crypto.publicEncrypt({
    key: publicKey,
    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha-256'
  }, secret);

  return encrypted;
}

// Calculate file hash
function fileHash(filepath) {
  const content = fs.readFileSync(filepath);
  return crypto.createHash('sha256').update(content).digest('hex');
}

// Load last backup manifest
function loadLastManifest(workspace) {
  const manifestPath = path.join(workspace, 'backups', 'last-manifest.json');
  if (fs.existsSync(manifestPath)) {
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  }
  return null;
}

// Save backup manifest
function saveManifest(workspace, manifest) {
  const manifestPath = path.join(workspace, 'backups', 'last-manifest.json');
  const backupDir = path.dirname(manifestPath);
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

// Collect files to backup
function collectFiles(workspace, args) {
  const BACKUP_FILES = [
    'MEMORY.md',
    'SOUL.md',
    'IDENTITY.md',
    'USER.md',
    'AGENTS.md',
    'TOOLS.md',
    'HEARTBEAT.md',
  ];
  
  const files = [];

  // Collect root files
  for (const filename of BACKUP_FILES) {
    const filepath = path.join(workspace, filename);
    if (fs.existsSync(filepath)) {
      files.push({
        path: filename,
        filepath,
        size: fs.statSync(filepath).size,
        hash: fileHash(filepath)
      });
    }
  }

  // Collect memory files
  const memoryDir = path.join(workspace, 'memory');
  if (fs.existsSync(memoryDir)) {
    const memoryFiles = fs.readdirSync(memoryDir)
      .filter(f => f.endsWith('.md'))
      .map(f => {
        const filepath = path.join(memoryDir, f);
        return {
          path: `memory/${f}`,
          filepath,
          size: fs.statSync(filepath).size,
          hash: fileHash(filepath)
        };
      });
    files.push(...memoryFiles);
  }

  // If incremental, filter to only changed files
  if (args.incremental) {
    const lastManifest = loadLastManifest(workspace);
    
    if (!lastManifest) {
      console.log('⚠️  No previous manifest found. Doing full backup instead.');
      args.full = true;
      args.incremental = false;
      return files;
    }

    const changedFiles = files.filter(file => {
      const lastFile = lastManifest.files.find(f => f.path === file.path);
      if (!lastFile) return true; // New file
      return lastFile.hash !== file.hash; // Changed file
    });

    console.log(`✓ Incremental: ${changedFiles.length} changed files (${files.length} total)`);
    return changedFiles;
  }

  return files;
}

// Create ZIP archive using archiver
async function createZip(files, workspace) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const archive = archiver('zip', { zlib: { level: 9 } });
    
    archive.on('data', (chunk) => chunks.push(chunk));
    archive.on('end', () => resolve(Buffer.concat(chunks)));
    archive.on('error', reject);
    
    for (const file of files) {
      archive.file(file.filepath, { name: file.path });
    }
    
    archive.finalize();
  });
}

// Upload to Arweave via ARx CLI
async function uploadToArweave(filePath, walletPath, tags, bundler) {
  return new Promise((resolve, reject) => {
    const tagsArgs = [];
    for (const [name, value] of Object.entries(tags)) {
      tagsArgs.push('--tags', name, value);
    }
    
    const cmd = `arx upload "${filePath}" -h ${bundler} -t arweave -w "${walletPath}" ${tagsArgs.join(' ')}`;
    
    exec(cmd, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(`ARx upload failed: ${stderr || error.message}`));
        return;
      }
      
      // Parse transaction ID from output
      const match = stdout.match(/arweave\.net\/([A-Za-z0-9_-]+)/);
      if (match) {
        resolve(match[1]);
      } else {
        reject(new Error('Could not parse transaction ID from ARx output'));
      }
    });
  });
}

// Main backup function
async function main() {
  const args = parseArgs();
  
  console.log('📦 Claw Backup - OpenClaw Memory Backup\n');
  
  // Find wallet
  const walletPath = findWallet(args.wallet);
  if (!walletPath) {
    console.error('❌ No wallet found.');
    console.error('Please specify --wallet or create one:');
    console.error('');
    console.error('  npx @permaweb/wallet generate > ~/.openclaw/wallet.json');
    console.error('');
    console.error('Or run: node scripts/wallet-setup.mjs');
    process.exit(1);
  }
  
  console.log(`✓ Wallet: ${walletPath}`);
  console.log(`✓ Mode: ${args.full ? 'Full' : 'Incremental'}`);
  console.log(`✓ Bundler: ${args.bundler}`);
  
  // Load wallet
  const wallet = JSON.parse(fs.readFileSync(walletPath, 'utf8'));
  
  // Collect files
  console.log(`✓ Workspace: ${args.workspace}`);
  const files = collectFiles(args.workspace, args);
  
  if (files.length === 0) {
    console.log('✓ No files changed since last backup.');
    process.exit(0);
  }
  
  const totalSize = files.reduce((sum, f) => sum + f.size, 0);
  console.log(`✓ Found ${files.length} files (${(totalSize / 1024).toFixed(2)} KB)`);
  
  if (args.dryRun) {
    console.log('\n📋 Files to backup:');
    files.forEach(f => console.log(`   ${f.path} (${f.size} bytes)`));
    console.log('\n🏃 Dry run - no upload performed.');
    process.exit(0);
  }
  
  // Create archive
  console.log('\n📦 Creating ZIP archive...');
  const archive = await createZip(files, args.workspace);
  console.log(`✓ ZIP size: ${(archive.length / 1024).toFixed(2)} KB`);
  
  // Generate secret
  console.log('🔐 Generating encryption key...');
  const secret = generateSecret();
  
  // Encrypt archive
  console.log('🔒 Encrypting archive (AES-256-GCM)...');
  const encryptedArchive = encryptData(archive, secret);
  console.log(`✓ Encrypted size: ${(encryptedArchive.length / 1024).toFixed(2)} KB`);
  
  // Encrypt secret
  console.log('🔑 Encrypting key with wallet (RSA-OAEP)...');
  const encryptedSecret = await encryptSecret(secret, wallet);
  console.log(`✓ Key size: ${encryptedSecret.length} bytes`);
  
  // Get wallet address for tags
  const ownerAddress = wallet.n ? 
    Buffer.from(wallet.n, 'base64').slice(0, 32).toString('base64url') : 
    'unknown';
  
  // Define tags
  const archiveTags = {
    'Content-Type': 'application/octet-stream',
    'App-Name': 'OpenClaw-Backup',
    'App-Version': '1.0.0',
    'Backup-Type': args.incremental ? 'archive-incremental' : 'archive-full',
    'Backup-Date': new Date().toISOString().split('T')[0],
    'Backup-Name': args.name,
    'Owner': ownerAddress,
    'File-Count': files.length.toString(),
  };
  
  const keyTags = {
    'Content-Type': 'application/octet-stream',
    'App-Name': 'OpenClaw-Backup',
    'App-Version': '1.0.0',
    'Backup-Type': args.incremental ? 'key-incremental' : 'key-full',
    'Backup-Date': new Date().toISOString().split('T')[0],
    'Backup-Name': args.name,
    'Owner': ownerAddress,
  };
  
  if (args.localOnly) {
    // Save locally
    console.log('\n💾 Saving locally (--local-only)...');
    
    const backupDir = path.join(args.workspace, 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    
    const archiveFile = path.join(backupDir, `${args.name}.enc`);
    const keyFile = path.join(backupDir, `${args.name}.key`);
    const metaFile = path.join(backupDir, `${args.name}.json`);
    
    fs.writeFileSync(archiveFile, encryptedArchive);
    fs.writeFileSync(keyFile, encryptedSecret);
    fs.writeFileSync(metaFile, JSON.stringify({
      name: args.name,
      created: new Date().toISOString(),
      type: args.incremental ? 'incremental' : 'full',
      files: files.length,
      archiveSize: encryptedArchive.length,
      archiveTags,
      keyTags,
    }, null, 2));
    
    // Save manifest for incremental
    saveManifest(args.workspace, {
      date: new Date().toISOString(),
      files: files.map(f => ({ path: f.path, hash: f.hash, size: f.size })),
      backupName: args.name,
    });
    
    console.log(`\n✅ Backup saved locally!`);
    console.log(`   Archive: ${archiveFile}`);
    console.log(`   Key: ${keyFile}`);
    console.log(`   Meta: ${metaFile}`);
    
  } else {
    // Upload to Arweave via ARx
    let archiveTxId, keyTxId;
    
    try {
      // Save temp files for upload
      const tmpDir = path.join(os.tmpdir(), 'claw-backup');
      if (!fs.existsSync(tmpDir)) {
        fs.mkdirSync(tmpDir, { recursive: true });
      }
      
      const archiveTmp = path.join(tmpDir, `${args.name}.enc`);
      const keyTmp = path.join(tmpDir, `${args.name}.key`);
      
      fs.writeFileSync(archiveTmp, encryptedArchive);
      fs.writeFileSync(keyTmp, encryptedSecret);
      
      // Upload encrypted archive
      console.log('\n📤 Uploading encrypted archive...');
      archiveTxId = await uploadToArweave(archiveTmp, walletPath, archiveTags, args.bundler);
      console.log(`✓ Archive uploaded: ${archiveTxId}`);
      console.log(`  View: https://arweave.net/${archiveTxId}`);
      
      // Upload encrypted key
      console.log('\n📤 Uploading encrypted key...');
      keyTxId = await uploadToArweave(keyTmp, walletPath, keyTags, args.bundler);
      console.log(`✓ Key uploaded: ${keyTxId}`);
      console.log(`  View: https://arweave.net/${keyTxId}`);
      
      // Clean up temp files
      fs.unlinkSync(archiveTmp);
      fs.unlinkSync(keyTmp);
      
    } catch (err) {
      console.error('\n❌ Upload failed:', err.message);
      
      console.error('\n💡 Check your Turbo credits at: https://turbo.ardrive.io');
      console.error('   Or try a different bundler: --bundler https://up.arweave.net');
      
      // Save locally as fallback
      console.log('\n💾 Saving locally as fallback...');
      const backupDir = path.join(args.workspace, 'backups');
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
      }
      
      const archiveFile = path.join(backupDir, `${args.name}.enc`);
      const keyFile = path.join(backupDir, `${args.name}.key`);
      
      fs.writeFileSync(archiveFile, encryptedArchive);
      fs.writeFileSync(keyFile, encryptedSecret);
      
      console.log(`✓ Saved locally:`);
      console.log(`   Archive: ${archiveFile}`);
      console.log(`   Key: ${keyFile}`);
      
      process.exit(1);
    }
    
    // Save backup record
    const backupDir = path.join(args.workspace, 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    
    const recordFile = path.join(backupDir, `${args.name}.json`);
    fs.writeFileSync(recordFile, JSON.stringify({
      name: args.name,
      created: new Date().toISOString(),
      type: args.incremental ? 'incremental' : 'full',
      files: files.length,
      archiveTxId,
      keyTxId,
      archiveUrl: `https://arweave.net/${archiveTxId}`,
      keyUrl: `https://arweave.net/${keyTxId}`,
      archiveSize: encryptedArchive.length,
    }, null, 2));
    
    // Save manifest for incremental
    saveManifest(args.workspace, {
      date: new Date().toISOString(),
      files: files.map(f => ({ path: f.path, hash: f.hash, size: f.size })),
      backupName: args.name,
      archiveTxId,
      keyTxId,
    });
    
    console.log('\n✅ Backup uploaded to Arweave!');
    console.log(`\n📊 Backup Record:`);
    console.log(`   Name: ${args.name}`);
    console.log(`   Type: ${args.incremental ? 'Incremental' : 'Full'}`);
    console.log(`   Files: ${files.length}`);
    console.log(`   Size: ${(totalSize / 1024).toFixed(2)} KB → ${(encryptedArchive.length / 1024).toFixed(2)} KB (encrypted)`);
    console.log(`\n🔗 Arweave Links:`);
    console.log(`   Archive: https://arweave.net/${archiveTxId}`);
    console.log(`   Key: https://arweave.net/${keyTxId}`);
    console.log(`\n📝 Record saved: ${recordFile}`);
    
    console.log('\n📖 To restore:');
    console.log(`   node scripts/restore.mjs --tx ${archiveTxId} --key-tx ${keyTxId} --wallet ${walletPath}`);
  }
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});