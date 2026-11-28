/**
 * /borrower/restock — "Reponer solo lo que vendo" (spec 004 §3.1 B6).
 */

import { getChainAdapter } from "../../../lib/chain/adapter";
import { RESTOCK_SUBTITLE } from "../../../lib/borrower-copy";
import { RestockPanel } from "./restock-panel";

export const metadata = {
  title: "Reponer solo lo que vendo — Fiapact",
};

export default async function BorrowerRestockPage() {
  const adapter = getChainAdapter();
  const [policy, activity] = await Promise.all([
    adapter.getRestockPolicy(),
    adapter.getAgentActivity(),
  ]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Reponer solo lo que vendo</h1>
          <p>{RESTOCK_SUBTITLE}</p>
        </div>
        <span className="pill">Solo tu propio dinero</span>
      </div>

      <RestockPanel policy={policy} activity={activity} subtitle={RESTOCK_SUBTITLE} />
    </>
  );
}
