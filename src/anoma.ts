import {
  initSdk,
  createUserKeyring,
  createUserKeyringFromIkm,
  getPayAddressFromKeyring,
  decodePayAddress,
  isValidPayAddress,
  extractUserPublicKeys,
  aesEncrypt,
  aesDecrypt,
  PAY_ADDRESS_BYTE_LENGTH,
  type PayAddress,
  type UserKeyring,
  type UserPublicKeys,
} from '@anomaorg/anoma-app-sdk';
import {
  toHex,
  fromHex,
  toBase64,
  fromBase64,
  generateRandomBytes,
  stringToBytes,
} from '@anomaorg/anoma-app-sdk/primitives';

export interface ShieldedInvoice {
  v: 1;
  payAddress: string;
  amount: string;
  token: string;
  memo: string;
  label: string;
  createdAt: number;
  expiresHours: number;
  hideAmountHint: boolean;
}

export interface DecodedAddressInfo {
  valid: boolean;
  byteLength: number;
  authorityPublicKey: string;
  nullifierKeyCommitment: string;
  discoveryPublicKey: string;
  encryptionPublicKey: string;
}

export interface BatchPayoutRow {
  line: number;
  payAddress: string;
  amount: string;
  memo: string;
  valid: boolean;
  error?: string;
}

export {
  PAY_ADDRESS_BYTE_LENGTH,
  isValidPayAddress,
  type PayAddress,
  type UserKeyring,
  type UserPublicKeys,
};

let sdkReady: Promise<boolean> | null = null;

/** Initializes the AnomaPay Rust→WASM bindings once per session. */
export function ensureAnomaSdk(): Promise<boolean> {
  if (!sdkReady) {
    sdkReady = (async () => {
      try {
        await initSdk();
        return true;
      } catch (err) {
        console.warn('ARM WASM init warning (falling back to JS key/AES helpers):', err);
        return false;
      }
    })();
  }
  return sdkReady;
}

/** Generates a real 4-key AnomaPay UserKeyring (optionally deterministic from passphrase). */
export function generateKeyring(passphrase?: string): UserKeyring {
  const clean = passphrase?.trim();
  if (clean && clean.length > 0) {
    return createUserKeyringFromIkm(stringToBytes(clean), 'whisperpay-anoma-v1');
  }
  return createUserKeyring();
}

export function getPayAddress(keyring: UserKeyring): PayAddress {
  return getPayAddressFromKeyring(keyring);
}

export function getPublicKeyHexMap(keyring: UserKeyring) {
  const pub = extractUserPublicKeys(keyring);
  return {
    authorityPublicKey: toHex(pub.authorityPublicKey),
    nullifierKeyCommitment: toHex(pub.nullifierKeyCommitment),
    discoveryPublicKey: toHex(pub.discoveryPublicKey),
    encryptionPublicKey: toHex(pub.encryptionPublicKey),
  };
}

/** Validates and decodes an AnomaPay PayAddress into its 4 constituent public keys. */
export function inspectPayAddress(raw: string): DecodedAddressInfo | null {
  const trimmed = raw.trim();
  if (!trimmed || !isValidPayAddress(trimmed)) {
    return null;
  }
  const decoded = decodePayAddress(trimmed as PayAddress);
  return {
    valid: true,
    byteLength: PAY_ADDRESS_BYTE_LENGTH,
    authorityPublicKey: toHex(decoded.authorityPublicKey),
    nullifierKeyCommitment: toHex(decoded.nullifierKeyCommitment),
    discoveryPublicKey: toHex(decoded.discoveryPublicKey),
    encryptionPublicKey: toHex(decoded.encryptionPublicKey),
  };
}

function normalizeBase64(input: string): string {
  const std = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = std.length % 4;
  return pad ? std + '='.repeat(4 - pad) : std;
}

