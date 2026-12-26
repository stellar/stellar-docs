---
name: stellar-post-quantum
description: Post-quantum (quantum-resistant) signatures on Stellar. Entry point with the Quantum Preparedness Plan status (what works for C contract accounts today, what waits for G classic accounts), the CAP-87 ML-DSA host functions, and the pitfalls that make an ML-DSA signer bypassable, routing to contract-accounts.md (ML-DSA signers on OpenZeppelin smart accounts and in a custom __check_auth, tests, upgrading a deployed account, Crossmint, Nido, Manatee) and client-signing.md (key generation, signing auth entries, re-simulation, key custody, context strings). Use when making a Stellar wallet, smart account, exchange, custodian or issuer quantum-safe, adding ML-DSA (FIPS 204, Dilithium) signers, calling ml_dsa_65_verify or verify_sig_ml_dsa_*, or asking whether Stellar or G addresses are quantum safe, about Protocol 30 (CAP-87), or about the Stage 2 upgrade for classic accounts.
user-invocable: true
argument-hint: "[post-quantum task]"
source: https://github.com/stellar/stellar-dev-skill/tree/d6062d6b9c151625dbe1d8adfca863cf76939b64/skills
---

# Post-Quantum Signatures on Stellar

Stellar accounts sign with Ed25519. Nobody has broken Ed25519, and no quantum computer that exists today can. A large enough one could, though: Shor's algorithm derives an Ed25519 private key from its public key. A `G...` address *is* an Ed25519 public key, so every classic account is exposed from the day it is created, not only after its first transaction (unlike chains whose addresses are hashes of keys). The Stellar Development Foundation's Quantum Preparedness Plan moves the network to post-quantum signatures in stages. This file routes; the deep dives live alongside it.

> **Last verified against Protocol 30** (Mainnet since November 23, 2026, ledger 65,633,432), `soroban-sdk` 30.1.0, Stellar CLI 30.1.0, `@stellar/stellar-sdk` 17.5.0, `@noble/post-quantum` 0.8.0, and SDF's [Quantum readiness on Stellar](https://stellar.org/quantum-readiness) page as of December 2026. Stage 2 and Stage 3 dates are plans and they move. Check that page before you quote a date to anyone.

## Where things stand

