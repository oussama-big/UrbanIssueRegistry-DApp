# Smart City Urban Issues (`UrbanIssueRegistry-DApp`)

Application décentralisée (DApp) permettant la déclaration, l'affectation, le suivi du cycle de vie et la traçabilité immuable des incidents urbains sur blockchain Ethereum (Hardhat local + React + Ethers.js + MetaMask).

## Architecture & Fonctionnalités

* **Smart Contract (`UrbanIssueRegistry.sol`, Solidity `0.8.34`)** : enregistrement des signalements, prévention des doublons d'`issueId`, contrôle strict des transitions d'état et historique auditable (`actor`, `timestamp`, commentaires).
* **Cycle de vie verrouillé** : `Reported` $\rightarrow$ `Assigned` $\rightarrow$ `InProgress` $\rightarrow$ `Resolved` $\rightarrow$ `Closed` (blocage des transitions invalides et des modifications après clôture).
* **Import par lot (Excel / CSV)** : validation préalable des champs obligatoires, détection des doublons on-chain et internes au fichier avant envoi groupé.

## Démonstration Vidéo

<!-- Remplace cette ligne en glissant-déposant ton fichier .mp4 directement dans l'éditeur GitHub -->









## Captures d'écran

### Interface principale & création d'un signalement
![Dashboard UrbanIssueRegistry](docs/images/dashboard.png.png)

### Contrôle du cycle de vie & gestion des erreurs
![Validation cycle de vie](docs/images/lifecycle.png.png)

### Import par lot Excel / CSV
![Import CSV](docs/images/csv-import.png.png)

## Démarrage rapide

```bash
# 1. Lancer le nœud local Hardhat (Chain ID 31337 / 0x7a69)
cd backend
npx hardhat node

# 2. Déployer le contrat UrbanIssueRegistry (dans un 2e terminal)
cd backend
npx hardhat run scripts/deploy.ts --network localhost

# 3. Démarrer le frontend React (dans un 3e terminal)
cd frontend
npm install
npm run dev
