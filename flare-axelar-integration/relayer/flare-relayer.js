require('dotenv').config();
const { ethers } = require('ethers');
const axios = require('axios');
const { SigningCosmWasmClient } = require('@cosmjs/cosmwasm-stargate');
const { DirectSecp256k1HdWallet } = require('@cosmjs/proto-signing');
const { GasPrice } = require('@cosmjs/stargate');

// Gateway ABI for event listening
const GATEWAY_ABI = [
    "event ContractCall(address indexed sender, string destinationChain, string destinationContractAddress, bytes32 indexed payloadHash, bytes payload)",
    "event ContractCallWithToken(address indexed sender, string destinationChain, string destinationContractAddress, bytes32 indexed payloadHash, bytes payload, string symbol, uint256 amount)",
    "event Executed(bytes32 indexed commandId)",
    "event TokenDeployed(string symbol, address tokenAddresses)",
    "event TokenMintLimitUpdated(string symbol, uint256 limit)",
    "event TokenSent(address indexed sender, string destinationChain, string destinationAddress, string symbol, uint256 amount)",
    "event OperatorshipTransferred(bytes newOperatorsData)",
    "event Upgraded(address indexed implementation)"
];

class FlareCoston2Relayer {
    constructor(config) {
        this.config = config;
        this.provider = new ethers.JsonRpcProvider(config.flare.rpc);
        this.gateway = new ethers.Contract(config.flare.gatewayAddress, GATEWAY_ABI, this.provider);
        this.cosmWasmClient = null;
        this.wallet = null;
        this.lastProcessedBlock = 0;
        this.pendingMessages = new Map();
    }

    async initialize() {
        console.log('Initializing Flare Coston2 Relayer...');
        
        // For now, create a temporary wallet for testing
        // In production, this should use the actual funded wallet
        console.log('Creating temporary wallet for relayer testing...');
        this.wallet = await DirectSecp256k1HdWallet.generate(24, { prefix: 'axelar' });
        console.log('Note: Using temporary wallet. For production, integrate with axelard keyring.');
        
        // Connect to Axelar
        this.cosmWasmClient = await SigningCosmWasmClient.connectWithSigner(
            this.config.axelar.rpc,
            this.wallet,
            {
                gasPrice: GasPrice.fromString('0.00005uamplifier')
            }
        );
        
        const [account] = await this.wallet.getAccounts();
        console.log('Axelar account:', account.address);
        
        // Get starting block
        this.lastProcessedBlock = await this.provider.getBlockNumber();
        console.log('Starting from block:', this.lastProcessedBlock);
        
        console.log('Relayer initialized successfully');
    }

    async start() {
        await this.initialize();
        
        console.log('Starting event listeners...');
        
        // Listen for ContractCall events
        this.gateway.on('ContractCall', async (sender, destinationChain, destinationAddress, payloadHash, payload, event) => {
            console.log('ContractCall event detected:');
            console.log({
                sender,
                destinationChain,
                destinationAddress,
                payloadHash: payloadHash,
                txHash: event.transactionHash,
                logIndex: event.logIndex
            });
            
            await this.handleContractCall({
                messageId: `${event.transactionHash}-${event.logIndex}`,
                sender,
                destinationChain,
                destinationAddress,
                payloadHash,
                payload,
                blockNumber: event.blockNumber,
                transactionHash: event.transactionHash,
                logIndex: event.logIndex
            });
        });
        
        // Listen for ContractCallWithToken events
        this.gateway.on('ContractCallWithToken', async (sender, destinationChain, destinationAddress, payloadHash, payload, symbol, amount, event) => {
            console.log('ContractCallWithToken event detected:');
            console.log({
                sender,
                destinationChain,
                destinationAddress,
                payloadHash: payloadHash,
                symbol,
                amount: amount.toString(),
                txHash: event.transactionHash
            });
            
            await this.handleContractCallWithToken({
                messageId: `${event.transactionHash}-${event.logIndex}`,
                sender,
                destinationChain,
                destinationAddress,
                payloadHash,
                payload,
                symbol,
                amount: amount.toString(),
                blockNumber: event.blockNumber,
                transactionHash: event.transactionHash,
                logIndex: event.logIndex
            });
        });
        
        // Process pending messages periodically
        setInterval(() => this.processPendingMessages(), 30000); // Every 30 seconds
        
        // Health check
        setInterval(() => this.healthCheck(), 60000); // Every minute
        
        console.log('Relayer is running...');
    }

    async handleContractCall(event) {
        try {
            // Wait for confirmations
            await this.waitForConfirmations(event.blockNumber);
            
            // Prepare message for Axelar
            const message = {
                cc_id: {
                    source_chain: "flare-coston2",
                    message_id: event.messageId
                },
                destination_chain: event.destinationChain,
                destination_address: event.destinationAddress,
                source_address: event.sender,
                payload_hash: event.payloadHash
            };
            
            // Add to pending messages
            this.pendingMessages.set(event.messageId, {
                message,
                attempts: 0,
                timestamp: Date.now()
            });
            
            // Try to relay immediately
            await this.relayToAxelar(event.messageId);
            
        } catch (error) {
            console.error('Error handling ContractCall:', error);
        }
    }

