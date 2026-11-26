import { useEffect, useState } from "react";
import { BrowserProvider, Contract, type Eip1193Provider } from "ethers";
import * as XLSX from "xlsx";
import { URBAN_ISSUE_REGISTRY_ABI } from "./abi/urbanIssueRegistryAbi";

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

const STATUS_LABELS = [
  "Reported",
  "Assigned",
  "InProgress",
  "Resolved",
  "Closed",
] as const;

type StatusLabel = (typeof STATUS_LABELS)[number];

const ALLOWED_TRANSITIONS: Record<number, number[]> = {
  0: [1, 2], // Reported -> Assigned, InProgress
  1: [2, 3], // Assigned -> InProgress, Resolved
  2: [3, 4], // InProgress -> Resolved, Closed
  3: [4],    // Resolved -> Closed
  4: [],     // Closed -> aucune transition possible
};

function getTransitionErrorMessage(
  issueId: string,
  currentStatus: number,
  targetStatus: number
): string | null {
  const currentLabel = STATUS_LABELS[currentStatus] ?? String(currentStatus);
  const targetLabel = STATUS_LABELS[targetStatus] ?? String(targetStatus);

  if (currentStatus === 4) {
    return `Action refusée : le signalement "${issueId}" est déjà clôturé (Closed). Son cycle de vie est terminé et son statut ne peut plus être modifié.`;
  }

  if (currentStatus === targetStatus) {
    return `Transition inutile : le signalement "${issueId}" est déjà au statut "${currentLabel}".`;
  }

  const allowed = ALLOWED_TRANSITIONS[currentStatus] ?? [];
  if (!allowed.includes(targetStatus)) {
    const allowedLabels = allowed.map((idx) => STATUS_LABELS[idx]).join(" ou ");
    return `Violation du cycle de vie pour "${issueId}" : impossible de passer directement de "${currentLabel}" à "${targetLabel}". Transitions autorisées depuis "${currentLabel}" : ${allowedLabels}.`;
  }

  return null;
}

interface IssueRecord {
  issueId: string;
  issueType: string;
  location: string;
  description: string;
  reportDate: string;
  priority: string;
  reportedBy: string;
  assignedTo: string;
  status: number;
  reporterAddress: string;
  createdAt: bigint;
}

interface HistoryRecord {
  status: number;
  assignedTo: string;
  comment: string;
  actor: string;
  timestamp: bigint;
}

interface ImportRow {
  issueId: string;
  issueType: string;
  location: string;
  description: string;
  reportDate: string;
  priority: string;
  reportedBy: string;
  assignedTo: string;
  status: string;
  selected: boolean;
  valid: boolean;
  error?: string;
}

function parseStatusValue(raw: string): number {
  const trimmed = (raw || "").trim();
  const idx = STATUS_LABELS.findIndex(
    (s) => s.toLowerCase() === trimmed.toLowerCase()
  );
  return idx >= 0 ? idx : 0;
}

