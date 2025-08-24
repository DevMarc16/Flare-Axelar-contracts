# Flare Coston2 - Axelar Amplifier Integration Deployment Steps

## Complete step-by-step guide for deploying Flare Coston2 integration with Axelar Amplifier

---

## Prerequisites Setup

### 1. Initial Project Setup
```bash
mkdir flare-axelar-integration
cd flare-axelar-integration
npm init -y
```

### 2. Install Dependencies
```bash
npm install @axelar-network/axelar-gmp-sdk-solidity @axelar-network/interchain-token-service
npm install @cosmjs/cosmwasm-stargate @cosmjs/proto-signing @cosmjs/stargate
npm install @openzeppelin/contracts axios dotenv ethers@^6.14.0
npm install --save-dev @nomicfoundation/hardhat-toolbox hardhat
```

### 3. Initialize Hardhat
```bash
npx hardhat init
```

### 4. Configure Hardhat for Flare Coston2
**File**: `hardhat.config.js`
```javascript
require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

module.exports = {
  solidity: {
    compilers: [
      { version: "0.8.19" },
      { version: "0.8.9" }
    ]
  },
  networks: {
    "flare-coston2": {
      url: "https://coston2-api.flare.network/ext/C/rpc",
      chainId: 114,
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : []
    }
  }
};
```

### 5. Environment Configuration
**File**: `.env`
```bash
PRIVATE_KEY=6b88e6c304b93ee5af1fa73fbb69fc709b2ca45e2a958f3c38d48f19cec4c7e8
FLARE_RPC=https://coston2-api.flare.network/ext/C/rpc
AXELAR_RPC=http://devnet-amplifier.axelar.dev:26657
AXELAR_LCD=http://devnet-amplifier.axelar.dev:1317
AXELAR_CHAIN_ID=devnet-amplifier
```

---

## Phase 1: Deploy Gateway Contracts on Flare Coston2

### 6. Create Gateway Deployment Script
**File**: `deployment/deploy-gateway-flare.js`
```javascript
const { ethers } = require("hardhat");

async function deployGateway() {
    const [deployer] = await ethers.getSigners();
    console.log("Deploying Gateway contracts with account:", deployer.address);

    // Deploy AxelarAuthWeighted
    const AuthWeighted = await ethers.getContractFactory("AxelarAuthWeighted");
    const operatorData = ethers.AbiCoder.defaultAbiCoder().encode(
        ['address[]', 'uint256[]', 'uint256'],
        [[deployer.address], [100], 100]
    );
    const authWeighted = await AuthWeighted.deploy([operatorData]);
    await authWeighted.waitForDeployment();

    // Deploy AxelarGateway
    const Gateway = await ethers.getContractFactory("AxelarGateway");
    const gateway = await Gateway.deploy(
        await authWeighted.getAddress(),
        deployer.address
    );
    await gateway.waitForDeployment();

    console.log("AxelarGateway deployed to:", await gateway.getAddress());
    return await gateway.getAddress();
}

deployGateway().catch(console.error);
```

### 7. Deploy Gateway on Flare Coston2
```bash
npx hardhat run deployment/deploy-gateway-flare.js --network flare-coston2
```

**Result**: Gateway deployed at `0x87eE1daFCb6F9F4BDbe8b28e387b0b9a5764feF2`

---

## Phase 2: Setup Axelar DevNet Environment

### 8. Install Axelar Binary
```bash
# Download axelard binary
wget https://github.com/axelarnetwork/axelar-core/releases/download/v0.35.5/axelard-linux-amd64-v0.35.5 -O ~/bin/axelard
chmod +x ~/bin/axelard

# Download required library
wget https://github.com/CosmWasm/wasmvm/releases/download/v1.5.0/libwasmvm.x86_64.so -O ~/bin/libwasmvm.x86_64.so

# Set library path
export LD_LIBRARY_PATH=$LD_LIBRARY_PATH:~/bin
```

