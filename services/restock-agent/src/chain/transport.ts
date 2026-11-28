/**
 * The transport port: raw bytes in, raw bytes out.
 *
 * It is the ONLY place where "there is a network" is visible to this service,
 * and it speaks the smallest possible language: read one account, simulate one
 * instruction, submit one instruction. No `Connection`, no `Keypair`, no
 * `Transaction`, no Anchor client: those arrive later, in an implementation of
 * this interface supplied by whoever wires the SDK.
 *
 * Because the interface carries opaque bytes, every program-layout assumption
 * sits behind an encoder/decoder — not here.
 */

/** Base58 address. Opaque: this service compares and passes it, never builds it. */
export type ChainAddress = string;

/** One account as the cluster returned it. */
export interface AccountSnapshot {
  address: ChainAddress;
  /** Program that owns the account, base58. Checked by the reader. */
  owner: ChainAddress;
  data: Uint8Array;
}

/**
 * One instruction, already encoded by an `AgentOrderEncoder`.
 *
 * The transport does not know what the bytes mean and must not: assembling
 * `agent_place_order` account order is program knowledge, and it lives in the
 * encoder where it can be reviewed against the program.
 */
export interface EncodedInstruction {
  programId: ChainAddress;
  /** Instruction discriminator + borsh args, as produced by the encoder. */
  data: Uint8Array;
  accounts: readonly EncodedAccountMeta[];
}

export interface EncodedAccountMeta {
  address: ChainAddress;
  isSigner: boolean;
  isWritable: boolean;
}

/** Result of a read-only simulation. */
export interface SimulationOutcome {
  ok: boolean;
  /** Program error name when `ok === false`, if the cluster/library names one. */
  programErrorCode?: string;
  /** Program error message or the last log line, for the operator log. */
  message?: string;
  /** Bounded, already-redacted log lines. Never forwarded to the borrower. */
  logs?: readonly string[];
}

/** Result of a submission. The transport never retries on its own. */
export interface SendOutcome {
  signature: string;
}

/** The cluster-facing port. Implemented by the SDK adapter, mocked in tests. */
export interface RpcTransport {
  readAccount(address: ChainAddress): Promise<AccountSnapshot | null>;
  /** Must NOT send anything: a simulation is read-only. */
  simulateInstruction(instruction: EncodedInstruction): Promise<SimulationOutcome>;
  /** Sends exactly once. Throws on failure; the caller decides, never the transport. */
  submitInstruction(instruction: EncodedInstruction): Promise<SendOutcome>;
}

/** A transport that refuses everything, for the not-wired repository state. */
export class UnwiredRpcTransport implements RpcTransport {
  async readAccount(): Promise<AccountSnapshot | null> {
    throw new Error(
      "RpcTransport is not wired: no cluster connection exists in this service yet. " +
        "Wire the SDK adapter (getAccountInfo / simulateTransaction / sendTransaction) first.",
    );
  }

  async simulateInstruction(): Promise<SimulationOutcome> {
    throw new Error("RpcTransport.simulateInstruction is not wired yet");
  }

  async submitInstruction(): Promise<SendOutcome> {
    throw new Error("RpcTransport.submitInstruction is not wired yet");
  }
}
