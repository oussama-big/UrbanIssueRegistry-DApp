export const URBAN_ISSUE_REGISTRY_ABI = [
  "function createIssue(string issueId, string issueType, string location, string description, string reportDate, string priority, string reportedBy, string assignedTo, uint8 initialStatus) external",
  "function assignTeam(string issueId, string team, string comment) external",
  "function updateStatus(string issueId, uint8 newStatus, string comment) external",
  "function getIssue(string issueId) external view returns ((string issueId,string issueType,string location,string description,string reportDate,string priority,string reportedBy,string assignedTo,uint8 status,address reporterAddress,uint256 createdAt,bool exists))",
  "function getIssueHistory(string issueId) external view returns ((uint8 status,string assignedTo,string comment,address actor,uint256 timestamp)[])",
  "function getAllIssueIds() external view returns (string[])",
  "function getTotalIssues() external view returns (uint256)",
  "event IssueCreated(string indexed issueIdKey, string issueId, string issueType, string location, string priority, string reportedBy, address indexed actor, uint256 timestamp)",
  "event TeamAssigned(string indexed issueIdKey, string issueId, string assignedTo, uint8 currentStatus, string comment, address indexed actor, uint256 timestamp)",
  "event StatusUpdated(string indexed issueIdKey, string issueId, uint8 previousStatus, uint8 newStatus, string assignedTo, string comment, address indexed actor, uint256 timestamp)",
] as const;