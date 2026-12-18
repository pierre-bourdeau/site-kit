// Q40: one file holds the client's information; a missing mandatory field blocks the build.
const REQUIRED = [
  ["name", "Nom du site"],
  ["url", "URL de production (https://…)"],
  ["description", "Description par défaut du site"],
  ["company.legalName", "Raison sociale ou nom de l'entrepreneur"],
  ["company.siret", "SIRET"],
  ["company.address.street", "Adresse (rue)"],
  ["company.address.postalCode", "Code postal"],
  ["company.address.city", "Ville"],
  ["company.email", "Email de contact"],
  ["publicationDirector", "Directeur de la publication"],
  ["privacyContactEmail", "Email de contact RGPD"],
  ["host.name", "Nom de l'hébergeur"],
  ["host.address", "Adresse de l'hébergeur"],
  ["host.phone", "Téléphone de l'hébergeur"],
];

const get = (obj, path) => path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
const empty = (v) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

export function checkLegal(config) {
  const errors = [];
  for (const [path, label] of REQUIRED) if (empty(get(config, path))) errors.push(`${label} (${path}) manquant.`);
  if (!["fr", "en"].includes(config.lang)) errors.push(`lang doit valoir « fr » ou « en » (reçu ${JSON.stringify(config.lang)}).`);
  if (!empty(config.url) && !/^https:\/\/[^/]+$/.test(config.url.replace(/\/$/, "")))
    errors.push(`url doit être une origine https sans chemin (reçu ${config.url}).`);
  if (!empty(config.company?.siret) && !/^\d{14}$/.test(String(config.company.siret).replace(/\s/g, "")))
    errors.push("company.siret doit contenir 14 chiffres.");
  if (config.contactForm?.enabled && empty(config.contactForm.recipientEmail))
    errors.push("contactForm.recipientEmail manquant alors que le formulaire est activé.");
  return errors;
}

/** Q43: the manual RGAA checklist must be complete before launch. */
export function checkRgaa(audit) {
  const errors = [];
  const open = Object.entries(audit.criteria).filter(([, v]) => v === null).map(([k]) => k);
  if (open.length) errors.push(`${open.length} critère(s) RGAA non renseigné(s) : ${open.slice(0, 12).join(", ")}${open.length > 12 ? "…" : ""}`);
  const bad = Object.entries(audit.criteria).filter(([, v]) => v !== null && !["C", "NC", "NA"].includes(v));
  for (const [k, v] of bad) errors.push(`Critère ${k} : valeur « ${v} » invalide (C, NC ou NA).`);
  if (!audit.auditDate) errors.push("auditDate manquant dans accessibility/rgaa-audit.json.");
  if (!audit.pagesAudited?.length) errors.push("pagesAudited vide dans accessibility/rgaa-audit.json.");
  return errors;
}
