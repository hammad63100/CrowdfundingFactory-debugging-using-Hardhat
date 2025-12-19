const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Crowdfunding", function () {
  let CrowdfundingFactory;
  let factory;
  let owner;
  let addr1;
  let addr2;
  let addrs;

  beforeEach(async function () {
    [owner, addr1, addr2, ...addrs] = await ethers.getSigners();
    CrowdfundingFactory = await ethers.getContractFactory("CrowdfundingFactory");
    factory = await CrowdfundingFactory.deploy();
  });

  it("Should create a new campaign", async function () {
    const goal = 1; // 1 ETH
    const duration = 30; // 30 days
    
    // addr1 creates a campaign
    await factory.connect(addr1).createCampaign(goal, duration);
    
    const campaigns = await factory.getCampaigns();
    expect(campaigns.length).to.equal(1);
    
    // Validate the created campaign address
    const campaignAddress = campaigns[0];
    const Crowdfunding = await ethers.getContractAt("Crowdfunding", campaignAddress);
    
    expect(await Crowdfunding.owner()).to.equal(addr1.address);
    expect(await Crowdfunding.goal()).to.equal(ethers.parseEther("1"));
  });

  it("Should allow contributions and refund if goal not reached", async function () {
    const goal = 10; // 10 ETH
    const duration = 1; // 1 day
    
    await factory.connect(addr1).createCampaign(goal, duration);
    const campaigns = await factory.getCampaigns();
    const campaign = await ethers.getContractAt("Crowdfunding", campaigns[0]);

    // addr2 contributes 1 ETH
    await campaign.connect(addr2).contribute({ value: ethers.parseEther("1") });
    
    expect(await campaign.totalRaised()).to.equal(ethers.parseEther("1"));
    expect(await campaign.contributions(addr2.address)).to.equal(ethers.parseEther("1"));

    // Fast forward time to fail the campaign
    await ethers.provider.send("evm_increaseTime", [86400 + 1]); // 1 day + 1 sec
    await ethers.provider.send("evm_mine");

    // Refund
    const initialBalance = await ethers.provider.getBalance(addr2.address);
    // Gas checking is complex, but we expect balance to increase (minus gas)
    // For simplicity, just check function call doesn't revert
    await expect(campaign.connect(addr2).refund()).to.not.be.reverted;
    
    const contributionAfter = await campaign.contributions(addr2.address);
    expect(contributionAfter).to.equal(0);
  });
  
  it("Should allow withdrawal if goal reached", async function () {
    const goal = 1; // 1 ETH
    const duration = 1; 
    
    await factory.connect(addr1).createCampaign(goal, duration);
    const campaigns = await factory.getCampaigns();
    const campaign = await ethers.getContractAt("Crowdfunding", campaigns[0]);

    // addr2 contributes 1 ETH (Goal reached)
    await campaign.connect(addr2).contribute({ value: ethers.parseEther("1") });
    
    // Fast forward time
    await ethers.provider.send("evm_increaseTime", [86400 + 1]);
    await ethers.provider.send("evm_mine");

    // Owner (addr1) withdraws
    await expect(campaign.connect(addr1).withdraw()).to.not.be.reverted;
    
    expect(await campaign.fundsWithdrawn()).to.be.true;
  });

  // --- New Tests ---

  it("Should reject contributions after deadline", async function () {
    const goal = 1;
    const duration = 1;
    await factory.connect(addr1).createCampaign(goal, duration);
    const campaigns = await factory.getCampaigns();
    const campaign = await ethers.getContractAt("Crowdfunding", campaigns[0]);

    await ethers.provider.send("evm_increaseTime", [86400 + 1]);
    await ethers.provider.send("evm_mine");

    await expect(campaign.connect(addr2).contribute({ value: ethers.parseEther("1") }))
      .to.be.revertedWith("Campaign ended");
  });

  it("Should reject contributions with 0 value", async function () {
    const goal = 1;
    const duration = 1;
    await factory.connect(addr1).createCampaign(goal, duration);
    const campaigns = await factory.getCampaigns();
    const campaign = await ethers.getContractAt("Crowdfunding", campaigns[0]);

    await expect(campaign.connect(addr2).contribute({ value: 0 }))
      .to.be.revertedWith("Send some ETH");
  });

  it("Should reject withdrawal if caller is not owner", async function () {
    const goal = 1;
    const duration = 1;
    await factory.connect(addr1).createCampaign(goal, duration);
    const campaigns = await factory.getCampaigns();
    const campaign = await ethers.getContractAt("Crowdfunding", campaigns[0]);

    await campaign.connect(addr2).contribute({ value: ethers.parseEther("1") });
    await ethers.provider.send("evm_increaseTime", [86400 + 1]);
    await ethers.provider.send("evm_mine");

    await expect(campaign.connect(addr2).withdraw())
      .to.be.revertedWith("Not owner");
  });

  it("Should reject withdrawal if deadline has not passed", async function () {
    const goal = 1;
    const duration = 1;
    await factory.connect(addr1).createCampaign(goal, duration);
    const campaigns = await factory.getCampaigns();
    const campaign = await ethers.getContractAt("Crowdfunding", campaigns[0]);
    
    await campaign.connect(addr2).contribute({ value: ethers.parseEther("1") });

    await expect(campaign.connect(addr1).withdraw())
      .to.be.revertedWith("Too early");
  });

  it("Should reject withdrawal if goal was not reached", async function () {
    const goal = 10;
    const duration = 1;
    await factory.connect(addr1).createCampaign(goal, duration);
    const campaigns = await factory.getCampaigns();
    const campaign = await ethers.getContractAt("Crowdfunding", campaigns[0]);
    
    await campaign.connect(addr2).contribute({ value: ethers.parseEther("1") });
    await ethers.provider.send("evm_increaseTime", [86400 + 1]);
    await ethers.provider.send("evm_mine");

    await expect(campaign.connect(addr1).withdraw())
      .to.be.revertedWith("Goal not reached");
  });

   it("Should reject double withdrawals", async function () {
    const goal = 1;
    const duration = 1;
    await factory.connect(addr1).createCampaign(goal, duration);
    const campaigns = await factory.getCampaigns();
    const campaign = await ethers.getContractAt("Crowdfunding", campaigns[0]);
    
    await campaign.connect(addr2).contribute({ value: ethers.parseEther("1") });
    await ethers.provider.send("evm_increaseTime", [86400 + 1]);
    await ethers.provider.send("evm_mine");

    await campaign.connect(addr1).withdraw();
    await expect(campaign.connect(addr1).withdraw())
      .to.be.revertedWith("Already withdrawn");
  });

  it("Should reject refund if deadline has not passed", async function () {
     const goal = 1;
     const duration = 1;
     await factory.connect(addr1).createCampaign(goal, duration);
     const campaigns = await factory.getCampaigns();
     const campaign = await ethers.getContractAt("Crowdfunding", campaigns[0]);
     
     await campaign.connect(addr2).contribute({ value: ethers.parseEther("0.5") });
     
     await expect(campaign.connect(addr2).refund())
        .to.be.revertedWith("Too early");
  });

  it("Should reject refund if goal was reached", async function () {
    const goal = 1;
    const duration = 1;
    await factory.connect(addr1).createCampaign(goal, duration);
    const campaigns = await factory.getCampaigns();
    const campaign = await ethers.getContractAt("Crowdfunding", campaigns[0]);
    
    await campaign.connect(addr2).contribute({ value: ethers.parseEther("1") });
    await ethers.provider.send("evm_increaseTime", [86400 + 1]);
    await ethers.provider.send("evm_mine");

    await expect(campaign.connect(addr2).refund())
      .to.be.revertedWith("Goal was reached");
  });

  it("Should reject refund if user has 0 contributions", async function () {
    const goal = 10;
    const duration = 1;
    await factory.connect(addr1).createCampaign(goal, duration);
    const campaigns = await factory.getCampaigns();
    const campaign = await ethers.getContractAt("Crowdfunding", campaigns[0]);
    
    await ethers.provider.send("evm_increaseTime", [86400 + 1]);
    await ethers.provider.send("evm_mine");

    await expect(campaign.connect(addr2).refund())
      .to.be.revertedWith("Nothing to refund");
  });
});
