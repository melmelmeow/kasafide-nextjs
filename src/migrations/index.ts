import * as migration_20261123_123230_initial from './20261123_123230_initial';
import * as migration_20261127_094135_qa_uploads from './20261127_094135_qa_uploads';
import * as migration_20261127_113433_payments_support_onboarding from './20261127_113433_payments_support_onboarding';
import * as migration_20261127_132105_payout_choices from './20261127_132105_payout_choices';
import * as migration_20261129_182836_phase2_phase3_verification_maps from './20261129_182836_phase2_phase3_verification_maps';
import * as migration_20261201_164138_add_moa_signature_png from './20261201_164138_add_moa_signature_png';
import * as migration_20261210_204043_add_kasafide_fee_release from './20261210_204043_add_kasafide_fee_release';
import * as migration_20261211_070706_email_otp_mfa from './20261211_070706_email_otp_mfa';
import * as migration_20261211_093417_payments_external_id from './20261211_093417_payments_external_id';
import * as migration_20261212_075619_preferences_db from './20261212_075619_preferences_db';
import * as migration_20261212_100842_email_verified_and_dob from './20261212_100842_email_verified_and_dob';
import * as migration_20261216_195500_trust_safety_rls_and_constraints from './20261216_195500_trust_safety_rls_and_constraints';
import * as migration_20261219_222500_backend_batch_all from './20261219_222500_backend_batch_all';
import * as migration_20261223_170000_complaint_response from './20261223_170000_complaint_response';

export const migrations = [
  {
    up: migration_20261123_123230_initial.up,
    down: migration_20261123_123230_initial.down,
    name: '20261123_123230_initial',
  },
  {
    up: migration_20261127_094135_qa_uploads.up,
    down: migration_20261127_094135_qa_uploads.down,
    name: '20261127_094135_qa_uploads',
  },
  {
    up: migration_20261127_113433_payments_support_onboarding.up,
    down: migration_20261127_113433_payments_support_onboarding.down,
    name: '20261127_113433_payments_support_onboarding',
  },
  {
    up: migration_20261127_132105_payout_choices.up,
    down: migration_20261127_132105_payout_choices.down,
    name: '20261127_132105_payout_choices',
  },
  {
    up: migration_20261129_182836_phase2_phase3_verification_maps.up,
    down: migration_20261129_182836_phase2_phase3_verification_maps.down,
    name: '20261129_182836_phase2_phase3_verification_maps',
  },
  {
    up: migration_20261201_164138_add_moa_signature_png.up,
    down: migration_20261201_164138_add_moa_signature_png.down,
    name: '20261201_164138_add_moa_signature_png',
  },
  {
    up: migration_20261210_204043_add_kasafide_fee_release.up,
    down: migration_20261210_204043_add_kasafide_fee_release.down,
    name: '20261210_204043_add_kasafide_fee_release',
  },
  {
    up: migration_20261211_070706_email_otp_mfa.up,
    down: migration_20261211_070706_email_otp_mfa.down,
    name: '20261211_070706_email_otp_mfa',
  },
  {
    up: migration_20261211_093417_payments_external_id.up,
    down: migration_20261211_093417_payments_external_id.down,
    name: '20261211_093417_payments_external_id',
  },
  {
    up: migration_20261212_075619_preferences_db.up,
    down: migration_20261212_075619_preferences_db.down,
    name: '20261212_075619_preferences_db',
  },
  {
    up: migration_20261212_100842_email_verified_and_dob.up,
    down: migration_20261212_100842_email_verified_and_dob.down,
    name: '20261212_100842_email_verified_and_dob'
  },
  {
    up: migration_20261216_195500_trust_safety_rls_and_constraints.up,
    down: migration_20261216_195500_trust_safety_rls_and_constraints.down,
    name: '20261216_195500_trust_safety_rls_and_constraints',
  },
  {
    up: migration_20261219_222500_backend_batch_all.up,
    down: migration_20261219_222500_backend_batch_all.down,
    name: '20261219_222500_backend_batch_all',
  },
  {
    up: migration_20261223_170000_complaint_response.up,
    down: migration_20261223_170000_complaint_response.down,
    name: '20261223_170000_complaint_response',
  },
];