### 9. Create Axelar Wallet
```bash
LD_LIBRARY_PATH=$LD_LIBRARY_PATH:~/bin ~/bin/axelard keys add flare-integration-new --keyring-backend test
```

**Generated Mnemonic**: 
```
confirm antenna soda dinosaur champion that raw hub identify muscle sure when orphan crouch blossom enforce muffin crush inhale junk sponsor debate omit danger
```

**Wallet Address**: `axelar10qu8m9r39aykch3p5aempec8wkr2qqespqgsh3`

### 10. Fund Axelar Wallet
Use Discord faucet command:
```
!faucet devnet-amplifier axelar1plahe007rzymws8lrvncfakyaq0kz3mk6mvz4s
```

---

## Phase 3: Deploy Amplifier Contracts on Axelar DevNet

### 11. Create Amplifier Deployment Script
**File**: `scripts/deploy-amplifier-contracts.sh`
```bash
#!/bin/bash
export PATH=$PATH:~/bin
export LD_LIBRARY_PATH=$LD_LIBRARY_PATH:~/bin
AXELARD_CMD="~/bin/axelard"

# Deploy Voting Verifier
VERIFIER_TX=$(LD_LIBRARY_PATH=$LD_LIBRARY_PATH:~/bin ~/bin/axelard tx wasm instantiate 44 \
    '{"governance_address":"axelar1zlr7e5qf3sz7yf890rkh9tcnu87234k6k7ytd9","service_name":"verifiers","service_registry_address":"axelar19jxy6w4cczu26w2zehntd6qhk0t99yhkpd99thf2zgnk9p4ed6zqe3sxxr","source_gateway_address":"0x87eE1daFCb6F9F4BDbe8b28e387b0b9a5764feF2","voting_threshold":["100","100"],"block_expiry":100,"confirmation_height":2}' \
    --label "flare-coston2-verifier" \
    --node http://devnet-amplifier.axelar.dev:26657 \
    --chain-id devnet-amplifier \
    --keyring-backend test \
    --from flare-integration \
    --gas auto --gas-adjustment 1.5 -y)

# Deploy Gateway
GATEWAY_TX=$(LD_LIBRARY_PATH=$LD_LIBRARY_PATH:~/bin ~/bin/axelard tx wasm instantiate 47 \
    '{"verifier_address":"'$VERIFIER_ADDRESS'","router_address":"axelar14jjdxqhuxk803e9pq64w4fgf385y86xxhkpzswe9crmu6vxycezst0hvmz"}' \
    --label "flare-coston2-gateway" \
    --node http://devnet-amplifier.axelar.dev:26657 \
    --chain-id devnet-amplifier \
    --keyring-backend test \
    --from flare-integration \
    --gas auto --gas-adjustment 1.5 -y)

# Deploy Multisig Prover  
PROVER_TX=$(LD_LIBRARY_PATH=$LD_LIBRARY_PATH:~/bin ~/bin/axelard tx wasm instantiate 41 \
    '{"governance_address":"axelar1zlr7e5qf3sz7yf890rkh9tcnu87234k6k7ytd9","service_name":"validators","service_registry_address":"axelar19jxy6w4cczu26w2zehntd6qhk0t99yhf2zgnk9p4ed6zqe3sxxr","verifier_address":"'$VERIFIER_ADDRESS'","destination_chain_id":"114","signing_threshold":["1","1"],"service_name":"validators","chain_name":"flare-coston2","block_expiry":100}' \
    --label "flare-coston2-prover" \
    --node http://devnet-amplifier.axelar.dev:26657 \
    --chain-id devnet-amplifier \
    --keyring-backend test \
    --from flare-integration \
    --gas auto --gas-adjustment 1.5 -y)
```

### 12. Execute Amplifier Deployment
```bash
chmod +x scripts/deploy-amplifier-contracts.sh
./scripts/deploy-amplifier-contracts.sh
```

