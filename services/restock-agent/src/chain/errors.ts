/**
 * Typed errors for the chain/RPC boundary.
 *
 * The rule behind them: a chain adapter never guesses. A missing account, an
 * unknown enum value or an undecoded layout fails loudly with the address and
 * the reason, because the alternative — decoding the wrong layout or treating
 * "not found" as zero — turns into a wrong order.
 */

/** The account does not exist on this cluster. */
export class AccountMissingError extends Error {
  readonly address: string;
  readonly what: string;

  constructor(what: string, address: string) {
    super(
      `${what}: no account at ${address}. Either the seed has not run on this cluster, ` +
        "or the address book pointed at the wrong PDA.",
    );
    this.name = "AccountMissingError";
    this.address = address;
    this.what = what;
  }
}

/** The account exists but is not owned by the Fiapact program. */
export class AccountOwnerMismatchError extends Error {
  readonly address: string;
  readonly owner: string;
  readonly expected: string;

  constructor(address: string, owner: string, expected: string) {
    super(
      `account ${address} is owned by ${owner}, not by the program ${expected}: ` +
        "wrong cluster, wrong program id, or an address book that derives a colliding PDA.",
    );
    this.name = "AccountOwnerMismatchError";
    this.address = address;
    this.owner = owner;
    this.expected = expected;
  }
}

/**
 * The committed struct layout is not wired yet (WU-3).
 *
 * This is deliberately NOT a silent default: until the program lane lands the
 * exact `RestockPolicy` / `InventoryPosition` / `PurchaseOrder` layouts, every
 * decoder is an interface with an explicit TODO marker, and calling one before
 * it is implemented throws this.
 */
export class UndecodedLayoutError extends Error {
  readonly account: string;
  readonly todo: string;

  constructor(account: string, todo: string) {
    super(`${account} decoder is not wired (WU-3): ${todo}`);
    this.name = "UndecodedLayoutError";
    this.account = account;
    this.todo = todo;
  }
}

/** A record decoded, but with a value the domain cannot represent. */
export class RecordMappingError extends Error {
  readonly field: string;
  readonly value: unknown;

  constructor(field: string, value: unknown, detail: string) {
    super(`cannot map ${field}=${String(value)}: ${detail}`);
    this.name = "RecordMappingError";
    this.field = field;
    this.value = value;
  }
}

/** The address book (PDA derivation) is not wired yet. */
export class AddressBookNotWiredError extends Error {
  readonly pda: string;
  readonly todo: string;

  constructor(pda: string, todo: string) {
    super(`address book cannot derive ${pda} yet (WU-3): ${todo}`);
    this.name = "AddressBookNotWiredError";
    this.pda = pda;
    this.todo = todo;
  }
}

/** The instruction encoder (the future SDK surface) is not wired yet. */
export class EncoderNotWiredError extends Error {
  readonly instruction: string;
  readonly todo: string;

  constructor(instruction: string, todo: string) {
    super(`${instruction} encoder is not wired yet (WU-3/SDK): ${todo}`);
    this.name = "EncoderNotWiredError";
    this.instruction = instruction;
    this.todo = todo;
  }
}
