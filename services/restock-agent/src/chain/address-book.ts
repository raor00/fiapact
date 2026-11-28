/**
 * Address book and policy source: everything that depends on PDA seeds.
 *
 * Seeds are program knowledge. The spec fixes them (`["restock-policy",
 * borrower]`, `["inventory", borrower, listing]`, `["listing", supplier,
 * index]`, `["supplier", owner]`, `["market-config"]`, `["restock-vault",
 * borrower]`), but the program lane owns the final word, so this service does
 * not hard-code a single `findProgramAddress` call. It asks an `AddressBook`.
 *
 * `listPoliciesForAgent` needs something the chain does not offer directly: an
 * index of policies by delegate key. `getProgramAccounts` with a memcmp filter,
 * or an off-chain indexer, decides that; either way it is a port.
 */

import { AddressBookNotWiredError } from "./errors.ts";
import type { ChainAddress } from "./transport.ts";

/** Derivation of every address the agent needs. */
export interface AddressBook {
  programId(): ChainAddress;
  marketConfig(): ChainAddress;
  restockPolicy(borrower: ChainAddress): ChainAddress;
  restockReserve(borrower: ChainAddress): ChainAddress;
  borrowerProfile(borrower: ChainAddress): ChainAddress;
  supplierProfile(owner: ChainAddress): ChainAddress;
  listing(supplier: ChainAddress, listingIndex: number): ChainAddress;
  inventory(borrower: ChainAddress, listing: ChainAddress): ChainAddress;
  purchaseOrder(borrower: ChainAddress, poIndex: number): ChainAddress;
}

const SEEDS: Readonly<Record<string, string>> = {
  programId: "the deployed program id (pass it in from configuration)",
  marketConfig: '["market-config"]',
  restockPolicy: '["restock-policy", borrower]',
  restockReserve: '["restock-vault", borrower] (SPL token account)',
  borrowerProfile: '["merchant", borrower] (or the v4 borrower seed, TBD)',
  supplierProfile: '["supplier", owner]',
  listing: '["listing", supplier, listing_index]',
  inventory: '["inventory", borrower, listing]',
  purchaseOrder: '["po", merchant, po_index]',
};

function blocked(pda: keyof typeof SEEDS): never {
  throw new AddressBookNotWiredError(
    pda,
    `confirm the seed ${SEEDS[pda] ?? "(unknown)"} against the committed program, ` +
      "then implement it with PublicKey.findProgramAddressSync behind this interface",
  );
}

/**
 * An address book that refuses every derivation.
 *
 * Deliberately the default: deriving a wrong PDA would make the reader look at
 * an account that does not exist, and "does not exist" is exactly how a bad seed
 * hides. Failing here names the seed instead.
 */
export class UnwiredAddressBook implements AddressBook {
  programId(): ChainAddress {
    throw new AddressBookNotWiredError("programId", "pass the deployed program id in");
  }
  marketConfig(): ChainAddress {
    return blocked("marketConfig");
  }
  // The parameters exist so a caller can pass the same arguments it would pass
  // to a real address book; none of them is read before the refusal.
  restockPolicy(_borrower: ChainAddress): ChainAddress {
    return blocked("restockPolicy");
  }
  restockReserve(_borrower: ChainAddress): ChainAddress {
    return blocked("restockReserve");
  }
  borrowerProfile(_borrower: ChainAddress): ChainAddress {
    return blocked("borrowerProfile");
  }
  supplierProfile(_owner: ChainAddress): ChainAddress {
    return blocked("supplierProfile");
  }
  listing(_supplier: ChainAddress, _listingIndex: number): ChainAddress {
    return blocked("listing");
  }
  inventory(_borrower: ChainAddress, _listing: ChainAddress): ChainAddress {
    return blocked("inventory");
  }
  purchaseOrder(_borrower: ChainAddress, _poIndex: number): ChainAddress {
    return blocked("purchaseOrder");
  }
}

/**
 * Discovery of the policies that point at this delegate key.
 *
 * TODO(wu3): implement with `getProgramAccounts` + a memcmp on the `agent`
 * field offset, or against the off-chain indexer. Nothing else in this service
 * may scan the chain.
 */
export interface PolicySource {
  listPolicyAddresses(agent: ChainAddress): Promise<readonly ChainAddress[]>;
}

export class UnwiredPolicySource implements PolicySource {
  async listPolicyAddresses(): Promise<readonly ChainAddress[]> {
    throw new AddressBookNotWiredError(
      "policyIndex",
      "implement listPolicyAddresses with getProgramAccounts (memcmp on `agent`) or the off-chain indexer",
    );
  }
}
