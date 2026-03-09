# Claw Backup Plan (Updated)

## User Requirements

1. **Use Turbo SDK** - NOT Irys SDK
   - Package: `@ardrive/turbo-sdk`
   - Alternative: `arweave` package for direct uploads

2. **Incremental Backups** - Support two modes:
   - `--full` - Complete backup (all files)
   - `--incremental` - Only changed files since last backup

## Implementation Plan

### Phase 1: Replace Irys with Turbo SDK
- [ ] Update backup.mjs to use `TurboFactory`
- [ ] Remove `@irys/sdk` dependency
- [ ] Test upload with Turbo

### Phase 2: Add Incremental Backup
- [ ] Track file hashes in backup metadata
- [ ] Compare current vs previous backup
- [ ] Only upload changed files
- [ ] Create manifest of file changes

### Phase 3: Complete Testing
- [ ] Test full backup
- [ ] Test incremental backup
- [ ] Verify restore works

## Turbo SDK Usage

```javascript
import { TurboFactory } from '@ardrive/turbo-sdk';

// Unauthenticated (free tier)
const turbo = TurboFactory.unauthenticated();

// Authenticated (with wallet for paid uploads)
const turbo = TurboFactory.authenticated({ 
  key: walletJWK 
});

// Upload
const result = await turbo.upload({
  file: fileStream,
  signal: abortSignal,
  dataItemOpts: {
    tags: [
      { name: 'Content-Type', value: 'application/octet-stream' },
      { name: 'App-Name', value: 'OpenClaw-Backup' }
    ]
  }
});

// Result
console.log(result.id); // Transaction ID
```