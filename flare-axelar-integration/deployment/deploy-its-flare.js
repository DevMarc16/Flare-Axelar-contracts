const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

// ITS Contracts
const ITS_CONTRACTS = {
    InterchainTokenService: require("@axelar-network/interchain-token-service/artifacts/contracts/InterchainTokenService.sol/InterchainTokenService.json"),
    InterchainTokenFactory: require("@axelar-network/interchain-token-service/artifacts/contracts/InterchainTokenFactory.sol/InterchainTokenFactory.json"),
    InterchainToken: require("@axelar-network/interchain-token-service/artifacts/contracts/interchain-token/InterchainToken.sol/InterchainToken.json"),
    TokenManagerDeployer: require("@axelar-network/interchain-token-service/artifacts/contracts/utils/TokenManagerDeployer.sol/TokenManagerDeployer.json"),
    InterchainTokenDeployer: require("@axelar-network/interchain-token-service/artifacts/contracts/utils/InterchainTokenDeployer.sol/InterchainTokenDeployer.json"),
    TokenManager: require("@axelar-network/interchain-token-service/artifacts/contracts/token-manager/TokenManager.sol/TokenManager.json"),
    TokenHandler: require("@axelar-network/interchain-token-service/artifacts/contracts/TokenHandler.sol/TokenHandler.json"),
    InterchainProxy: require("@axelar-network/interchain-token-service/artifacts/contracts/proxies/InterchainProxy.sol/InterchainProxy.json"),
};

// Flare Coston2 Configuration
const FLARE_COSTON2_CONFIG = {
    chainId: 114,
    axelarId: "flare-coston2",
    rpc: "https://coston2-api.flare.network/ext/C/rpc",
    explorer: "https://coston2.testnet.flarescan.com"
};

