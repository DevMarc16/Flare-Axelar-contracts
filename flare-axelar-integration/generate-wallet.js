const { ethers } = require('ethers');

// Generate a new wallet
const wallet = ethers.Wallet.createRandom();

console.log('=== New Wallet Generated ===');
console.log('Address:', wallet.address);
console.log('Private Key:', wallet.privateKey);
console.log('Mnemonic:', wallet.mnemonic.phrase);
console.log('');
console.log('Add this to your .env file:');
console.log(`PRIVATE_KEY=${wallet.privateKey.slice(2)}`); // Remove 0x prefix
console.log(`AXELAR_MNEMONIC="${wallet.mnemonic.phrase}"`);
console.log('');
console.log('Fund this address on:');
console.log('Flare Coston2: https://faucet.flare.network/coston2');
console.log('Axelar DevNet: Discord #faucet channel');
console.log(`!faucet devnet-amplifier ${wallet.address}`);