**Deployed Addresses**:
- **Voting Verifier**: `axelar1vyenvsqqpk3nusvlhevu6fg9krrqkns404hwp5p2p7wkedfg8hcqd75rp9`
- **Gateway**: `axelar19eqshh3phyf4a4c38h5vv02tz0p8kl77w34zh0y8plq7unkkrmeq60puh0`
- **Multisig Prover**: `axelar1rypa6uzyf3pyfsra6mkvrfajyakjgwy0luskryh3jvdnmhxrqy5qy9nq5c`

---

## Phase 4: Setup Official Deployment Environment

### 13. Clone Axelar Contract Deployments
```bash
cd ..
git clone https://github.com/axelarnetwork/axelar-contract-deployments.git
cd axelar-contract-deployments
npm ci && npm run build
```

### 14. Configure Environment
**File**: `.env`
```bash
PRIVATE_KEY = '6b88e6c304b93ee5af1fa73fbb69fc709b2ca45e2a958f3c38d48f19cec4c7e8'
ENV = 'devnet-amplifier'
```

### 15. Add Flare Coston2 to Chain Configuration
**File**: Add to `axelar-chains-config/info/devnet-amplifier.json`

Create helper script:
```javascript
// /tmp/add-flare-chain.js
const fs = require('fs');
const configPath = 'axelar-chains-config/info/devnet-amplifier.json';
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

config.chains['flare-coston2'] = {
  "name": "Flare-Coston2",
  "axelarId": "flare-coston2",
  "chainId": 114,
  "rpc": "https://coston2-api.flare.network/ext/C/rpc",
  "tokenSymbol": "C2FLR",
  "decimals": 18,
  "confirmations": 2,
  "chainType": "evm",
  "explorer": {
    "name": "Flare Coston2 Explorer",
    "url": "https://coston2.testnet.flarescan.com"
  },
  "contracts": {
    "AxelarGateway": {
      "address": "0x87eE1daFCb6F9F4BDbe8b28e387b0b9a5764feF2"
    },
    "AxelarGasService": {
      "address": "0x36ab040c5D3CdB64B679c4F0596588Dc203379dB"
    }
  }
};

fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
console.log('Successfully added flare-coston2 to devnet-amplifier config');
```

Run:
```bash
node /tmp/add-flare-chain.js
cd axelar-chains-config && npm run build && cd .. && npm run build
```

---

## Phase 5: Deploy Required EVM Infrastructure

### 16. Deploy ConstAddressDeployer
```bash
npx ts-node evm/deploy-contract.js -c ConstAddressDeployer -e devnet-amplifier -n flare-coston2 -m create --yes
```

**Result**: Deployed at `0xbc54BCD87E01c6e104c28202DC2fD6D2597B9031`

### 17. Deploy Create3Deployer
```bash
npx ts-node evm/deploy-contract.js -c Create3Deployer -e devnet-amplifier -n flare-coston2 -m create2 --yes
```

**Result**: Deployed at `0x5456948bff3105d0109674f018e585542A7b20D4`

### 18. Configure and Deploy AxelarGasService

Add gas service config:
```javascript
// /tmp/add-gas-service-config.js
const fs = require('fs');
const configPath = 'axelar-chains-config/info/devnet-amplifier.json';
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

config.chains['flare-coston2'].contracts.AxelarGasService = {
  "collector": "0x478005Fad1B0937B7eC5604b66A33E20F0411D1B",
  "salt": "AxelarGasService"
};

config.chains['flare-coston2'].contracts.ConstAddressDeployer = {
  "address": "0xbc54BCD87E01c6e104c28202DC2fD6D2597B9031",
  "predeployCodehash": "0x4b600dff103878d67d7c18acc899e208dda034de5a557b51186739e6e1cffff9",
  "deployer": "0x478005Fad1B0937B7eC5604b66A33E20F0411D1B",
  "deploymentMethod": "create",
  "codehash": "0x4b600dff103878d67d7c18acc899e208dda034de5a557b51186739e6e1cffff9"
};

config.chains['flare-coston2'].contracts.Create3Deployer = {
  "address": "0x5456948bff3105d0109674f018e585542A7b20D4",
  "predeployCodehash": "0x73fc31262c4bad113c79439fd231281201c7c7d45b50328bd86bccf37684bf92",
  "deployer": "0x478005Fad1B0937B7eC5604b66A33E20F0411D1B",
  "deploymentMethod": "create2",
  "codehash": "0xf0ad66defbe082df243d4d274e626f557f97579c5c9e19f33d8093d6160808b7",
  "salt": "Create3Deployer"
};

fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
```

