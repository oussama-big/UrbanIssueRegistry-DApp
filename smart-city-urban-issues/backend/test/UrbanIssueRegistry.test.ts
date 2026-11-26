import { describe, it } from "node:test";
import assert from "node:assert/strict";
import hre from "hardhat";

const Status = {
  Reported: 0,
  Assigned: 1,
  InProgress: 2,
  Resolved: 3,
  Closed: 4,
} as const;

describe("UrbanIssueRegistry", () => {
  const sampleArgs = [
    "CITY-2026-001",
    "StreetLight",
    "Avenue Mohammed V",
    "Streetlight not working",
    "2026-11-19",
    "High",
    "Citizen01",
    "",
    Status.Reported,
  ];

  it("creates an issue, blocks duplicates, assigns team, updates status and records history", async () => {
    const connection = await hre.network.create();
    const registry = await connection.viem.deployContract("UrbanIssueRegistry");

    await (registry.write as any).createIssue(sampleArgs);

    const issue = await registry.read.getIssue(["CITY-2026-001"]);
    assert.equal(issue.issueId, "CITY-2026-001");
    assert.equal(issue.issueType, "StreetLight");
    assert.equal(Number(issue.status), Status.Reported);

    await assert.rejects(async () => {
      await (registry.write as any).createIssue(sampleArgs);
    });

    await registry.write.assignTeam([
      "CITY-2026-001",
      "UrbanTeam01",
      "Assigned to lighting maintenance team",
    ]);

    await registry.write.updateStatus([
      "CITY-2026-001",
      Status.InProgress,
      "Technician on site",
    ]);

    await registry.write.updateStatus([
      "CITY-2026-001",
      Status.Resolved,
      "Lamp replaced and tested",
    ]);

    await registry.write.updateStatus([
      "CITY-2026-001",
      Status.Closed,
      "Verified by municipality",
    ]);

    const updatedIssue = await registry.read.getIssue(["CITY-2026-001"]);
    assert.equal(updatedIssue.assignedTo, "UrbanTeam01");
    assert.equal(Number(updatedIssue.status), Status.Closed);

    const history = await registry.read.getIssueHistory(["CITY-2026-001"]);
    assert.equal(history.length, 5);

    await assert.rejects(async () => {
      await registry.write.updateStatus([
        "CITY-2026-001",
        Status.InProgress,
        "Reopen attempt",
      ]);
    });
  });
});