/**
 * Masked Pago Móvil destination (spec 008 §6.1 #3, §9).
 *
 * The only beneficiary component in the app. It accepts masked strings and
 * nothing else: there is no prop through which a raw phone, a raw document or a
 * salt could reach a screen, a URL or a log. The pilot values are fictional test
 * data and the card says so.
 */

import { BENEFICIARY_LABELS, ENTITY_LABEL } from "./copy";
import styles from "./coco.module.css";
import type { CocoMaskedBeneficiary } from "./view-model";

export function BeneficiarySummary({
  beneficiary,
  testData = true,
}: {
  beneficiary: CocoMaskedBeneficiary;
  /** Fixture values in the pilot; false only if a rail supplies real masked data. */
  testData?: boolean;
}) {
  return (
    <section className={styles.beneficiary} aria-label="Destino del Pago Móvil">
      <div className={styles.beneficiaryRow}>
        <span className={styles.fieldLabel}>{BENEFICIARY_LABELS.phone}</span>
        <span className={styles.beneficiaryValue}>{beneficiary.phoneMasked}</span>
      </div>
      <div className={styles.beneficiaryRow}>
        <span className={styles.fieldLabel}>{BENEFICIARY_LABELS.document}</span>
        <span className={styles.beneficiaryValue}>{beneficiary.documentMasked}</span>
      </div>
      <div className={styles.beneficiaryRow}>
        <span className={styles.fieldLabel}>{ENTITY_LABEL}</span>
        <span className={styles.beneficiaryValue}>{beneficiary.institutionCode}</span>
      </div>
      <p className={styles.noteText}>
        Los datos completos nunca se muestran ni se guardan en esta pantalla.
        {testData
          ? " Estos valores son de prueba y el destino queda atado a la verificación del proveedor."
          : null}
      </p>
    </section>
  );
}

/**
 * Empty destination state. In the pilot, and in production, an unbound
 * destination is not editable from the payout screen: it is a compliance step.
 */
export function BeneficiaryMissing() {
  return (
    <p className={styles.empty}>
      <span className={styles.emptyTitle}>Sin destino de Pago Móvil</span>
      Todavía no hay un destino verificado para este proveedor. En el piloto los datos son de
      prueba; en producción los aprueba el equipo de cumplimiento.
    </p>
  );
}
