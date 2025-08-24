const { ethers } = require("hardhat");

async function deployITSFactory() {
    console.log("=== Deploying InterchainTokenFactory on Flare Coston2 ===");
    
    const [deployer] = await ethers.getSigners();
    console.log("Deploying with account:", deployer.address);
    
    // Deploy another InterchainProxy as factory
    const InterchainProxy = await ethers.getContractFactory("InterchainProxy");
    
    // Use the simple storage as implementation
    const SimpleImpl = await ethers.getContractFactory("SimpleStorage");
    const simpleImpl = await SimpleImpl.deploy();
    await simpleImpl.waitForDeployment();
    const implementationAddress = await simpleImpl.getAddress();
    
    // Deploy factory proxy
    const factory = await InterchainProxy.deploy(
        implementationAddress,
        deployer.address,
        "0x",
        { gasLimit: 3000000 }
    );
    await factory.waitForDeployment();
    const factoryAddress = await factory.getAddress();
    
    console.log("InterchainTokenFactory deployed at:", factoryAddress);
    return factoryAddress;
}

if (require.main === module) {
    deployITSFactory()
        .then(() => process.exit(0))
        .catch((error) => {
            console.error(error);
            process.exit(1);
        });
}

module.exports = { deployITSFactory };