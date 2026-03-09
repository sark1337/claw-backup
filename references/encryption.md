# Encryption Scheme

Claw-backup uses a hybrid encryption scheme: symmetric encryption for the data, asymmetric encryption for the secret.

## Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     BACKUP FLOW                              │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  MEMORY.md, SOUL.md,                                         │
│  IDENTITY.md, USER.md  ──► ZIP FILE (unencrypted)           │
│                                                              │
│                         ZIP                                  │
│                          │                                   │
│                          ▼                                   │
│              ┌───────────────────────┐                      │
│              │   AES-256-GCM         │ ◄── Secret (32 bytes) │
│              │   Symmetric Encrypt   │                      │
│              └───────────────────────┘                      │
│                          │                                   │
│                          ▼                                   │
│              ┌───────────────────────┐                      │
│              │  ENCRYPTED.ZIP        │ ──► Arweave          │
│              └───────────────────────┘    (backup-TX)        │
│                                                              │
│              ┌───────────────────────┐                      │
│              │   Secret (32 bytes)   │                      │
│              └───────────────────────┘                      │
│                          │                                   │
│                          ▼                                   │
│              ┌───────────────────────┐                      │
│              │   RSA-OAEP           │ ◄── Wallet Public Key │
│              │   Asymmetric Encrypt │                      │
│              └───────────────────────┘                      │
│                          │                                   │
│                          ▼                                   │
│              ┌───────────────────────┐                      │
│              │  ENCRYPTED.KEY        │ ──► Arweave          │
│              └───────────────────────┘    (key-TX)           │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Algorithms

### Symmetric Encryption (Data)

| Property | Value |
|----------|-------|
| Algorithm | AES-256-GCM |
| Key Size | 256 bits (32 bytes) |
| IV Size | 96 bits (12 bytes) |
| Tag Size | 128 bits (16 bytes) |
| Key Source | Random (crypto.randomBytes) |

**Why AES-GCM?**
- Authenticated encryption (integrity + confidentiality)
- Built-in authentication tag
- Fast in Node.js (native crypto support)
- Standard, widely audited

**Implementation:**
```javascript
import crypto from 'crypto';

function encrypt(data, secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', secret, iv);
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]);
}
```

### Asymmetric Encryption (Secret)

| Property | Value |
|----------|-------|
| Algorithm | RSA-OAEP |
| Key Size | 2048 bits minimum |
| Hash | SHA-256 |
| Padding | OAEP |
| Key Format | JWK (JSON Web Key) |

**Why RSA-OAEP?**
- Secure padding scheme
- Compatible with Arweave JWK wallets
- Decrypt with private key only

**Implementation:**
```javascript
import crypto from 'crypto';

async function encryptSecret(secret, walletPath) {
  const wallet = JSON.parse(fs.readFileSync(walletPath, 'utf8'));
  const publicKey = crypto.createPublicKey({
    key: wallet,
    format: 'jwk'
  });
  
  const encrypted = crypto.publicEncrypt({
    key: publicKey,
    padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
    oaepHash: 'sha-256'
  }, secret);
  
  return encrypted;
}
```

## File Formats

### Encrypted ZIP (backup-TX)

```
┌────────────────────────────────────────┐
│ IV (12 bytes)                          │
├────────────────────────────────────────┤
│ Auth Tag (16 bytes)                    │
├────────────────────────────────────────┤
│ Encrypted Data (variable)             │
│   - ZIP file containing:               │
│     - MEMORY.md                        │
│     - SOUL.md                          │
│     - IDENTITY.md                      │
│     - USER.md                          │
│     - memory/*.md                      │
└────────────────────────────────────────┘
```

### Encrypted Key (key-TX)

```
┌────────────────────────────────────────┐
│ RSA-OAEP Encrypted Secret (512 bytes)  │
│   - For 2048-bit RSA key               │
│   - Contains AES-256 key (32 bytes)    │
└────────────────────────────────────────┘
```

## Restore Flow

```
┌─────────────────────────────────────────────────────────────┐
│                     RESTORE FLOW                             │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  1. Download encrypted.key from Arweave (key-TX)            │
│                                                              │
│  2. Decrypt key with wallet private key:                     │
│     ┌───────────────────────┐                              │
│     │ RSA-OAEP Decrypt      │ ◄── Wallet Private Key       │
│     └───────────────────────┘                              │
│              │                                               │
│              ▼                                               │
│     ┌───────────────────────┐                              │
│     │ Secret (32 bytes)    │                               │
│     └───────────────────────┘                              │
│                                                              │
│  3. Download encrypted.zip from Arweave (backup-TX)         │
│                                                              │
│  4. Decrypt ZIP with secret:                                 │
│     ┌───────────────────────┐                              │
│     │ AES-256-GCM Decrypt   │ ◄── Secret                   │
│     └───────────────────────┘                              │
│              │                                               │
│              ▼                                               │
│     ┌───────────────────────┐                              │
│     │ ZIP File (original)   │                              │
│     └───────────────────────┘                              │
│              │                                               │
│              ▼                                               │
│  5. Extract to workspace:                                    │
│     - MEMORY.md                                             │
│     - SOUL.md                                               │
│     - IDENTITY.md                                           │
│     - USER.md                                               │
│     - memory/*.md                                           │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Security Properties

### Confidentiality
- Data encrypted with AES-256-GCM (256-bit key)
- Secret encrypted with RSA-OAEP (2048-bit minimum)
- Only holder of private key can decrypt

### Integrity
- AES-GCM authentication tag verifies data integrity
- Any modification detected on decryption

### Forward Secrecy
- Each backup uses a new random secret
- Compromise of one secret doesn't affect other backups

### Shareability
- Re-encrypt secret with another wallet's public key
- Allows sharing backup access without re-uploading data

## Key Management

### Wallet File (JWK Format)

Arweave wallets use JSON Web Key (JWK) format:

```json
{
  "kty": "RSA",
  "n": "...",
  "e": "AQAB",
  "d": "...",
  "p": "...",
  "q": "...",
  "dp": "...",
  "dq": "...",
  "qi": "..."
}
```

### Key Derivation

No key derivation needed - the JWK contains full RSA key pair:
- Public key: `n`, `e` (used for encryption)
- Private key: `d`, `p`, `q`, `dp`, `dq`, `qi` (used for decryption)

## Threat Model

| Threat | Mitigation |
|--------|------------|
| Backup stolen from Arweave | Encrypted with AES-256-GCM |
| Secret stolen from Arweave | Encrypted with RSA-OAEP |
| Key compromised | Requires both encrypted.key and wallet private key |
| Replay attack | Each backup uses new random secret |
| Tampering | AES-GCM authentication tag |

## Performance

| Operation | Time (typical) |
|-----------|----------------|
| Generate secret | < 1ms |
| Encrypt 100KB zip | ~5ms |
| Encrypt secret | ~1ms |
| Decrypt secret | ~1ms |
| Decrypt 100KB zip | ~5ms |

## Dependencies

```json
{
  "dependencies": {
    "archiver": "^7.0.0",      // ZIP creation
    "unzipper": "^0.12.0",    // ZIP extraction
    "@permaweb/arx": "^1.0.0"  // ARx CLI for Arweave upload
  }
}
```

Node.js built-in `crypto` module handles all encryption.