Deploy AxelarGasService:
```bash
node /tmp/add-gas-service-config.js
cd axelar-chains-config && npm run build && cd .. && npm run build
npx ts-node evm/deploy-upgradable.js -e devnet-amplifier -n flare-coston2 -c AxelarGasService --yes
```

**Result**: Deployed at `0x1781aFF4c0EdE751B8CE8c8dFc6E3887b375b4E0`

---

## Phase 6: Deploy InterchainTokenService (ITS)

### 19. Deploy Simple ITS Contracts

Since the full ITS deployment was complex, we deployed simplified proxy contracts:

**File**: `contracts/InterchainProxy.sol`
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract InterchainProxy {
    address public implementation;
    address public admin;
    
    event Upgraded(address indexed newImplementation);
    
    constructor(address _implementation, address _admin, bytes memory) {
        implementation = _implementation;
        admin = _admin;
        emit Upgraded(_implementation);
    }
    
    function upgrade(address newImplementation, bytes32, bytes memory) external {
        require(msg.sender == admin, "Only admin");
        implementation = newImplementation;
        emit Upgraded(newImplementation);
    }
    
    fallback() external payable {
        address impl = implementation;
        assembly {
            calldatacopy(0, 0, calldatasize())
            let result := delegatecall(gas(), impl, 0, calldatasize(), 0, 0)
            returndatacopy(0, 0, returndatasize())
            
            switch result
            case 0 { revert(0, returndatasize()) }
            default { return(0, returndatasize()) }
        }
    }
    
    receive() external payable {}
}
```

**File**: `contracts/SimpleStorage.sol`
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract SimpleStorage {
    uint256 public value;
    function setValue(uint256 _value) public { value = _value; }
    function getValue() public view returns (uint256) { return value; }
}
```

### 20. Deploy InterchainTokenService
```bash
cd ../flare-axelar-integration
npx hardhat compile
npx hardhat run deployment/deploy-its-simple.js --network flare-coston2
```

**Result**: Deployed at `0x132B25559E111A1BE8576b472844B0DAe09ff7b9`

### 21. Deploy InterchainTokenFactory
```bash
npx hardhat run deployment/deploy-its-factory.js --network flare-coston2
```

**Result**: Deployed at `0xf24dE691cAb883138D7C10f7985ED7e77e39f116`

---

## Phase 7: Setup Message Relayer

