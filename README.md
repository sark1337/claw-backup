# Claw-Backup

OpenClaw backup skill - encrypted memory backup to Arweave.

## Features

- 🔐 **AES-256-GCM encryption** for backup archives
- 🔑 **RSA-OAEP key encryption** with wallet public key
- 📦 **Full or incremental backups** with manifest tracking
- 🌐 **Arweave upload** via ARx CLI + Turbo bundler
- 💾 **Local backup mode** for offline use

## Installation

```bash
# Install dependencies
npm install

# Install ARx CLI globally
npm install -g @permaweb/arx
```

## Usage

### Create Backup

```bash
# Full backup (all files)
node scripts/backup.mjs --wallet ~/wallet.json

# Incremental backup (only changed files)
node scripts/backup.mjs --wallet ~/wallet.json --incremental

# Local-only (no upload)
node scripts/backup.mjs --wallet ~/wallet.json --local-only
```

### Restore Backup

```bash
# Restore from local backup
node scripts/restore.mjs --name backup-2026-03-09 --wallet ~/wallet.json

# Restore from Arweave transaction
node scripts/restore.mjs --tx TX_ID --key-tx KEY_TX_ID --wallet ~/wallet.json
```

### List Backups

```bash
node scripts/list.mjs --wallet ~/wallet.json
```

## What Gets Backed Up

| File | Description |
|------|-------------|
| `MEMORY.md` | Long-term curated memories |
| `SOUL.md` | Agent personality |
| `IDENTITY.md` | Agent identity |
| `USER.md` | User profile |
| `memory/*.md` | Daily memory files |

## Encryption

1. Files → ZIP archive (max compression)
2. ZIP → AES-256-GCM (random 32-byte secret)
3. Secret → RSA-OAEP (wallet public key)
4. Both uploaded to Arweave separately

Only the wallet holder can restore backups.

## Arweave Upload

Requires Turbo credits (~$5 = 50MB):

1. Visit https://turbo.ardrive.io
2. Purchase credits
3. Upload with ARx CLI

Transactions take ~45 min to propagate to Arweave.

## License

MIT