    async handleContractCallWithToken(event) {
        try {
            // Similar to handleContractCall but with token info
            await this.waitForConfirmations(event.blockNumber);
            
            const message = {
                cc_id: {
                    source_chain: "flare-coston2",
                    message_id: event.messageId
                },
                destination_chain: event.destinationChain,
                destination_address: event.destinationAddress,
                source_address: event.sender,
                payload_hash: event.payloadHash,
                // Additional token info
                token: {
                    symbol: event.symbol,
                    amount: event.amount
                }
            };
            
            this.pendingMessages.set(event.messageId, {
                message,
                attempts: 0,
                timestamp: Date.now()
            });
            
            await this.relayToAxelar(event.messageId);
            
        } catch (error) {
            console.error('Error handling ContractCallWithToken:', error);
        }
    }

    async waitForConfirmations(blockNumber, confirmations = 5) {
        console.log(`Waiting for ${confirmations} confirmations...`);
        while (true) {
            const currentBlock = await this.provider.getBlockNumber();
            if (currentBlock >= blockNumber + confirmations) {
                break;
            }
            await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
        }
        console.log('Confirmations received');
    }

    async relayToAxelar(messageId) {
        const pending = this.pendingMessages.get(messageId);
        if (!pending) return;
        
        try {
            console.log(`Relaying message ${messageId} to Axelar...`);
            
            const [account] = await this.wallet.getAccounts();
            
            // Call verify_messages on the Gateway contract
            const verifyMsg = {
                verify_messages: [pending.message]
            };
            
            const result = await this.cosmWasmClient.execute(
                account.address,
                this.config.axelar.gatewayContract,
                verifyMsg,
                'auto',
                'Verify message from Flare Coston2'
            );
            
            console.log('Message verified:', result.transactionHash);
            
            // Wait a bit for verification to process
            await new Promise(resolve => setTimeout(resolve, 10000));
            
            // Now route the message
            const routeMsg = {
                route_messages: [pending.message]
            };
            
            const routeResult = await this.cosmWasmClient.execute(
                account.address,
                this.config.axelar.gatewayContract,
                routeMsg,
                'auto',
                'Route message from Flare Coston2'
            );
            
            console.log('Message routed:', routeResult.transactionHash);
            
            // Remove from pending
            this.pendingMessages.delete(messageId);
            
            // Log success
            await this.logSuccess(messageId, result.transactionHash, routeResult.transactionHash);
            
        } catch (error) {
            console.error(`Error relaying message ${messageId}:`, error);
            
            // Increment attempts
            pending.attempts++;
            
            // Retry logic
            if (pending.attempts < 5) {
                console.log(`Will retry message ${messageId} (attempt ${pending.attempts + 1}/5)`);
            } else {
                console.error(`Max retries reached for message ${messageId}`);
                this.pendingMessages.delete(messageId);
                await this.logFailure(messageId, error);
            }
        }
    }

    async processPendingMessages() {
        for (const [messageId, pending] of this.pendingMessages.entries()) {
            // Skip if recently attempted
            if (Date.now() - pending.timestamp < 30000) continue;
            
            // Update timestamp and retry
            pending.timestamp = Date.now();
            await this.relayToAxelar(messageId);
        }
    }

    async healthCheck() {
        try {
            const blockNumber = await this.provider.getBlockNumber();
            const balance = await this.getAxelarBalance();
            
            console.log('Health Check:', {
                flareBlock: blockNumber,
                axelarBalance: balance,
                pendingMessages: this.pendingMessages.size,
                uptime: process.uptime()
            });
            
            // Alert if balance is low
            if (parseFloat(balance) < 0.1) {
                console.warn('WARNING: Axelar balance is low!');
            }
            
        } catch (error) {
            console.error('Health check failed:', error);
        }
    }

    async getAxelarBalance() {
        const [account] = await this.wallet.getAccounts();
        const balance = await this.cosmWasmClient.getBalance(account.address, 'uamplifier');
        return (parseInt(balance.amount) / 1000000).toFixed(6);
    }

    async logSuccess(messageId, verifyTx, routeTx) {
        // Log to file or database
        console.log('SUCCESS:', {
            messageId,
            verifyTx,
            routeTx,
            timestamp: new Date().toISOString()
        });
    }

    async logFailure(messageId, error) {
        // Log to file or database
        console.error('FAILURE:', {
            messageId,
            error: error.message,
            timestamp: new Date().toISOString()
        });
    }

    async stop() {
        console.log('Stopping relayer...');
        this.gateway.removeAllListeners();
        console.log('Relayer stopped');
    }
}

// Configuration
const config = {
    flare: {
        rpc: process.env.FLARE_RPC || 'https://coston2-api.flare.network/ext/C/rpc',
        gatewayAddress: process.env.FLARE_GATEWAY_ADDRESS || ''
    },
    axelar: {
        rpc: process.env.AXELAR_RPC || 'http://devnet-amplifier.axelar.dev:26657',
        gatewayContract: process.env.AXELAR_GATEWAY_CONTRACT || '',
        mnemonic: process.env.AXELAR_MNEMONIC || ''
    }
};

// Start relayer if run directly
if (require.main === module) {
    const relayer = new FlareCoston2Relayer(config);
    
    // Handle shutdown gracefully
    process.on('SIGINT', async () => {
        await relayer.stop();
        process.exit(0);
    });
    
    relayer.start().catch(console.error);
}

module.exports = FlareCoston2Relayer;