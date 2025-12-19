// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./SimpleCrowdfunding.sol";

contract CrowdfundingFactory {
    address[] public deployedCampaigns;

    event CampaignCreated(
        address indexed campaignAddress,
        address indexed owner,
        uint256 goal,
        uint256 deadline
    );

    function createCampaign(
        uint256 _goalInETH,
        uint256 _durationInDays
    ) external {
        // Convert days to seconds for the contract
        uint256 durationInSeconds = _durationInDays * 1 days;

        Crowdfunding newCampaign = new Crowdfunding(
            _goalInETH,
            durationInSeconds,
            msg.sender
        );
        // Create new campaign with msg.sender as owner

        deployedCampaigns.push(address(newCampaign));

        emit CampaignCreated(
            address(newCampaign),
            msg.sender,
            _goalInETH,
            block.timestamp + durationInSeconds
        );
    }

    function getCampaigns() external view returns (address[] memory) {
        return deployedCampaigns;
    }
}
