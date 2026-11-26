// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract UrbanIssueRegistry {
    enum Status {
        Reported,
        Assigned,
        InProgress,
        Resolved,
        Closed
    }

    struct HistoryEntry {
        Status status;
        string assignedTo;
        string comment;
        address actor;
        uint256 timestamp;
    }

    struct Issue {
        string issueId;
        string issueType;
        string location;
        string description;
        string reportDate;
        string priority;
        string reportedBy;
        string assignedTo;
        Status status;
        address reporterAddress;
        uint256 createdAt;
        bool exists;
    }

    mapping(bytes32 => Issue) private issuesByHash;
    mapping(bytes32 => HistoryEntry[]) private historyByHash;
    string[] private issueIds;

    event IssueCreated(
        string indexed issueIdKey,
        string issueId,
        string issueType,
        string location,
        string priority,
        string reportedBy,
        address indexed actor,
        uint256 timestamp
    );

    event TeamAssigned(
        string indexed issueIdKey,
        string issueId,
        string assignedTo,
        Status currentStatus,
        string comment,
        address indexed actor,
        uint256 timestamp
    );

    event StatusUpdated(
        string indexed issueIdKey,
        string issueId,
        Status previousStatus,
        Status newStatus,
        string assignedTo,
        string comment,
        address indexed actor,
        uint256 timestamp
    );

    modifier issueExists(string calldata issueId) {
        require(bytes(issueId).length > 0, "Issue ID cannot be empty");
        require(issuesByHash[_key(issueId)].exists, "Issue does not exist");
        _;
    }

    function _key(string memory issueId) internal pure returns (bytes32) {
        return keccak256(bytes(issueId));
    }

    function _isValidTransition(Status currentStatus, Status nextStatus)
        internal
        pure
        returns (bool)
    {
        if (currentStatus == Status.Closed) {
            return false;
        }
        if (currentStatus == nextStatus) {
            return true;
        }
        if (currentStatus == Status.Reported) {
            return nextStatus == Status.Assigned || nextStatus == Status.InProgress;
        }
        if (currentStatus == Status.Assigned) {
            return nextStatus == Status.InProgress || nextStatus == Status.Resolved;
        }
        if (currentStatus == Status.InProgress) {
            return nextStatus == Status.Resolved;
        }
        if (currentStatus == Status.Resolved) {
            return nextStatus == Status.Closed;
        }
        return false;
    }

    function createIssue(
        string calldata issueId,
        string calldata issueType,
        string calldata location,
        string calldata description,
        string calldata reportDate,
        string calldata priority,
        string calldata reportedBy,
        string calldata assignedTo,
        Status initialStatus
    ) external {
        require(bytes(issueId).length > 0, "Issue ID is required");
        require(bytes(issueType).length > 0, "Issue type is required");
        require(bytes(location).length > 0, "Location is required");
        require(bytes(description).length > 0, "Description is required");
        require(bytes(reportDate).length > 0, "Report date is required");
        require(bytes(priority).length > 0, "Priority is required");
        require(bytes(reportedBy).length > 0, "ReportedBy is required");

        bytes32 key = _key(issueId);
        require(!issuesByHash[key].exists, "Issue ID already exists");

        Status startingStatus = initialStatus;
        if (bytes(assignedTo).length > 0 && startingStatus == Status.Reported) {
            startingStatus = Status.Assigned;
        }

        issuesByHash[key] = Issue({
            issueId: issueId,
            issueType: issueType,
            location: location,
            description: description,
            reportDate: reportDate,
            priority: priority,
            reportedBy: reportedBy,
            assignedTo: assignedTo,
            status: startingStatus,
            reporterAddress: msg.sender,
            createdAt: block.timestamp,
            exists: true
        });

        issueIds.push(issueId);

        historyByHash[key].push(
            HistoryEntry({
                status: startingStatus,
                assignedTo: assignedTo,
                comment: "Issue registered on blockchain",
                actor: msg.sender,
                timestamp: block.timestamp
            })
        );

        emit IssueCreated(
            issueId,
            issueId,
            issueType,
            location,
            priority,
            reportedBy,
            msg.sender,
            block.timestamp
        );
    }

    function assignTeam(
        string calldata issueId,
        string calldata team,
        string calldata comment
    ) external issueExists(issueId) {
        require(bytes(team).length > 0, "Team name is required");

        bytes32 key = _key(issueId);
        Issue storage issue = issuesByHash[key];
        require(issue.status != Status.Closed, "Cannot assign team to a closed issue");

        issue.assignedTo = team;
        if (issue.status == Status.Reported) {
            issue.status = Status.Assigned;
        }

        string memory entryComment = bytes(comment).length > 0
            ? comment
            : "Intervention team assigned";

        historyByHash[key].push(
            HistoryEntry({
                status: issue.status,
                assignedTo: team,
                comment: entryComment,
                actor: msg.sender,
                timestamp: block.timestamp
            })
        );

        emit TeamAssigned(
            issueId,
            issueId,
            team,
            issue.status,
            entryComment,
            msg.sender,
            block.timestamp
        );
    }

    function updateStatus(
        string calldata issueId,
        Status newStatus,
        string calldata comment
    ) external issueExists(issueId) {
        bytes32 key = _key(issueId);
        Issue storage issue = issuesByHash[key];

        Status previousStatus = issue.status;
        require(
            _isValidTransition(previousStatus, newStatus),
            "Invalid status transition"
        );

        issue.status = newStatus;

        string memory entryComment = bytes(comment).length > 0
            ? comment
            : "Issue status updated";

        historyByHash[key].push(
            HistoryEntry({
                status: newStatus,
                assignedTo: issue.assignedTo,
                comment: entryComment,
                actor: msg.sender,
                timestamp: block.timestamp
            })
        );

        emit StatusUpdated(
            issueId,
            issueId,
            previousStatus,
            newStatus,
            issue.assignedTo,
            entryComment,
            msg.sender,
            block.timestamp
        );
    }

    function getIssue(string calldata issueId)
        external
        view
        issueExists(issueId)
        returns (Issue memory)
    {
        return issuesByHash[_key(issueId)];
    }

    function getIssueHistory(string calldata issueId)
        external
        view
        issueExists(issueId)
        returns (HistoryEntry[] memory)
    {
        return historyByHash[_key(issueId)];
    }

    function getAllIssueIds() external view returns (string[] memory) {
        return issueIds;
    }

    function getTotalIssues() external view returns (uint256) {
        return issueIds.length;
    }
}