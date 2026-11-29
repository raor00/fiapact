"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { useCreateWallet, useWallets as usePrivySolanaWallets } from "@privy-io/react-auth/solana";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";

const PRIVY_APP_ID = (process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "").trim();
const DEVNET_RPC = (
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com"
).trim();
const USDC_MINT = (
  process.env.NEXT_PUBLIC_USDC_MINT ?? "69yTtRFPzaYSKza53J65FP4nwUy9x6nrj1NM5tWFhvdH"
).trim();

const STORAGE_KEY = "fiapact.devnet.auth.v1";

export type AuthProviderKind = "privy" | "devnet-embedded" | "phantom" | null;
export type UserRole = "borrower" | "funder";

export type FaucetSignature = {
  label: string;
  signature: string;
  explorerUrl: string;
};

export type FiapactAuthState = {
  ready: boolean;
  privyConfigured: boolean;
  authenticated: boolean;
  providerKind: AuthProviderKind;
  email: string | null;
  role: UserRole;
  walletAddress: string | null;
  solBalance: number | null;
  usdcBalance: number | null;
  balanceLoading: boolean;
  faucetBusy: boolean;
  lastFaucetSigs: FaucetSignature[];
  error: string | null;
  loginWithPrivy: () => void;
  loginWithEmailDevnet: (email: string, role: UserRole) => Promise<void>;
  connectBrowserWallet: (role: UserRole) => Promise<void>;
  setRole: (role: UserRole) => void;
  refreshBalances: () => Promise<void>;
  requestDevnetFaucet: (overrideRole?: UserRole) => Promise<FaucetSignature[]>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<FiapactAuthState | null>(null);

type StoredLocalSession = {
  email: string;
  role: UserRole;
  providerKind: "devnet-embedded" | "phantom";
  address: string;
  secretKey?: number[];
};

function readStoredSession(): StoredLocalSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredLocalSession;
    if (!parsed.address) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(session: StoredLocalSession | null) {
  if (typeof window === "undefined") return;
  try {
    if (!session) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore private-mode storage quota errors.
  }
}

async function fetchLiveBalances(address: string): Promise<{ sol: number; usdc: number }> {
  const conn = new Connection(DEVNET_RPC, "confirmed");
  const owner = new PublicKey(address);
  const mint = new PublicKey(USDC_MINT);
  const [lamports, tokenAccounts] = await Promise.all([
    conn.getBalance(owner, "confirmed"),
    conn.getParsedTokenAccountsByOwner(owner, { mint }, "confirmed"),
  ]);
  let usdc = 0;
  for (const acc of tokenAccounts.value) {
    const parsed = acc.account.data.parsed as {
      info?: { tokenAmount?: { uiAmount?: number | null } };
    };
    usdc += parsed?.info?.tokenAmount?.uiAmount ?? 0;
  }
  return { sol: lamports / LAMPORTS_PER_SOL, usdc };
}

function BaseAuthBridge({
  privyBridge,
  children,
}: {
  privyBridge?: {
    ready: boolean;
    authenticated: boolean;
    email: string | null;
    solanaAddress: string | null;
    login: () => void;
    logout: () => Promise<void>;
    ensureSolanaWallet: () => Promise<string | null>;
  };
  children: ReactNode;
}) {
  const [localSession, setLocalSession] = useState<StoredLocalSession | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [role, setRoleState] = useState<UserRole>("borrower");
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<number | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [faucetBusy, setFaucetBusy] = useState(false);
  const [lastFaucetSigs, setLastFaucetSigs] = useState<FaucetSignature[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = readStoredSession();
    if (saved) {
      setLocalSession(saved);
      setRoleState(saved.role);
    }
    setHydrated(true);
  }, []);

  const privyAuthenticated = Boolean(privyBridge?.authenticated);
  const walletAddress = privyAuthenticated
    ? (privyBridge?.solanaAddress ?? null)
    : (localSession?.address ?? null);
  const authenticated = privyAuthenticated || Boolean(localSession?.address);
  const providerKind: AuthProviderKind = privyAuthenticated
    ? "privy"
    : (localSession?.providerKind ?? null);
  const email = privyAuthenticated
    ? (privyBridge?.email ?? null)
    : (localSession?.email ?? null);

  // Auto-create Privy Solana embedded wallet on login if missing
  useEffect(() => {
    if (privyAuthenticated && privyBridge && !privyBridge.solanaAddress) {
      void privyBridge.ensureSolanaWallet();
    }
  }, [privyAuthenticated, privyBridge]);

  const refreshBalances = useCallback(async () => {
    if (!walletAddress) {
      setSolBalance(null);
      setUsdcBalance(null);
      return;
    }
    setBalanceLoading(true);
    try {
      const b = await fetchLiveBalances(walletAddress);
      setSolBalance(b.sol);
      setUsdcBalance(b.usdc);
    } catch {
      // Keep previous reading if public Devnet RPC throttles briefly
    } finally {
      setBalanceLoading(false);
    }
  }, [walletAddress]);

  useEffect(() => {
    void refreshBalances();
  }, [refreshBalances]);

  const setRole = useCallback(
    (next: UserRole) => {
      setRoleState(next);
      if (localSession) {
        const updated = { ...localSession, role: next };
        setLocalSession(updated);
        writeStoredSession(updated);
      }
    },
    [localSession],
  );

  const loginWithPrivy = useCallback(() => {
    setError(null);
    if (privyBridge) {
      privyBridge.login();
    } else {
      setError(
        "Agrega NEXT_PUBLIC_PRIVY_APP_ID en .env.local para abrir el modal de Privy Cloud, o crea tu cuenta Devnet embebida aquí abajo.",
      );
    }
  }, [privyBridge]);

  const loginWithEmailDevnet = useCallback(async (inputEmail: string, chosenRole: UserRole) => {
    setError(null);
    const cleanEmail = inputEmail.trim().toLowerCase() || "carmen@bodega.devnet";
    const existing = readStoredSession();
    let kp: Keypair;
    if (existing?.providerKind === "devnet-embedded" && existing.secretKey && existing.email === cleanEmail) {
      kp = Keypair.fromSecretKey(Uint8Array.from(existing.secretKey));
    } else {
      kp = Keypair.generate();
    }
    const next: StoredLocalSession = {
      email: cleanEmail,
      role: chosenRole,
      providerKind: "devnet-embedded",
      address: kp.publicKey.toBase58(),
      secretKey: Array.from(kp.secretKey),
    };
    setLocalSession(next);
    setRoleState(chosenRole);
    writeStoredSession(next);
  }, []);

  const connectBrowserWallet = useCallback(async (chosenRole: UserRole) => {
    setError(null);
    const w = window as unknown as {
      solana?: {
        isPhantom?: boolean;
        connect: () => Promise<{ publicKey: { toBase58: () => string } }>;
      };
      backpack?: {
        solana?: {
          connect: () => Promise<{ publicKey: { toBase58: () => string } }>;
        };
      };
    };
    const provider = w.solana ?? w.backpack?.solana;
    if (!provider) {
      setError("No detectamos Phantom ni Backpack en este navegador. Usa la cuenta embebida Devnet.");
      return;
    }
    try {
      const res = await provider.connect();
      const addr = res.publicKey.toBase58();
      const next: StoredLocalSession = {
        email: `${addr.slice(0, 6)}…${addr.slice(-4)} (Solana Devnet)`,
        role: chosenRole,
        providerKind: "phantom",
        address: addr,
      };
      setLocalSession(next);
      setRoleState(chosenRole);
      writeStoredSession(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Conexión cancelada.");
    }
  }, []);

  const requestDevnetFaucet = useCallback(
    async (overrideRole?: UserRole): Promise<FaucetSignature[]> => {
      if (!walletAddress) {
        throw new Error("Primero inicia sesión para crear tu dirección Solana Devnet.");
      }
      setFaucetBusy(true);
      setError(null);
      try {
        const res = await fetch("/api/devnet/faucet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wallet: walletAddress, role: overrideRole ?? role }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          signatures?: FaucetSignature[];
        };
        if (!res.ok || !data.ok) {
          throw new Error(data.error ?? "No se pudo fondear en Solana Devnet.");
        }
        const sigs = data.signatures ?? [];
        setLastFaucetSigs(sigs);
        await refreshBalances();
        return sigs;
      } catch (cause) {
        const msg = cause instanceof Error ? cause.message : String(cause);
        setError(msg);
        throw cause;
      } finally {
        setFaucetBusy(false);
      }
    },
    [walletAddress, role, refreshBalances],
  );

  const logout = useCallback(async () => {
    setError(null);
    if (privyBridge?.authenticated) {
      await privyBridge.logout();
    }
    setLocalSession(null);
    setSolBalance(null);
    setUsdcBalance(null);
    setLastFaucetSigs([]);
    writeStoredSession(null);
  }, [privyBridge]);

  const value = useMemo<FiapactAuthState>(
    () => ({
      ready: hydrated && (privyBridge ? privyBridge.ready : true),
      privyConfigured: Boolean(PRIVY_APP_ID),
      authenticated,
      providerKind,
      email,
      role,
      walletAddress,
      solBalance,
      usdcBalance,
      balanceLoading,
      faucetBusy,
      lastFaucetSigs,
      error,
      loginWithPrivy,
      loginWithEmailDevnet,
      connectBrowserWallet,
      setRole,
      refreshBalances,
      requestDevnetFaucet,
      logout,
    }),
    [
      hydrated,
      privyBridge,
      authenticated,
      providerKind,
      email,
      role,
      walletAddress,
      solBalance,
      usdcBalance,
      balanceLoading,
      faucetBusy,
      lastFaucetSigs,
      error,
      loginWithPrivy,
      loginWithEmailDevnet,
      connectBrowserWallet,
      setRole,
      refreshBalances,
      requestDevnetFaucet,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function PrivyAuthBridge({ children }: { children: ReactNode }) {
  const { ready, authenticated, user, login, logout } = usePrivy();
  const { wallets } = usePrivySolanaWallets();
  const { createWallet } = useCreateWallet();
  const solanaAddress = wallets[0]?.address ?? null;
  const email = user?.email?.address ?? user?.google?.email ?? null;

  const ensureSolanaWallet = useCallback(async () => {
    if (solanaAddress) return solanaAddress;
    try {
      const created = await createWallet();
      return created.wallet.address;
    } catch {
      return null;
    }
  }, [solanaAddress, createWallet]);

  const bridge = useMemo(
    () => ({
      ready,
      authenticated,
      email,
      solanaAddress,
      login,
      logout,
      ensureSolanaWallet,
    }),
    [ready, authenticated, email, solanaAddress, login, logout, ensureSolanaWallet],
  );

  return <BaseAuthBridge privyBridge={bridge}>{children}</BaseAuthBridge>;
}

export function FiapactAuthProvider({ children }: { children: ReactNode }) {
  if (!PRIVY_APP_ID) {
    return <BaseAuthBridge>{children}</BaseAuthBridge>;
  }

  return (
    <PrivyProvider
      appId={PRIVY_APP_ID}
      config={{
        appearance: {
          theme: "dark",
          accentColor: "#9945FF",
          logo: "/pwa/icon.svg",
          landingHeader: "Entra a Fiapact en Solana Devnet",
          loginMessage: "Sin frases semilla. Tu cuenta Solana Devnet se crea al instante.",
        },
        loginMethods: ["email", "google", "wallet"],
        embeddedWallets: {
          solana: {
            createOnLogin: "users-without-wallets",
          },
        },
      }}
    >
      <PrivyAuthBridge>{children}</PrivyAuthBridge>
    </PrivyProvider>
  );
}

export function useFiapactAuth(): FiapactAuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useFiapactAuth must be used inside FiapactAuthProvider");
  }
  return ctx;
}
