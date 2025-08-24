# Flare Coston2 - Axelar Integration

This repository contains the implementation for integrating Flare Coston2 testnet with Axelar Network using the Interchain Amplifier architecture.

## Overview

The integration enables cross-chain communication between Flare Coston2 and other chains connected to Axelar Network, supporting both General Message Passing (GMP) and token transfers.

## Architecture

The integration consists of:
1. **Source Chain Gateway** - Deployed on Flare Coston2
2. **Verifier Contract** - Deployed on Axelar Network
3. **Gateway Contract** - Deployed on Axelar Network  
4. **Prover Contract** - Deployed on Axelar Network
5. **Message Relayer** - Node.js service
6. **Governance Contract** - For chain updates
7. **Gas Table Updater** - For gas price management

## Quick Start

### Prerequisites

- Node.js 18.x or later
- Git
- Axelard CLI
- Funded wallets on both Flare Coston2 and Axelar DevNet

### Installation

```bash
# Clone the repository
git clone [repository-url]
cd flare-axelar-integration

# Install dependencies
npm install

# Copy environment file
cp .env.example .env
# Edit .env with your configuration

# Compile contracts
npm run compile
```

### Deploy Contracts

#### 1. Deploy Gateway on Flare Coston2

```bash
npm run deploy:flare
```

This will deploy:
- AxelarAuthWeighted
- TokenDeployer
- AxelarGateway
- AxelarGasService

#### 2. Deploy Amplifier Contracts on Axelar

```bash
# Make script executable
chmod +x scripts/deploy-amplifier-contracts.sh

# Run deployment
npm run amplifier:deploy
```

This will instantiate:
- Voting Verifier
- Gateway Contract
- Multisig Prover

### Start Relayer

```bash
# Production
npm run relayer:start

# Development (with auto-restart)
npm run relayer:dev
```

## Configuration

### Flare Coston2 Network
- Chain ID: 114
- RPC: https://coston2-api.flare.network/ext/C/rpc
- Explorer: https://coston2.testnet.flarescan.com
- Faucet: https://faucet.flare.network/coston2

### Axelar DevNet
- RPC: http://devnet-amplifier.axelar.dev:26657
- LCD: http://devnet-amplifier.axelar.dev:1317
- Chain ID: devnet-amplifier
- Faucet: Discord #faucet channel

## Testing

### Send Test Message

```javascript
const { ethers } = require('ethers');

// Connect to Flare Coston2
const provider = new ethers.providers.JsonRpcProvider('https://coston2-api.flare.network/ext/C/rpc');
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

// Gateway contract
const gateway = new ethers.Contract(
    process.env.FLARE_GATEWAY_ADDRESS,
    GATEWAY_ABI,
    wallet
);

// Send message
const tx = await gateway.callContract(
    'avalanche-fuji',              // destination chain
    '0xTargetContract',             // destination contract
    ethers.utils.toUtf8Bytes('Hello from Flare!')  // payload
);

console.log('Transaction:', tx.hash);
```

## Monitoring

The relayer provides health checks and monitoring:

```javascript
// Health check endpoint runs every minute
// Logs include:
// - Current Flare block
// - Axelar balance
// - Pending messages count
// - Uptime
```

## Whitelist Process

1. Complete deployment of all contracts
2. Fill out the [Axelar Amplifier Integration Form](https://docs.google.com/forms/d/e/1FAIpQLSchD7P1WfdSCQfaZAoqX7DyqJOqYKxXle47yrueTbOgkKQDiQ/viewform)
3. Provide:
   - Chain name: flare-coston2
   - Gateway addresses
   - Contact information

## Verifier Setup

To become a verifier for flare-coston2:

1. Install ampd and tofnd
2. Configure for flare-coston2
3. Register as verifier
4. Start voting on transactions

See: [Verifier Onboarding Guide](https://docs.axelar.dev/validator/amplifier/verifier-onboarding)

## Project Structure

```
flare-axelar-integration/
├── contracts/           # Smart contracts
├── deployment/         # Deployment scripts
├── relayer/           # Message relayer service
├── scripts/           # Utility scripts
├── test/              # Test files
├── IMPLEMENTATION_GUIDE.md
├── hardhat.config.js
├── package.json
└── README.md
```

## Troubleshooting

### Common Issues

1. **Relayer not detecting events**
   - Check RPC connection
   - Verify gateway address
   - Check event filters

2. **Messages not being verified**
   - Ensure verifiers are active
   - Check message format
   - Verify payload hash

3. **Low balance warnings**
   - Fund Axelar wallet
   - Check gas prices

## Resources

- [Axelar Documentation](https://docs.axelar.dev)
- [Flare Developer Hub](https://dev.flare.network)
- [Axelar Discord](https://discord.com/invite/axelar)
- [Flare Discord](https://discord.com/invite/flarenetwork)

## Contributing

Contributions are welcome! Please:
1. Fork the repository
2. Create a feature branch
3. Submit a pull request

## License

MIT