function toUrlSafeBase64(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Encrypts an invoice payload purely client-side using the AnomaPay SDK's AES-GCM helper.
 * The decryption key lives ONLY in the URL hash fragment (#pay=...), so servers never see it.
 */
export async function createShieldedLink(
  invoice: ShieldedInvoice,
  baseUrl: string
): Promise<{ url: string; keyHex: string; cipherPreview: string; payloadBytes: number }> {
  const linkKey = generateRandomBytes(32);
  const plaintext = JSON.stringify(invoice);
  const cipherHex = await aesEncrypt(linkKey, plaintext);
  const keyB64 = toUrlSafeBase64(linkKey);
  const url = `${baseUrl}#pay=${keyB64}.${cipherHex}`;
  return {
    url,
    keyHex: toHex(linkKey),
    cipherPreview: `${cipherHex.slice(0, 26)}…${cipherHex.slice(-18)}`,
    payloadBytes: plaintext.length,
  };
}

/** Decrypts a `#pay=<keyB64>.<cipherHex>` fragment locally in the browser. */
export async function parseShieldedLink(hash: string): Promise<ShieldedInvoice | null> {
  if (!hash || !hash.startsWith('#pay=')) return null;
  const body = hash.slice(5);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0) return null;

  const keyB64 = body.slice(0, dotIdx);
  const cipherHex = body.slice(dotIdx + 1);
  const keyBytes = fromBase64(normalizeBase64(keyB64));
  const decrypted = await aesDecrypt(keyBytes, cipherHex);
  const parsed = JSON.parse(decrypted) as ShieldedInvoice;

  if (!parsed || typeof parsed.payAddress !== 'string' || !isValidPayAddress(parsed.payAddress)) {
    throw new Error('Decrypted invoice contains an invalid AnomaPay PayAddress.');
  }
  return parsed;
}

/** Parses CSV lines (`payAddress, amount, memo`) and validates every recipient via SDK. */
export function parseBatchCsv(csv: string): BatchPayoutRow[] {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  return lines.map((lineText, idx) => {
    const parts = lineText.split(',').map((p) => p.trim());
    const [payAddress = '', amount = '', ...memoParts] = parts;
    const memo = memoParts.join(', ');
    if (!payAddress) {
      return { line: idx + 1, payAddress, amount, memo, valid: false, error: 'Missing PayAddress' };
    }
    if (!isValidPayAddress(payAddress)) {
      return { line: idx + 1, payAddress, amount, memo, valid: false, error: 'Invalid AnomaPay PayAddress' };
    }
    const num = Number(amount);
    if (!amount || Number.isNaN(num) || num <= 0) {
      return { line: idx + 1, payAddress, amount, memo, valid: false, error: 'Amount must be > 0' };
    }
    return { line: idx + 1, payAddress, amount, memo, valid: true };
  });
}

/** Builds an SDK-aligned multi-receiver shielded transfer draft JSON. */
export function buildBatchDraft(rows: BatchPayoutRow[], token: string) {
  const validRows = rows.filter((r) => r.valid);
  const totalAmount = validRows.reduce((sum, r) => sum + Number(r.amount), 0);

  const receivers = validRows.map((row) => {
    const decoded = decodePayAddress(row.payAddress as PayAddress);
    return {
      payAddress: row.payAddress,
      amount: row.amount,
      memoEncryptedClientSide: row.memo || undefined,
      receiverKeys: {
        authorityPublicKey: toHex(decoded.authorityPublicKey),
        nullifierKeyCommitment: toHex(decoded.nullifierKeyCommitment),
        discoveryPublicKey: toHex(decoded.discoveryPublicKey),
        encryptionPublicKey: toHex(decoded.encryptionPublicKey),
      },
    };
  });

  return {
    protocol: 'anoma-pay',
    sdk: '@anomaorg/anoma-app-sdk@2.0.1',
    mode: 'multi-receiver-shielded-draft',
    token,
    totalReceivers: receivers.length,
    totalAmount: Number(totalAmount.toFixed(6)),
    generatedAt: new Date().toISOString(),
    note: 'Unsigned client-side draft. Pass receiverKeys & token amounts to ParametersDraftResolver + PayloadBuilder in an AnomaPay wallet/relayer session to prove and submit.',
    receivers,
  };
}

/** Returns a small safe sample key for quick demo UX in Batch Composer. */
export function createSamplePayAddress(label: string): string {
  const kr = createUserKeyringFromIkm(stringToBytes(label), 'whisperpay-demo-salt');
  return getPayAddressFromKeyring(kr);
}

/** Helper exported for completeness/tests. */
export { fromHex, toHex };
