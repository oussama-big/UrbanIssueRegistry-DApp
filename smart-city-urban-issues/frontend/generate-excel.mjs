import * as XLSX from "xlsx";

const rows = [
  {
    issueId: "CITY-2026-001",
    issueType: "StreetLight",
    location: "Avenue Mohammed V",
    description: "Streetlight not working",
    reportDate: "2026-11-19",
    priority: "High",
    reportedBy: "Citizen01",
    assignedTo: "UrbanTeam01",
    status: "Reported",
  },
  {
    issueId: "CITY-2026-002",
    issueType: "Pothole",
    location: "Boulevard Zerktouni",
    description: "Deep pothole near crosswalk",
    reportDate: "2026-11-20",
    priority: "Medium",
    reportedBy: "Citizen02",
    assignedTo: "",
    status: "Reported",
  },
  {
    issueId: "CITY-2026-003",
    issueType: "Waste",
    location: "Quartier Hassan",
    description: "Overflowing public bin",
    reportDate: "2026-11-20",
    priority: "Low",
    reportedBy: "Citizen03",
    assignedTo: "SanitationTeam02",
    status: "Assigned",
  },
];

const wb = XLSX.utils.book_new();
const ws = XLSX.utils.json_to_sheet(rows);
XLSX.utils.book_append_sheet(wb, ws, "Issues");
XLSX.writeFile(wb, "urban issues.xlsx");

console.log("Generated urban issues.xlsx successfully.");