export default function App() {
  const [contractAddress, setContractAddress] = useState<string>(
    "0x5FbDB2315678afecb367f032d93F642f64180aa3"
  );
  function formatBlockchainError(err: unknown, contextIssueId?: string): string {
  const e = err as {
    code?: string;
    reason?: string;
    shortMessage?: string;
    message?: string;
  };

  if (e?.code === "ACTION_REJECTED") {
    return "Transaction annulée dans MetaMask.";
  }

  const rawReason = `${e?.reason ?? ""} ${e?.shortMessage ?? ""} ${e?.message ?? ""}`;

  if (rawReason.includes("Issue ID already exists")) {
    return contextIssueId
      ? `Doublon détecté : le signalement "${contextIssueId}" existe déjà sur la blockchain. Utilisez un identifiant unique ou inspectez le signalement existant ci-dessous.`
      : "Doublon détecté : cet identifiant de signalement existe déjà sur la blockchain.";
  }

  if (rawReason.includes("Invalid status transition")) {
    return "Transition de statut invalide (un signalement clôturé ne peut plus être modifié ou le statut cible n'est pas autorisé).";
  }

  if (rawReason.includes("Cannot assign team to a closed issue")) {
    return "Impossible d'affecter une équipe à un signalement déjà clôturé (Closed).";
  }

  if (rawReason.includes("Issue does not exist")) {
    return "Ce signalement est introuvable sur le smart contract.";
  }

  return e?.reason || e?.shortMessage || e?.message || "Erreur inconnue lors de l'appel au smart contract.";
}
  const [account, setAccount] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");

  const [form, setForm] = useState({
    issueId: "CITY-2026-002",
    issueType: "Pothole",
    location: "Boulevard Zerktouni",
    description: "Deep pothole near crosswalk",
    reportDate: "2026-11-20",
    priority: "Medium",
    reportedBy: "Citizen02",
    assignedTo: "",
    initialStatus: 0,
  });

  const [issues, setIssues] = useState<IssueRecord[]>([]);
  const [selectedIssueId, setSelectedIssueId] = useState<string>("");
  const [history, setHistory] = useState<HistoryRecord[]>([]);

  const [teamInput, setTeamInput] = useState<string>("UrbanTeam01");
  const [teamComment, setTeamComment] = useState<string>("");
  const [nextStatus, setNextStatus] = useState<number>(1);
  const [statusComment, setStatusComment] = useState<string>("");

  const [importRows, setImportRows] = useState<ImportRow[]>([]);

  async function getContract(withSigner: boolean) {
    if (!window.ethereum) {
      throw new Error("MetaMask is not installed");
    }
    if (!contractAddress.trim()) {
      throw new Error("Please enter the deployed contract address");
    }
    const provider = new BrowserProvider(window.ethereum);
    if (withSigner) {
      const signer = await provider.getSigner();
      return new Contract(contractAddress.trim(), URBAN_ISSUE_REGISTRY_ABI, signer);
    }
    return new Contract(contractAddress.trim(), URBAN_ISSUE_REGISTRY_ABI, provider);
  }

  async function connectWallet() {
    setErrorMessage("");
    setStatusMessage("");
    try {
      if (!window.ethereum) {
        throw new Error("MetaMask is not installed");
      }
      const provider = new BrowserProvider(window.ethereum);
      const accounts = (await provider.send("eth_requestAccounts", [])) as string[];
      setAccount(accounts[0] || "");
      setStatusMessage("Wallet connected");
      await loadIssues();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Wallet connection failed");
    }
  }

  async function loadIssues() {
    setErrorMessage("");
    try {
      const contract = await getContract(false);
      const ids: string[] = await contract.getAllIssueIds();
      const loaded: IssueRecord[] = [];
      for (const id of ids) {
        const item = await contract.getIssue(id);
        loaded.push({
          issueId: item.issueId,
          issueType: item.issueType,
          location: item.location,
          description: item.description,
          reportDate: item.reportDate,
          priority: item.priority,
          reportedBy: item.reportedBy,
          assignedTo: item.assignedTo,
          status: Number(item.status),
          reporterAddress: item.reporterAddress,
          createdAt: BigInt(item.createdAt),
        });
      }
      setIssues(loaded);
      if (loaded.length > 0 && !selectedIssueId) {
        setSelectedIssueId(loaded[0].issueId);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to load issues");
    }
  }

  async function loadHistory(issueId: string) {
    if (!issueId) return;
    setErrorMessage("");
    try {
      const contract = await getContract(false);
      const entries = await contract.getIssueHistory(issueId);
      setHistory(
        entries.map((e: HistoryRecord) => ({
          status: Number(e.status),
          assignedTo: e.assignedTo,
          comment: e.comment,
          actor: e.actor,
          timestamp: BigInt(e.timestamp),
        }))
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to load history");
    }
  }

  useEffect(() => {
    if (selectedIssueId) {
      void loadHistory(selectedIssueId);
    }
  }, [selectedIssueId]);

  async function handleCreateIssue(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage("");
    setStatusMessage("");

    const normalizedId = form.issueId.trim();
    const existing = issues.find(
      (item) => item.issueId.trim().toLowerCase() === normalizedId.toLowerCase()
    );

    if (existing) {
      setSelectedIssueId(existing.issueId);
      setErrorMessage(
        `Doublon détecté : l'identifiant "${existing.issueId}" est déjà enregistré (${existing.issueType} à ${existing.location}, statut : ${STATUS_LABELS[existing.status]}, déclaré par ${existing.reportedBy}). Choisissez un autre ID.`
      );
      return;
    }

    try {
      const contract = await getContract(true);
      const tx = await contract.createIssue(
        normalizedId,
        form.issueType.trim(),
        form.location.trim(),
        form.description.trim(),
        form.reportDate.trim(),
        form.priority.trim(),
        form.reportedBy.trim(),
        form.assignedTo.trim(),
        form.initialStatus
      );
      setStatusMessage("Transaction envoyée, en attente de confirmation...");
      await tx.wait();
      setStatusMessage(`Signalement ${normalizedId} enregistré sur la blockchain.`);
      setSelectedIssueId(normalizedId);
      await loadIssues();
      await loadHistory(normalizedId);
    } catch (err: unknown) {
      setErrorMessage(formatBlockchainError(err, normalizedId));
    }
  }

  async function handleAssignTeam(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage("");
    setStatusMessage("");

    const currentIssue = issues.find((item) => item.issueId === selectedIssueId);
    if (!currentIssue) {
      setErrorMessage("Veuillez sélectionner un signalement valide.");
      return;
    }

    if (currentIssue.status === 4) {
      setErrorMessage(
        `Action refusée : le signalement "${selectedIssueId}" est clôturé (Closed). Impossible d'y affecter une équipe.`
      );
      return;
    }

    if (!teamInput.trim()) {
      setErrorMessage("Veuillez saisir le nom d'une équipe d'intervention.");
      return;
    }

    try {
      const contract = await getContract(true);
      const tx = await contract.assignTeam(
        selectedIssueId,
        teamInput.trim(),
        teamComment.trim()
      );
      setStatusMessage("Transaction d'affectation envoyée, en attente de confirmation...");
      await tx.wait();
      setStatusMessage(`Équipe "${teamInput.trim()}" affectée à ${selectedIssueId}.`);
      setTeamComment("");
      await loadIssues();
      await loadHistory(selectedIssueId);
    } catch (err: unknown) {
      setErrorMessage(formatBlockchainError(err, selectedIssueId));
    }
  }

  async function handleUpdateStatus(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage("");
    setStatusMessage("");

    const currentIssue = issues.find((item) => item.issueId === selectedIssueId);
    if (!currentIssue) {
      setErrorMessage("Veuillez sélectionner un signalement valide.");
      return;
    }

    const lifecycleError = getTransitionErrorMessage(
      selectedIssueId,
      currentIssue.status,
      nextStatus
    );
    if (lifecycleError) {
      setErrorMessage(lifecycleError);
      return;
    }

    try {
      const contract = await getContract(true);
      const tx = await contract.updateStatus(
        selectedIssueId,
        nextStatus,
        statusComment.trim()
      );
      setStatusMessage("Mise à jour du statut envoyée, en attente de confirmation...");
      await tx.wait();
      setStatusMessage(
        `Statut de ${selectedIssueId} mis à jour : ${STATUS_LABELS[currentIssue.status]} -> ${STATUS_LABELS[nextStatus]}.`
      );
      setStatusComment("");
      await loadIssues();
      await loadHistory(selectedIssueId);
    } catch (err: unknown) {
      setErrorMessage(formatBlockchainError(err, selectedIssueId));
    }
  }
 async function handleExcelFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setErrorMessage("");
    setStatusMessage("");
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);

      const existingIds = new Set(
        issues.map((item) => item.issueId.trim().toLowerCase())
      );
      const seenInFile = new Set<string>();

      const parsed: ImportRow[] = rawRows.map((r) => {
        const issueId = String(r["issueId"] ?? "").trim();
        const issueType = String(r["issueType"] ?? "").trim();
        const location = String(r["location"] ?? "").trim();
        const description = String(r["description"] ?? "").trim();
        const reportDate = String(r["reportDate"] ?? "").trim();
        const priority = String(r["priority"] ?? "").trim();
        const reportedBy = String(r["reportedBy"] ?? "").trim();
        const assignedTo = String(r["assignedTo"] ?? r["assigned To"] ?? "").trim();
        const status = String(r["status"] ?? "Reported").trim();

        const errors: string[] = [];
        if (!issueId) errors.push("issueId manquant");
        if (!issueType) errors.push("issueType manquant");
        if (!location) errors.push("location manquant");
        if (!description) errors.push("description manquant");
        if (!reportDate) errors.push("reportDate manquant");
        if (!priority) errors.push("priority manquant");
        if (!reportedBy) errors.push("reportedBy manquant");

        const key = issueId.toLowerCase();
        if (issueId && existingIds.has(key)) {
          errors.push(`Doublon on-chain (${issueId} existe déjà)`);
        } else if (issueId && seenInFile.has(key)) {
          errors.push(`Doublon dans le fichier Excel (${issueId})`);
        }
        if (issueId) seenInFile.add(key);

        const valid = errors.length === 0;
        return {
          issueId,
          issueType,
          location,
          description,
          reportDate,
          priority,
          reportedBy,
          assignedTo,
          status,
          selected: valid,
          valid,
          error: valid ? undefined : errors.join(" | "),
        };
      });

      setImportRows(parsed);
      setStatusMessage(`${parsed.length} ligne(s) chargée(s) depuis ${file.name}`);
    } catch (err: unknown) {
      setErrorMessage(formatBlockchainError(err));
    }
  }

  async function handleImportSelected() {
    setErrorMessage("");
    setStatusMessage("");
    const toSend = importRows.filter((r) => r.valid && r.selected);
    if (toSend.length === 0) {
      setErrorMessage("Aucune ligne valide sélectionnée pour l'import.");
      return;
    }

    try {
      const contract = await getContract(true);
      for (const row of toSend) {
        const tx = await contract.createIssue(
          row.issueId,
          row.issueType,
          row.location,
          row.description,
          row.reportDate,
          row.priority,
          row.reportedBy,
          row.assignedTo,
          parseStatusValue(row.status)
        );
        await tx.wait();
      }
      setStatusMessage(`${toSend.length} signalement(s) importé(s) sur la blockchain.`);
      await loadIssues();
    } catch (err: unknown) {
      setErrorMessage(formatBlockchainError(err));
    }
  }

  function toggleRowSelection(index: number) {
    setImportRows((prev) =>
      prev.map((row, i) =>
        i === index && row.valid ? { ...row, selected: !row.selected } : row
      )
    );
  }
  function inspectIssue(issue: IssueRecord) {
  setSelectedIssueId(issue.issueId);
  setErrorMessage("");
  const allowed = ALLOWED_TRANSITIONS[issue.status] ?? [];
  if (allowed.length > 0) {
    setNextStatus(allowed[0]);
  }
}

  
  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <h1>Smart City Urban Issues — DApp</h1>

      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 16 }}>
        <input
          type="text"
          value={contractAddress}
          onChange={(e) => setContractAddress(e.target.value)}
          placeholder="Contract address"
          style={{ flex: 1, padding: 8 }}
        />
        <button onClick={connectWallet} style={{ padding: "8px 14px" }}>
          {account ? `Connected: ${account.slice(0, 6)}...${account.slice(-4)}` : "Connect Wallet"}
        </button>
        <button onClick={() => void loadIssues()} style={{ padding: "8px 14px" }}>
          Refresh Issues
        </button>
      </div>

      {statusMessage && <p style={{ color: "green" }}>{statusMessage}</p>}
      {errorMessage && <p style={{ color: "crimson" }}>{errorMessage}</p>}

      <hr />

      <h2>1. Create Urban Issue</h2>
      <form onSubmit={(e) => void handleCreateIssue(e)} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <input placeholder="issueId" value={form.issueId} onChange={(e) => setForm({ ...form, issueId: e.target.value })} />
        <input placeholder="issueType" value={form.issueType} onChange={(e) => setForm({ ...form, issueType: e.target.value })} />
        <input placeholder="location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
        <input placeholder="reportDate" value={form.reportDate} onChange={(e) => setForm({ ...form, reportDate: e.target.value })} />
        <input placeholder="priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} />
        <input placeholder="reportedBy" value={form.reportedBy} onChange={(e) => setForm({ ...form, reportedBy: e.target.value })} />
        <input placeholder="assignedTo (optional)" value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })} />
        <select value={form.initialStatus} onChange={(e) => setForm({ ...form, initialStatus: Number(e.target.value) })}>
          {STATUS_LABELS.map((label, idx) => (
            <option key={label} value={idx}>
              {label}
            </option>
          ))}
        </select>
        <input placeholder="description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} style={{ gridColumn: "1 / -1" }} />
        <button type="submit" style={{ gridColumn: "1 / -1", padding: 10 }}>
          Submit Issue to Blockchain
        </button>
      </form>

      <hr />

      <h2>2. Import Issues from Excel / CSV</h2>
      <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => void handleExcelFileChange(e)} />
      {importRows.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <button onClick={() => void handleImportSelected()} style={{ padding: "8px 14px", marginBottom: 10 }}>
            Import Selected Rows
          </button>
          <table border={1} cellPadding={6} style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th>Select</th>
                <th>issueId</th>
                <th>issueType</th>
                <th>location</th>
                <th>priority</th>
                <th>reportedBy</th>
                <th>assignedTo</th>
                <th>status</th>
                <th>Validation</th>
              </tr>
            </thead>
            <tbody>
              {importRows.map((row, idx) => (
                <tr key={idx}>
                  <td>
                    <input
                      type="checkbox"
                      checked={row.selected}
                      disabled={!row.valid}
                      onChange={() => toggleRowSelection(idx)}
                    />
                  </td>
                  <td>{row.issueId}</td>
                  <td>{row.issueType}</td>
                  <td>{row.location}</td>
                  <td>{row.priority}</td>
                  <td>{row.reportedBy}</td>
                  <td>{row.assignedTo}</td>
                  <td>{row.status}</td>
                  <td>{row.valid ? "OK" : row.error}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <hr />

      <h2>3. Reported Issues & Municipality Management</h2>
      <table border={1} cellPadding={6} style={{ width: "100%", borderCollapse: "collapse", marginBottom: 16 }}>
        <thead>
          <tr>
            <th>issueId</th>
            <th>issueType</th>
            <th>location</th>
            <th>priority</th>
            <th>reportedBy</th>
            <th>assignedTo</th>
            <th>status</th>
            <th>History</th>
          </tr>
        </thead>
        <tbody>
          {issues.map((item) => (
            <tr key={item.issueId}>
              <td>{item.issueId}</td>
              <td>{item.issueType}</td>
              <td>{item.location}</td>
              <td>{item.priority}</td>
              <td>{item.reportedBy}</td>
              <td>{item.assignedTo || "-"}</td>
              <td>{STATUS_LABELS[item.status] ?? item.status}</td>
              <td>
                <button onClick={() => inspectIssue(item)}>Inspect</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {selectedIssueId && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <form onSubmit={(e) => void handleAssignTeam(e)} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h3>Assign Team ({selectedIssueId})</h3>
            <input placeholder="Team name" value={teamInput} onChange={(e) => setTeamInput(e.target.value)} />
            <input placeholder="Comment" value={teamComment} onChange={(e) => setTeamComment(e.target.value)} />
            <button type="submit" style={{ padding: 8 }}>Assign Team</button>
          </form>

          <form onSubmit={(e) => void handleUpdateStatus(e)} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h3>Update Status ({selectedIssueId})</h3>
            <select value={nextStatus} onChange={(e) => setNextStatus(Number(e.target.value))}>
              {STATUS_LABELS.map((label, idx) => (
                <option key={label} value={idx}>
                  {label}
                </option>
              ))}
            </select>
            <input placeholder="Comment" value={statusComment} onChange={(e) => setStatusComment(e.target.value)} />
            <button type="submit" style={{ padding: 8 }}>Update Status</button>
          </form>
        </div>
      )}

      {selectedIssueId && (
        <div style={{ marginTop: 20 }}>
          <h3>Traceability History — {selectedIssueId}</h3>
          <table border={1} cellPadding={6} style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th>Status</th>
                <th>Assigned To</th>
                <th>Comment</th>
                <th>Actor Address</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h, i) => (
                <tr key={i}>
                  <td>{STATUS_LABELS[h.status] ?? h.status}</td>
                  <td>{h.assignedTo || "-"}</td>
                  <td>{h.comment}</td>
                  <td>{h.actor}</td>
                  <td>{new Date(Number(h.timestamp) * 1000).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}