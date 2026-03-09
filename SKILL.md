---
name: claw-backup
description: Backup OpenClaw memory files to Arweave with encryption. Use when the user wants to (1) backup their MEMORY.md, SOUL.md, IDENTITY.md, USER.md files to Arweave, (2) restore from a previous backup, (3) share encrypted backups with others, (4) schedule automatic weekly backups, or (5) manage Arweave wallet for backups. Handles wallet creation, encryption (AES-256-GCM + RSA-OAEP), and uploads via ARx/Turbo.
metadata:
  author: sark
  version: "1.0.0"
---

# Claw Backup Skill

Backup OpenClaw memory files to Arweave with client-side encryption. Files are encrypted before upload - only the user with their private key can decrypt.

## What Gets Backed Up

| File | Description |
|------|-------------|
| `MEMORY.md` | Long-term curated memories |
| `SOUL.md` | Agent personality and behavior |
| `IDENTITY.md` | Agent identity (name, GitHub, etc.) |
| `USER.md` | User profile and preferences |
| `memory/*.md` | Daily memory files |

## Quick Start

```bash
# Create a full backup
node scripts/backup.mjs --wallet ~/wallet.json

# Create incremental backup (only changed files)
node scripts/backup.mjs --wallet ~/wallet.json --incremental

# List available backups
node scripts/list.mjs --wallet ~/wallet.json

# Restore from backup
node scripts/restore.mjs --name backup-2026-03-09 --wallet ~/wallet.json
```

## Wallet Setup

If you don't have an Arweave wallet:

```bash
# Generate a new wallet
npx @permaweb/wallet generate > ~/wallet.json

# Or use your OpenClaw wallet (if configured)
# Default: ~/.openclaw/wallet.json
```

**⚠️ Important:** Keep your wallet file safe! It's the only way to restore your backups.

## Commands

### backup.mjs — Create Encrypted Backup

Creates an encrypted backup of all memory files to Arweave.

**Usage:**
```bash
node scripts/backup.mjs [options]

Options:
  --wallet <path>     Wallet file path (required)
  --workspace <path>   OpenClaw workspace (default: ~/.openclaw/workspace)
  --name <name>       Backup name (default: backup-YYYY-MM-DD)
  --full              Complete backup (all files)
  --incremental       Only changed files since last backup
  --bundler <url>     Bundler URL (default: https://turbo.ardrive.io)
  --dry-run           Show what would be backed up without uploading
  --local-only        Save locally without uploading
```

**Examples:**
```bash
# Full backup
node scripts/backup.mjs --wallet ~/wallet.json --full

# Incremental backup (only changed files)
node scripts/backup.mjs --wallet ~/wallet.json --incremental

# Use different bundler
node scripts/backup.mjs --wallet ~/wallet.json --bundler https://up.arweave.net

# Dry run
node scripts/backup.mjs --wallet ~/wallet.json --dry-run
```

### restore.mjs — Restore from Backup

Downloads and decrypts a backup from Arweave.

**Usage:**
```bash
node scripts/restore.mjs [options]

Options:
  --name <name>       Local backup name (e.g., backup-2026-03-09)
  --wallet <path>     Wallet file path (required)
  --output <path>     Output directory (default: ~/.openclaw/workspace/restored)
  --dry-run           Download without overwriting files
```

### list.mjs — List Available Backups

Lists all backups created by this wallet.

**Usage:**
```bash
node scripts/list.mjs [options]

Options:
  --wallet <path>     Wallet file path (required)
  --limit <n>         Max results (default: 10)
```

## Backup Modes

### Full Backup (`--full`)
- Backs up ALL files
- Creates complete snapshot
- Takes more space and time

### Incremental Backup (`--incremental`)
- Only backs up files changed since last backup
- Tracks file hashes in manifest
- More efficient for regular backups

## Encryption Details

See [references/encryption.md](references/encryption.md) for the full encryption scheme.

### Summary

1. **Files → ZIP:** All memory files bundled into a single ZIP
2. **ZIP → AES-256-GCM:** Symmetric encryption with 32-byte random secret
3. **Secret → RSA-OAEP:** Asymmetric encryption with wallet's public key
4. **Upload to Arweave via ARx:**
   - Encrypted ZIP → `backup-TX`
   - Encrypted key → `key-TX`

## Upload via ARx

Backups are uploaded using the `arx` CLI:

```bash
arx upload file.enc -h https://turbo.ardrive.io -t arweave -w wallet.json \
  --tags App-Name OpenClaw-Backup Content-Type application/octet-stream
```

### Bundler Options

| Bundler | URL | Notes |
|---------|-----|-------|
| Turbo | `https://turbo.ardrive.io` | Default, requires credits |
| ANS-104 | `https://up.arweave.net` | Standard bundler |

### Turbo Credits

For uploads, you need Turbo credits:
1. Visit https://turbo.ardrive.io
2. Purchase credits ($5 = ~50MB)
3. Upload with: `--bundler https://turbo.ardrive.io`

## Transaction Tags

All backups include these tags:

```json
{
  "App-Name": "OpenClaw-Backup",
  "App-Version": "1.0.0",
  "Content-Type": "application/octet-stream",
  "Backup-Type": "archive-full|archive-incremental|key-full|key-incremental",
  "Backup-Date": "2026-03-09",
  "Backup-Name": "backup-2026-03-09",
  "Owner": "<wallet-address>",
  "File-Count": "75"
}
```

## Scheduling

### Weekly Cron Job

Add to your crontab:

```bash
# Every Sunday at 3 AM
0 3 * * 0 /usr/local/bin/node ~/.openclaw/workspace/skills/claw-backup/scripts/backup.mjs --wallet ~/.openclaw/wallet.json --incremental
```

### OpenClaw Cron

Add to your OpenClaw crontab configuration:

```yaml
- name: "Weekly OpenClaw Backup"
  schedule: "0 3 * * 0"  # Sunday 3 AM
  command: "node ~/.openclaw/workspace/skills/claw-backup/scripts/backup.mjs --wallet ~/.openclaw/wallet.json --incremental"
```

## Error Handling

| Error | Cause | Solution |
|-------|-------|----------|
| `WALLET_NOT_FOUND` | Wallet file doesn't exist | Run `node scripts/wallet-setup.mjs` |
| `ARX_UPLOAD_FAILED` | Upload failed | Check Turbo credits, try different bundler |
| `DECRYPT_FAILED` | Wrong wallet for key | Use the wallet that created the backup |
| `BACKUP_NOT_FOUND` | Invalid transaction ID | Verify TX ID on arweave.net |

## Files

| File | Purpose |
|------|---------|
| `scripts/backup.mjs` | Create encrypted backup |
| `scripts/restore.mjs` | Restore from backup |
| `scripts/share.mjs` | Share backup with another wallet |
| `scripts/list.mjs` | List available backups |
| `scripts/wallet-setup.mjs` | Wallet creation wizard |
| `references/encryption.md` | Encryption scheme details |
| `references/wallet.md` | Wallet management guide |