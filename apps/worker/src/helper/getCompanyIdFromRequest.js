// helper/getCompanyIdFromRequest.js

// Countries with their own legal entity (verified against res.company).
// HK (5), KR (8), JP (39) are carried over from the previous map but are
// NOT present in the live session's allowed_companies list pulled on
// 2026-07 — confirm these three still exist in Settings > Users &
// Companies > Companies before relying on them. If they don't exist,
// signups from Hong Kong/Korea/Japan are currently being assigned a
// broken company_id.
const COUNTRY_COMPANY_ID_MAP = {
  MY: 2,   // MR. BUR (M) SDN. BHD.
  SG: 3,   // MR. BUR (SG) PTE. LTD.
  ID: 4,   // PT. MRBUR GLOBAL INDONESIA
  HK: 5,   // SNABBB CORPORATION LIMITED -- ⚠️ unverified, see note above
  TH: 7,   // MR. BUR (TH) LTD.
  KR: 8,   // MR. BUR KOREA LLC -- ⚠️ unverified, see note above
  JP: 39,  // KANEIKO INTERNATIONAL CO., LTD -- ⚠️ unverified, see note above

  // No separate legal entity for these — they're currency/pricelist-only
  // regions and all sit under company 2 (MR. BUR (M) SDN. BHD.), same as
  // the online pricelists (USD/GBP/AUD/CAD/EUR/SAR/AED/NZD/VND/PHP) are
  // configured. Listed explicitly instead of relying on the fallback so
  // this stays correct even if DEFAULT_COMPANY_ID ever changes.
  US: 2,
  GB: 2,   // United Kingdom
  CA: 2,   // Canada
  AU: 2,   // Australia
  SA: 2,   // Saudi Arabia
  AE: 2,   // United Arab Emirates
  NZ: 2,   // New Zealand
  VN: 2,   // Vietnam
  PH: 2,   // Philippines

  // EU-27 (post-Brexit) — all under company 2, same as the EUR online pricelist.
  AT: 2, BE: 2, BG: 2, HR: 2, CY: 2, CZ: 2, DK: 2, EE: 2, FI: 2, FR: 2,
  DE: 2, GR: 2, HU: 2, IE: 2, IT: 2, LV: 2, LT: 2, LU: 2, MT: 2, NL: 2,
  PL: 2, PT: 2, RO: 2, SK: 2, SI: 2, ES: 2, SE: 2,
};

// Fallback company if country is not mapped
const DEFAULT_COMPANY_ID = 2; // Malaysia

export function getCompanyIdFromRequest(request) {
  const country =
    request.cf?.country ||
    request.headers.get("CF-IPCountry") ||
    "MY";

  return COUNTRY_COMPANY_ID_MAP[country] || DEFAULT_COMPANY_ID;
}