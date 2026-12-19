# Pumpswap — No-Code Solana Staking Infrastructure

[![Solana](https://img.shields.io/badge/Solana-Devnet%20Live-14F195?style=flat-square&logo=solana&logoColor=black)](https://liquidpump.app)
[![Anchor](https://img.shields.io/badge/Framework-Anchor-blue?style=flat-square)](https://www.anchor-lang.com)
[![Token-2022](https://img.shields.io/badge/Token%20Standard-SPL%20%26%20Token--2022-purple?style=flat-square)](https://solana.com)
[![Docs](https://img.shields.io/badge/Documentation-doc.pumpswap.biz-orange?style=flat-square)](https://doc.pumpswap.biz)



**Pumpswap** is a non-custodial, no-code staking infrastructure protocol on Solana. It enables token founders, NFT communities, and DeFi projects to deploy, configure, and manage custom staking pools and white-label portals without writing smart contracts from scratch.

🌐 **Live Devnet App:** [liquidpump.app](https://liquidpump.app)  
📚 **Technical Docs:** [doc.pumpswap.biz](https://pumpswap.biz)  
🌍 **Ecosystem Portal:** [pumpswap.biz](https://pumpswap.biz)  
🐦 **Official X:** [@pumpswaps](https://x.com/pumpswaps)  

---

## ⚡ Core Capabilities

* **Non-Custodial On-Chain Vaults:** Users retain full custody via Program Derived Addresses (PDAs) governed by verifiable Anchor program instructions.
* **Dual Token Standard Support:** Full compatibility with both legacy **SPL Tokens** and **Token-2022** extensions.
* **NFT-Based Reward Boosts:** Projects can configure dynamic APR multipliers for holders of specific NFT collections.
* **Flexible Pool Mechanics:** Supports customizable lockup durations, fixed reward schedules, and multi-pool deployments.
* **White-Label & Embeddable UI:** Launch branded staking portals or integrate directly into existing project frontends.
* **Operational Safety Controls:** Built-in admin dashboards with pool-level pause and global emergency freeze capabilities.

---

## 🏗️ Architecture Overview

```text
+-------------------------------------------------------------------+

|                   Pumpswap Frontend / White-Label                 |
|                  (Next.js • TypeScript • Wallet Adapter)          |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+

|                  On-Chain Anchor Program (Solana)                 |
|                 programs/pumpswap-staking                         |
+-----------------+-------------------------------+-----------------+

                  |                               |
                  v                               v
   +-----------------------------+   +-----------------------------+

   |    Pool Configuration PDA   |   |    Non-Custodial Vaults     |
   | • Reward Rate & Lockups     |   | • User Stake Escrow PDA     |
   | • NFT Boost Rules           |   | • Project Reward Pool PDA   |
   | • Emergency Freeze State    |   | • SPL & Token-2022 Support  |
   +-----------------------------+   +-----------------------------+
```

---

## 📂 Repository Structure

```text
├── app/                         # Next.js frontend & white-label portal
├── components/                  # Reusable UI and wallet connection components
├── lib/                         # Solana client helpers & program IDL bindings
├── programs/
│   └── pumpswap-staking/        # Core Rust/Anchor smart contracts
├── pumpswap-docs/               # Protocol documentation source
├── scripts/                     # Deployment & pool initialization scripts
└── tests/                       # Anchor integration & security test suite
```

---

## 🚀 Local Setup & Testing

### Prerequisites
* **Node.js** `v18+` & **pnpm**
* **Rust** & **Solana CLI** `v1.18+`
* **Anchor Framework** `v0.30+`

### Installation & Test Execution
```bash
# 1. Clone the repository
git clone https://github.com/pumpswapeco/pumpswap.git


cd pumpswap

# 2. Install workspace dependencies
pnpm install

# 3. Build the Anchor smart contract
anchor build

# 4. Run the local test suite
anchor test
```

---

## 🛡️ Security & IP Verification

* **Smart Contract Readiness:** Currently live on Solana Devnet with active integration testing ahead of our independent Mainnet security audit.
* **Brand & Domain Provenance:** Pumpswap (`pumpswap.biz`) is the original brand holder, having successfully defended domain and IP rights in **ADR Forum Case No. FA2510002182348 (Oct 2025)**.

---

## 👥 Core Team

* **Samuel Abiodun Ogunnija** — Founder & CEO ([LinkedIn](https://linkedin.com/in/samabiodun) | [X](https://x.com/pumpsam1))
* **Abiodun Oyedeji** — Chief Technology Officer ([Engineering Repo](https://github.com/Abiodunoye/pumpswap-engineering))

---

## 🤝 Contributing

We welcome feedback, bug reports, and pull requests from Solana developers! Check out the [Issues](https://github.com/pumpswapeco/pumpswap/issues) tab for open tasks or join our community on [X](https://x.com/pumpswaps).
