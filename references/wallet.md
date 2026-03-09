# Wallet Management Guide

Guide for managing Arweave wallets for OpenClaw backups.

## Overview

Arweave wallets use JWK (JSON Web Key) format. This guide covers:
- Creating new wallets
- Importing existing wallets
- Security best practices
- Wallet path conventions

## Creating a New Wallet

### Option 1: Using @permaweb/wallet (Recommended)

```bash
# Install the wallet generator
npx @permaweb/wallet generate > ~/.openclaw/wallet.json

# View your wallet address
npx @permaweb/wallet address < ~/.openclaw/wallet.json
```

### Option 2: Using arweave-js

```javascript
import Arweave from 'arweave';

const arweave = Arweave.init({});
const wallet = await arweave.wallets.generate();

// Save to file
fs.writeFileSync('wallet.json', JSON.stringify(wallet, null, 2));

// Get address
const address = await arweave.wallets.jwkToAddress(wallet);
console.log('Wallet address:', address);
```

### Option 3: Using ArConnect

1. Install ArConnect browser extension
2. Create a new wallet
3. Export wallet as JWK
4. Save to `~/.openclaw/wallet.json`

## Wallet Path Conventions

| Path | Purpose |
|------|---------|
| `~/.openclaw/wallet.json` | Default OpenClaw backup wallet |
| `~/rakis-agent.json` | Rakis agent wallet (existing) |
| `~/wallets/<name>.json` | Multiple wallets (custom) |

## Security Best Practices

### ⚠️ CRITICAL: Never Share Your Wallet File

Your wallet file contains the **private key**. Anyone with access can:
- Decrypt your backups
- Access your Arweave assets
- Sign transactions on your behalf

### Store Wallets Securely

```bash
# Set restrictive permissions
chmod 600 ~/.openclaw/wallet.json
chmod 600 ~/rakis-agent.json

# Verify
ls -l ~/.openclaw/wallet.json
# Should show: -rw------- (owner read/write only)
```

### Backup Your Wallet

```bash
# Create encrypted backup
gpg --symmetric --cipher-algo AES256 \
  ~/.openclaw/wallet.json

# Store offline (USB drive, paper backup, etc.)
cp ~/.openclaw/wallet.json.gpg /backup/location/
```

### Never Commit Wallets to Git

```bash
# Add to .gitignore
echo "wallet.json" >> .gitignore
echo "*.jwk" >> .gitignore
echo "rakis-agent.json" >> .gitignore
```

## Importing an Existing Wallet

### From ArConnect

1. Open ArConnect extension
2. Click "Export Wallet"
3. Select JWK format
4. Save to desired location (e.g., `~/.openclaw/wallet.json`)

### From Another Device

```bash
# Copy wallet file
scp user@device:~/.openclaw/wallet.json ~/.openclaw/wallet.json

# Set permissions
chmod 600 ~/.openclaw/wallet.json
```

### From Seed Phrase (Arweave)

Arweave doesn't use seed phrases by default. If you have a seed phrase from another wallet:
1. Use a tool like arweave-key-gen to convert seed to JWK
2. Save the JWK to `~/.openclaw/wallet.json`

## Wallet Address

The wallet address is a Base64URL-encoded string derived from the public key:

```bash
# Get address from wallet file
npx @permaweb/wallet address < ~/.openclaw/wallet.json

# Example output:
# "vhX1dX5dXh0XwXyXzXkXqXjXhXgXfXdXmXnXlXpXoXiXaXeXuXwXyXzXkXrXtXyXuXiXiX"
```

## Using Multiple Wallets

### Scenario: Personal vs Agent Wallets

```bash
# Personal wallet
~/.openclaw/wallets/personal.json

# Agent wallet (existing)
~/rakis-agent.json

# Backup-specific wallet
~/.openclaw/wallets/backup-2026.json
```

### Specifying Wallet Path

```bash
# Use specific wallet for backup
node scripts/backup.mjs --wallet ~/.openclaw/wallets/personal.json

# Default: ~/.openclaw/wallet.json
node scripts/backup.mjs
```

## Checking Wallet Balance

```bash
# Using arweave-js
node -e "
const Arweave = require('arweave');
const fs = require('fs');
const arweave = Arweave.init({});
const wallet = JSON.parse(fs.readFileSync(process.env.WALLET || process.argv[2], 'utf8'));
arweave.wallets.jwkToAddress(wallet).then(addr => 
  arweave.wallets.getBalance(addr).then(bal => 
    console.log('Address:', addr, 'Balance:', arweave.ar.winstonToAr(bal), 'AR')
  )
);
" ~/.openclaw/wallet.json
```

## Troubleshooting

### "Cannot read property 'n' of undefined"

The wallet file is malformed or not JWK format.

**Solution:** Regenerate wallet with `npx @permaweb/wallet generate`

### "Insufficient balance"

Your wallet has 0 AR. Small files (<100KB) are free via Turbo.

**Solution:** 
1. Use Turbo credits for uploads (see references/turbo.md)
2. Or acquire AR tokens from an exchange

### "Invalid key format"

The wallet format is not compatible.

**Supported formats:**
- JWK (JSON Web Key) - standard Arweave format
- PEM (limited support)

## Integration with claw-backup

The backup script handles wallet management automatically:

```javascript
// Default wallet path
const DEFAULT_WALLET = path.join(os.homedir(), '.openclaw', 'wallet.json');

// Fallback wallets to check
const FALLBACK_WALLETS = [
  path.join(os.homedir(), 'rakis-agent.json'),
  path.join(os.homedir(), '.arweave', 'wallet.json'),
];

// Load wallet or create new
async function loadWallet(walletPath) {
  const resolved = walletPath || await findWallet();
  if (!resolved) {
    console.log('No wallet found. Creating new wallet...');
    return await createWallet();
  }
  return JSON.parse(fs.readFileSync(resolved, 'utf8'));
}
```

## Related

- [encryption.md](encryption.md) - Encryption scheme details
- [turbo.md](turbo.md) - Turbo credits for uploads