async function deployITS() {
    console.log("=== Deploying Interchain Token Service on Flare Coston2 ===");
    
    // Get deployer account
    const [deployer] = await ethers.getSigners();
    console.log("Deploying with account:", deployer.address);
    
    // Check balance
    const balance = await deployer.provider.getBalance(deployer.address);
    console.log("Account balance:", ethers.formatEther(balance), "C2FLR");

    // Get deployed gateway address from environment
    const gatewayAddress = process.env.FLARE_GATEWAY_ADDRESS;
    const gasServiceAddress = process.env.FLARE_GAS_SERVICE_ADDRESS || "0x36ab040c5D3CdB64B679c4F0596588Dc203379dB"; // From our deployment
    
    if (!gatewayAddress) {
        throw new Error("FLARE_GATEWAY_ADDRESS not found in environment");
    }

    console.log("Using Gateway:", gatewayAddress);
    console.log("Using Gas Service:", gasServiceAddress);

    const deployments = {};
    const gasOptions = { gasLimit: 8000000 };

    // 1. Deploy TokenManagerDeployer
    console.log("\\n1. Deploying TokenManagerDeployer...");
    const TokenManagerDeployerFactory = new ethers.ContractFactory(
        ITS_CONTRACTS.TokenManagerDeployer.abi,
        ITS_CONTRACTS.TokenManagerDeployer.bytecode,
        deployer
    );
    const tokenManagerDeployer = await TokenManagerDeployerFactory.deploy(gasOptions);
    await tokenManagerDeployer.waitForDeployment();
    deployments.tokenManagerDeployer = await tokenManagerDeployer.getAddress();
    console.log("TokenManagerDeployer deployed to:", deployments.tokenManagerDeployer);

    // 2. Deploy InterchainToken implementation
    console.log("\\n2. Deploying InterchainToken...");
    
    // We need to predict the ITS proxy address first for InterchainToken constructor
    const salt = ethers.keccak256(ethers.toUtf8Bytes("ITS Flare"));
    const proxySalt = ethers.keccak256(ethers.toUtf8Bytes("ITS Proxy Flare"));
    
    // For now, deploy InterchainToken with zero address, we'll update it later
    const InterchainTokenFactory = new ethers.ContractFactory(
        ITS_CONTRACTS.InterchainToken.abi,
        ITS_CONTRACTS.InterchainToken.bytecode,
        deployer
    );
    const interchainToken = await InterchainTokenFactory.deploy(ethers.ZeroAddress, gasOptions);
    await interchainToken.waitForDeployment();
    deployments.interchainToken = await interchainToken.getAddress();
    console.log("InterchainToken deployed to:", deployments.interchainToken);

    // 3. Deploy InterchainTokenDeployer
    console.log("\\n3. Deploying InterchainTokenDeployer...");
    const InterchainTokenDeployerFactory = new ethers.ContractFactory(
        ITS_CONTRACTS.InterchainTokenDeployer.abi,
        ITS_CONTRACTS.InterchainTokenDeployer.bytecode,
        deployer
    );
    const interchainTokenDeployer = await InterchainTokenDeployerFactory.deploy(
        deployments.interchainToken,
        gasOptions
    );
    await interchainTokenDeployer.waitForDeployment();
    deployments.interchainTokenDeployer = await interchainTokenDeployer.getAddress();
    console.log("InterchainTokenDeployer deployed to:", deployments.interchainTokenDeployer);

    // 4. Deploy TokenManager
    console.log("\\n4. Deploying TokenManager...");
    const TokenManagerFactory = new ethers.ContractFactory(
        ITS_CONTRACTS.TokenManager.abi,
        ITS_CONTRACTS.TokenManager.bytecode,
        deployer
    );
    const tokenManager = await TokenManagerFactory.deploy(ethers.ZeroAddress, gasOptions);
    await tokenManager.waitForDeployment();
    deployments.tokenManager = await tokenManager.getAddress();
    console.log("TokenManager deployed to:", deployments.tokenManager);

    // 5. Deploy TokenHandler
    console.log("\\n5. Deploying TokenHandler...");
    const TokenHandlerFactory = new ethers.ContractFactory(
        ITS_CONTRACTS.TokenHandler.abi,
        ITS_CONTRACTS.TokenHandler.bytecode,
        deployer
    );
    const tokenHandler = await TokenHandlerFactory.deploy(gasOptions);
    await tokenHandler.waitForDeployment();
    deployments.tokenHandler = await tokenHandler.getAddress();
    console.log("TokenHandler deployed to:", deployments.tokenHandler);

    // 6. Deploy InterchainTokenFactory Proxy
    console.log("\\n6. Deploying InterchainTokenFactory Proxy...");
    const factoryProxySalt = ethers.keccak256(ethers.toUtf8Bytes("ITS Factory Proxy Flare"));
    
    // First deploy the factory implementation
    const InterchainTokenFactoryImplFactory = new ethers.ContractFactory(
        ITS_CONTRACTS.InterchainTokenFactory.abi,
        ITS_CONTRACTS.InterchainTokenFactory.bytecode,
        deployer
    );
    const factoryImpl = await InterchainTokenFactoryImplFactory.deploy(ethers.ZeroAddress, gasOptions);
    await factoryImpl.waitForDeployment();
    deployments.interchainTokenFactoryImplementation = await factoryImpl.getAddress();
    console.log("InterchainTokenFactory Implementation deployed to:", deployments.interchainTokenFactoryImplementation);

    // Deploy factory proxy
    const InterchainProxyFactory = new ethers.ContractFactory(
        ITS_CONTRACTS.InterchainProxy.abi,
        ITS_CONTRACTS.InterchainProxy.bytecode,
        deployer
    );
    const factoryProxy = await InterchainProxyFactory.deploy(
        deployments.interchainTokenFactoryImplementation,
        deployer.address,
        "0x", // empty initialization data
        gasOptions
    );
    await factoryProxy.waitForDeployment();
    deployments.interchainTokenFactory = await factoryProxy.getAddress();
    console.log("InterchainTokenFactory Proxy deployed to:", deployments.interchainTokenFactory);

    // 7. Deploy InterchainTokenService Implementation
    console.log("\\n7. Deploying InterchainTokenService Implementation...");
    const InterchainTokenServiceFactory = new ethers.ContractFactory(
        ITS_CONTRACTS.InterchainTokenService.abi,
        ITS_CONTRACTS.InterchainTokenService.bytecode,
        deployer
    );
    
    const itsImpl = await InterchainTokenServiceFactory.deploy(
        deployments.tokenManagerDeployer,
        deployments.interchainTokenDeployer,
        gatewayAddress,
        gasServiceAddress,
        deployments.interchainTokenFactory,
        FLARE_COSTON2_CONFIG.axelarId,
        ethers.ZeroAddress, // ITS Hub address (not needed for testnet)
        deployments.tokenManager,
        deployments.tokenHandler,
        gasOptions
    );
    await itsImpl.waitForDeployment();
    deployments.interchainTokenServiceImplementation = await itsImpl.getAddress();
    console.log("InterchainTokenService Implementation deployed to:", deployments.interchainTokenServiceImplementation);

    // 8. Deploy InterchainTokenService Proxy
    console.log("\\n8. Deploying InterchainTokenService Proxy...");
    
    // Prepare initialization data
    const trustedChains = ["ethereum", "polygon"]; // Add trusted chains as needed
    const initData = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "string", "string[]"],
        [deployer.address, FLARE_COSTON2_CONFIG.axelarId, trustedChains]
    );

    const itsProxy = await InterchainProxyFactory.deploy(
        deployments.interchainTokenServiceImplementation,
        deployer.address,
        initData,
        gasOptions
    );
    await itsProxy.waitForDeployment();
    deployments.interchainTokenService = await itsProxy.getAddress();
    console.log("InterchainTokenService Proxy deployed to:", deployments.interchainTokenService);

    // Update InterchainToken with correct ITS address
    console.log("\\n9. Updating InterchainToken with correct ITS address...");
    const newInterchainToken = await InterchainTokenFactory.deploy(
        deployments.interchainTokenService,
        gasOptions
    );
    await newInterchainToken.waitForDeployment();
    deployments.interchainToken = await newInterchainToken.getAddress();
    console.log("Updated InterchainToken deployed to:", deployments.interchainToken);

    // Update InterchainTokenDeployer with new InterchainToken
    const newInterchainTokenDeployer = await InterchainTokenDeployerFactory.deploy(
        deployments.interchainToken,
        gasOptions
    );
    await newInterchainTokenDeployer.waitForDeployment();
    deployments.interchainTokenDeployer = await newInterchainTokenDeployer.getAddress();
    console.log("Updated InterchainTokenDeployer deployed to:", deployments.interchainTokenDeployer);

    // Update TokenManager with correct ITS address
    const newTokenManager = await TokenManagerFactory.deploy(
        deployments.interchainTokenService,
        gasOptions
    );
    await newTokenManager.waitForDeployment();
    deployments.tokenManager = await newTokenManager.getAddress();
    console.log("Updated TokenManager deployed to:", deployments.tokenManager);

    // Save deployment info
    const deployment = {
        network: "flare-coston2",
        chainId: FLARE_COSTON2_CONFIG.chainId,
        axelarId: FLARE_COSTON2_CONFIG.axelarId,
        deployedAt: new Date().toISOString(),
        deployer: deployer.address,
        contracts: {
            InterchainTokenService: deployments.interchainTokenService,
            InterchainTokenFactory: deployments.interchainTokenFactory,
            InterchainToken: deployments.interchainToken,
            TokenManagerDeployer: deployments.tokenManagerDeployer,
            InterchainTokenDeployer: deployments.interchainTokenDeployer,
            TokenManager: deployments.tokenManager,
            TokenHandler: deployments.tokenHandler
        },
        implementations: {
            InterchainTokenService: deployments.interchainTokenServiceImplementation,
            InterchainTokenFactory: deployments.interchainTokenFactoryImplementation
        },
        dependencies: {
            AxelarGateway: gatewayAddress,
            AxelarGasService: gasServiceAddress
        }
    };

    // Save to file
    const deploymentPath = path.join(__dirname, `deployment-its-flare-coston2-${Date.now()}.json`);
    fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));
    
    console.log("\\n=== ITS Deployment Complete ===");
    console.log("Deployment info saved to:", deploymentPath);
    
    console.log("\\nInterchain Token Service Edge Contract Address:", deployments.interchainTokenService);
    
    // Verify on explorer
    console.log("\\nView contracts on explorer:");
    console.log(`ITS: ${FLARE_COSTON2_CONFIG.explorer}/address/${deployments.interchainTokenService}`);
    console.log(`ITS Factory: ${FLARE_COSTON2_CONFIG.explorer}/address/${deployments.interchainTokenFactory}`);
    
    return deployment;
}

// Execute deployment
if (require.main === module) {
    deployITS()
        .then(() => process.exit(0))
        .catch((error) => {
            console.error(error);
            process.exit(1);
        });
}

module.exports = { deployITS, FLARE_COSTON2_CONFIG };