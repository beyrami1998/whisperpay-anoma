# WhisperPay — Zero-DB Shielded Payment Links for AnomaPay

> **BNB Privacy Hackathon Submission · AnomaPay Track ("Onchain Privacy Made Easy")**

WhisperPay makes **AnomaPay** privacy effortless to use, verify, and share in one link — built directly on the official **`@anomaorg/anoma-app-sdk@2.0.1`** TypeScript + Rust→WASM SDK with **zero database** and **zero server-side logging**.

---

## Why WhisperPay?

Most Web3 privacy tools fail because users don't know:
- how to generate or verify a multi-key shielded address,
- how to request a payment without exposing memos or wallet history, or
- what actually stays hidden vs. what can still correlate on-chain.

**WhisperPay** solves all three in a fast, zero-storage web app (also Telegram Mini App viewport-ready).

---

## Core Features

1. **4-Key AnomaPay Identity & Zero-DB Shielded Payment Links**
   - Generates a real 4-key AnomaPay keyring (`authorityKeyPair`, `nullifierKeyPair`, `discoveryKeyPair`, `encryptionKeyPair`) using `createUserKeyring()` / `createUserKeyringFromIkm()`.
   - Encrypts invoice details (`payAddress`, `amount`, `token`, `memo`, `expiresHours`) **100% client-side** via the SDK's `aesEncrypt()` / `aesDecrypt()`.
   - Stores the decryption key **only inside the URL hash fragment (`#pay=...`)**, which browsers never send to the host server.
   - Opening a shared link automatically launches the local **Shielded Checkout View** to decrypt and verify the recipient's `PayAddress`.

2. **Pay Address X-Ray**
   - Validates any AnomaPay `PayAddress` (`isValidPayAddress()`, 135 bytes) and decodes all four constituent public keys via `decodePayAddress()` with plain-English explanations of what each key protects.

3. **What's Hidden? (Interactive Privacy Comparison)**
   - Side-by-side comparison of **Standard Public ERC-20 / BEP-20 Transfers** vs. **AnomaPay + WhisperPay**, including timing/correlation hygiene tips.

4. **Multi-Receiver Shielded Batch Payout Composer**
   - Paste `payAddress, amount, memo` CSV rows → validates every recipient via `isValidPayAddress()` → outputs and downloads an unsigned SDK-aligned multi-receiver shielded transfer draft JSON (ready for `ParametersDraftResolver` + `PayloadBuilder` execution in an AnomaPay wallet session).

---

## AnomaPay SDK Modules Used (`@anomaorg/anoma-app-sdk@2.0.1`)

- `initSdk()` (Rust→WASM `@anomaorg/arm-bindings` initialization)
- `createUserKeyring`, `createUserKeyringFromIkm`, `extractUserPublicKeys`
- `getPayAddressFromKeyring`, `decodePayAddress`, `isValidPayAddress`, `PAY_ADDRESS_BYTE_LENGTH`
- `aesEncrypt`, `aesDecrypt`
- `@anomaorg/anoma-app-sdk/primitives` (`toHex`, `fromHex`, `toBase64`, `fromBase64`, `generateRandomBytes`, `stringToBytes`)

---

## Local Development

```bash
npm install
npm run dev
```

Build & typecheck:

```bash
npm run typecheck
npm run build
```

---

## Scope & Honest Limitations

- WhisperPay handles **client-side key generation, PayAddress validation/decoding, encrypted invoice sharing, privacy education, and unsigned batch payout draft generation**.
- Actual proving and on-chain settlement are delegated to an AnomaPay-enabled wallet session (`anomapay.app`), keeping WhisperPay **non-custodial** with zero private keys or funds ever leaving the user's browser.
- **Next milestone:** Direct `TransferBackendClient` + `IndexerClient` wallet session integration and Telegram Mini App `initData` sharing bot.

---

## License

MIT
