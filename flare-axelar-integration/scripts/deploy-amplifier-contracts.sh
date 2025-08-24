#!/bin/bash

# Flare Coston2 - Axelar Amplifier Integration
# Deploy contracts on Axelar DevNet

set -e

echo "====================================="
echo "Flare Coston2 - Axelar Integration"
echo "====================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Set up axelard environment
export PATH=$PATH:~/bin
export LD_LIBRARY_PATH=$LD_LIBRARY_PATH:~/bin
AXELARD_CMD="~/bin/axelard"

# Check if axelard is installed
if [ ! -f ~/bin/axelard ]; then
    echo -e "${RED}Error: axelard is not installed${NC}"
    echo "Please install axelard first: https://docs.axelar.dev/node/config-node"
    exit 1
fi

# Load environment variables
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
else
    echo -e "${YELLOW}Warning: .env file not found${NC}"
fi

# Configuration
CHAIN_ID="devnet-amplifier"
NODE="http://devnet-amplifier.axelar.dev:26657"
GAS_PRICES="0.00005uamplifier"
KEYRING="test"

# Contract Code IDs (DevNet)
VERIFIER_CODE_ID=854
GATEWAY_CODE_ID=848
PROVER_CODE_ID=855

# Fixed addresses
GOVERNANCE_ADDRESS="axelar1zlr7e5qf3sz7yf890rkh9tcnu87234k6k7ytd9"
SERVICE_REGISTRY="axelar1c9fkszt5lq34vvvlat3fxj6yv7ejtqapz04e97vtc9m5z9cwnamq8zjlhz"
ROUTER_ADDRESS="axelar14jjdxqhuxk803e9pq64w4fgf385y86xxhkpzswe9crmu6vxycezst0zq8y"
MULTISIG_ADDRESS="axelar19jxy26z0qnnspa45y5nru0l5rmy9d637z5km2ndjxthfxf5qaswst9290r"
COORDINATOR_ADDRESS="axelar1m2498n4h2tskcsmssjnzswl5e6eflmqnh487ds47yxyu6y5h4zuqr9zk4g"
REWARDS_ADDRESS="axelar1vaj9sfzc3z0gpel90wu4ljutncutv0wuhvvwfsh30rqxq422z89qnd989l"

echo -e "${GREEN}Configuration:${NC}"
echo "Chain ID: $CHAIN_ID"
echo "Node: $NODE"
echo "Wallet: ${WALLET_NAME:-flare-integration}"
echo ""

# Check wallet balance
echo "Checking wallet balance..."
WALLET_ADDRESS=$(PATH=$PATH:~/bin LD_LIBRARY_PATH=$LD_LIBRARY_PATH:~/bin ~/bin/axelard keys show ${WALLET_NAME:-flare-integration} -a --keyring-backend $KEYRING 2>/dev/null || echo "")

if [ -z "$WALLET_ADDRESS" ]; then
    echo -e "${YELLOW}Wallet not found. Creating new wallet...${NC}"
    axelard keys add ${WALLET_NAME:-flare-integration} --keyring-backend $KEYRING
    WALLET_ADDRESS=$(axelard keys show ${WALLET_NAME:-flare-integration} -a --keyring-backend $KEYRING)
    echo -e "${GREEN}Wallet created: $WALLET_ADDRESS${NC}"
    echo -e "${YELLOW}Please fund this wallet using the Discord faucet:${NC}"
    echo "!faucet devnet-amplifier $WALLET_ADDRESS"
    exit 0
fi

echo "Wallet address: $WALLET_ADDRESS"

# Check balance
BALANCE=$(axelard q bank balances $WALLET_ADDRESS --node $NODE -o json 2>/dev/null | jq -r '.balances[] | select(.denom=="uamplifier") | .amount' || echo "0")
if [ "$BALANCE" -eq "0" ]; then
    echo -e "${RED}Error: Wallet has no balance${NC}"
    echo "Please fund the wallet using: !faucet devnet-amplifier $WALLET_ADDRESS"
    exit 1