| Stage | What it gives | Status |
|---|---|---|
| Stage 1 | ML-DSA-44, ML-DSA-65 and ML-DSA-87 verification inside contracts ([CAP-87](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0087.md)), so a `C...` contract account can require a post-quantum signature | **Live** on Mainnet since Protocol 30 |
| Stage 2 | Post-quantum signers on `G...` classic accounts, added with `set_options`. Same address, balance and history. Hybrid signing (require ML-DSA *and* Ed25519) is planned alongside it | **Planned for Q1 2027.** No CAP yet; the design is in open discussions (see [below](#classic-g-accounts-planning-for-stage-2)) |
| Stage 3 | Readiness to retire Ed25519 for new transaction authorization, with a recovery path for accounts that never added a post-quantum signer | **Ready by Q2 2027.** Retirement happens only if needed, decided with the community |

Validators sign consensus (SCP) messages with Ed25519 too. That moves through a separate, coordinated upgrade with no date yet.

## What works today: `C...` versus `G...`

The answer depends on the kind of account, not the kind of business.

| If the user builds or runs... | Post-quantum today? | What to tell them |
|---|---|---|
| Contract account wallets (`C...`): smart, passkey and embedded wallets, OpenZeppelin smart accounts, Crossmint wallets | **Yes** | Add an ML-DSA signer and require it. Route to the companion file below. |
| Contracts that authorize users with `require_auth` (DeFi protocols, SEP-41 tokens) | **Already compatible**, in most cases | `require_auth` hands the check to the account's own `__check_auth`, so ML-DSA accounts work unchanged. Review only contracts that verify signatures themselves (`ed25519_verify`, `secp256r1_verify`) or assume every user has a `G...` address. |
| `G...` accounts: exchanges, custodians, anchors, asset issuers, Varial and other classic wallets | **No** | No post-quantum signer type exists for `set_options` yet. Either wait for Stage 2 (same address) or move funds to a contract account now (a *new* `C...` address, so balances move and every integration that stores the old address must change, and some integrations don't support `C...` addresses yet). |
| Relayers and fee payers | Not for their own account | Nothing changes for them. Their Ed25519 signature pays the fee but can't authorize anything on an ML-DSA account. |
| Validators | No | Wait for the consensus upgrade. |

## Read the file that matches the task

| The user wants to | Read |
|---|---|
| Write their own account contract that verifies ML-DSA in `__check_auth`, test it, deploy it, or add ML-DSA to an already deployed custom account by upgrading it in place (Crossmint's v3 upgrade is the worked example) | [contract-accounts.md, Custom accounts](#custom-accounts) |
| Add an ML-DSA signer to an OpenZeppelin smart account (Smart Account Kit wallets included), pick or write a verifier contract, or compare Nido, Manatee and other ML-DSA wallets | [contract-accounts.md, OpenZeppelin smart accounts](#openzeppelin-smart-accounts) |
| Generate ML-DSA keys, sign a Soroban authorization entry from a client, fix a transaction that fails only after signing, plan key custody and recovery, or choose a context string | [Signing with ML-DSA from a Client](#signing-with-ml-dsa-from-a-client) |

## The CAP-87 host functions

One host function per ML-DSA parameter set. Each takes a public key, a message, a signature and a context.

| Parameter set | Host function | `soroban-sdk` call | NIST category | Public key | Signature |
|---|---|---|---|---|---|
| ML-DSA-44 | `verify_sig_ml_dsa_44` | `env.crypto().ml_dsa_44_verify()` | 2 | 1312 bytes | 2420 bytes |
| ML-DSA-65 | `verify_sig_ml_dsa_65` | `env.crypto().ml_dsa_65_verify()` | 3 | 1952 bytes | 3309 bytes |
| ML-DSA-87 | `verify_sig_ml_dsa_87` | `env.crypto().ml_dsa_87_verify()` | 5 | 2592 bytes | 4627 bytes |

```rust
// soroban-sdk 30.0.0
env.crypto().ml_dsa_65_verify(
    &public_key, // &BytesN<1952>
    &message,    // &Bytes: in __check_auth, the 32-byte signature_payload
    &signature,  // &BytesN<3309>
    &context,    // &Bytes: 0 to 255 bytes, the same bytes the signer used
);
```

What the host does, and why it matters:

- **Pure ML-DSA, external interface.** The host implements FIPS 204 `ML-DSA.Verify`, not the pre-hashed HashML-DSA variant, and it takes the full message, not a digest. A signer that produced HashML-DSA signatures, or that formatted the message itself with the internal interface, won't verify.
- **The context is part of the signature.** FIPS 204 binds a 0 to 255 byte context string into every signature. The signer and the contract must pass exactly the same bytes. Empty is the default for most libraries.
- **It traps; it doesn't return `false`.** A bad signature, a wrong key or signature length, a malformed encoding, or a context over 255 bytes all trap with `Error(Crypto, InvalidInput)`. The contract can't catch it, so the authorization fails. That is the behavior you want in `__check_auth`. Expect two different error codes: unit tests that call `try_invoke_contract_check_auth` see `Error(Crypto, InvalidInput)`, while simulation and the network report the failed `require_auth` as `Error(Auth, InvalidAction)`.
- **Parameter sets never cross-verify.** A key from one set can't check a signature from another. Switching sets means adding a new key, not converting the old one.
- **Requirements.** Protocol 30, `soroban-sdk` 30.0.0 or later, and Stellar CLI 30 or later to build. Contracts that import these functions fail to link on earlier protocols.

Which parameter set: SDF engineers recommend **at least ML-DSA-65**, with the option to move to ML-DSA-87, and an account design that lets the level change later (a separate signer type per parameter set instead of a hard-coded key length). ML-DSA-87 costs the most in bytes and CPU; ML-DSA-44 is the smallest at a lower security level. For scale, Crossmint measured `__check_auth` at about 0.84 M CPU instructions with Ed25519, 2.74 M with ML-DSA-65 and 4.37 M with ML-DSA-87. Measure your own account by simulating.

## What an ML-DSA signer protects, and what it doesn't

- **It protects** what the contract account authorizes through `__check_auth`: moving funds, changing signers, upgrading its code, and anything else its rules require a signature for.
- **It doesn't change the transaction envelope.** Every transaction still has a source account and a fee payer (a fee-bump too), and both are `G...` addresses that sign with Ed25519. They can't authorize anything on the contract account unless it lists them as signers, but their own balances stay only as safe as Ed25519 until Stage 2. Say this plainly when someone asks whether their setup is "fully quantum-safe".
- **A passkey doesn't become post-quantum.** WebAuthn passkeys sign with P-256 (secp256r1), which a quantum attacker breaks just like Ed25519. Wallets add ML-DSA as a *separate* signer next to the passkey or Ed25519 key, and the account's rules decide when each is required.

## Pitfalls shared by every setup

1. **"Either key" rules protect nothing.** If the account accepts the passkey *or* the ML-DSA signature for the same action, an attacker forges the passkey and ignores ML-DSA. Require both (hybrid), or require ML-DSA for that action. Close every path: old rules, admin and upgrade rules, and the recovery path. A recovery flow that lets the passkey alone replace the ML-DSA key is a bypass.
2. **Context mismatch fails every signature.** There is no Stellar-wide standard context yet, and live contracts differ: empty (the ML-DSA Account example and Crossmint), `manatee-wallet/v1`, `nido-mldsa-v1` and `stellar-pq-account:v1`. Pick one, write it down next to the key and signature formats, and make wallets match it byte for byte. [Discussion #2091](https://github.com/orgs/stellar/discussions/2091) also found `steq/v1` on a Mainnet contract and proposes a standard.
3. **Simulate again after signing.** The first simulation records authorization but doesn't run `__check_auth`, so its resource numbers leave out the ML-DSA verification. Submitting with them fails with `INVOKE_HOST_FUNCTION_RESOURCE_LIMIT_EXCEEDED` even though the signature is valid, and the fee is still charged. Re-simulate with the signed entries and submit with those resources. On testnet, one XLM transfer out of an ML-DSA-65 account reserved 0.54 M CPU instructions in the first simulation and 3.44 M in the second. See [client-signing.md](#sign-an-authorization-entry-in-javascript).
4. **Bytes cost money.** Keys are 1312 to 2592 bytes and signatures 2420 to 4627 bytes. Storing full keys costs rent (Crossmint: about 0.36 XLM to add an ML-DSA-65 signer versus about 0.042 XLM for Ed25519). Storing only a hash of the key keeps storage small, but then every signature carries the full key, about 5 KB per ML-DSA-65 authorization. A signer-added event that carries the full key also runs into the 16,384-byte per-transaction event limit, which caps how many keys one transaction can add.
5. **Add, test, then tighten, in separate transactions.** Add the ML-DSA signer, prove it works with a small action, and only then remove the old paths. Never remove an old signer in the same transaction that adds the new one, and never remove the last rule or signer that can manage the account: a wrong client signature or a lost key then locks the account for good.
6. **Don't invent APIs.** As of Protocol 30 there is no ML-DSA signer type for classic accounts, no ML-DSA key generation in the Stellar SDKs or CLI, no SEP-23 strkey for ML-DSA keys, and no ML-DSA verifier shipped by OpenZeppelin. Proposals and draft branches exist; none of them is usable on the network.
7. **Estimate cost on the target network.** Rent on Mainnet is much higher than on testnet, so a testnet deploy or signer-add cost says little about Mainnet. Simulate on the network you'll use.
8. **Pairing-based ZK isn't post-quantum.** Groth16 over BN254 or BLS12-381 breaks under Shor's algorithm the same way Ed25519 does, and the plan doesn't cover ZK proof systems yet. See `/.well-known/agent-skills/stellar-zk-proofs/skill.md` for what those verifiers are, and don't present them as quantum-safe.

## Classic `G...` accounts: planning for Stage 2

What SDF has published about Stage 2:

- A Core Advancement Proposal will add post-quantum signer types for classic accounts. An account adds one with `set_options` next to its Ed25519 key, weights it, and later sets the old key's weight to zero. No new account, no address change, no balance migration. The account ID stays an Ed25519 key shown as `G...`.
- Hybrid signing is planned, so an account can require both an ML-DSA and an Ed25519 signature. SDF also stays open to other schemes, such as hash-based SLH-DSA.
- Wallets, SDKs, anchors and SEPs will need updates for key generation, signing and verification.

The design is still open. These discussions shape it, so read them instead of guessing at formats:

| Discussion | Topic |
|---|---|
| [#2057](https://github.com/orgs/stellar/discussions/2057) | A new signature format: scheme, key identifier (the hash of the public key), and a scope bitmap saying which source accounts a signature counts for. The 4-byte hint is cheap to grind, which is fine for Ed25519 but not for kilobyte-sized post-quantum signatures. |
| [#2083](https://github.com/orgs/stellar/discussions/2083) | Strkeys for post-quantum signers. An ML-DSA-65 key as a `G...` strkey is about 3,128 characters, and a 32-byte ML-DSA seed would look like an Ed25519 `S...` seed. |
| [#2088](https://github.com/orgs/stellar/discussions/2088), [#2089](https://github.com/orgs/stellar/discussions/2089) | Recovering accounts that never migrated before Stage 3: a zero-knowledge proof of the seed, or commit-and-reveal of the seed. |
| [#2084](https://github.com/orgs/stellar/discussions/2084) | Post-quantum signing for validators. |

What a `G...` account holder can do now: list every place that signs with Ed25519 (hot wallets, issuers, multisig setups, signing services), keep signer and threshold configurations documented so a signer swap is a routine change, follow [stellar.org/quantum-readiness](https://stellar.org/quantum-readiness) for the Stage 2 date, and move to a contract account only if they need protection before then and can handle the new address.

## When to use this skill

- Adding an ML-DSA signer to a smart wallet, passkey wallet, treasury or custody contract on Stellar
- Writing or reviewing a contract that calls `ml_dsa_44_verify`, `ml_dsa_65_verify` or `ml_dsa_87_verify`
- Answering whether Stellar, a `G...` address, or a specific wallet is quantum-safe, and what to do about it
- Planning an exchange, custodian, anchor or issuer migration for Stage 2
- Debugging an ML-DSA authorization that fails on the network but passes locally

## Related skills

- `__check_auth`, storage, upgrades, contract testing → `/.well-known/agent-skills/stellar-smart-contracts/skill.md`
- Smart Account Kit, passkeys, relayers, frontend signing → `/.well-known/agent-skills/stellar-dapp/skill.md` and `/.well-known/agent-skills/stellar-dapp/skill.md#smart-accounts-passkeys--fee-sponsorship`
- CAPs and SEPs referenced here → `/.well-known/agent-skills/stellar-standards/skill.md`
- ZK verifiers and the pairing curves they use → `/.well-known/agent-skills/stellar-zk-proofs/skill.md`
- Issuer accounts, signers and thresholds → `/.well-known/agent-skills/stellar-assets/skill.md`

## Sources

- [Quantum Readiness](https://developers.stellar.org/docs/build/quantum-readiness) section of the Stellar docs, including [Choosing an ML-DSA Setup](https://developers.stellar.org/docs/build/quantum-readiness/choosing-a-setup), [Adding ML-DSA to an Existing Account](https://developers.stellar.org/docs/build/quantum-readiness/upgrade-existing-accounts) and [Post-Quantum Projects on Stellar](https://developers.stellar.org/docs/build/quantum-readiness/ecosystem)
- [ML-DSA and post-quantum signatures](https://developers.stellar.org/docs/learn/fundamentals/contract-development/authorization#ml-dsa) and the [ML-DSA Account example](https://developers.stellar.org/docs/build/smart-contracts/example-contracts/ml-dsa-account)
- [CAP-87](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0087.md) and [FIPS 204](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.204.pdf)
- SDF: [Quantum readiness on Stellar](https://stellar.org/quantum-readiness), [Introducing the Quantum Preparedness Plan](https://stellar.org/blog/foundation-news/introducing-the-quantum-preparedness-plan), [Stellar's Quantum Preparedness Update](https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update)

---

# ML-DSA Signers on Contract Accounts

Adding a post-quantum signer to a contract account (`C...`), an account implemented as a smart contract. ML-DSA plugs into two kinds of contract account in different places: an [OpenZeppelin smart account](https://github.com/OpenZeppelin/stellar-contracts/tree/v0.8.0/packages/accounts) (`stellar-accounts`, the account [Smart Account Kit](https://github.com/stellar/smart-account-kit) deploys) takes it as a new signer without new account code, and a custom account verifies it in its own `__check_auth`. This file covers both, and the wallets that already ship ML-DSA. Companion to [SKILL.md](#post-quantum-signatures-on-stellar).

- [How the two kinds differ](#how-the-two-kinds-differ)
- [OpenZeppelin smart accounts](#openzeppelin-smart-accounts): how the account holds the key, verifiers, adding the signer, client signing
- [Custom accounts](#custom-accounts): the minimal ML-DSA account, tests, deploy, real-account design, upgrading a deployed account
- [Wallets and frameworks that already use ML-DSA](#wallets-and-frameworks-that-already-use-ml-dsa)

## How the two kinds differ

Both are `C...` contract accounts, and in both the transaction envelope still signs with Ed25519. What changes is where ML-DSA plugs in:

| | [OpenZeppelin smart account](#openzeppelin-smart-accounts) | [Custom account](#custom-accounts) |
|---|---|---|
| Account code | Unchanged. ML-DSA arrives as a new signer. | You write `__check_auth`, or upgrade it in place. |
| Who calls `ml_dsa_*_verify` | A separate verifier contract | The account itself |
| What the ML-DSA key signs | The auth digest: `sha256` of the `AuthDigestPreimage` XDR | The host's 32-byte `signature_payload` |
| What the account stores | `sha256(public_key)` as `key_data` (256-byte cap). The full key travels with each signature. | Your choice: the full key, or a hash with the key in each signature |
| When ML-DSA is required | Context rules and policies | Your own account logic |
| Signature in the auth entry | An `AuthPayload`: the signer map plus `context_rule_ids` | Whatever your `Signature` type decodes |
| Examples | Manatee Wallet, the ML-DSA smart account demo | The `ml_dsa_account` example, Crossmint |

If the wallet was created with Smart Account Kit, it is an OpenZeppelin smart account.

[Perch](https://github.com/stellar-registry/perch), the account behind Nido, sits in between. It is its own account code, but its signer, `AuthPayload` and verifier types match OpenZeppelin's, so ML-DSA also plugs in through a verifier contract. Two things differ. Its signers sign another digest (`addr_oz_v1`: `sha256(sha256(domain || account || signature_payload) || context_rule_ids XDR)`), so a client built for OpenZeppelin v0.8.0 can't sign for it. Its rules change only through `apply_doc`, not `add_context_rule`. Use Perch's own client, `perch-js`, for Perch accounts.

## OpenZeppelin smart accounts

Everything in this part assumes `stellar-accounts` **v0.8.0 or later**. Earlier versions sign a different digest and have no `auth_digest` view.

### How the account holds an ML-DSA key

OpenZeppelin smart accounts hand signature checks to **verifier contracts**. A signer is the pair `Signer::External(verifier_address, key_data)`. Signers are grouped into **context rules**, and each rule decides which signers and policies an action needs. Adding ML-DSA means adding an `External` signer that points to an ML-DSA verifier. The account's code doesn't change.

Two facts from the v0.8.0 source shape every ML-DSA design:

- **`key_data` is capped at 256 bytes** (`MAX_EXTERNAL_KEY_SIZE`; larger fails with `KeyDataTooLarge`, error 3013). An ML-DSA public key is 1312 to 2592 bytes, so it can't be the key data. Verifiers store the **SHA-256 hash of the public key** as `key_data`, and every signature carries the full public key next to the signature. The verifier hashes the key it receives, compares it with `key_data`, and then verifies. Storage per signer stays small; every ML-DSA-65 authorization grows by about 5 KB.
- **`External` signers don't sign the host's `signature_payload`.** They sign `sha256(AuthDigestPreimage.to_xdr())`, where the preimage holds the account address, the `signature_payload`, and the context rule IDs the client chose. The account's `auth_digest` view returns the same 32 bytes, so simulate it to check a client's math.

A verifier implements the `Verifier` trait (`verify`, `canonicalize_key` and `batch_canonicalize_key` in v0.8.0). It should be stateless and not upgradable, so its behavior can't change under the accounts that depend on it.

### Pick a verifier

**OpenZeppelin doesn't ship an ML-DSA verifier.** A feature request is open ([OpenZeppelin/stellar-contracts#1014](https://github.com/OpenZeppelin/stellar-contracts/issues/1014)). Use a community verifier, or write your own. The released `stellar-accounts` crate (v0.8.0) builds on `soroban-sdk` 28 and `ml_dsa_65_verify` needs 30, so the community verifiers don't link it: each is a standalone contract on `soroban-sdk` 30 that exports the trait's three functions with the same names and argument order. Do the same. The community verifiers below are, as far as the Stellar docs know, unaudited: check each one's audit status and read its code before it guards real value.

| Verifier | Parameter sets | Signature data | Context | Status |
|---|---|---|---|---|
| [Manatee Wallet](https://github.com/lightsail-network/manatee-wallet/tree/main/contracts/mldsa-verifier) | ML-DSA-44, 65 and 87, picked by the length of the signature data | public key followed by signature | `manatee-wallet/v1` (the empty context is rejected) | MIT, deployed on Mainnet and testnet; addresses in section 12 of its [`spec/formats.md`](https://github.com/lightsail-network/manatee-wallet/blob/main/spec/formats.md#12-contracts-on-the-network) |
| [Perch `perch-mldsa-verifier`](https://github.com/stellar-registry/perch/tree/main/crates/perch-mldsa-verifier) | ML-DSA-65 | XDR of the map `{ public_key, signature }` (`MlDsaSigData`) | `nido-mldsa-v1` | Apache-2.0, version 0.2.0, published in Perch's `perch/verifiers` registry; used by Nido |
| [ML-DSA smart account demo](https://github.com/brunomlr/mldsa-smart-account-demo/tree/main/contracts/mldsa-verifier) | ML-DSA-65 | XDR of `{ public_key, signature }` | `nido-mldsa-v1` | Testnet demo with no license: learn from it, don't deploy it |

Perch and the demo take exactly the 32-byte `sha256(public_key)` as `key_data`. Manatee's verifier reads the first 32 bytes of `key_data` as that hash: Manatee Wallet appends layout bytes after it (version, parameter set, role), and the verifier also accepts the bare 32-byte hash. Perch and the demo share one format and context, so a signature made for one verifies on the other. Manatee's format and context differ: a signature made for it doesn't verify on the other two, even with the same key. Verifiers trap on a signature that doesn't verify instead of returning `false`, like the host function they call. Every account that uses a verifier points to the same contract address, so deploy your own or reuse a deployment you have reviewed.

### Add the signer to an existing account

1. **Deploy the verifier, or choose an existing deployment.**
2. **Generate the user's ML-DSA key on the client** and protect the seed ([client-signing.md](#key-custody-and-recovery)).
3. **Add a context rule that requires both signers.** Call `add_context_rule` with the existing passkey or Ed25519 signer *and* the new `External` ML-DSA signer, authorized by the account's current signers. A rule with no policies needs every signer in it, so this rule requires both. While testing, scope the rule to one contract or give it an expiration.
4. **Test it.** Send a small action through the new rule. It must succeed with the right ML-DSA key and fail with a wrong key or a changed signature byte.
5. **Close the bypasses, in a separate transaction.** The client picks which rule each action uses, so any rule that still matches without ML-DSA is a way around it. Remove the old passkey-only rules with `remove_context_rule`. (`remove_signer` can't empty a rule: a rule must keep at least one signer or policy, or it fails with `NoSignersAndPolicies`.)

Two traps that lock accounts or silently weaken them:

- **Don't remove the last rule that can manage the account.** Adding, changing and removing rules, signers and policies is authorized by the account itself, through a `Default` rule or a `CallContract` rule for the account's own address. The library doesn't stop you from removing the last one, or from letting it expire. Before removing an old rule, make sure a non-expiring rule like that includes the ML-DSA signer. Otherwise nothing can ever change the account again.
- **Threshold policies don't follow new signers.** Adding a signer to a rule with no policies makes it required at once. Adding it to a rule with a threshold policy doesn't raise the threshold: a 2-of-2 rule quietly becomes 2-of-3, and the ML-DSA signature isn't required at all. Raise the threshold right after you add the signer. That is a second transaction, because the threshold lives in the policy contract, and the rule doesn't require ML-DSA until it lands.

The [ML-DSA smart account demo](https://github.com/brunomlr/mldsa-smart-account-demo) runs this flow on testnet against an unmodified OpenZeppelin smart account (`v0.9.0-rc.1`), including a hybrid rule and adding a signer to an existing account.

### Signing from a client

An OpenZeppelin smart account is authorized like any custom account: simulate, replace the account entry's signature, simulate again in enforcing mode, submit (the same four steps as [client-signing.md](#sign-an-authorization-entry-in-javascript)). The difference is what goes in the entry:

- Every `External` signer signs the **auth digest** (`sha256` of the `AuthDigestPreimage` XDR), not the raw `signature_payload` the SDK hands the callback.
- The entry's signature is an **`AuthPayload`**: the map of signers to signature data, plus `context_rule_ids`, one rule ID per authorization context.
- The ML-DSA signature data has whatever shape the chosen verifier decodes (see the table above), signed with that verifier's context.

[Smart Account Kit](https://github.com/stellar/smart-account-kit) implements this flow for passkey, Ed25519 and policy signers, but it doesn't create ML-DSA keys or signatures. For ML-DSA, add the signature data yourself or use a wallet that already does. The kit's `signAuthEntryWithSigners` helper accepts a custom `AuthDigestSigner`, so one that signs the digest with ML-DSA covers ordinary calls; the helper refuses changes to the account itself (signers, rules, policies, `upgrade`). The OpenZeppelin [`auth_entries` test module](https://github.com/OpenZeppelin/stellar-contracts/tree/v0.8.0/packages/accounts/src/smart_account/test) and the [accounts README](https://github.com/OpenZeppelin/stellar-contracts/tree/v0.8.0/packages/accounts#authorizing-from-a-client) are the reference for building the entry.

## Custom accounts

Your own account contract that verifies an ML-DSA signature in `__check_auth`, and how an account that is already deployed gets ML-DSA without changing its address.

> Implementing a contract account needs a very good understanding of Soroban authorization, plus rigorous testing and review. The code below is the official minimal example: one key, no rotation, no recovery, no policy. Use it as an API reference, not as a wallet.

### Toolchain

- Protocol 30 on the target network (testnet and Mainnet both run it).
- `soroban-sdk` 30.0.0 or later. Moving from an earlier SDK can bring breaking changes of its own, so upgrade the SDK as a separate step and make sure the existing tests still pass first.
- Stellar CLI 30 or later to build with SDK 30.
- A Rust ML-DSA crate as a **dev-dependency only**, for signing in tests. The contract itself only verifies, through the host.

```toml
[dependencies]
soroban-sdk = { version = "30.0.0" }

[dev-dependencies]
soroban-sdk = { version = "30.0.0", features = ["testutils"] }
ml-dsa = { version = "0.1.2", default-features = false, features = ["alloc"] }
```

### The minimal account: one ML-DSA-65 key

This is [`ml_dsa_account`](https://github.com/stellar/soroban-examples/tree/main/ml_dsa_account) from soroban-examples, the [Simple Account example](https://developers.stellar.org/docs/build/smart-contracts/example-contracts/simple-account) with Ed25519 swapped for ML-DSA-65.

```rust
#![no_std]

#[contract]
struct MlDsaAccount;

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contractimpl, contracttype,
    crypto::Hash,
    Bytes, BytesN, Env, Error, Vec,
};

// Size in bytes of an encoded ML-DSA-65 public key (FIPS 204).
pub const PUBLIC_KEY_LEN: usize = 1952;
// Size in bytes of an encoded ML-DSA-65 signature (FIPS 204).
pub const SIGNATURE_LEN: usize = 3309;

// FIPS 204 context string the owner signs with. A signature made under one
// context does not verify under another. Empty is the default most signers use.
pub const CONTEXT: &[u8] = b"";

#[derive(Clone)]
#[contracttype]
pub enum DataKey {
    Owner,
}

#[contractimpl]
impl MlDsaAccount {
    // Initialize the contract with the ML-DSA-65 public key as the owner.
    pub fn __constructor(env: Env, public_key: BytesN<PUBLIC_KEY_LEN>) {
        env.storage().instance().set(&DataKey::Owner, &public_key);
    }
}

#[contractimpl]
impl CustomAccountInterface for MlDsaAccount {
    type Signature = BytesN<SIGNATURE_LEN>;
    type Error = Error;

    #[allow(non_snake_case)]
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signature: Self::Signature,
        _auth_contexts: Vec<Context>,
    ) -> Result<(), Self::Error> {
        let public_key: BytesN<PUBLIC_KEY_LEN> =
            env.storage().instance().get(&DataKey::Owner).unwrap();
        // A signature made with any other context does not verify.
        let context = Bytes::from_slice(&env, CONTEXT);
        // Panics if the signature is not valid, which fails the authorization.
        env.crypto()
            .ml_dsa_65_verify(&public_key, &signature_payload.into(), &signature, &context);
        Ok(())
    }
}

mod test;
```

What to notice:

- **`CustomAccountInterface`** makes the compiler check that `__check_auth` has the signature the host expects. `__check_auth` must not call `require_auth` on the contract's own address (infinite recursion).
- **The signature type is the raw 3309 bytes.** The client puts exactly those bytes in the authorization entry as an `ScVal` of type `Bytes` (see [Signing with ML-DSA from a Client](#signing-with-ml-dsa-from-a-client)). A real account with several signers needs a richer type, such as a map or an enum per signer type.
- **The message is the 32-byte `signature_payload`**, signed with pure ML-DSA (not HashML-DSA). An empty context is still safe here: the payload is the hash of the authorization entry's preimage, which already binds the network ID, a nonce, an expiration ledger and the invocation tree. A V2 entry's payload also binds the account address. A legacy entry's payload doesn't, and the network still accepts legacy entries: if two accounts share a key and the call doesn't name the account, a legacy signature made for one also works for the other ([CAP-71-02](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0071-02.md)). Give each account its own key. A non-empty, application-specific context adds domain separation against the same key signing the same 32 bytes in another application; if you use one, it is a format decision that every signer must follow.
- **Failure is a host error.** A wrong signature traps inside `ml_dsa_65_verify` with `Error(Crypto, InvalidInput)`, not with a contract error code. That is what `try_invoke_contract_check_auth` returns in tests. Simulation and the network report the failed authorization as `Error(Auth, InvalidAction)`.
- **Other parameter sets** follow the same pattern with `ml_dsa_44_verify` (`BytesN<1312>`, `BytesN<2420>`) and `ml_dsa_87_verify` (`BytesN<2592>`, `BytesN<4627>`).

### Tests

`__check_auth` isn't a regular entry point, so tests call `env.try_invoke_contract_check_auth`, which runs the same path the host runs during `require_auth`. Derive keys from fixed seeds so the tests are deterministic.

```rust
#![cfg(test)]
extern crate std;

use ml_dsa::{ExpandedSigningKey, MlDsa65};
use soroban_sdk::xdr::{ScErrorCode, ScErrorType};
use soroban_sdk::Error;
use soroban_sdk::Val;
use soroban_sdk::{testutils::BytesN as _, vec, Address, BytesN, Env, IntoVal};

use crate::{MlDsaAccount, MlDsaAccountArgs, CONTEXT, PUBLIC_KEY_LEN, SIGNATURE_LEN};

fn generate_keypair(seed: u8) -> ExpandedSigningKey<MlDsa65> {
    ExpandedSigningKey::from_seed(&[seed; 32].into())
}

fn sign(
    e: &Env,
    signer: &ExpandedSigningKey<MlDsa65>,
    payload: &BytesN<32>,
    context: &[u8],
) -> Val {
    let signature = signer
        .sign_deterministic(payload.to_array().as_slice(), context)
        .unwrap();
    BytesN::<SIGNATURE_LEN>::from_array(e, &signature.encode().into()).into_val(e)
}

fn create_account(e: &Env, signer: &ExpandedSigningKey<MlDsa65>) -> Address {
    let public_key =
        BytesN::<PUBLIC_KEY_LEN>::from_array(e, &signer.verifying_key().encode().into());
    e.register(MlDsaAccount, MlDsaAccountArgs::__constructor(&public_key))
}

fn invalid_signature_error() -> Error {
    Error::from_type_and_code(ScErrorType::Crypto, ScErrorCode::InvalidInput)
}

#[test]
fn test_valid_signature() {
    let env = Env::default();
    let signer = generate_keypair(0);
    let account = create_account(&env, &signer);

    let payload = BytesN::random(&env);
    assert_eq!(
        env.try_invoke_contract_check_auth::<Error>(
            &account,
            &payload,
            sign(&env, &signer, &payload, CONTEXT),
            &vec![&env],
        ),
        Ok(())
    );
}

#[test]
fn test_signature_with_non_empty_context() {
    let env = Env::default();
    let signer = generate_keypair(0);
    let account = create_account(&env, &signer);

    let payload = BytesN::random(&env);
    assert_eq!(
        env.try_invoke_contract_check_auth::<Error>(
            &account,
            &payload,
            sign(&env, &signer, &payload, b"some-context"),
            &vec![&env],
        ),
        Err(Ok(invalid_signature_error()))
    );
}
```

Cover at least four cases, each as its own test with an exact `assert_eq!`: the owner's valid signature passes; a signature from another key, a signature over another payload, and a signature with another context each fail with `Error(Crypto, InvalidInput)`. The [full test file](https://github.com/stellar/soroban-examples/blob/main/ml_dsa_account/src/test.rs) has all four.

A test that goes through a `try_` client call gets a third code. With `soroban-sdk` 30, every failed authorization there returns `Error(Context, InvalidAction)`: no authorization at all (for example an `upgrade` guarded by `env.current_contract_address().require_auth()`), a wrong key, or a wrong payload. It is not `Error(Auth, InvalidAction)` and not the `Error(Crypto, InvalidInput)` that `try_invoke_contract_check_auth` returns. Assert the code your test actually produces.

### Build and deploy

```sh
# in a soroban-examples checkout, run this inside ml_dsa_account/ (each example is its own crate)
stellar contract build

stellar contract deploy \
  --wasm target/wasm32v1-none/release/soroban_ml_dsa_account_contract.wasm \
  --source-account alice \
  --network testnet \
  -- \
  --public_key <PUBLIC_KEY_HEX>
```

`<PUBLIC_KEY_HEX>` is the 1952-byte ML-DSA-65 public key as hex. The Stellar CLI doesn't generate ML-DSA keys; [client-signing.md](#generate-a-key) shows how in five languages. The `--source-account` that deploys still signs with Ed25519; only the new account's own authorization is post-quantum.

### From the minimal example to a real account

The example is deliberately one key. A wallet needs more, and each addition is a place where the post-quantum protection can leak:

- **One signer type per parameter set.** Store which set each key uses (for example `MlDsa65(BytesN<1952>)` and `MlDsa87(BytesN<2592>)` as enum variants) so the account can move from ML-DSA-65 to ML-DSA-87 later by adding a key. A single hard-coded key length makes that a contract rewrite.
- **Hybrid rules.** To require both an Ed25519 (or passkey) signature and an ML-DSA signature, say so in the account logic: a multisig with a threshold of 2 over the two keys, or a rule that names both signers. If your signers are a list where any one is enough, adding ML-DSA protects nothing (see [SKILL.md pitfall 1](#pitfalls-shared-by-every-setup)).
- **Rotation and recovery.** Give the account functions to add and remove ML-DSA signers, authorized by the account itself (`env.current_contract_address().require_auth()`). Protect them at the same level as the actions they unlock: if a passkey alone can replace the ML-DSA key, a quantum attacker who forges the passkey can too.
- **Full key or hash.** Storing the full public key costs rent per signer (Crossmint measured a 2172-byte stored entry for ML-DSA-65, about 0.36 XLM to add). Storing `sha256(public_key)` keeps storage small, but then every signature must carry the full key (about 5 KB per ML-DSA-65 authorization) and the contract must hash it and compare before verifying.
- **Events.** If the account emits the full public key when a signer is added, the 16,384-byte per-transaction event limit caps how many keys one transaction can add (7 ML-DSA-65 or 5 ML-DSA-87 keys in Crossmint's design).

[Crossmint's smart account](https://github.com/crossmint/stellar-smart-account) is a production implementation of these points: ML-DSA-65 and ML-DSA-87 signer types, hybrid protection through a threshold-2 multisig over an Ed25519 and an ML-DSA key, and an empty context. Read it before you design your own.

### Add ML-DSA to a deployed custom account

An account that's already in use can add ML-DSA and keep its `C...` address, balances and signers, by replacing its own Wasm with `update_current_contract`. This only works if the account already has an upgrade function. If it doesn't, ML-DSA means a new account at a new `C...` address.

1. **Update the toolchain** to `soroban-sdk` 30 and Stellar CLI 30, as its own change, with the existing tests passing.
2. **Write the new version**: ML-DSA signer types, verification in `__check_auth`, functions to add and remove ML-DSA signers, and a way to require ML-DSA together with an existing key.
3. **Plan the storage migration.** The new code runs against the old code's storage. If a stored type changes, convert it in a migration step that runs right after the upgrade, and block other upgrades until it finishes. The [storage migration guide](https://developers.stellar.org/docs/build/guides/storage/migrate-contract-storage) covers lazy and eager patterns.
4. **Test the upgrade against the Wasm your users actually run**, not just against current source, and check the end state.
5. **Upgrade, then add the signer**: upload the new Wasm, call the upgrade and migration functions (authorized by the current signers), then add the ML-DSA signer, test it with a small action, and only then remove or weaken the old paths, in a separate transaction.

#### Worked example: Crossmint v2 to v3

Crossmint released [v3.0.0](https://github.com/crossmint/stellar-smart-account/releases/tag/v3.0.0) on December 14, 2026, adding ML-DSA-65 and ML-DSA-87 signer types ([PR #141](https://github.com/crossmint/stellar-smart-account/pull/141)). A v2 account upgrades by calling `upgrade()` and then `migrate(V2ToV3)`, keeping its address. One caveat from the release notes: a v2 signer that uses an `ExternalValidatorPolicy` can still be revoked and updated after the upgrade, but it can't authorize anything until `update_signer` replaces the policy. On December 17, 2026, MoneyGram completed a post-quantum signed transaction on Stellar Mainnet with a Crossmint wallet ([Crossmint announcement](https://www.crossmint.com/announcement/post-quantum-signers-stellar-moneygram)). Stellar docs pages written before the release may still say v3 is unreleased.

Crossmint's own measurements from that pull request, on the SDK 30 test host with Mainnet network settings. They predate the review fixes that went into v3.0.0. Use them as a reference point and measure your own account by simulating signed transactions:

| Signer | `__check_auth` CPU instructions | Stored signer entry | Cost to add a signer |
|---|---|---|---|
| Ed25519 | 0.84 M | 252 bytes | about 0.042 XLM |
| secp256r1 | 3.09 M | not reported | not reported |
| ML-DSA-65 | 2.74 M | 2172 bytes | about 0.36 XLM |
| ML-DSA-87 | 4.37 M | 2812 bytes | about 0.47 XLM |

The cost to add a signer is almost all the rent the new storage entry prepays.

## Wallets and frameworks that already use ML-DSA

Most of these are community projects, some in beta or demo stage. Listing one isn't an endorsement.

- **Crossmint** ([stellar-smart-account](https://github.com/crossmint/stellar-smart-account)): its own smart account contract, not OpenZeppelin's. v3.0.0 (released December 14, 2026) adds ML-DSA-65 and ML-DSA-87 signer types with an empty context; v2 accounts upgrade in place. See [the worked example](#worked-example-crossmint-v2-to-v3).
- **Nido** ([nido.fyi](https://nido.fyi), [source](https://github.com/nidohq/nido)): a passkey wallet on the [Perch](https://github.com/stellar-registry/perch) smart account framework. New accounts get a hybrid signer by default: every rule requires both the passkey's P-256 signature and an ML-DSA-65 signature. The ML-DSA key is derived from the passkey's WebAuthn PRF output, so nothing is stored and one passkey prompt makes both signatures; recovery through trusted friends replaces both keys; where the passkey has no PRF, the account falls back to the passkey alone. Live on testnet, with Mainnet planned. Not externally audited yet.
- **Manatee Wallet** ([source](https://github.com/lightsail-network/manatee-wallet)): a passkey-only smart account wallet with no extension and no backend, in beta, with contracts on Mainnet and testnet and no outside audit yet. It uses ML-DSA three ways: native ML-DSA passkeys where the password manager supports them, an ML-DSA-87 signer next to a P-256 passkey where it doesn't, and a 24-word ML-DSA-87 recovery code that works with an open-source recovery tool. Its native ML-DSA passkeys sign WebAuthn data through a separate verifier, not the raw payload.
- **Partners SDF lists** on [stellar.org/quantum-readiness](https://stellar.org/quantum-readiness) as supporting post-quantum signatures on Stellar: Crossmint, Utila and Volta Circuit. The [Ecosystem Directory](https://stellar.org/ecosystem) tags more under "Quantum Signature".

---

# Signing with ML-DSA from a Client

Generating ML-DSA keys, signing a Soroban authorization entry for a contract account, getting the transaction through simulation and submission, and keeping the keys safe. Companion to [SKILL.md](#post-quantum-signatures-on-stellar).

The Stellar SDKs, the Stellar CLI and most wallets don't create ML-DSA keys or signatures yet. Bring a signing library, and let the Stellar SDK do everything else.

## Pick a library

Each of these signs pure ML-DSA with an empty context by default, which is what the [ML-DSA Account example](#the-minimal-account-one-ml-dsa-65-key) expects:

| Language | Library | ML-DSA-65 entry point |
|---|---|---|
| JavaScript / TypeScript | [`@noble/post-quantum`](https://www.npmjs.com/package/@noble/post-quantum), pure JS for Node.js and browsers | `ml_dsa65` from `@noble/post-quantum/ml-dsa.js` |
| Python | [`cryptography`](https://cryptography.io/) 48.0.0 or later | `MLDSA65PrivateKey` |
| Go | [`github.com/cloudflare/circl`](https://pkg.go.dev/github.com/cloudflare/circl/sign/mldsa/mldsa65) | `sign/mldsa/mldsa65` |
| Java | [Bouncy Castle](https://www.bouncycastle.org/) (`bcprov-jdk18on`), or the JDK itself from Java 24 ([JEP 497](https://openjdk.org/jeps/497)) | `MLDSAPrivateKeyParameters` and `MLDSASigner`, or `KeyPairGenerator.getInstance("ML-DSA-65")` |
| Rust | [`ml-dsa`](https://crates.io/crates/ml-dsa) | `MlDsa65` |

The [ML-DSA Account docs page](https://developers.stellar.org/docs/build/smart-contracts/example-contracts/ml-dsa-account#generate-a-keypair) has key generation code for all five. Whatever the language, check three things before signing for a contract: the parameter set matches the account's key, the context matches the account's context byte for byte, and the library signs pure ML-DSA (not HashML-DSA).

Two Java details. Bouncy Castle moved the ML-DSA classes: the docs page's imports (`org.bouncycastle.pqc.crypto.mldsa`, pinned to 1.80) compile through 1.85.2 and fail from 1.86, where the classes live in `org.bouncycastle.crypto.params` and `org.bouncycastle.crypto.signers` (both there since 1.84). With the JDK, `getPublic().getEncoded()` returns an X.509 structure, 1974 bytes for ML-DSA-65, and the raw public key is its last 1952 bytes.

## Generate a key

An ML-DSA key pair comes from a 32-byte seed. Anyone with the seed can recreate the private key, so treat the seed like any secret key.

```ts
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { randomBytes } from "node:crypto";

const seed = randomBytes(32); // keep secret: it recreates the whole key pair
const { publicKey, secretKey } = ml_dsa65.keygen(seed);
// publicKey: 1952 bytes. Pass it as hex to the account's constructor.
// secretKey: 4032 bytes. Derived from the seed; store the seed, not this.
```

In a browser, use `crypto.getRandomValues(new Uint8Array(32))` for the seed.

## Sign an authorization entry in JavaScript

The flow for a contract account has four steps. The one people skip is the second simulation.

1. **Simulate** the transaction. This records the authorization entries the contract account must sign.
2. **Sign** the account's entries with ML-DSA through `authorizeEntry`. Its callback receives the 32-byte `signature_payload` as the second argument, and returning `{ signatureScVal }` writes your bytes into the entry as they are.
3. **Simulate again** with the signed entries, in enforcing mode. Only this simulation runs `__check_auth`, so only it meters the ML-DSA verification.
4. **Assemble** the transaction with the second simulation's resources, sign the envelope with the fee payer, and send it.

This is a complete transfer of XLM out of an ML-DSA-65 contract account built from the [ML-DSA Account example](#the-minimal-account-one-ml-dsa-65-key), with `@stellar/stellar-sdk` 17 and `@noble/post-quantum`:

```ts
import {
  Address,
  Asset,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  authorizeEntry,
  inspectAuthEntry,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

const server = new rpc.Server("https://soroban-testnet.stellar.org");
const networkPassphrase = Networks.TESTNET;

// Must match the contract's CONTEXT byte for byte (empty in the ML-DSA Account example).
const CONTEXT = new Uint8Array();

export async function transferFromMlDsaAccount(opts: {
  account: string; // the C... contract account
  secretKey: Uint8Array; // its ML-DSA-65 secret key
  to: string; // a G... or C... address
  stroops: bigint;
  feePayer: Keypair; // a funded G... account; it signs the envelope with Ed25519
}) {
  const call = {
    contract: Asset.native().contractId(networkPassphrase),
    function: "transfer",
    args: [
      Address.fromString(opts.account).toScVal(),
      Address.fromString(opts.to).toScVal(),
      nativeToScVal(opts.stroops, { type: "i128" }),
    ],
  };
  const build = async (auth?: xdr.SorobanAuthorizationEntry[]) =>
    new TransactionBuilder(await server.getAccount(opts.feePayer.publicKey()), {
      fee: BASE_FEE,
      networkPassphrase,
    })
      .addOperation(Operation.invokeContractFunction(auth ? { ...call, auth } : call))
      .setTimeout(120)
      .build();

  // 1. Recording simulation: returns the authorization entries to sign.
  const recorded = await server.simulateTransaction(await build());
  if (!rpc.Api.isSimulationSuccess(recorded)) throw new Error(recorded.error);

  // 2. Sign only the contract account's entries, with ML-DSA-65.
  const { sequence } = await server.getLatestLedger();
  const validUntil = sequence + 100; // about 8 minutes
  const auth = await Promise.all(
    recorded.result!.auth.map((entry) =>
      inspectAuthEntry(entry).address !== opts.account
        ? entry
        : authorizeEntry(
            entry,
            async (_preimage, payload) => ({
              signatureScVal: xdr.ScVal.scvBytes(
                ml_dsa65.sign(payload, opts.secretKey, { context: CONTEXT }),
              ),
            }),
            validUntil,
            networkPassphrase,
          ),
    ),
  );

  // 3. Enforcing simulation with the signed entries: this one runs __check_auth.
  const signedTx = await build(auth);
  const enforced = await server.simulateTransaction(signedTx, undefined, "enforce");
  if (!rpc.Api.isSimulationSuccess(enforced)) throw new Error(enforced.error);

  // 4. Submit with the enforced resources. The fee payer signs the envelope.
  const tx = rpc.assembleTransaction(signedTx, enforced).build();
  tx.sign(opts.feePayer);
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") throw new Error(`send failed: ${sent.status}`);
  return server.pollTransaction(sent.hash);
}
```

Why it's written this way:

- **Don't hash the preimage yourself.** Since CAP-71, simulation returns `SOROBAN_CREDENTIALS_ADDRESS_V2` entries by default, and their payload uses a different preimage (`ENVELOPE_TYPE_SOROBAN_AUTHORIZATION_WITH_ADDRESS`) from legacy entries. A signer that builds the legacy preimage by hand produces signatures the network rejects with `Error(Auth, InvalidAction)`. Older examples also break in another way: `@stellar/stellar-sdk` 17 exposes XDR fields as properties (`entry.credentials.type`), so SDK 16 method calls such as `entry.credentials()` throw. `authorizeEntry` reads the entry and hands the callback the right 32 bytes (the second callback argument and `signatureScVal` need `@stellar/stellar-sdk` 16.2.0 or later; `inspectAuthEntry` needs 16.1.0).
- **Use an SDK release that knows Protocol 30.** `@stellar/stellar-sdk` before 17.3.0 (before 16.4.0 on the 16.x line) can't decode a Protocol 30 ledger header, so `getLatestLedger` throws an XDR error before anything is signed.
- **Sign only your account's entries.** A transaction can carry entries for other addresses too. `authorizeEntry` already leaves source-account entries alone; the `inspectAuthEntry` check keeps the ML-DSA key off everyone else's.
- **The signature `ScVal` is whatever the account's `__check_auth` decodes.** For the ML-DSA Account example that is the 3309 bytes as `Bytes`. A multi-signer account usually wants a map or vector; an OpenZeppelin smart account wants an `AuthPayload` and signs a different digest (see [contract-accounts.md](#signing-from-a-client)).
- **The resources come from the enforcing simulation.** If you submit with the first simulation's resources, the network runs the ML-DSA verification the simulation never measured, and the transaction fails with `INVOKE_HOST_FUNCTION_RESOURCE_LIMIT_EXCEEDED` even though the signature is valid. The fee is still charged. On testnet, the same XLM transfer reserved 0.54 M CPU instructions in the first simulation and 3.44 M in the enforcing one.
- **A bad signature fails the enforcing simulation, before any fee.** A wrong key, payload or context fails it with `Error(Auth, InvalidAction)`: the host turns the trap inside `__check_auth` into a failed authorization. (Unit tests that call `try_invoke_contract_check_auth` see the inner `Error(Crypto, InvalidInput)` instead.)
- **Check locally first when debugging.** `ml_dsa65.verify(signature, payload, publicKey, { context: CONTEXT })` returns `false` for a context or key mismatch without a network round trip.

## Fee payers, relayers and transaction size

- The envelope still needs a `G...` source account and fee payer that sign with Ed25519. That holds for fee-bump transactions and for relayers such as the [OpenZeppelin Relayer](https://docs.openzeppelin.com/relayer/stellar): the relayer submits, the contract account authorizes through its own entry. The relayer's Ed25519 key can't authorize anything on the ML-DSA account unless the account lists it as a signer.
- An ML-DSA-65 signature adds 3309 bytes to the transaction, an ML-DSA-87 signature 4627 bytes. A verifier design that sends the public key with each signature adds the key too (1952 or 2592 bytes). Transaction size is part of the fee, so simulate to see the real cost.

## Key custody and recovery

Stellar can't recover a lost ML-DSA key. The account's own rules decide what happens, so plan it before users hold keys.

- **Where the seed lives.** Hardware wallet and passkey support for ML-DSA is early, so expect most ML-DSA keys to live in software for now. Decide where the seed is stored, how it is encrypted, and who can reach it.
- **Derive from a passkey.** Some wallets store no ML-DSA seed at all: Nido derives the ML-DSA key from the passkey's WebAuthn PRF output each time it signs, so a synced passkey brings the same key to the owner's other devices and one passkey prompt produces both signatures. PRF support varies by authenticator, so plan a fallback. Native ML-DSA passkeys are starting to appear: Manatee uses them where the password manager supports them ([RFC 9964](https://www.rfc-editor.org/info/rfc9964/)).
- **Make keys replaceable.** The account needs functions to add a new ML-DSA signer and remove the old one, authorized by the account itself.
- **Protect the recovery path as much as the funds.** If a passkey alone can replace the ML-DSA key, a quantum attacker who forges the passkey can replace it too.
- **Don't make ML-DSA the only signer until users have a backup.** A lost seed then means a locked account. Manatee, for example, gives users a 24-word ML-DSA-87 recovery code that works with an open-source recovery tool.

## Context strings

The FIPS 204 context (0 to 255 bytes) is part of every signature. There is no Stellar-wide standard yet, and these are live or published today:

| Project | Parameter sets | Context |
|---|---|---|
| ML-DSA Account example (soroban-examples) | ML-DSA-65 | empty |
| Crossmint smart account v3 | ML-DSA-65, ML-DSA-87 | empty |
| Post-quantum Stellar tour ([kalepail/pq-wallet-tour](https://github.com/kalepail/pq-wallet-tour)) | ML-DSA-65 | `stellar-pq-account:v1` |
| Nido and the ML-DSA smart account demo | ML-DSA-65 | `nido-mldsa-v1` |
| Manatee Wallet (raw ML-DSA signers) | ML-DSA-44, ML-DSA-65, ML-DSA-87 | `manatee-wallet/v1` |
| A Mainnet contract found in [Discussion #2091](https://github.com/orgs/stellar/discussions/2091) (project not named) | not stated | `steq/v1` |

Signatures made for one of these don't verify against another. An empty context is safe for Soroban authorization because the payload already binds the network, nonce, expiration and invocation; an application-specific context adds separation against the same key signing the same bytes elsewhere. Whatever you choose, publish it with the key and signature formats so other wallets can sign for the account. [Discussion #2091](https://github.com/orgs/stellar/discussions/2091) proposes one standard context for Soroban authorization signatures.
