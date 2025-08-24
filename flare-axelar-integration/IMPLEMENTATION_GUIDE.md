# Flare Coston 2 - Axelar Integration Implementation Guide

## Overview
This guide details the integration of Flare Coston 2 testnet with Axelar Network using the Interchain Amplifier architecture.

## Flare Coston 2 Network Details
- **Network Name**: Flare Testnet Coston2
- **Chain ID**: 114
- **RPC URL**: https://coston2-api.flare.network/ext/C/rpc
- **Explorer**: https://coston2.testnet.flarescan.com
- **Faucet**: https://faucet.flare.network/coston2
- **Currency**: C2FLR

## Axelar Devnet Details
- **Devnet RPC**: http://devnet-amplifier.axelar.dev:26657
- **Devnet LCD**: http://devnet-amplifier.axelar.dev:1317
- **Devnet gRPC**: devnet-amplifier.axelar.dev:9090
- **Chain ID**: devnet-amplifier

## Architecture Components

### 1. Source Chain Gateway Contract (Flare Coston 2)
- **Location**: `/axelar-cgp-solidity/contracts/AxelarGateway.sol`
- **Purpose**: Primary API for developers sending messages from Flare
- **Implementation**: Use existing EVM Gateway contract

### 2. Verifier Contract (Axelar Network)
- **Location**: `/axelar-amplifier/contracts/voting-verifier/`
- **Purpose**: Verifies validity of transactions on Flare chain
- **Code ID**: 854 (DevNet)

### 3. Gateway Contract (Axelar Network)
- **Location**: `/axelar-amplifier/contracts/gateway/`
- **Purpose**: Routes messages to/from Amplifier router
- **Code ID**: 848 (DevNet)

### 4. Prover Contract (Axelar Network)
- **Location**: `/axelar-amplifier/contracts/multisig-prover/`
- **Purpose**: Proves validity of transactions
- **Code ID**: 855 (DevNet)

### 5. Message Relayer
- **Location**: `/axelar-examples/examples/amplifier/`
- **Purpose**: Listens for events on Flare and relays to Axelar

### 6. Governance Contract
- **Purpose**: Receives governance messages from Axelar Network

### 7. Gas Table Updater
- **Purpose**: Updates gas price estimations for Flare chain

## Implementation Steps

### Phase 1: Setup and Prerequisites

#### 1.1 Install Dependencies
```bash
# Install Node.js 18.x or later
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install Rust and Cargo for CosmWasm
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env

# Install axelard binary (v1.1.3)
wget https://github.com/axelarnetwork/axelar-core/releases/download/v1.1.3/axelard-linux-amd64-v1.1.3
chmod +x axelard-linux-amd64-v1.1.3
sudo mv axelard-linux-amd64-v1.1.3 /usr/local/bin/axelard

# Install CosmWasm dependencies
rustup default stable
rustup target add wasm32-unknown-unknown
```

#### 1.2 Setup Wallets
```bash
# Create Axelar wallet
axelard keys add flare-integration --keyring-backend test

# Save the mnemonic securely
# Fund the wallet using Discord faucet: !faucet devnet-amplifier [your-address]
```

### Phase 2: Deploy Source Chain Gateway (Flare Coston 2)

#### 2.1 Deploy AxelarGateway on Flare Coston 2
```javascript
// deployment/deploy-gateway-flare.js
const { ethers } = require("hardhat");

async function deployGateway() {
    const Gateway = await ethers.getContractFactory("AxelarGateway");
    const AuthWeighted = await ethers.getContractFactory("AxelarAuthWeighted");
    
    // Deploy Auth contract first
    const auth = await AuthWeighted.deploy([/* operators */], [/* weights */], /* threshold */);
    await auth.deployed();
    
    // Deploy Gateway
    const gateway = await Gateway.deploy(auth.address, "0x" /* tokenDeployer */);
    await gateway.deployed();
    
    console.log("Gateway deployed to:", gateway.address);
    return gateway.address;
}
```

### Phase 3: Deploy Amplifier Contracts