fi
echo "Balance: $((BALANCE / 1000000)) AMPLIFIER"

# Get Flare Gateway address
if [ -z "$FLARE_GATEWAY_ADDRESS" ]; then
    echo -e "${YELLOW}FLARE_GATEWAY_ADDRESS not set in .env${NC}"
    read -p "Enter Flare Gateway address (0x...): " FLARE_GATEWAY_ADDRESS
fi

echo ""
echo "====================================="
echo "Deploying Contracts"
echo "====================================="

# 1. Deploy Voting Verifier
echo -e "\n${GREEN}1. Instantiating Voting Verifier...${NC}"

VERIFIER_MSG=$(cat <<EOF
{
  "governance_address": "$GOVERNANCE_ADDRESS",
  "service_registry_address": "$SERVICE_REGISTRY",
  "service_name": "validators",
  "source_gateway_address": "$FLARE_GATEWAY_ADDRESS",
  "voting_threshold": ["1", "1"],
  "block_expiry": "10",
  "confirmation_height": 1,
  "source_chain": "flare-coston2",
  "rewards_address": "$REWARDS_ADDRESS",
  "msg_id_format": "hex_tx_hash_and_event_index",
  "address_format": "eip55"
}
EOF
)

echo "Instantiating verifier contract..."
VERIFIER_TX=$(axelard tx wasm instantiate $VERIFIER_CODE_ID "$VERIFIER_MSG" \
    --keyring-backend $KEYRING \
    --from ${WALLET_NAME:-flare-integration} \
    --gas auto --gas-adjustment 1.5 --gas-prices $GAS_PRICES \
    --chain-id $CHAIN_ID \
    --node $NODE \
    --label "flare-coston2-voting-verifier-$(date +%s)" \
    --admin $WALLET_ADDRESS \
    -y -o json)

VERIFIER_TX_HASH=$(echo $VERIFIER_TX | jq -r '.txhash')
echo "Transaction hash: $VERIFIER_TX_HASH"

# Wait for transaction
sleep 10

# Get contract address
VERIFIER_ADDRESS=$(axelard q tx $VERIFIER_TX_HASH --node $NODE -o json | jq -r '.logs[0].events[] | select(.type=="instantiate") | .attributes[] | select(.key=="_contract_address") | .value')
echo -e "${GREEN}Verifier deployed at: $VERIFIER_ADDRESS${NC}"

# 2. Deploy Gateway
echo -e "\n${GREEN}2. Instantiating Gateway...${NC}"

GATEWAY_MSG=$(cat <<EOF
{
  "verifier_address": "$VERIFIER_ADDRESS",
  "router_address": "$ROUTER_ADDRESS"
}
EOF
)

echo "Instantiating gateway contract..."
GATEWAY_TX=$(axelard tx wasm instantiate $GATEWAY_CODE_ID "$GATEWAY_MSG" \
    --keyring-backend $KEYRING \
    --from ${WALLET_NAME:-flare-integration} \
    --gas auto --gas-adjustment 1.5 --gas-prices $GAS_PRICES \
    --chain-id $CHAIN_ID \
    --node $NODE \
    --label "flare-coston2-gateway-$(date +%s)" \
    --admin $WALLET_ADDRESS \
    -y -o json)

GATEWAY_TX_HASH=$(echo $GATEWAY_TX | jq -r '.txhash')
echo "Transaction hash: $GATEWAY_TX_HASH"

sleep 10

GATEWAY_ADDRESS=$(axelard q tx $GATEWAY_TX_HASH --node $NODE -o json | jq -r '.logs[0].events[] | select(.type=="instantiate") | .attributes[] | select(.key=="_contract_address") | .value')
echo -e "${GREEN}Gateway deployed at: $GATEWAY_ADDRESS${NC}"

