# Source of truth — knowledge base

Every fact in `knowledge/` must come from a public page or from the structured offer snapshot verified on the date below. When the website changes, update the Markdown/`offers.json`, then run `npm run ingest`.

Verification date: **2026-12-10**.

| File | Public URL(s) | Notes |
| --- | --- | --- |
| `qui-est-toma.md` | https://codebytoma.fr , https://codebytoma.fr/portfolio | Identity, ENSITECH, Syngenta, freelance |
| `methode-de-travail.md` | https://codebytoma.fr | Four-step method |
| `audit-gratuit.md` | https://codebytoma.fr | Free 20-minute diagnostic |
| `offre-site-vitrine.md` | https://codebytoma.fr/offres , https://codebytoma.fr/cgv | €49/month, 12-month commitment |
| `offre-integration-ia.md` | https://codebytoma.fr/offres | Quote only — no amount |
| `offre-application-sur-mesure.md` | https://codebytoma.fr/offres | Quote only |
| `hebergement-propriete.md` | https://codebytoma.fr/cgv , https://codebytoma.fr/offres | Domain ownership, hand-back |
| `formation-suivi.md` | https://codebytoma.fr | Training, no tech skills required |
| `rgpd-confidentialite.md` | https://codebytoma.fr/confidentialite | Wording: “pensé pour respecter le RGPD” only |
| `resiliation-engagement.md` | https://codebytoma.fr/cgv , FAQ on homepage | Early exit / notice |
| `zone-intervention.md` | https://codebytoma.fr | Île-de-France · remote |
| `contact.md` | https://codebytoma.fr | contact@codebytoma.fr |
| `projet-protocols.md` | https://protocols.codebytoma.fr | Educational project |
| `faq.md` | https://codebytoma.fr FAQ section | Public Q&A |
| `portfolio-parcours.md` | https://codebytoma.fr/portfolio | Career & projects listed publicly |
| `offers.json` | https://codebytoma.fr/offres | Structured source for `get_offer_details` |

## Offer snapshot check (2026-12-10)

Verified against https://codebytoma.fr/offres:

- **site-vitrine**: « Création offerte, puis 49 €/mois tout compris, engagement de 12 mois. » Matches site.
- **integration-ia**: « Sur devis après un diagnostic gratuit de 20 min. Serveur et code à vous. » No fixed price. Matches site.
- **application-sur-mesure**: « Sur devis. » Matches site.
- **audit-gratuit**: 20 min, free, no commitment. Matches homepage / FAQ.

No discrepancy found on that date. If the live site diverges later, update this table and `offers.json` before inventing any number.