#### 3.1 Instantiate Voting Verifier
```bash
export VERIFIER_CODE_ID=854
export MY_WALLET_ADDRESS="axelar1..." # Your wallet address
export FLARE_GATEWAY_ADDRESS="0x..." # Gateway address from Phase 2

axelard tx wasm instantiate $VERIFIER_CODE_ID \
'{
  "governance_address": "axelar1zlr7e5qf3sz7yf890rkh9tcnu87234k6k7ytd9",
  "service_registry_address":"axelar1c9fkszt5lq34vvvlat3fxj6yv7ejtqapz04e97vtc9m5z9cwnamq8zjlhz",
  "service_name":"validators",
  "source_gateway_address":"'"$FLARE_GATEWAY_ADDRESS"'",
  "voting_threshold":["1","1"],
  "block_expiry":"10",
  "confirmation_height":1,
  "source_chain":"flare-coston2",
  "rewards_address":"axelar1vaj9sfzc3z0gpel90wu4ljutncutv0wuhvvwfsh30rqxq422z89qnd989l",
  "msg_id_format":"hex_tx_hash_and_event_index",
  "address_format": "eip55"
}' \
--keyring-backend test \
--from flare-integration \
--gas auto --gas-adjustment 1.5 --gas-prices 0.00005uamplifier \
--chain-id devnet-amplifier \
--node http://devnet-amplifier.axelar.dev:26657 \
--label flare-coston2-voting-verifier \
--admin $MY_WALLET_ADDRESS
```

#### 3.2 Instantiate Gateway Contract
```bash
export GATEWAY_CODE_ID=848
export VERIFIER_ADDRESS="axelar1..." # From previous step

axelard tx wasm instantiate $GATEWAY_CODE_ID \
'{
  "verifier_address": "'"$VERIFIER_ADDRESS"'",
  "router_address": "axelar14jjdxqhuxk803e9pq64w4fgf385y86xxhkpzswe9crmu6vxycezst0zq8y"
}' \
--keyring-backend test \
--from flare-integration \
--gas auto --gas-adjustment 1.5 --gas-prices 0.00005uamplifier \
--chain-id devnet-amplifier \
--node http://devnet-amplifier.axelar.dev:26657 \
--label flare-coston2-gateway \
--admin $MY_WALLET_ADDRESS
```

#### 3.3 Instantiate Multisig Prover
```bash
export PROVER_CODE_ID=855
export GATEWAY_ADDRESS="axelar1..." # From previous step

axelard tx wasm instantiate $PROVER_CODE_ID \
'{
  "admin_address": "'"$MY_WALLET_ADDRESS"'",
  "governance_address": "axelar1zlr7e5qf3sz7yf890rkh9tcnu87234k6k7ytd9",
  "gateway_address": "'"$GATEWAY_ADDRESS"'",
  "multisig_address": "axelar19jxy26z0qnnspa45y5nru0l5rmy9d637z5km2ndjxthfxf5qaswst9290r",
  "coordinator_address":"axelar1m2498n4h2tskcsmssjnzswl5e6eflmqnh487ds47yxyu6y5h4zuqr9zk4g",
  "service_registry_address":"axelar1c9fkszt5lq34vvvlat3fxj6yv7ejtqapz04e97vtc9m5z9cwnamq8zjlhz",
  "voting_verifier_address": "'"$VERIFIER_ADDRESS"'",
  "signing_threshold": ["1","1"],
  "service_name": "validators",
  "chain_name":"flare-coston2",
  "verifier_set_diff_threshold": 1,
  "encoder": "abi",
  "key_type": "ecdsa",
  "domain_separator": "[CALCULATE_HASH]"
}' \
--keyring-backend test \
--from flare-integration \
--gas auto --gas-adjustment 1.5 --gas-prices 0.00005uamplifier \
--chain-id devnet-amplifier \
--node http://devnet-amplifier.axelar.dev:26657 \
--label flare-coston2-prover \
--admin $MY_WALLET_ADDRESS
```

### Phase 4: Setup Message Relayer

#### 4.1 Configure Relayer
```javascript
// relayer/config.js
module.exports = {
    chains: {
        "flare-coston2": {
            chainId: 114,
            name: "flare-coston2",
            rpc: "https://coston2-api.flare.network/ext/C/rpc",
            gateway: process.env.FLARE_GATEWAY_ADDRESS,
            gasToken: "C2FLR"
        }
    },
    axelar: {
        rpc: "http://devnet-amplifier.axelar.dev:26657",
        lcd: "http://devnet-amplifier.axelar.dev:1317",
        chainId: "devnet-amplifier",
        contracts: {
            gateway: process.env.AXELAR_GATEWAY_ADDRESS,
            verifier: process.env.AXELAR_VERIFIER_ADDRESS,
            prover: process.env.AXELAR_PROVER_ADDRESS
        }
    }
};
```

