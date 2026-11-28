/**
 * /borrower — profile and level (spec 004 §3.1 B1).
 *
 * Carmen is the live borrower; Andreína is strictly screen only. The restock
 * tab is absent from her preview by design.
 */

import { getChainAdapter } from "../../lib/chain/adapter";
import { ANDREINA_SCREEN_ONLY, CAST } from "../../lib/chain/fixtures";
import { ProfileTabs } from "./profile-tabs";

export const metadata = {
  title: "Mi perfil — Fiapact",
};

export default async function BorrowerProfilePage() {
  const adapter = getChainAdapter();
  const pacts = await adapter.listPacts();
  const active = pacts.find((pact) => pact.pactRef === "1042") ?? pacts[0];
  const detail = active ? await adapter.getPact(active.pactRef) : null;

  const carmen = {
    label: CAST.borrower.label,
    business: CAST.borrower.business,
    verified: CAST.borrower.verified,
    level: detail?.summary.level ?? CAST.borrower.level,
    limitBaseUnits: detail?.summary.limitBaseUnits ?? CAST.borrower.limitBaseUnits,
    incomeSource: CAST.borrower.incomeSource,
    repaidBaseUnits: detail?.repaidBaseUnits ?? "0",
    outstandingBaseUnits: detail?.outstandingBaseUnits ?? "0",
    onHandQty: detail?.inventory.onHandQty ?? 0,
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hola, {CAST.borrower.label}</h1>
          <p>
            Este es tu nivel, tu tope y lo que te queda por devolver. Todo se mueve solo con tus
            ventas.
          </p>
        </div>
      </div>

      <ProfileTabs carmen={carmen} andreina={{ ...ANDREINA_SCREEN_ONLY, installments: [...ANDREINA_SCREEN_ONLY.installments] }} />
    </>
  );
}
