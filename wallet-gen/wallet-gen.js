const { ethers } = require('ethers');
const crypto = require('crypto');
const { bech32 } = require('bech32');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

async function main() {
  // Create readline interface
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  // Prompt for number of wallets
  const numWallets = await new Promise((resolve) => {
    rl.question('How many wallets would you like to generate? ', (answer) => {
      const num = parseInt(answer);
      if (isNaN(num) || num <= 0) {
        console.log('Please enter a valid positive number.');
        process.exit(1);
      }
      resolve(num);
    });
  });

  rl.close();

  // Create output directory if it doesn't exist
  const outputDir = path.join(__dirname, 'out');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir);
  }

  // Output file path
  const outputFile = path.join(outputDir, 'wallets.toml');

  // Initialize the output file
  fs.writeFileSync(outputFile, '# Wallets\n');

  // Generate wallets
  for (let i = 1; i <= numWallets; i++) {
    // Generate a random mnemonic (BIP39)
    const mnemonic = ethers.Wallet.createRandom().mnemonic.phrase;

    // Derive wallet from mnemonic
    const wallet = ethers.Wallet.fromPhrase(mnemonic);
    
    // Derive Cosmos wallet from the same mnemonic using path m/44'/118'/0'/0/0
    const cosmosDerivationPath = "m/44'/118'/0'/0/0";
    const cosmosMnemonic = ethers.Mnemonic.fromPhrase(mnemonic);
    const cosmosWallet = ethers.HDNodeWallet.fromMnemonic(cosmosMnemonic, cosmosDerivationPath);
    
    // Compute Cosmos bech32 address (cosmos1...) from the COMPRESSED secp256k1 public key (33 bytes)
    const signingKey = new ethers.SigningKey(cosmosWallet.privateKey);
    const compressedPubKeyHex = signingKey.compressedPublicKey.replace(/^0x/, '');
    const pubKeyBytes = Buffer.from(compressedPubKeyHex, 'hex');
    const sha256Hash = crypto.createHash('sha256').update(pubKeyBytes).digest();
    const ripemd160Hash = crypto.createHash('ripemd160').update(sha256Hash).digest();
    const cosmosAddress = bech32.encode('cosmos', bech32.toWords(ripemd160Hash));
    
    // Format the private key to remove the '0x' prefix if present
    const privateKey = wallet.privateKey.startsWith('0x') 
      ? wallet.privateKey.substring(2) 
      : wallet.privateKey;
    
    // Write wallet data to the file in the requested format
    const walletData = `
[[wallets]]
wallet-id = "wallet-${i}"
private-key = "${privateKey}"
mnemonic = "${mnemonic}"
ethereum-address = "${wallet.address}"
cosmos-address = "${cosmosAddress}"
`;
    
    fs.appendFileSync(outputFile, walletData);
    
    // Log progress to console
    console.log(`Added wallet wallet-${i} to ${outputFile}`);
  }

  console.log(`All wallets have been generated and saved to ${outputFile}`);
}

main().catch(console.error);