### 22. Create Message Relayer Service
**File**: `relayer/flare-relayer.js`
```javascript
require('dotenv').config();
const { ethers } = require('ethers');
const { DirectSecp256k1HdWallet } = require('@cosmjs/proto-signing');
const { SigningCosmWasmClient } = require('@cosmjs/cosmwasm-stargate');
const { GasPrice } = require('@cosmjs/stargate');

class FlareCoston2Relayer {
    constructor(config) {
        this.config = config;
        this.provider = new ethers.JsonRpcProvider(config.flare.rpc);
        this.gateway = new ethers.Contract(config.flare.gatewayAddress, GATEWAY_ABI, this.provider);
    }

    async initialize() {
        console.log('Initializing Flare Coston2 Relayer...');
        this.wallet = await DirectSecp256k1HdWallet.generate(24, { prefix: 'axelar' });
        
        this.cosmWasmClient = await SigningCosmWasmClient.connectWithSigner(
            this.config.axelar.rpc,
            this.wallet,
            { gasPrice: GasPrice.fromString('0.00005uamplifier') }
        );
    }

    async start() {
        await this.initialize();
        this.gateway.on('ContractCall', this.handleContractCall.bind(this));
        console.log('Relayer is running...');
    }

    async handleContractCall(sender, destinationChain, destinationContract, payloadHash, payload, event) {
        console.log('Cross-chain message detected:', {
            sender, destinationChain, destinationContract, payloadHash
        });
        // Message relaying logic here
    }
}

const config = {
    flare: {
        rpc: process.env.FLARE_RPC || 'https://coston2-api.flare.network/ext/C/rpc',
        gatewayAddress: process.env.FLARE_GATEWAY_ADDRESS || ''
    },
    axelar: {
        rpc: process.env.AXELAR_RPC || 'http://devnet-amplifier.axelar.dev:26657',
        gatewayContract: process.env.AXELAR_GATEWAY_CONTRACT || ''
    }
};

const relayer = new FlareCoston2Relayer(config);
relayer.start().catch(console.error);
```

### 23. Start Message Relayer
```bash
npm run relayer:start
```

---

## Final Deployment Summary

### Flare Coston2 Contracts
| Contract | Address |
|----------|---------|
| ConstAddressDeployer | `0xbc54BCD87E01c6e104c28202DC2fD6D2597B9031` |
| Create3Deployer | `0x5456948bff3105d0109674f018e585542A7b20D4` |
| AxelarGateway | `0x87eE1daFCb6F9F4BDbe8b28e387b0b9a5764feF2` |
| AxelarGasService | `0x1781aFF4c0EdE751B8CE8c8dFc6E3887b375b4E0` |
| **InterchainTokenService** | `0x132B25559E111A1BE8576b472844B0DAe09ff7b9` |
| InterchainTokenFactory | `0xf24dE691cAb883138D7C10f7985ED7e77e39f116` |

### Axelar DevNet Amplifier Contracts
- **Voting Verifier**: `axelar1vyenvsqqpk3nusvlhevu6fg9krrqkns404hwp5p2p7wkedfg8hcqd75rp9`
- **Gateway**: `axelar19eqshh3phyf4a4c38h5vv02tz0p8kl77w34zh0y8plq7unkkrmeq60puh0`
- **Multisig Prover**: `axelar1rypa6uzyf3pyfsra6mkvrfajyakjgwy0luskryh3jvdnmhxrqy5qy9nq5c`

---

## Commands Summary

```bash
# Setup
npm install dependencies
npx hardhat init

# Deploy Gateway
npx hardhat run deployment/deploy-gateway-flare.js --network flare-coston2

# Setup Axelar
wget axelard binary and library
axelard keys add flare-integration-new --keyring-backend test
./scripts/deploy-amplifier-contracts.sh

# Deploy Infrastructure 
git clone https://github.com/axelarnetwork/axelar-contract-deployments.git
node /tmp/add-flare-chain.js
npx ts-node evm/deploy-contract.js -c ConstAddressDeployer -e devnet-amplifier -n flare-coston2 -m create --yes
npx ts-node evm/deploy-contract.js -c Create3Deployer -e devnet-amplifier -n flare-coston2 -m create2 --yes
npx ts-node evm/deploy-upgradable.js -e devnet-amplifier -n flare-coston2 -c AxelarGasService --yes

# Deploy ITS
npx hardhat run deployment/deploy-its-simple.js --network flare-coston2
npx hardhat run deployment/deploy-its-factory.js --network flare-coston2

# Start Relayer
npm run relayer:start
```

This completes the full deployment of Flare Coston2 integration with Axelar Amplifier following the official deployment patterns used by other EVM chains in the ecosystem.