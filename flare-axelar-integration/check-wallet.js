const { ethers } = require('ethers');
require('dotenv').config();

async function checkWallet() {
    console.log('=== Wallet Information ===');
    
    // Create wallet from private key
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY);
    console.log('Address:', wallet.address);
    
    // Check Flare Coston2 balance
    const flareProvider = new ethers.JsonRpcProvider(process.env.FLARE_RPC);
    const flareBalance = await flareProvider.getBalance(wallet.address);
    console.log('Flare Coston2 Balance:', ethers.formatEther(flareBalance), 'C2FLR');
    
    console.log('\nFunding Instructions:');
    console.log('1. Flare Coston2: https://faucet.flare.network/coston2');
    console.log('2. Axelar DevNet: Join Discord and use: !faucet devnet-amplifier', wallet.address);
    
    if (parseFloat(ethers.formatEther(flareBalance)) > 0) {
        console.log('\n✅ Flare Coston2 wallet is funded! Ready to deploy.');
    } else {
        console.log('\n❌ Flare Coston2 wallet needs funding before deployment.');
    }
}

checkWallet().catch(console.error);