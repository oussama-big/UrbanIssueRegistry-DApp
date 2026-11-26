import hre from "hardhat";

async function main() {
  const connection = await hre.network.create();
  const registry = await connection.viem.deployContract("UrbanIssueRegistry");
  console.log("UrbanIssueRegistry deployed to:", registry.address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});