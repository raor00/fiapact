/**
 * /borrower — profile and level (spec 004 §3.1 B1, spec 006 H2).
 *
 * Nothing on this page reads the fixture directly: the profile comes from
 * `ChainAdapter.getBorrowerProfile()`, so live mode shows the real level, and a
 * level-up notice appears only when a corroborated transition exists. The
 * screen-only roadmap card is product copy, explicitly not an account.
 */

import { ProfileTabs } from "./profile-tabs";
import { getChainAdapter } from "../../lib/chain/adapter";
import { PILOT_MODE } from "../../lib/honesty-labels";

export const metadata = {
  title: "Mi perfil — Fiapact",
};

export default async function BorrowerProfilePage() {
  const adapter = getChainAdapter();
  const [profile, screenOnly] = await Promise.all([
    adapter.getBorrowerProfile(),
    adapter.getScreenOnlyPreview(),
  ]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hola, {profile.label}</h1>
          <p>
            Este es tu nivel, tu tope y lo que te queda por devolver. Todo se mueve solo con tus
            ventas: tú sigues atendiendo tu negocio.
          </p>
        </div>
        <span className="pill">{PILOT_MODE}</span>
      </div>

      <ProfileTabs profile={profile} screenOnly={screenOnly} />
    </>
  );
}
