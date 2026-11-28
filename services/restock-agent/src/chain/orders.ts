/**
 * Order path over the transport: encode -> simulate -> submit.
 *
 * The chain-facing half of the agent, and the only place where an intent could
 * become a transaction. Three invariants, each with a test:
 *
 *   1. `assertEscrowOnlyIntent` runs before the encoder, so an intent carrying a
 *      destination never becomes bytes.
 *   2. Exactly ONE submission per call. No retry loop lives here; a retry is an
 *      operator decision, never a side effect of an error.
 *   3. An encoder that is not wired throws instead of producing a guess: the
 *      `agent_place_order` builder exists in the SDK but the handler does not
 *      exist in the program, so there is nothing to encode against yet.
 *
 * This module holds the ONE submit path. `RpcOrderSubmitter` implements the
 * single-method `OrderSubmitter` port and has no sibling that transfers,
 * withdraws, releases or settles anything.
 */

import { assertEscrowOnlyIntent } from "../adapter.ts";
import type { OrderSimulator, OrderSubmitter, SimulationResult } from "../adapter.ts";
import type { OrderIntent } from "../evaluate.ts";
import { EncoderNotWiredError } from "./errors.ts";
import type { EncodedInstruction, RpcTransport, SimulationOutcome } from "./transport.ts";

/** Everything the encoder needs to turn an intent into `agent_place_order`. */
export interface PlaceOrderRequest {
  programId: string;
  /** The delegate key that signs. It is also `policy.agent`. */
  agent: string;
  policyAddress: string;
  intent: OrderIntent;
}

/**
 * The program/SDK boundary for the one instruction the agent may build.
 *
 * TODO(wu3/sdk): implement with the SDK's `agentPlaceOrder` builder once the
 * program commits the handler. The builder's account order and argument layout
 * are program knowledge and must be reviewed against `lib.rs`; they are not
 * decided here.
 */
export interface AgentOrderEncoder {
  encodePlaceOrder(request: PlaceOrderRequest): Promise<EncodedInstruction>;
}

/** An encoder that refuses: the only honest encoder in this repository state. */
export class UnwiredAgentOrderEncoder implements AgentOrderEncoder {
  async encodePlaceOrder(): Promise<EncodedInstruction> {
    throw new EncoderNotWiredError(
      "agent_place_order",
      "the program has no agent_place_order handler yet (WU-3), so there is no committed " +
        "account order to encode; wire the SDK builder once the handler lands",
    );
  }
}

/**
 * Maps a provider rejection into the operator log.
 *
 * Kept as a port because the mapping from cluster logs / Anchor error codes to
 * the program's named errors is SDK knowledge. The agent never needs to branch
 * on it: a rejected simulation is a skip, whatever its name.
 */
export interface ProgramErrorMapper {
  map(outcome: SimulationOutcome): { code: string; message: string };
}

export class UnknownProgramErrorMapper implements ProgramErrorMapper {
  map(outcome: SimulationOutcome): { code: string; message: string } {
    return {
      code: outcome.programErrorCode ?? "UnknownProgramError",
      message: outcome.message ?? "the program rejected the simulation without a decoded error",
    };
  }
}

export interface RpcOrderSimulatorOptions {
  transport: RpcTransport;
  encoder: AgentOrderEncoder;
  programId: string;
  agent: string;
  errorMapper?: ProgramErrorMapper;
}

export class RpcOrderSimulator implements OrderSimulator {
  readonly #transport: RpcTransport;
  readonly #encoder: AgentOrderEncoder;
  readonly #programId: string;
  readonly #agent: string;
  readonly #errorMapper: ProgramErrorMapper;

  constructor(options: RpcOrderSimulatorOptions) {
    this.#transport = options.transport;
    this.#encoder = options.encoder;
    this.#programId = options.programId;
    this.#agent = options.agent;
    this.#errorMapper = options.errorMapper ?? new UnknownProgramErrorMapper();
  }

  async simulateAgentOrder(intent: OrderIntent): Promise<SimulationResult> {
    // A destination field must never reach the encoder, not even in a dry run.
    assertEscrowOnlyIntent(intent);

    const instruction = await this.#encoder.encodePlaceOrder({
      programId: this.#programId,
      agent: this.#agent,
      policyAddress: intent.policy,
      intent,
    });

    const outcome = await this.#transport.simulateInstruction(instruction);
    if (outcome.ok) return { ok: true };

    const mapped = this.#errorMapper.map(outcome);
    return { ok: false, code: mapped.code, message: mapped.message };
  }
}

export interface RpcOrderSubmitterOptions {
  transport: RpcTransport;
  encoder: AgentOrderEncoder;
  programId: string;
  agent: string;
}

export class RpcOrderSubmitter implements OrderSubmitter {
  readonly #transport: RpcTransport;
  readonly #encoder: AgentOrderEncoder;
  readonly #programId: string;
  readonly #agent: string;

  constructor(options: RpcOrderSubmitterOptions) {
    this.#transport = options.transport;
    this.#encoder = options.encoder;
    this.#programId = options.programId;
    this.#agent = options.agent;
  }

  async placeAgentOrder(intent: OrderIntent): Promise<{ signature: string }> {
    // The last gate before money moves. Not optional, not configurable.
    assertEscrowOnlyIntent(intent);

    const instruction = await this.#encoder.encodePlaceOrder({
      programId: this.#programId,
      agent: this.#agent,
      policyAddress: intent.policy,
      intent,
    });

    if (instruction.programId !== this.#programId) {
      throw new Error(
        `refusing to submit: the encoder targeted ${instruction.programId}, expected ${this.#programId}`,
      );
    }

    // Exactly once. If it throws, the caller decides; there is no retry here.
    const sent = await this.#transport.submitInstruction(instruction);
    return { signature: sent.signature };
  }
}
