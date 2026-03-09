# ARx/Turbo Upload Guide

Guide for using ARx CLI and Turbo for Arweave uploads.

## Overview

ARx is the CLI tool for uploading to Arweave via Turbo bundlers:
- `arx` - Command line tool
- `@permaweb/arx` - npm package

## Installation

```bash
npm install -g @permaweb/arx
```

## Basic Usage

### Upload a File

```bash
arx upload myfile.txt -h https://turbo.ardrive.io -t arweave -w wallet.json \
  --tags App-Name MyApp Content-Type text/plain
```

### Check Balance

```bash
arx balance <wallet-address> -h https://turbo.ardrive.io -t arweave
```

### Check Price

```bash
arx price <bytes> -h https://turbo.ardrive.io -t arweave
```

## Bundler Options

| Bundler | URL | Notes |
|---------|-----|-------|
| Turbo | `https://turbo.ardrive.io` | Requires credits |
| ANS-104 | `https://up.arweave.net` | Standard bundler |

## Turbo Credits

For uploads, you need Turbo credits:

1. Visit https://turbo.ardrive.io
2. Purchase credits ($5 = ~50MB)
3. Uploads will work automatically

### Pricing

| Size | Approximate Cost |
|------|------------------|
| 10 KB | ~0.000001 AR |
| 100 KB | ~0.00001 AR |
| 1 MB | ~0.0001 AR |
| 200 KB | ~0.00013 turbo credits |

## Tags

Add metadata tags to your uploads:

```bash
arx upload file.enc \
  -h https://turbo.ardrive.io \
  -t arweave \
  -w wallet.json \
  --tags \
    App-Name OpenClaw-Backup \
    Content-Type application/octet-stream \
    Backup-Version 1.0.0
```

## Integration with claw-backup

The backup script uses ARx CLI internally:

```javascript
import { exec } from 'child_process';

async function uploadToArweave(filePath, walletPath, tags, bundler) {
  const tagsArgs = [];
  for (const [name, value] of Object.entries(tags)) {
    tagsArgs.push('--tags', name, value);
  }
  
  const cmd = `arx upload "${filePath}" -h ${bundler} -t arweave -w "${walletPath}" ${tagsArgs.join(' ')}`;
  
  return new Promise((resolve, reject) => {
    exec(cmd, (error, stdout, stderr) => {
      if (error) reject(error);
      const match = stdout.match(/arweave\.net\/([A-Za-z0-9_-]+)/);
      if (match) resolve(match[1]);
      else reject(new Error('Could not parse TX ID'));
    });
  });
}
```

## Troubleshooting

### "Token flag is required"

Add `-t arweave` to your command.

### "Insufficient balance"

Purchase Turbo credits at https://turbo.ardrive.io

### "Upload succeeded but transaction not found"

Transactions may take a few minutes to propagate. Wait and check again on:
- https://arweave.net/{tx-id}
- https://viewblock.io/arweave/tx/{tx-id}

## Related

- [encryption.md](encryption.md) - Encryption scheme
- [wallet.md](wallet.md) - Wallet management
- ARx GitHub: https://github.com/permaweb/arx
- Turbo: https://turbo.ardrive.io
