import './styles.css';
import {
  ensureAnomaSdk,
  generateKeyring,
  getPayAddress,
  getPublicKeyHexMap,
  inspectPayAddress,
  createShieldedLink,
  parseShieldedLink,
  parseBatchCsv,
  buildBatchDraft,
  createSamplePayAddress,
  PAY_ADDRESS_BYTE_LENGTH,
  type ShieldedInvoice,
  type UserKeyring,
} from './anoma';

type TabId = 'create' | 'inspector' | 'compare' | 'batch';

interface AppState {
  wasmReady: boolean;
  activeTab: TabId;
  keyring: UserKeyring | null;
  payAddress: string;
  incomingInvoice: ShieldedInvoice | null;
  incomingError: string | null;
}

const state: AppState = {
  wasmReady: false,
  activeTab: 'create',
  keyring: null,
  payAddress: '',
  incomingInvoice: null,
  incomingError: null,
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function copyText(text: string, btn?: HTMLButtonElement) {
  navigator.clipboard.writeText(text).then(() => {
    if (!btn) return;
    const prev = btn.textContent;
    btn.textContent = 'Copied ✓';
    setTimeout(() => {
      btn.textContent = prev;
    }, 1500);
  });
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function ensureDefaultKeyring(passphrase?: string) {
  state.keyring = generateKeyring(passphrase);
  state.payAddress = getPayAddress(state.keyring);
}

function renderShell() {
  const root = document.getElementById('app')!;
  const statusClass = state.wasmReady ? 'status-pill ready' : 'status-pill';
  const statusText = state.wasmReady
    ? 'ARM WASM SDK Ready'
    : 'SDK JS Helpers Active';

  if (state.incomingInvoice || state.incomingError) {
    root.innerHTML = `
      <div class="shell">
        <header class="topbar">
          <div class="brand">
            <div class="logo">W</div>
            <div>
              <h1>WhisperPay</h1>
              <p>Zero-DB Shielded Payment Links · AnomaPay</p>
            </div>
          </div>
          <div class="${statusClass}">
            <span class="status-dot"></span>
            <span>${statusText}</span>
          </div>
        </header>
        ${renderCheckoutView()}
        <footer class="footer">
          Powered by <code>@anomaorg/anoma-app-sdk@2.0.1</code> · Decrypted 100% locally in your browser ·
          <a href="#" id="exit-checkout">Create your own shielded link →</a>
        </footer>
      </div>
    `;
    bindCheckoutEvents();
    return;
  }

  root.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <div class="logo">W</div>
          <div>
            <h1>WhisperPay</h1>
            <p>Zero-DB Shielded Payment Links · AnomaPay</p>
          </div>
        </div>
        <div class="${statusClass}">
          <span class="status-dot"></span>
          <span>${statusText}</span>
        </div>
      </header>

      <section class="hero">
        <h2>Onchain Privacy, Made Simple Enough to Share in One Link.</h2>
        <p>
          Generate a real 4-key AnomaPay identity, seal invoice details client-side with AES-GCM (zero database),
          decode any Pay Address to see what each key protects, and compose multi-receiver shielded payouts.
        </p>
        <div class="badge-row">
          <span class="chip">BNB Privacy Hackathon · AnomaPay</span>
          <span class="chip">@anomaorg/anoma-app-sdk@2.0.1</span>
          <span class="chip">${PAY_ADDRESS_BYTE_LENGTH}-byte PayAddress</span>
          <span class="chip">Zero Server Storage</span>
        </div>
      </section>

      <nav class="tabs" role="tablist">
        <button class="tab-btn ${state.activeTab === 'create' ? 'active' : ''}" data-tab="create">
          1. Shielded Link
        </button>
        <button class="tab-btn ${state.activeTab === 'inspector' ? 'active' : ''}" data-tab="inspector">
          2. Pay Address X-Ray
        </button>
        <button class="tab-btn ${state.activeTab === 'compare' ? 'active' : ''}" data-tab="compare">
          3. What's Hidden?
        </button>
        <button class="tab-btn ${state.activeTab === 'batch' ? 'active' : ''}" data-tab="batch">
          4. Batch Payout Draft
        </button>
      </nav>

      <main id="tab-content">
        ${state.activeTab === 'create' ? renderCreateTab() : ''}
        ${state.activeTab === 'inspector' ? renderInspectorTab() : ''}
        ${state.activeTab === 'compare' ? renderCompareTab() : ''}
        ${state.activeTab === 'batch' ? renderBatchTab() : ''}
      </main>

      <footer class="footer">
        Built with <code>@anomaorg/anoma-app-sdk@2.0.1</code> (Rust→WASM ARM bindings) ·
        100% client-side — no cookies, no analytics, no database.
      </footer>
    </div>
  `;

  root.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab as TabId;
      renderShell();
    });
  });

  if (state.activeTab === 'create') bindCreateEvents();
  if (state.activeTab === 'inspector') bindInspectorEvents();
  if (state.activeTab === 'batch') bindBatchEvents();
}

function renderCheckoutView(): string {
  if (state.incomingError) {
    return `
      <div class="checkout-card">
        <span class="pill-bad">Decryption Failed</span>
        <h2 style="margin:10px 0 6px;">Could not open this shielded link</h2>
        <p class="sub">${escapeHtml(state.incomingError)}</p>
        <div class="btn-row">
          <button class="btn primary" id="exit-checkout-btn">Create a New Link</button>
        </div>
      </div>
    `;
  }
  const inv = state.incomingInvoice!;
  const decoded = inspectPayAddress(inv.payAddress);
  const expiresAt = new Date(inv.createdAt + inv.expiresHours * 3600_000).toLocaleString();
  return `
    <div class="checkout-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="pill-good">🔒 Verified AnomaPay Shielded Request</span>
        <span class="chip">${escapeHtml(inv.label || 'Private Invoice')}</span>
      </div>

      <div class="checkout-amount">
        ${escapeHtml(inv.amount)} ${escapeHtml(inv.token)}
      </div>
      <p class="sub" style="margin-bottom:14px;">
        Decrypted locally from URL fragment (<code>#pay=...</code>). The host server never saw this amount, memo, or address.
      </p>

      <div class="kv-list">
        <div class="kv">
          <div class="k">Recipient AnomaPay PayAddress (${decoded?.byteLength ?? PAY_ADDRESS_BYTE_LENGTH} bytes)</div>
          <div class="v">${escapeHtml(inv.payAddress)}</div>
        </div>
        ${
          inv.memo
            ? `<div class="kv"><div class="k">Private Memo (End-to-End Encrypted)</div><div class="v">${escapeHtml(inv.memo)}</div></div>`
            : ''
        }
        <div class="kv">
          <div class="k">Privacy Guarantee</div>
          <div class="desc" style="margin-top:0;color:#cbd5e1;">
            When paid through AnomaPay's shielded pool, sender identity, recipient identity, and amount remain encrypted on-chain.
            ${inv.hideAmountHint ? 'Recipient also recommends avoiding rounded public deposits before sending.' : ''}
          </div>
        </div>
        <div class="kv">
          <div class="k">Valid Until</div>
          <div class="v">${escapeHtml(expiresAt)}</div>
        </div>
      </div>

      <div class="btn-row" style="margin-top:16px;">
        <button class="btn emerald" id="copy-checkout-addr">Copy PayAddress</button>
        <button class="btn" id="inspect-checkout-addr">Inspect 4 Public Keys</button>
      </div>
      <div class="alert info">
        Ready to pay? Paste the PayAddress into an AnomaPay-enabled wallet (<code>anomapay.app</code>) to complete the shielded transfer.
      </div>
    </div>
  `;
}

function bindCheckoutEvents() {
  const exit = () => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    state.incomingInvoice = null;
    state.incomingError = null;
    renderShell();
  };
  document.getElementById('exit-checkout')?.addEventListener('click', (e) => {
    e.preventDefault();
    exit();
  });
  document.getElementById('exit-checkout-btn')?.addEventListener('click', exit);
  const copyBtn = document.getElementById('copy-checkout-addr') as HTMLButtonElement | null;
  copyBtn?.addEventListener('click', () => {
    if (state.incomingInvoice) copyText(state.incomingInvoice.payAddress, copyBtn);
  });
  document.getElementById('inspect-checkout-addr')?.addEventListener('click', () => {
    if (!state.incomingInvoice) return;
    const addr = state.incomingInvoice.payAddress;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    state.incomingInvoice = null;
    state.incomingError = null;
    state.activeTab = 'inspector';
    renderShell();
    const input = document.getElementById('inspect-input') as HTMLTextAreaElement | null;
    if (input) {
      input.value = addr;
      document.getElementById('inspect-btn')?.click();
    }
  });
}

function renderCreateTab(): string {
  const pubKeys = state.keyring ? getPublicKeyHexMap(state.keyring) : null;
  return `
    <div class="grid-2">
      <div class="card">
        <h3>Your AnomaPay Identity (4-Key Keyring)</h3>
        <p class="sub">Generated locally via <code>createUserKeyring()</code> / <code>createUserKeyringFromIkm()</code>. Never leaves your browser.</p>

        <div class="field">
          <label for="passphrase">Optional Passphrase (deterministic recovery seed)</label>
          <input id="passphrase" type="password" placeholder="Leave blank for random CSPRNG keyring" />
        </div>
        <div class="btn-row">
          <button class="btn primary" id="gen-keyring">Generate New Keyring</button>
          <button class="btn" id="copy-addr">Copy PayAddress</button>
        </div>

        <div class="output-box">
          <div class="kv">
            <div class="k">Encoded PayAddress (${PAY_ADDRESS_BYTE_LENGTH} bytes)</div>
            <div class="v" id="my-pay-addr">${escapeHtml(state.payAddress)}</div>
          </div>
          ${
            pubKeys
              ? `
            <div class="kv-list" style="margin-top:8px;">
              <div class="kv"><div class="k">Authority PK</div><div class="v">${pubKeys.authorityPublicKey.slice(0, 26)}…${pubKeys.authorityPublicKey.slice(-10)}</div></div>
              <div class="kv"><div class="k">Nullifier Commitment (CNK)</div><div class="v">${pubKeys.nullifierKeyCommitment.slice(0, 26)}…${pubKeys.nullifierKeyCommitment.slice(-10)}</div></div>
              <div class="kv"><div class="k">Discovery PK</div><div class="v">${pubKeys.discoveryPublicKey.slice(0, 26)}…${pubKeys.discoveryPublicKey.slice(-10)}</div></div>
              <div class="kv"><div class="k">Encryption PK</div><div class="v">${pubKeys.encryptionPublicKey.slice(0, 26)}…${pubKeys.encryptionPublicKey.slice(-10)}</div></div>
            </div>
          `
              : ''
          }
        </div>
      </div>

      <div class="card">
        <h3>Create Zero-DB Shielded Payment Link</h3>
        <p class="sub">Sealed with AnomaPay SDK <code>aesEncrypt()</code>. Decryption key sits ONLY in the URL <code>#fragment</code>.</p>

        <div class="field">
          <label for="inv-label">Request Label</label>
          <input id="inv-label" type="text" value="Freelance Design Milestone" />
        </div>

        <div class="row-inline">
          <div class="field">
            <label for="inv-amount">Amount</label>
            <input id="inv-amount" type="number" step="any" min="0.0001" value="150" />
          </div>
          <div class="field">
            <label for="inv-token">Asset</label>
            <select id="inv-token">
              <option value="USDC">USDC</option>
              <option value="USDT">USDT</option>
              <option value="ETH">ETH</option>
              <option value="BNB">BNB</option>
            </select>
          </div>
        </div>

        <div class="field">
          <label for="inv-memo">Private Memo (encrypted inside link)</label>
          <input id="inv-memo" type="text" placeholder="e.g., Invoice #204 — confidential contractor payout" />
        </div>

        <div class="field">
          <label for="inv-expiry">Expiry Window</label>
          <select id="inv-expiry">
            <option value="24">24 hours</option>
            <option value="72" selected>3 days</option>
            <option value="168">7 days</option>
            <option value="720">30 days</option>
          </select>
        </div>

        <label class="checkbox-line">
          <input id="inv-hint" type="checkbox" checked />
          Show privacy hygiene tip to payer (avoid exact-amount timing correlation)
        </label>

        <button class="btn emerald" id="build-link-btn" style="width:100%;">
          Encrypt &amp; Generate Shielded Link
        </button>

        <div id="link-result" class="hidden"></div>
      </div>
    </div>
  `;
}

function bindCreateEvents() {
  document.getElementById('gen-keyring')?.addEventListener('click', () => {
    const pass = (document.getElementById('passphrase') as HTMLInputElement).value;
    ensureDefaultKeyring(pass);
    renderShell();
  });

  const copyAddrBtn = document.getElementById('copy-addr') as HTMLButtonElement | null;
  copyAddrBtn?.addEventListener('click', () => copyText(state.payAddress, copyAddrBtn));

  document.getElementById('build-link-btn')?.addEventListener('click', async () => {
    const label = (document.getElementById('inv-label') as HTMLInputElement).value.trim() || 'Private Invoice';
    const amount = (document.getElementById('inv-amount') as HTMLInputElement).value.trim();
    const token = (document.getElementById('inv-token') as HTMLSelectElement).value;
    const memo = (document.getElementById('inv-memo') as HTMLInputElement).value.trim();
    const expiresHours = Number((document.getElementById('inv-expiry') as HTMLSelectElement).value) || 72;
    const hideAmountHint = (document.getElementById('inv-hint') as HTMLInputElement).checked;

    const resultBox = document.getElementById('link-result')!;
    const num = Number(amount);
    if (!amount || Number.isNaN(num) || num <= 0) {
      resultBox.className = 'alert err';
      resultBox.textContent = 'Enter a valid amount greater than 0.';
      return;
    }

    const baseUrl = window.location.origin + window.location.pathname;
    const built = await createShieldedLink(
      {
        v: 1,
        payAddress: state.payAddress,
        amount,
        token,
        memo,
        label,
        createdAt: Date.now(),
        expiresHours,
        hideAmountHint,
      },
      baseUrl
    );

    resultBox.className = 'output-box';
    resultBox.innerHTML = `
      <div class="alert ok" style="margin-top:0;">
        Encrypted ${built.payloadBytes} bytes client-side with AES-GCM. Server sees <strong>0 bytes</strong> of invoice data.
      </div>
      <div class="kv" style="margin-top:10px;">
        <div class="k">Ciphertext Preview (IV || Ciphertext)</div>
        <div class="v">${escapeHtml(built.cipherPreview)}</div>
      </div>
      <div class="kv" style="margin-top:8px;">
        <div class="k">Shareable Shielded Link (contains #pay= key fragment)</div>
        <div class="v" id="generated-url">${escapeHtml(built.url)}</div>
      </div>
      <div class="btn-row">
        <button class="btn primary" id="copy-gen-url">Copy Link</button>
        <button class="btn emerald" id="open-gen-url">Test Checkout View →</button>
      </div>
    `;

    const copyBtn = document.getElementById('copy-gen-url') as HTMLButtonElement;
    copyBtn.addEventListener('click', () => copyText(built.url, copyBtn));
    document.getElementById('open-gen-url')?.addEventListener('click', () => {
      window.location.hash = built.url.split('#')[1];
    });
  });
}

function renderInspectorTab(): string {
  return `
    <div class="card">
      <h3>AnomaPay Pay Address X-Ray</h3>
      <p class="sub">
        Unlike a single transparent <code>0x…</code> address, an AnomaPay <code>PayAddress</code> packs
        <strong>4 separate cryptographic keys</strong> into ${PAY_ADDRESS_BYTE_LENGTH} bytes. Paste any address to verify and decode it locally.
      </p>
      <div class="field">
        <label for="inspect-input">AnomaPay PayAddress</label>
        <textarea id="inspect-input" placeholder="Paste an AnomaPay PayAddress here…">${escapeHtml(state.payAddress)}</textarea>
      </div>
      <div class="btn-row">
        <button class="btn primary" id="inspect-btn">Validate &amp; Decode 4 Keys</button>
        <button class="btn" id="inspect-use-mine">Load My Generated Address</button>
      </div>
      <div id="inspect-result"></div>
    </div>
  `;
}

function bindInspectorEvents() {
  const input = document.getElementById('inspect-input') as HTMLTextAreaElement;
  const out = document.getElementById('inspect-result')!;

  const runInspect = () => {
    const info = inspectPayAddress(input.value);
    if (!info) {
      out.innerHTML = `<div class="alert err">Invalid AnomaPay PayAddress. Expected a valid ${PAY_ADDRESS_BYTE_LENGTH}-byte encoded address from <code>@anomaorg/anoma-app-sdk</code>.</div>`;
      return;
    }
    out.innerHTML = `
      <div class="alert ok">Valid AnomaPay PayAddress (${info.byteLength} bytes) — decoded with <code>decodePayAddress()</code>.</div>
      <div class="kv-list">
        <div class="kv">
          <div class="k">1. Authority Public Key (secp256k1)</div>
          <div class="v">${info.authorityPublicKey}</div>
          <div class="desc">Authorizes spending/consuming resources without exposing your identity on-chain.</div>
        </div>
        <div class="kv">
          <div class="k">2. Nullifier Key Commitment (CNK)</div>
          <div class="v">${info.nullifierKeyCommitment}</div>
          <div class="desc">Prevents double-spending via cryptographic nullifiers without linking input and output resources.</div>
        </div>
        <div class="kv">
          <div class="k">3. Discovery Public Key</div>
          <div class="v">${info.discoveryPublicKey}</div>
          <div class="desc">Lets your client privately detect incoming shielded notes from the indexer.</div>
        </div>
        <div class="kv">
          <div class="k">4. Encryption Public Key</div>
          <div class="v">${info.encryptionPublicKey}</div>
          <div class="desc">Encrypts resource notes so only the intended receiver can decrypt the balance &amp; asset details.</div>
        </div>
      </div>
    `;
  };

  document.getElementById('inspect-btn')?.addEventListener('click', runInspect);
  document.getElementById('inspect-use-mine')?.addEventListener('click', () => {
    input.value = state.payAddress;
    runInspect();
  });
  runInspect();
}

function renderCompareTab(): string {
  return `
    <div class="card">
      <h3>What Stays Hidden? (Public Transfer vs. AnomaPay Shielded Transfer)</h3>
      <p class="sub">
        A plain-English privacy comparison for creators, freelancers, merchants, and first-time Web3 users.
      </p>
      <table class="compare-table">
        <thead>
          <tr>
            <th>Data Field</th>
            <th>Standard Public ERC-20 / BEP-20</th>
            <th>AnomaPay + WhisperPay</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Sender Wallet &amp; History</strong></td>
            <td><span class="pill-bad">Public Forever</span><br/><small>Anyone can trace your entire balance &amp; past txs.</small></td>
            <td><span class="pill-good">Shielded</span><br/><small>Consumed resources are spent via unlinked nullifiers.</small></td>
          </tr>
          <tr>
            <td><strong>Recipient Wallet</strong></td>
            <td><span class="pill-bad">Public Forever</span><br/><small>Payroll, clients, and vendors become graph-linked.</small></td>
            <td><span class="pill-good">Shielded</span><br/><small>Notes are encrypted to the receiver's Discovery + Encryption PKs.</small></td>
          </tr>
          <tr>
            <td><strong>Transfer Amount</strong></td>
            <td><span class="pill-bad">Public Forever</span><br/><small>Competitors &amp; scammers see every invoice value.</small></td>
            <td><span class="pill-good">Encrypted</span><br/><small>Hidden inside the shielded resource commitment.</small></td>
          </tr>
          <tr>
            <td><strong>Invoice Memo / Reason</strong></td>
            <td><span class="pill-bad">Stored on Servers</span><br/><small>Traditional payment apps log payer, memo &amp; IP.</small></td>
            <td><span class="pill-good">Zero-DB AES-GCM</span><br/><small>Only lives inside the URL <code>#fragment</code> — never sent to server.</small></td>
          </tr>
          <tr>
            <td><strong>Multi-Recipient Payouts</strong></td>
            <td><span class="pill-bad">Leak Every Salary</span><br/><small>One tx exposes the entire team's pay table.</small></td>
            <td><span class="pill-good">Atomic Shielded Batch</span><br/><small>All recipients receive encrypted notes privately.</small></td>
          </tr>
          <tr>
            <td><strong>Timing / Correlation Risk</strong></td>
            <td><span class="pill-bad">High</span><br/><small>Exact amount deposits match withdrawals trivially.</small></td>
            <td><span class="pill-warn">Mitigate</span><br/><small>Keep funds shielded &amp; avoid unique exact wrap/unwrap amounts.</small></td>
          </tr>
        </tbody>
      </table>
      <div class="alert info" style="margin-top:14px;">
        <strong>Why WhisperPay matters:</strong> Most privacy tools fail because users don't understand what leaks.
        WhisperPay pairs <em>real</em> AnomaPay cryptography with plain-language safety checks before a payment is ever sent.
      </div>
    </div>
  `;
}

function renderBatchTab(): string {
  const s1 = createSamplePayAddress('alice-contractor');
  const s2 = createSamplePayAddress('bob-designer');
  const s3 = createSamplePayAddress('carol-auditor');
  const sampleCsv = `${s1}, 250, Frontend Sprint\n${s2}, 180, UI Icons\n${s3}, 400, Smart Contract Review`;

  return `
    <div class="card">
      <h3>Multi-Receiver Shielded Batch Payout Composer</h3>
      <p class="sub">
        Paste lines formatted as <code>payAddress, amount, memo</code>. WhisperPay validates every recipient with
        <code>isValidPayAddress()</code> and builds an unsigned SDK-aligned multi-receiver draft JSON.
      </p>
      <div class="row-inline" style="grid-template-columns:1fr 160px;">
        <div class="field">
          <label for="batch-csv">Recipients (CSV)</label>
          <textarea id="batch-csv" style="min-height:130px;">${escapeHtml(sampleCsv)}</textarea>
        </div>
        <div class="field">
          <label for="batch-token">Payout Asset</label>
          <select id="batch-token">
            <option value="USDC">USDC</option>
            <option value="USDT">USDT</option>
            <option value="ETH">ETH</option>
            <option value="BNB">BNB</option>
          </select>
        </div>
      </div>
      <div class="btn-row">
        <button class="btn primary" id="batch-validate-btn">Validate &amp; Build Draft JSON</button>
        <button class="btn emerald" id="batch-download-btn">Download Draft JSON</button>
      </div>
      <div id="batch-output"></div>
    </div>
  `;
}

function bindBatchEvents() {
  const csvEl = document.getElementById('batch-csv') as HTMLTextAreaElement;
  const tokenEl = document.getElementById('batch-token') as HTMLSelectElement;
  const outEl = document.getElementById('batch-output')!;
  let latestDraft: unknown = null;

  const build = () => {
    const rows = parseBatchCsv(csvEl.value);
    const validCount = rows.filter((r) => r.valid).length;
    const invalidCount = rows.length - validCount;
    const draft = buildBatchDraft(rows, tokenEl.value);
    latestDraft = draft;

    outEl.innerHTML = `
      <div class="alert ${invalidCount > 0 ? 'err' : 'ok'}">
        Validated <strong>${rows.length}</strong> rows: <strong>${validCount} valid</strong>, <strong>${invalidCount} invalid</strong> ·
        Total valid payout: <strong>${draft.totalAmount} ${escapeHtml(tokenEl.value)}</strong>
      </div>
      <table class="batch-table">
        <thead><tr><th>#</th><th>PayAddress</th><th>Amount</th><th>Memo</th><th>Status</th></tr></thead>
        <tbody>
          ${rows
            .map(
              (r) => `
            <tr>
              <td>${r.line}</td>
              <td class="mono">${escapeHtml(r.payAddress.slice(0, 14))}…${escapeHtml(r.payAddress.slice(-8))}</td>
              <td>${escapeHtml(r.amount)}</td>
              <td>${escapeHtml(r.memo || '—')}</td>
              <td>${r.valid ? '<span class="pill-good">Valid</span>' : `<span class="pill-bad">${escapeHtml(r.error || 'Error')}</span>`}</td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
      <pre class="json-out">${escapeHtml(JSON.stringify(draft, null, 2))}</pre>
    `;
  };

  document.getElementById('batch-validate-btn')?.addEventListener('click', build);
  document.getElementById('batch-download-btn')?.addEventListener('click', () => {
    if (!latestDraft) build();
    downloadJson('whisperpay-anomapay-batch-draft.json', latestDraft);
  });
  build();
}

async function handleHashRoute() {
  if (window.location.hash.startsWith('#pay=')) {
    try {
      const inv = await parseShieldedLink(window.location.hash);
      state.incomingInvoice = inv;
      state.incomingError = inv ? null : 'Link format is invalid or missing payload.';
    } catch (err) {
      state.incomingInvoice = null;
      state.incomingError = err instanceof Error ? err.message : 'Unable to decrypt invoice.';
    }
  } else {
    state.incomingInvoice = null;
    state.incomingError = null;
  }
  renderShell();
}

async function boot() {
  ensureDefaultKeyring();
  renderShell();
  state.wasmReady = await ensureAnomaSdk();
  await handleHashRoute();
  window.addEventListener('hashchange', () => {
    void handleHashRoute();
  });
}

void boot();
