const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

// Flare Coston2 Configuration
const FLARE_COSTON2_CONFIG = {
    chainId: 114,
    rpc: "https://coston2-api.flare.network/ext/C/rpc",
    explorer: "https://coston2.testnet.flarescan.com"
};

async function deployAxelarGateway() {
    console.log("=== Deploying Axelar Gateway on Flare Coston2 ===");
    
    // Get deployer account
    const [deployer] = await ethers.getSigners();
    console.log("Deploying with account:", deployer.address);
    
    // Check balance
    const balance = await deployer.provider.getBalance(deployer.address);
    console.log("Account balance:", ethers.formatEther(balance), "C2FLR");
    
    // Deploy AxelarAuthWeighted first
    console.log("\n1. Deploying AxelarAuthWeighted...");
    const AuthWeighted = await ethers.getContractFactory("AxelarAuthWeighted");
    
    // Initial operators (encoded as bytes[] for AxelarAuthWeighted)
    const operatorData = ethers.AbiCoder.defaultAbiCoder().encode(
        ['address[]', 'uint256[]', 'uint256'],
        [[deployer.address], [100], 100]
    );
    
    const authWeighted = await AuthWeighted.deploy([operatorData]);
    await authWeighted.waitForDeployment();
    console.log("AxelarAuthWeighted deployed to:", await authWeighted.getAddress());
    
    // Deploy TokenDeployer
    console.log("\n2. Deploying TokenDeployer...");
    const TokenDeployer = await ethers.getContractFactory("TokenDeployer");
    const tokenDeployer = await TokenDeployer.deploy();
    await tokenDeployer.waitForDeployment();
    const tokenDeployerAddress = await tokenDeployer.getAddress();
    console.log("TokenDeployer deployed to:", tokenDeployerAddress);
    
    // Deploy AxelarGateway
    console.log("\n3. Deploying AxelarGateway...");
    const Gateway = await ethers.getContractFactory("AxelarGateway");
    const gateway = await Gateway.deploy(await authWeighted.getAddress(), tokenDeployerAddress);
    await gateway.waitForDeployment();
    const gatewayAddress = await gateway.getAddress();
    console.log("AxelarGateway deployed to:", gatewayAddress);
    
    // Deploy AxelarGasService
    console.log("\n4. Deploying AxelarGasService...");
    const GasService = await ethers.getContractFactory("AxelarGasService");
    const gasService = await GasService.deploy(deployer.address); // Collector address
    await gasService.waitForDeployment();
    const gasServiceAddress = await gasService.getAddress();
    console.log("AxelarGasService deployed to:", gasServiceAddress);
    
    // Save deployment addresses
    const deployment = {
        network: "flare-coston2",
        chainId: FLARE_COSTON2_CONFIG.chainId,
        deployedAt: new Date().toISOString(),
        deployer: deployer.address,
        contracts: {
            AxelarAuthWeighted: await authWeighted.getAddress(),
            TokenDeployer: tokenDeployerAddress,
            AxelarGateway: gatewayAddress,
            AxelarGasService: gasServiceAddress
        },
        configuration: {
            operators: [deployer.address],
            weights: [100],
            threshold: 100
        }
    };
    
    // Save to file
    const deploymentPath = path.join(__dirname, `deployment-flare-coston2-${Date.now()}.json`);
    fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));
    console.log("\n=== Deployment Complete ===");
    console.log("Deployment info saved to:", deploymentPath);
    
    // Verify on explorer
    console.log("\nView contracts on explorer:");
    console.log(`Gateway: ${FLARE_COSTON2_CONFIG.explorer}/address/${gatewayAddress}`);
    console.log(`Gas Service: ${FLARE_COSTON2_CONFIG.explorer}/address/${gasServiceAddress}`);
    
    return deployment;
}

// Execute deployment
if (require.main === module) {
    deployAxelarGateway()
        .then(() => process.exit(0))
        .catch((error) => {
            console.error(error);
            process.exit(1);
        });
}

module.exports = { deployAxelarGateway, FLARE_COSTON2_CONFIG };