#### 4.2 Implement Event Listener
```javascript
// relayer/listener.js
const { ethers } = require('ethers');
const axios = require('axios');

class FlareRelayer {
    constructor(config) {
        this.provider = new ethers.providers.JsonRpcProvider(config.chains['flare-coston2'].rpc);
        this.gateway = new ethers.Contract(config.chains['flare-coston2'].gateway, GATEWAY_ABI, this.provider);
        this.axelarConfig = config.axelar;
    }

    async start() {
        console.log('Starting Flare Coston2 relayer...');
        
        // Listen for ContractCall events
        this.gateway.on('ContractCall', async (sender, destinationChain, destinationAddress, payload, payloadHash, event) => {
            console.log('ContractCall event detected:', {
                sender,
                destinationChain,
                destinationAddress,
                payloadHash: payloadHash.toString()
            });
            
            await this.relayMessage({
                messageId: `${event.transactionHash}-${event.logIndex}`,
                sourceChain: 'flare-coston2',
                sender,
                destinationChain,
                destinationAddress,
                payloadHash
            });
        });
    }

    async relayMessage(message) {
        // Relay to Axelar Gateway contract
        const msg = {
            verify_messages: [{
                cc_id: {
                    source_chain: message.sourceChain,
                    message_id: message.messageId
                },
                destination_chain: message.destinationChain,
                destination_address: message.destinationAddress,
                source_address: message.sender,
                payload_hash: message.payloadHash
            }]
        };

        // Submit to Axelar
        await this.submitToAxelar(msg);
    }

    async submitToAxelar(msg) {
        // Implementation for submitting to Axelar network
        // Using axelard CLI or CosmJS
    }
}
```

### Phase 5: Testing and Validation

#### 5.1 Test Contract Deployment
```javascript
// test/test-gateway.js
async function testGateway() {
    const [deployer] = await ethers.getSigners();
    
    // Deploy test contract
    const TestContract = await ethers.getContractFactory("AmplifierGMPTest");
    const testContract = await TestContract.deploy(GATEWAY_ADDRESS);
    
    // Send test message
    const tx = await testContract.sendMessage(
        "avalanche-fuji",
        "0xTargetContract",
        "Hello from Flare Coston2!"
    );
    
    console.log("Message sent:", tx.hash);
}
```

### Phase 6: Governance and Registration

#### 6.1 Submit Whitelist Request
Fill out the [Axelar Amplifier Integration Form](https://docs.google.com/forms/d/e/1FAIpQLSchD7P1WfdSCQfaZAoqX7DyqJOqYKxXle47yrueTbOgkKQDiQ/viewform) with:
- Chain name: flare-coston2
- Gateway address: [Your deployed gateway]
- Prover address: [Your deployed prover]
- Verifier address: [Your deployed verifier]

#### 6.2 Verifier Onboarding
Follow the [Amplifier Verifier guide](https://docs.axelar.dev/validator/amplifier/verifier-onboarding) to:
1. Set up `ampd` and `tofnd`
2. Configure for flare-coston2
3. Start voting on transactions

### Phase 7: Production Deployment

#### 7.1 Audit Contracts
- Audit custom modifications
- Security review of relayer implementation

#### 7.2 Mainnet Proposal
Create governance proposals for:
1. Storing contract code on mainnet
2. Instantiating contracts
3. Adding flare-coston2 to router

## Monitoring and Maintenance

### Monitor Relayer Health
```javascript
// monitoring/health-check.js
async function checkRelayerHealth() {
    // Check relayer is running
    // Check latest block processed
    // Check pending messages
    // Alert on failures
}
```

### Update Gas Prices
```javascript
// gas-updater/update.js
async function updateGasTable() {
    const flareGasPrice = await getFlareGasPrice();
    // Submit to Axelar gas service
}
```

## Troubleshooting

### Common Issues
1. **Relayer not detecting events**: Check RPC connection and event filters
2. **Messages not verified**: Ensure verifiers are active for flare-coston2
3. **Gas estimation errors**: Update gas table with current prices

## Resources
- [Axelar Amplifier Docs](https://docs.axelar.dev/dev/amplifier/introduction/)
- [Flare Developer Hub](https://dev.flare.network/)
- [Axelar Discord](https://discord.com/invite/axelar)
- [Contract Deployments](https://github.com/axelarnetwork/axelar-contract-deployments)

## Next Steps
1. Deploy contracts to Flare Coston2
2. Configure and start relayer
3. Submit for whitelisting
4. Onboard verifiers
5. Test end-to-end message passing
6. Prepare mainnet deployment proposal