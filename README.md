# Claw-Backup

OpenClaw backup skill - encrypted memory backup to Arweave.

## Features

- 🔐 **AES-256-GCM encryption** for backup archives
- 🔑 **RSA-OAEP key encryption** with wallet public key
- 📦 **Full or incremental backups** with manifest tracking
- 🌐 **Arweave upload** via ARx CLI + Turbo bundler
- 💾 **Local backup mode** for offline use

## Installation

### As an OpenClaw Skill (Recommended)

Install using the OpenClaw skills system:

```bash
# From a local path
npx skills add ~/.openclaw/workspace/skills/claw-backup

# Or from a git repository
npx skills add https://github.com/your-repo/claw-backup
```

### Manual Installation

Clone or copy the skill to your OpenClaw skills directory:

```bash
mkdir -p ~/.openclaw/workspace/skills
cp -r ./claw-backup ~/.openclaw/workspace/skills/
```

### Dependencies

```bash
# Install skill dependencies
cd ~/.openclaw/workspace/skills/claw-backup
npm install

# Install ARx CLI globally (required for Arweave uploads)
npm install -g @permaweb/arx
```

## Agent Usage

This skill is automatically available to OpenClaw agents when installed. Simply ask your agent in natural language:

- **"Backup my memory files"** — Creates a full encrypted backup
- **"Create an OpenClaw backup"** — Same as above
- **"Restore my backup from Arweave"** — Restore from a previous backup
- **"List my available backups"** — Show all backups for your wallet
- **"Schedule weekly backups"** — Set up automatic backups

The agent recognizes these requests from the skill description and will handle wallet setup, encryption, and upload automatically.

### Example Conversation

```
You: Backup my memory files to Arweave
Agent: I'll create an encrypted backup of your memory files...
       [Creates backup, encrypts, uploads to Arweave]
       Done! Your backup is live at TX: abc123...
```

## CLI Usage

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

## Scheduling Automatic Backups

### Option 1: OpenClaw Cron

Add to your OpenClaw crontab configuration for scheduled automated backups:

```yaml
# In your OpenClaw cron config
- name: "Weekly OpenClaw Backup"
  schedule: "0 3 * * 0"  # Every Sunday at 3 AM
  command: "node ~/.openclaw/workspace/skills/claw-backup/scripts/backup.mjs --wallet ~/.openclaw/wallet.json --incremental"
```

### Option 2: Heartbeat Integration

Add backup checks to your `HEARTBEAT.md` for periodic agent-initiated backups:

```markdown
## Periodic Tasks

- [ ] Check if backup needed (weekly)
  - If last backup > 7 days ago, run: "backup my memory files"
```

The agent will check this during heartbeat polls and create backups as needed.

### Option 3: System Cron

For system-level scheduling, add to your crontab:

```bash
# Edit crontab
crontab -e

# Add weekly backup (Sunday 3 AM)
0 3 * * 0 /usr/local/bin/node ~/.openclaw/workspace/skills/claw-backup/scripts/backup.mjs --wallet ~/.openclaw/wallet.json --incremental >> ~/.openclaw/logs/backup.log 2>&1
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

## Wallet Setup

If you don't have an Arweave wallet:

```bash
# Generate a new wallet
npx @permaweb/wallet generate > ~/wallet.json

# Or use your OpenClaw wallet (if configured)
# Default: ~/.openclaw/wallet.json
```

**⚠️ Important:** Keep your wallet file safe! It's the only way to restore your backups.

## Error Handling

| Error | Cause | Solution |
|-------|-------|----------|
| `WALLET_NOT_FOUND` | Wallet file doesn't exist | Run wallet setup |
| `ARX_UPLOAD_FAILED` | Upload failed | Check Turbo credits |
| `DECRYPT_FAILED` | Wrong wallet for key | Use the wallet that created the backup |
| `BACKUP_NOT_FOUND` | Invalid transaction ID | Verify TX ID on arweave.net |

## License

MIT