const { ethers } = require('ethers');
const crypto = require('crypto');
const { bech32 } = require('bech32');
const { Keypair } = require('@solana/web3.js');
const { derivePath } = require('ed25519-hd-key');
const { mnemonicToSeedSync } = require('bip39');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

function generateEvmWallet(mnemonic) {
  const wallet = ethers.Wallet.fromPhrase(mnemonic);
  return {
    privateKey: wallet.privateKey.startsWith('0x') ? wallet.privateKey.substring(2) : wallet.privateKey,
    publicKey: wallet.signingKey.publicKey.startsWith('0x') ? wallet.signingKey.publicKey.substring(2) : wallet.signingKey.publicKey,
    address: wallet.address
  };
}

function generateCosmosWallet(mnemonic) {
  const cosmosDerivationPath = "m/44'/118'/0'/0/0";
  const cosmosMnemonic = ethers.Mnemonic.fromPhrase(mnemonic);
  const cosmosWallet = ethers.HDNodeWallet.fromMnemonic(cosmosMnemonic, cosmosDerivationPath);
  
  const signingKey = new ethers.SigningKey(cosmosWallet.privateKey);
  const compressedPubKeyHex = signingKey.compressedPublicKey.replace(/^0x/, '');
  const pubKeyBytes = Buffer.from(compressedPubKeyHex, 'hex');
  const sha256Hash = crypto.createHash('sha256').update(pubKeyBytes).digest();
  const ripemd160Hash = crypto.createHash('ripemd160').update(sha256Hash).digest();
  const cosmosAddress = bech32.encode('cosmos', bech32.toWords(ripemd160Hash));
  
  return {
    privateKey: cosmosWallet.privateKey.startsWith('0x') ? cosmosWallet.privateKey.substring(2) : cosmosWallet.privateKey,
    publicKey: compressedPubKeyHex,
    address: cosmosAddress
  };
}

function generateSolanaWallet(mnemonic) {
  const solanaSeed = mnemonicToSeedSync(mnemonic);
  const solanaDerivationPath = "m/44'/501'/0'/0'";
  const { key: solanaPrivateKey } = derivePath(solanaDerivationPath, solanaSeed.toString('hex'));
  const solanaKeypair = Keypair.fromSeed(solanaPrivateKey);
  
  return {
    privateKey: Buffer.from(solanaKeypair.secretKey).toString('hex'),
    publicKey: solanaKeypair.publicKey.toBuffer().toString('hex'),
    address: solanaKeypair.publicKey.toString()
  };
}

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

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

  const outputDir = path.join(__dirname, 'out');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir);
  }

  const outputFile = path.join(outputDir, 'wallets.toml');

  fs.writeFileSync(outputFile, '# Wallets\n');

  for (let i = 1; i <= numWallets; i++) {
    const mnemonic = ethers.Wallet.createRandom().mnemonic.phrase;

    const evmWallet = generateEvmWallet(mnemonic);
    const cosmosWallet = generateCosmosWallet(mnemonic);
    const solanaWallet = generateSolanaWallet(mnemonic);
    
    const walletData = `
[[wallets]]
wallet-id = "wallet-${i}"
mnemonic = "${mnemonic}"

[wallets.ethereum]
private-key = "${evmWallet.privateKey}"
public-key = "${evmWallet.publicKey}"
address = "${evmWallet.address}"

[wallets.cosmos]
private-key = "${cosmosWallet.privateKey}"
public-key = "${cosmosWallet.publicKey}"
address = "${cosmosWallet.address}"

[wallets.solana]
private-key = "${solanaWallet.privateKey}"
public-key = "${solanaWallet.publicKey}"
address = "${solanaWallet.address}"
`;
    
    fs.appendFileSync(outputFile, walletData);
    
    console.log(`Added wallet wallet-${i} to ${outputFile}`);
  }

  console.log(`All wallets have been generated and saved to ${outputFile}`);
}

main().catch(console.error);
