(() => {
  const c = window.STABLE_PUNKS_CONFIG;
  const NFT_ABI = [
    "function totalSupply() view returns (uint256)",
    "function balanceOf(address) view returns (uint256)",
    "function mint(uint256 quantity) payable"
  ];
  const TOKEN_ABI = ["function balanceOf(address) view returns (uint256)"];

  let browserProvider, signer, account, quantity = 1;
  const $ = (id) => document.getElementById(id);
  const setText = (id, value) => { const el = $(id); if (el) el.textContent = value; };
  const fmt = (n) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(n));
  const short = (x) => x ? `${x.slice(0, 6)}...${x.slice(-4)}` : "Not connected";

  if ($("xLink")) $("xLink").href = c.links.x;
  if ($("openSeaLink")) $("openSeaLink").href = c.links.openSea;
  if ($("explorerLink")) $("explorerLink").href = c.links.blockscoutNft;
  if ($("tokenExplorerLink")) $("tokenExplorerLink").href = c.links.blockscoutToken;

  function status(message, type = "") {
    const box = $("statusBox");
    if (!box) return;
    box.textContent = message;
    box.className = (`status-box ${type}`).trim();
  }

  function updateQuantity() {
    setText("quantity", quantity);
    setText("rewardAmount", fmt(quantity * c.rewardPerNft));
    if ($("minusBtn")) $("minusBtn").disabled = quantity <= 1;
    if ($("plusBtn")) $("plusBtn").disabled = quantity >= c.maxPerTransaction;
  }

  async function switchToStable() {
    if (!window.ethereum) throw new Error("No wallet detected.");
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: c.chain.idHex }]
      });
    } catch (error) {
      if (error.code !== 4902) throw error;
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: c.chain.idHex,
          chainName: c.chain.name,
          nativeCurrency: c.chain.nativeCurrency,
          rpcUrls: c.chain.rpcUrls,
          blockExplorerUrls: c.chain.blockExplorerUrls
        }]
      });
    }
  }

  async function connect() {
    try {
      if (!window.ethereum) {
        status("Open this site inside MetaMask, Rabby, Trust Wallet, or Coinbase Wallet.", "error");
        return;
      }
      status("Connecting wallet...");
      await window.ethereum.request({ method: "eth_requestAccounts" });
      await switchToStable();
      browserProvider = new ethers.BrowserProvider(window.ethereum);
      signer = await browserProvider.getSigner();
      account = await signer.getAddress();
      const connectText = $("connectBtn")?.querySelector("span");
      if (connectText) connectText.textContent = short(account);
      setText("mintBtnText", "MINT NOW");
      setText("collectionWallet", account);
      status("Wallet connected. Ready to mint.", "success");
      await refresh();
    } catch (error) {
      status(error.shortMessage || error.message, "error");
    }
  }

  async function getProvider() {
    return browserProvider || new ethers.JsonRpcProvider(c.chain.rpcUrls[0]);
  }

  async function refresh() {
    try {
      const provider = await getProvider();
      const nft = new ethers.Contract(c.nftContract, NFT_ABI, provider);
      const token = new ethers.Contract(c.spunkToken, TOKEN_ABI, provider);
      const supply = await nft.totalSupply();
      const minted = Number(supply);
      const percent = Math.min(100, (minted / c.maxSupply) * 100);
      setText("mintedCount", fmt(minted));
      setText("mintPercent", `${percent.toFixed(2)}%`);
      if ($("progressFill")) $("progressFill").style.width = `${percent}%`;

      if (account) {
        const [nftBalance, tokenBalance] = await Promise.all([
          nft.balanceOf(account),
          token.balanceOf(account)
        ]);
        const spunk = ethers.formatEther(tokenBalance);
        setText("nftBalance", nftBalance.toString());
        setText("spunkBalance", fmt(spunk));
        setText("collectionNfts", nftBalance.toString());
        setText("collectionSpunk", fmt(spunk));
      }
    } catch (error) {
      console.warn("Refresh failed:", error);
    }
  }

  async function mint() {
    if (!signer || !account) {
      await connect();
      return;
    }
    try {
      if ($("mintBtn")) $("mintBtn").disabled = true;
      setText("mintBtnText", "CONFIRM IN WALLET");
      status("Preparing mint...");
      await switchToStable();
      const nft = new ethers.Contract(c.nftContract, NFT_ABI, signer);
      const value = ethers.parseEther(c.priceNative) * BigInt(quantity);
      const tx = await nft.mint(quantity, { value });
      setText("mintBtnText", "MINTING...");
      status(`Transaction submitted: ${short(tx.hash)}`);
      await tx.wait();
      status(`Success! You received ${quantity} NFT${quantity > 1 ? "s" : ""} and ${fmt(quantity * c.rewardPerNft)} SPUNK.`, "success");
      setText("mintBtnText", "MINT AGAIN");
      await refresh();
    } catch (error) {
      status(error.shortMessage || error.reason || error.message || "Mint failed.", "error");
      setText("mintBtnText", "TRY AGAIN");
    } finally {
      if ($("mintBtn")) $("mintBtn").disabled = false;
    }
  }

  if ($("minusBtn")) $("minusBtn").onclick = () => { quantity = Math.max(1, quantity - 1); updateQuantity(); };
  if ($("plusBtn")) $("plusBtn").onclick = () => { quantity = Math.min(c.maxPerTransaction, quantity + 1); updateQuantity(); };
  if ($("connectBtn")) $("connectBtn").onclick = connect;
  if ($("mintBtn")) $("mintBtn").onclick = mint;

  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.onclick = async () => {
      await navigator.clipboard.writeText(button.dataset.copy);
      const old = button.textContent;
      button.textContent = "COPIED";
      setTimeout(() => { button.textContent = old; }, 1200);
    };
  });

  addEventListener("mousemove", (event) => {
    if ($("cursorGlow")) {
      $("cursorGlow").style.left = `${event.clientX}px`;
      $("cursorGlow").style.top = `${event.clientY}px`;
    }
  });

  if (window.ethereum) {
    window.ethereum.on?.("accountsChanged", () => location.reload());
    window.ethereum.on?.("chainChanged", () => location.reload());
  }

  updateQuantity();
  refresh();
  setInterval(refresh, 15000);
})();