# 3. Deploy Multisig Prover
echo -e "\n${GREEN}3. Instantiating Multisig Prover...${NC}"

# Calculate domain separator (you'll need to calculate this based on your setup)
DOMAIN_SEPARATOR=$(echo -n "flare-coston2" | sha256sum | cut -d' ' -f1)

PROVER_MSG=$(cat <<EOF
{
  "admin_address": "$WALLET_ADDRESS",
  "governance_address": "$GOVERNANCE_ADDRESS",
  "gateway_address": "$GATEWAY_ADDRESS",
  "multisig_address": "$MULTISIG_ADDRESS",
  "coordinator_address": "$COORDINATOR_ADDRESS",
  "service_registry_address": "$SERVICE_REGISTRY",
  "voting_verifier_address": "$VERIFIER_ADDRESS",
  "signing_threshold": ["1", "1"],
  "service_name": "validators",
  "chain_name": "flare-coston2",
  "verifier_set_diff_threshold": 1,
  "encoder": "abi",
  "key_type": "ecdsa",
  "domain_separator": "$DOMAIN_SEPARATOR"
}
EOF
)

echo "Instantiating prover contract..."
PROVER_TX=$(axelard tx wasm instantiate $PROVER_CODE_ID "$PROVER_MSG" \
    --keyring-backend $KEYRING \
    --from ${WALLET_NAME:-flare-integration} \
    --gas auto --gas-adjustment 1.5 --gas-prices $GAS_PRICES \
    --chain-id $CHAIN_ID \
    --node $NODE \
    --label "flare-coston2-prover-$(date +%s)" \
    --admin $WALLET_ADDRESS \
    -y -o json)

PROVER_TX_HASH=$(echo $PROVER_TX | jq -r '.txhash')
echo "Transaction hash: $PROVER_TX_HASH"

sleep 10

PROVER_ADDRESS=$(axelard q tx $PROVER_TX_HASH --node $NODE -o json | jq -r '.logs[0].events[] | select(.type=="instantiate") | .attributes[] | select(.key=="_contract_address") | .value')
echo -e "${GREEN}Prover deployed at: $PROVER_ADDRESS${NC}"

# Save deployment info
echo ""
echo "====================================="
echo "Deployment Complete!"
echo "====================================="

DEPLOYMENT_FILE="deployment-axelar-$(date +%Y%m%d-%H%M%S).json"

cat > $DEPLOYMENT_FILE <<EOF
{
  "network": "devnet-amplifier",
  "chain": "flare-coston2",
  "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "deployer": "$WALLET_ADDRESS",
  "contracts": {
    "flare_gateway": "$FLARE_GATEWAY_ADDRESS",
    "voting_verifier": "$VERIFIER_ADDRESS",
    "gateway": "$GATEWAY_ADDRESS",
    "multisig_prover": "$PROVER_ADDRESS"
  },
  "code_ids": {
    "verifier": $VERIFIER_CODE_ID,
    "gateway": $GATEWAY_CODE_ID,
    "prover": $PROVER_CODE_ID
  }
}
EOF

echo -e "${GREEN}Deployment info saved to: $DEPLOYMENT_FILE${NC}"

echo ""
echo "Next steps:"
echo "1. Submit whitelist request: https://docs.google.com/forms/d/e/1FAIpQLSchD7P1WfdSCQfaZAoqX7DyqJOqYKxXle47yrueTbOgkKQDiQ/viewform"
echo "2. Set up verifiers for flare-coston2"
echo "3. Start the relayer with: npm run relayer:start"
echo "4. Test the integration"

# Update .env file with contract addresses
echo ""
echo "Add these to your .env file:"
echo "AXELAR_VERIFIER_ADDRESS=$VERIFIER_ADDRESS"
echo "AXELAR_GATEWAY_CONTRACT=$GATEWAY_ADDRESS"
echo "AXELAR_PROVER_ADDRESS=$PROVER_ADDRESS"